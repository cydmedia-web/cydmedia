// ============================================================================
// CYD MEDIA — MÃ NGUỒN GOOGLE APPS SCRIPT V6.1 (CHỐNG MẤT DỮ LIỆU, TOKEN PHIÊN,
// GHI THEO THAO TÁC, KIỂM TRA BASE VERSION, AUDIT LOG, SNAPSHOT DRIVE & BẢO MẬT)
// ============================================================================

const PARTITIONS = ['members', 'logs', 'attendanceSessions', 'accounts', 'settings', 'fundTransactions', 'fundConfig', 'events'];
const PARTITION_SHEETS = {
  members: 'PART_MEMBERS',
  logs: 'PART_LOGS',
  attendanceSessions: 'PART_ATTENDANCE',
  accounts: 'PART_ACCOUNTS',
  settings: 'PART_SETTINGS',
  fundTransactions: 'PART_FUND_TX',
  fundConfig: 'PART_FUND_CONFIG',
  events: 'PART_EVENTS'
};

const AUDIT_SHEET_NAME = 'AUDIT_LOG';
const CACHE_PREFIX = 'CYD_V6_PART_';
const CACHE_META_KEY = 'CYD_V6_META';
const CACHE_TOKEN_PREFIX = 'CYD_V6_TOK_';
const CACHE_FAIL_PREFIX = 'CYD_V6_FAIL_';
const CACHE_SFAIL_PREFIX = 'CYD_V6_SFAIL_';

const DEFAULT_TOKEN_TTL_SECONDS = 3600; // Phiên đăng nhập 1 tiếng (3600 giây), tự đăng xuất khi hết hạn
const MIN_PASSWORD_LENGTH = 8; // B03: Mật khẩu mới tối thiểu 8 ký tự

// B11: Độ trễ tăng dần khi đăng nhập sai (không khóa cứng tài khoản người khác 10 phút chỉ sau 6 lần)
const LOGIN_FREE_ATTEMPTS = 4;
const LOGIN_BACKOFF_SCHEDULE_SEC = [15, 30, 60, 120, 300]; // Lần 5..9+
const LOGIN_FAIL_RESET_MS = 30 * 60 * 1000;
const LOGIN_ALERT_THRESHOLDS = [6, 12, 20];
const LOGIN_ALERT_COOLDOWN_MS = 15 * 60 * 1000;

// B04: Khóa xác thực mật khẩu nhạy cảm (đã có token) sau 5 lần nhập sai
const MAX_SENSITIVE_FAIL_ATTEMPTS = 5;
const SENSITIVE_LOCKOUT_SECONDS = 600;

// B10: Dọn token hết hạn định kỳ trong PropertiesService
const TOK_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const TOK_CLEANUP_KEY_THRESHOLD = 150;

// ==================== N1/N2/N3: SCHEMA VALIDATION & STRICT RBAC HELPERS ====================
const ALLOWED_PERMISSION_KEYS = ['addP', 'addR', 'addD', 'manageMembers', 'attendance', 'deleteLogs', 'manageSettings', 'manageAccounts', 'manageFund', 'manageEvents'];
const ALLOWED_FUND_TYPES = ['in', 'out'];
const ALLOWED_FUND_CATEGORIES_IN = ['Quỹ tháng', 'Tài trợ / Ủng hộ', 'Doanh thu / Sự kiện', 'Hoàn ứng', 'Số dư đầu kỳ', 'Thu khác'];
const ALLOWED_FUND_CATEGORIES_OUT = ['Đạo cụ / Thiết bị', 'In ấn / Truyền thông', 'Nước uống / Hậu cần', 'Quà / Khen thưởng', 'Tạm ứng', 'Chi khác'];
const ALLOWED_RECEIPT_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const FUND_RECEIPT_SUBFOLDER = 'Hoa_Don_Quy';
const ALLOWED_MEMBER_TYPES = ['Chính thức', 'Dự bị', 'Tạm dừng', 'Đình chỉ', 'Rời CLB'];
const ALLOWED_LOG_GROUPS = ['P', 'R', 'D'];
const ALLOWED_ATT_STATUSES = ['ontime', 'late', 'absent'];

const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,80}$/;
const SAFE_CODE_REGEX = /^[A-Za-z0-9_-]{1,32}$/;
const SAFE_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_MONTH_REGEX = /^\d{4}-\d{2}$/;
const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function isSafeId_(val) {
  return typeof val === 'string' && SAFE_ID_REGEX.test(val.trim());
}

function isSafeCode_(val) {
  return typeof val === 'string' && SAFE_CODE_REGEX.test(val.trim());
}

function isSafeImageUrl_(url) {
  const s = String(url || '').trim();
  if (!s) return true;
  if (s.length > 200000) return false;
  if (/^https?:\/\//i.test(s)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return true;
  return false;
}

// N2: Chuẩn hóa phân quyền nghiêm ngặt về boolean true/false, loại bỏ khóa lạ
function normalizePermissions_(rawPerms, optStrict) {
  const out = {};
  ALLOWED_PERMISSION_KEYS.forEach(function(k) { out[k] = false; });
  if (rawPerms === undefined || rawPerms === null) {
    return { ok: true, permissions: out };
  }
  if (typeof rawPerms !== 'object' || Array.isArray(rawPerms)) {
    return { ok: false, error: 'Định dạng phân quyền không hợp lệ.' };
  }
  const keys = Object.keys(rawPerms);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (ALLOWED_PERMISSION_KEYS.indexOf(k) === -1) {
      if (optStrict) {
        return { ok: false, error: 'Khóa phân quyền không hợp lệ: ' + k };
      }
      continue;
    }
    const v = rawPerms[k];
    if (optStrict && v !== true && v !== false) {
      return { ok: false, error: 'Giá trị phân quyền "' + k + '" phải là boolean true/false.' };
    }
    out[k] = (v === true);
  }
  return { ok: true, permissions: out };
}

// N2: Chỉ công nhận === true cho cả isSuperAdmin và từng khóa quyền
function hasPermission_(actor, perm) {
  if (!actor) return false;
  if (actor.isSuperAdmin === true) return true;
  if (ALLOWED_PERMISSION_KEYS.indexOf(perm) === -1) return false;
  return Boolean(actor.permissions && actor.permissions[perm] === true);
}

// Quỹ CLB (lựa chọn 2): chỉ Super Admin và tài khoản được cấp quyền manageFund xem được
function hasFundViewAccess_(actor) {
  if (!actor) return false;
  return hasPermission_(actor, 'manageFund');
}

function getExcelSeedFundTransactions_() {
  return [{"id": "ftx_xl_out_1", "createdAt": 1748304001000, "type": "out", "category": "In ấn / Truyền thông", "amount": 63000, "date": "2025-05-27", "month": "2025-05", "memberId": "", "memberName": "", "note": "Ảnh giấy khen", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_2", "createdAt": 1748304002000, "type": "out", "category": "In ấn / Truyền thông", "amount": 365000, "date": "2025-05-27", "month": "2025-05", "memberId": "", "memberName": "", "note": "Khung giấy khen", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_3", "createdAt": 1748304003000, "type": "out", "category": "In ấn / Truyền thông", "amount": 482000, "date": "2025-05-28", "month": "2025-05", "memberId": "", "memberName": "", "note": "Thẻ thành viên", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_4", "createdAt": 1748304004000, "type": "out", "category": "In ấn / Truyền thông", "amount": 482000, "date": "2025-05-29", "month": "2025-05", "memberId": "", "memberName": "", "note": "Cúp pha lê", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_5", "createdAt": 1748304005000, "type": "out", "category": "Đạo cụ / Thiết bị", "amount": 370000, "date": "2025-06-04", "month": "2025-06", "memberId": "", "memberName": "", "note": "Dây teathering", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_6", "createdAt": 1748304006000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 800000, "date": "2025-06-09", "month": "2025-06", "memberId": "", "memberName": "", "note": "Tiền liên hoan", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_7", "createdAt": 1748304007000, "type": "out", "category": "Đạo cụ / Thiết bị", "amount": 1100000, "date": "2026-01-10", "month": "2026-01", "memberId": "", "memberName": "", "note": "App khôi phục ảnh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_8", "createdAt": 1748304008000, "type": "out", "category": "In ấn / Truyền thông", "amount": 50000, "date": "2026-01-28", "month": "2026-01", "memberId": "", "memberName": "", "note": "Tiền in ảnh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_9", "createdAt": 1748304009000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 1289736, "date": "2026-01-30", "month": "2026-01", "memberId": "", "memberName": "", "note": "Tiền liên hoan", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_10", "createdAt": 1748304010000, "type": "out", "category": "In ấn / Truyền thông", "amount": 1800000, "date": "2026-05-20", "month": "2026-05", "memberId": "", "memberName": "", "note": "Khung treo phông", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_11", "createdAt": 1748304011000, "type": "out", "category": "Đạo cụ / Thiết bị", "amount": 340000, "date": "2026-05-21", "month": "2026-05", "memberId": "", "memberName": "", "note": "Phông nền", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_12", "createdAt": 1748304012000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 1285000, "date": "2026-05-27", "month": "2026-05", "memberId": "", "memberName": "", "note": "Cọc tiền áo", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_13", "createdAt": 1748304013000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 105000, "date": "2026-05-25", "month": "2026-05", "memberId": "", "memberName": "", "note": "Nước", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_14", "createdAt": 1748304014000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 196000, "date": "2026-05-28", "month": "2026-05", "memberId": "", "memberName": "", "note": "nước", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_15", "createdAt": 1748304015000, "type": "out", "category": "Đạo cụ / Thiết bị", "amount": 800000, "date": "2026-05-29", "month": "2026-05", "memberId": "", "memberName": "", "note": "Tản sáng + kẹp", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_16", "createdAt": 1748304016000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 214000, "date": "2026-06-05", "month": "2026-06", "memberId": "", "memberName": "", "note": "Nước", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_17", "createdAt": 1748304017000, "type": "out", "category": "Đạo cụ / Thiết bị", "amount": 100000, "date": "2026-06-05", "month": "2026-06", "memberId": "", "memberName": "", "note": "Sửa máy ủi", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_18", "createdAt": 1748304018000, "type": "out", "category": "Chi khác", "amount": 1465000, "date": "2026-06-15", "month": "2026-06", "memberId": "", "memberName": "", "note": "Áo CLB", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_19", "createdAt": 1748304019000, "type": "out", "category": "In ấn / Truyền thông", "amount": 1080000, "date": "2026-06-15", "month": "2026-06", "memberId": "", "memberName": "", "note": "Khung", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_20", "createdAt": 1748304020000, "type": "out", "category": "In ấn / Truyền thông", "amount": 180000, "date": "2026-06-19", "month": "2026-06", "memberId": "", "memberName": "", "note": "Giấy khen", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_21", "createdAt": 1748304021000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 1000000, "date": "2026-07-02", "month": "2026-07", "memberId": "", "memberName": "", "note": "Liên hoan CLB", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_22", "createdAt": 1748304022000, "type": "out", "category": "Quà / Khen thưởng", "amount": 200000, "date": "2025-07-02", "month": "2025-07", "memberId": "", "memberName": "", "note": "Khen thưởng Video ngắn (thiếu ngày gốc - đối chiếu 07/2025)", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_out_23", "createdAt": 1748304023000, "type": "out", "category": "Nước uống / Hậu cần", "amount": 580000, "date": "2025-07-02", "month": "2025-07", "memberId": "", "memberName": "", "note": "Liên hoan CLB (thiếu ngày gốc - đối chiếu 07/2025)", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_24", "createdAt": 1748304024000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 100000, "date": "2025-06-02", "month": "2025-06", "memberId": "", "memberName": "", "note": "Chụp vinh danh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_25", "createdAt": 1748304025000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 375000, "date": "2025-06-04", "month": "2025-06", "memberId": "", "memberName": "", "note": "Chụp vinh danh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_26", "createdAt": 1748304026000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 375000, "date": "2025-06-06", "month": "2025-06", "memberId": "", "memberName": "", "note": "Chụp vinh danh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_27", "createdAt": 1748304027000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 2000000, "date": "2025-06-09", "month": "2025-06", "memberId": "", "memberName": "", "note": "Video Thư viện CYD", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_28", "createdAt": 1748304028000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 75000, "date": "2025-06-10", "month": "2025-06", "memberId": "", "memberName": "", "note": "Chụp vinh danh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_29", "createdAt": 1748304029000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 200000, "date": "2025-06-11", "month": "2025-06", "memberId": "", "memberName": "", "note": "Chụp vinh danh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_30", "createdAt": 1748304030000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 260000, "date": "2025-06-21", "month": "2025-06", "memberId": "", "memberName": "", "note": "Chụp tốt nghiệp", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_31", "createdAt": 1748304031000, "type": "in", "category": "Quỹ tháng", "amount": 2747000, "date": "2025-06-19", "month": "2025-10", "memberId": "", "memberName": "", "note": "Tiền quỹ (Dương)", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": true, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_32", "createdAt": 1748304032000, "type": "in", "category": "Thu khác", "amount": 100000, "date": "2025-10-15", "month": "2025-10", "memberId": "", "memberName": "", "note": "Khoản thu CLB (Tiền tips chụp ảnh)", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_33", "createdAt": 1748304033000, "type": "in", "category": "Thu khác", "amount": 1200000, "date": "2025-10-15", "month": "2025-10", "memberId": "", "memberName": "", "note": "Diệp, Huế, Oanh, Ngọc, Thức, Dương (Tiền đi chơi cọc)", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_34", "createdAt": 1748304034000, "type": "in", "category": "Quỹ tháng", "amount": 320000, "date": "2025-10-13", "month": "2025-10", "memberId": "", "memberName": "", "note": "Tiền quỹ Media tháng 10", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": true, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_35", "createdAt": 1748304035000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 280000, "date": "2026-01-28", "month": "2026-01", "memberId": "", "memberName": "", "note": "Tiền ảnh khách", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_36", "createdAt": 1748304036000, "type": "in", "category": "Thu khác", "amount": 2340000, "date": "2026-05-27", "month": "2026-05", "memberId": "", "memberName": "", "note": "Tiền áo CLB", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}, {"id": "ftx_xl_in_37", "createdAt": 1748304037000, "type": "in", "category": "Doanh thu / Sự kiện", "amount": 5990006, "date": "2026-05-28", "month": "2026-05", "memberId": "", "memberName": "", "note": "Tiền chụp ảnh vinh danh", "receiptUrl": "", "receiptFileId": "", "receiptName": "", "fromDues": false, "createdBy": "Import Excel"}];
}

function ensureFundPartitionsSeeded_(ss, nowStr) {
  const props = PropertiesService.getScriptProperties();
  const seededFlag = props.getProperty('CYD_V12_1_FUND_SEEDED');
  const existingTxs = readPartition_(ss, 'fundTransactions');
  const existingCfg = readPartition_(ss, 'fundConfig');
  if (!existingCfg) {
    writePartition_(ss, 'fundConfig', getDefaultFundConfig_(), 'Seed_V12_1', nowStr);
  }
  if (!seededFlag && (!Array.isArray(existingTxs) || existingTxs.length === 0)) {
    const seedTxs = getExcelSeedFundTransactions_();
    writePartition_(ss, 'fundTransactions', seedTxs, 'Seed_Excel_V12_1', nowStr);
    const curMembers = readPartition_(ss, 'members') || [];
    syncReadableFundSheet_(ss, curMembers, seedTxs, getFundConfigOrDefault_(ss));
    appendAuditLog_(ss, 'Hệ thống', 'SEED_FUND_EXCEL', 'Tự động nạp ' + seedTxs.length + ' khoản thu/chi từ Quỹ CYD MEDIA.xlsx (Tồn 2.015.270đ)');
    try { props.setProperty('CYD_V12_1_FUND_SEEDED', '1'); } catch (e) {}
  }
}

function getCurrentMonthStr_() {
  return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM');
}

function getDefaultFundConfig_() {
  return {
    monthlyAmount: 20000,
    dueDay: 10,
    startMonth: getCurrentMonthStr_(),
    bankName: '',
    accountNumber: '',
    accountHolder: '',
    transferTemplate: 'CYD QUY T{THANG} {MSSV}',
    exemptByMonth: {},
    receiptFolderName: FUND_RECEIPT_SUBFOLDER
  };
}

function isSafeReceiptUrl_(url) {
  const s = String(url || '').trim();
  if (!s) return true;
  if (s.length > 500) return false;
  return /^https?:\/\//i.test(s);
}

function getActiveFundTxs_(txs) {
  return Array.isArray(txs) ? txs.filter(function(t) { return t && !t.deletedAt; }) : [];
}

function computeFundBalance_(txs) {
  const active = getActiveFundTxs_(txs);
  let totalIn = 0;
  let totalOut = 0;
  active.forEach(function(t) {
    const amt = Math.round(Number(t.amount) || 0);
    if (t.type === 'in') totalIn += amt;
    else if (t.type === 'out') totalOut += amt;
  });
  return { totalIn: totalIn, totalOut: totalOut, balance: totalIn - totalOut };
}

function validateAndNormalizeFundConfig_(raw, existingCfg) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dữ liệu cài đặt quỹ không hợp lệ.' };
  }
  const base = Object.assign(getDefaultFundConfig_(), (existingCfg && typeof existingCfg === 'object') ? existingCfg : {});
  const next = JSON.parse(JSON.stringify(base));

  if (raw.monthlyAmount !== undefined) {
    const amt = Number(raw.monthlyAmount);
    if (!isFinite(amt) || Math.round(amt) !== amt || amt < 1000 || amt > 50000000) {
      return { ok: false, error: 'Mức thu quỹ/tháng phải là số nguyên từ 1.000đ đến 50.000.000đ.' };
    }
    next.monthlyAmount = amt;
  }
  if (raw.dueDay !== undefined) {
    const dd = Number(raw.dueDay);
    if (!Number.isInteger(dd) || dd < 1 || dd > 28) {
      return { ok: false, error: 'Ngày thu quỹ hàng tháng phải là số nguyên từ 1 đến 28.' };
    }
    next.dueDay = dd;
  }
  if (raw.startMonth !== undefined) {
    const sm = String(raw.startMonth || '').trim();
    if (!SAFE_MONTH_REGEX.test(sm)) {
      return { ok: false, error: 'Tháng bắt đầu tính quỹ không hợp lệ (định dạng YYYY-MM).' };
    }
    next.startMonth = sm;
  }
  if (raw.bankName !== undefined) next.bankName = String(raw.bankName || '').trim().slice(0, 100);
  if (raw.accountNumber !== undefined) {
    const accNo = String(raw.accountNumber || '').trim();
    if (accNo && !/^[A-Za-z0-9 -]{4,40}$/.test(accNo)) {
      return { ok: false, error: 'Số tài khoản chỉ cho phép chữ, số, khoảng trắng và dấu gạch ngang (4–40 ký tự).' };
    }
    next.accountNumber = accNo;
  }
  if (raw.accountHolder !== undefined) next.accountHolder = String(raw.accountHolder || '').trim().slice(0, 100);
  if (raw.transferTemplate !== undefined) next.transferTemplate = String(raw.transferTemplate || '').trim().slice(0, 120);
  if (raw.exemptByMonth !== undefined) {
    if (!raw.exemptByMonth || typeof raw.exemptByMonth !== 'object' || Array.isArray(raw.exemptByMonth)) {
      return { ok: false, error: 'Danh sách miễn đóng không hợp lệ.' };
    }
    const cleanExempt = {};
    Object.keys(raw.exemptByMonth).forEach(function(mk) {
      if (!SAFE_MONTH_REGEX.test(mk)) return;
      const arr = Array.isArray(raw.exemptByMonth[mk]) ? raw.exemptByMonth[mk] : [];
      const unique = [];
      arr.forEach(function(mid) {
        const s = String(mid || '').trim();
        if (SAFE_ID_REGEX.test(s) && unique.indexOf(s) === -1) unique.push(s);
      });
      if (unique.length > 0) cleanExempt[mk] = unique;
    });
    next.exemptByMonth = cleanExempt;
  }
  next.receiptFolderName = FUND_RECEIPT_SUBFOLDER;
  return { ok: true, config: next };
}

function validateAndNormalizeFundTx_(raw, optActorName, optForceServerMeta) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dữ liệu phiếu thu/chi không hợp lệ.' };
  }
  let idStr = '';
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    idStr = String(raw.id).trim();
    if (!SAFE_ID_REGEX.test(idStr)) {
      return { ok: false, error: 'ID phiếu quỹ không hợp lệ.' };
    }
  } else {
    idStr = 'ftx_' + Date.now() + '_' + Utilities.getUuid().slice(0, 6);
  }

  const typeStr = String(raw.type || '').trim().toLowerCase();
  if (ALLOWED_FUND_TYPES.indexOf(typeStr) === -1) {
    return { ok: false, error: 'Loại giao dịch quỹ không hợp lệ (chỉ chấp nhận "in" hoặc "out").' };
  }
  const catStr = String(raw.category || '').trim().slice(0, 60);
  const allowedCats = typeStr === 'in' ? ALLOWED_FUND_CATEGORIES_IN : ALLOWED_FUND_CATEGORIES_OUT;
  if (!catStr || allowedCats.indexOf(catStr) === -1) {
    return { ok: false, error: 'Hạng mục quỹ không hợp lệ: ' + catStr };
  }

  const amt = Number(raw.amount);
  if (typeof raw.amount === 'boolean' || !isFinite(amt) || amt <= 0 || amt > 500000000) {
    return { ok: false, error: 'Số tiền không hợp lệ (phải là số nguyên > 0 và ≤ 500.000.000đ).' };
  }
  const cleanAmt = Math.round(amt);

  const dateStr = String(raw.date || '').trim();
  if (!SAFE_DATE_REGEX.test(dateStr)) {
    return { ok: false, error: 'Ngày ghi nhận không hợp lệ (YYYY-MM-DD).' };
  }

  const monthStr = String(raw.month || '').trim();
  if (monthStr && !SAFE_MONTH_REGEX.test(monthStr)) {
    return { ok: false, error: 'Tháng áp dụng không hợp lệ (YYYY-MM).' };
  }
  if (catStr === 'Quỹ tháng' && !monthStr) {
    return { ok: false, error: 'Khoản thu "Quỹ tháng" bắt buộc phải chọn tháng áp dụng (YYYY-MM).' };
  }

  const memberIdStr = String(raw.memberId || '').trim();
  if (memberIdStr && !SAFE_ID_REGEX.test(memberIdStr)) {
    return { ok: false, error: 'ID thành viên liên kết không hợp lệ.' };
  }

  const receiptUrlStr = String(raw.receiptUrl || '').trim();
  if (!isSafeReceiptUrl_(receiptUrlStr)) {
    return { ok: false, error: 'Đường dẫn hóa đơn phải bắt đầu bằng https:// hoặc http://.' };
  }

  const receiptFileIdStr = String(raw.receiptFileId || '').trim();
  if (receiptFileIdStr && !SAFE_ID_REGEX.test(receiptFileIdStr)) {
    return { ok: false, error: 'ID tệp hóa đơn Drive không hợp lệ.' };
  }

  const cleanTx = {
    id: idStr,
    createdAt: optForceServerMeta ? Date.now() : (Number(raw.createdAt) || Date.now()),
    type: typeStr,
    category: catStr,
    amount: cleanAmt,
    date: dateStr,
    month: monthStr,
    memberId: memberIdStr,
    memberName: String(raw.memberName || '').trim().slice(0, 120),
    note: String(raw.note || '').trim().slice(0, 500),
    receiptUrl: receiptUrlStr,
    receiptFileId: receiptFileIdStr,
    receiptName: String(raw.receiptName || '').trim().slice(0, 160),
    fromDues: raw.fromDues === true,
    createdBy: optForceServerMeta ? String(optActorName || '') : String(raw.createdBy || optActorName || '').trim().slice(0, 120)
  };
  if (raw.deletedAt) cleanTx.deletedAt = String(raw.deletedAt).slice(0, 40);
  if (raw.deletedBy) cleanTx.deletedBy = String(raw.deletedBy).slice(0, 120);
  return { ok: true, tx: cleanTx };
}

function getOrCreateFundReceiptFolder_(settings) {
  const folderUrl = getConfiguredDriveFolderUrl_(settings);
  const folderId = extractDriveFolderId_(folderUrl);
  if (!folderId) {
    return { ok: false, error: 'Chưa cấu hình thư mục Google Drive. Vui lòng gắn link thư mục Drive trong Cài đặt hệ thống → Dữ liệu trước khi tải ảnh hóa đơn.' };
  }
  try {
    const rootFolder = DriveApp.getFolderById(folderId);
    const iter = rootFolder.getFoldersByName(FUND_RECEIPT_SUBFOLDER);
    const receiptFolder = iter.hasNext() ? iter.next() : rootFolder.createFolder(FUND_RECEIPT_SUBFOLDER);
    return { ok: true, rootFolder: rootFolder, receiptFolder: receiptFolder };
  } catch (e) {
    return { ok: false, error: 'Không thể truy cập thư mục Google Drive đã cấu hình: ' + String(e) };
  }
}

function saveFundReceiptToDrive_(settings, receiptUpload, metaInfo) {
  if (!receiptUpload || typeof receiptUpload !== 'object') {
    return { ok: false, error: 'Dữ liệu tệp hóa đơn không hợp lệ.' };
  }
  const mimeType = String(receiptUpload.mimeType || '').trim().toLowerCase();
  if (ALLOWED_RECEIPT_MIMES.indexOf(mimeType) === -1) {
    return { ok: false, error: 'Chỉ chấp nhận ảnh hóa đơn định dạng JPG, PNG hoặc WebP.' };
  }
  let b64 = String(receiptUpload.base64 || '').trim();
  const commaIdx = b64.indexOf(',');
  if (b64.indexOf('data:') === 0 && commaIdx !== -1) {
    b64 = b64.slice(commaIdx + 1);
  }
  if (!b64 || b64.length > 2800000 || !/^[A-Za-z0-9+/=]+$/.test(b64)) {
    return { ok: false, error: 'Ảnh hóa đơn không hợp lệ hoặc quá lớn (tối đa ~2MB sau nén).' };
  }

  const folderRes = getOrCreateFundReceiptFolder_(settings);
  if (!folderRes.ok) return folderRes;

  const ext = mimeType === 'image/png' ? 'png' : (mimeType === 'image/webp' ? 'webp' : 'jpg');
  const safeDate = SAFE_DATE_REGEX.test(String(metaInfo.date || '')) ? metaInfo.date : Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  const safeType = metaInfo.type === 'out' ? 'CHI' : 'THU';
  const safeAmt = Math.round(Number(metaInfo.amount) || 0);
  const fileName = 'HD_' + safeDate + '_' + safeType + '_' + safeAmt + 'd_' + Utilities.getUuid().slice(0, 6) + '.' + ext;

  try {
    const bytes = Utilities.base64Decode(b64);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = folderRes.receiptFolder.createFile(blob);
    return { ok: true, fileId: file.getId(), url: file.getUrl(), name: fileName };
  } catch (e) {
    return { ok: false, error: 'Lỗi lưu ảnh hóa đơn lên Google Drive: ' + String(e) };
  }
}

function getFundConfigOrDefault_(ss) {
  const saved = readPartition_(ss, 'fundConfig');
  return Object.assign(getDefaultFundConfig_(), (saved && typeof saved === 'object') ? saved : {});
}

// N3: Kiểm tra tài khoản đích có quyền nào mà người thao tác không có hay không
function accountHasHigherPermThanActor_(targetAcc, actor) {
  if (!targetAcc) return false;
  if (actor && actor.isSuperAdmin === true) return false;
  if (targetAcc.isSuperAdmin === true) return true;
  const tPerms = normalizePermissions_(targetAcc.permissions, false).permissions;
  const aPerms = normalizePermissions_(actor && actor.permissions, false).permissions;
  for (let i = 0; i < ALLOWED_PERMISSION_KEYS.length; i++) {
    const k = ALLOWED_PERMISSION_KEYS[i];
    if (tPerms[k] === true && aPerms[k] !== true) {
      return true;
    }
  }
  return false;
}

function validateAndNormalizeMember_(raw, optRequireId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dữ liệu thành viên không hợp lệ.' };
  }
  let idStr = raw.id !== undefined && raw.id !== null ? String(raw.id).trim() : '';
  if (!idStr) {
    if (optRequireId) return { ok: false, error: 'Thiếu ID thành viên.' };
    idStr = 'm_' + Date.now() + '_' + Utilities.getUuid().slice(0, 6);
  } else if (!SAFE_ID_REGEX.test(idStr)) {
    return { ok: false, error: 'ID thành viên không hợp lệ (chỉ cho phép chữ, số, dấu gạch dưới và gạch ngang).' };
  }

  const nameStr = String(raw.name || '').trim();
  const mssvStr = String(raw.mssv || '').trim();
  if (!nameStr || !mssvStr) {
    return { ok: false, error: 'Thiếu họ tên hoặc MSSV thành viên.' };
  }
  if (nameStr.length > 120 || mssvStr.length > 40) {
    return { ok: false, error: 'Họ tên hoặc MSSV vượt quá độ dài cho phép.' };
  }

  // N1: year bắt buộc là số nguyên 1, 2 hoặc 3
  const yearRaw = raw.year;
  let yearNum = NaN;
  if (typeof yearRaw === 'number') {
    yearNum = yearRaw;
  } else if (typeof yearRaw === 'string' && /^[123]$/.test(yearRaw.trim())) {
    yearNum = Number(yearRaw.trim());
  }
  if (!Number.isInteger(yearNum) || yearNum < 1 || yearNum > 3) {
    return { ok: false, error: 'Năm học của thành viên phải là số nguyên 1, 2 hoặc 3.' };
  }

  const mType = raw.memberType === undefined || raw.memberType === ''
    ? 'Chính thức'
    : String(raw.memberType).trim();
  if (ALLOWED_MEMBER_TYPES.indexOf(mType) === -1) {
    return { ok: false, error: 'Loại thành viên không hợp lệ: ' + mType };
  }

  const cleanHistory = [];
  if (Array.isArray(raw.statusHistory)) {
    for (let i = 0; i < raw.statusHistory.length; i++) {
      const h = raw.statusHistory[i];
      if (!h || typeof h !== 'object') continue;
      const hType = String(h.type || '').trim();
      if (ALLOWED_MEMBER_TYPES.indexOf(hType) === -1) {
        return { ok: false, error: 'Loại trạng thái trong lịch sử thành viên không hợp lệ.' };
      }
      const hDate = String(h.date || '').trim();
      if (hDate && !SAFE_DATE_REGEX.test(hDate) && !/^\d{4}-\d{2}-\d{2}T/.test(hDate)) {
        return { ok: false, error: 'Ngày trong lịch sử trạng thái không hợp lệ.' };
      }
      cleanHistory.push({
        date: hDate.slice(0, 30),
        type: hType,
        reason: String(h.reason || '').trim().slice(0, 300)
      });
    }
  }

  return {
    ok: true,
    member: {
      id: idStr,
      name: nameStr,
      mssv: mssvStr,
      className: String(raw.className || '').trim().slice(0, 60),
      major: String(raw.major || '').trim().slice(0, 100),
      year: yearNum,
      role: String(raw.role || 'Thành viên').trim().slice(0, 100),
      memberType: mType,
      eligibleForK: raw.eligibleForK === true,
      inAveragePool: raw.inAveragePool !== false,
      statusHistory: cleanHistory
    }
  };
}

function validateAndNormalizeLog_(raw, optActorName, optForceServerMeta) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dữ liệu phiếu ghi nhận điểm không hợp lệ.' };
  }
  let idStr = '';
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    idStr = String(raw.id).trim();
    if (!SAFE_ID_REGEX.test(idStr)) {
      return { ok: false, error: 'ID phiếu điểm không hợp lệ (chỉ cho phép chữ, số, _, -).' };
    }
  } else {
    idStr = 'log_' + Date.now() + '_' + Utilities.getUuid().slice(0, 6);
  }

  const memberIdStr = String(raw.memberId || '').trim();
  if (!SAFE_ID_REGEX.test(memberIdStr)) {
    return { ok: false, error: 'ID thành viên trong phiếu điểm không hợp lệ.' };
  }

  const grp = String(raw.group || '').trim().toUpperCase();
  if (ALLOWED_LOG_GROUPS.indexOf(grp) === -1) {
    return { ok: false, error: 'Nhóm điểm không hợp lệ (chỉ chấp nhận P, R hoặc D).' };
  }

  const codeStr = String(raw.code || '').trim();
  if (!SAFE_CODE_REGEX.test(codeStr)) {
    return { ok: false, error: 'Mã hạng mục điểm không hợp lệ.' };
  }

  const pts = Number(raw.points);
  if (typeof raw.points === 'boolean' || !isFinite(pts) || pts <= 0 || pts > 100) {
    return { ok: false, error: 'Số điểm không hợp lệ (phải là số > 0 và ≤ 100).' };
  }

  const dateStr = String(raw.date || '').trim();
  if (!SAFE_DATE_REGEX.test(dateStr)) {
    return { ok: false, error: 'Ngày ghi nhận không hợp lệ (định dạng YYYY-MM-DD).' };
  }

  const monthStr = String(raw.month || '').trim();
  if (monthStr && !SAFE_MONTH_REGEX.test(monthStr)) {
    return { ok: false, error: 'Tháng ghi nhận không hợp lệ (định dạng YYYY-MM).' };
  }

  const noteStr = String(raw.note || '').trim();
  if (!noteStr) {
    return { ok: false, error: 'Thiếu ghi chú / minh chứng phiếu điểm.' };
  }

  const attSessionId = raw.attendanceSessionId !== undefined && raw.attendanceSessionId !== null
    ? String(raw.attendanceSessionId).trim()
    : '';
  if (attSessionId && !SAFE_ID_REGEX.test(attSessionId)) {
    return { ok: false, error: 'ID buổi điểm danh liên kết không hợp lệ.' };
  }

  const cleanLog = {
    id: idStr,
    createdAt: optForceServerMeta ? Date.now() : (Number(raw.createdAt) || Date.now()),
    memberId: memberIdStr,
    group: grp,
    code: codeStr,
    points: Math.round(pts * 100) / 100,
    date: dateStr,
    month: monthStr,
    note: noteStr.slice(0, 500),
    approver: optForceServerMeta ? String(optActorName || '') : String(raw.approver || optActorName || '').trim().slice(0, 120),
    fromAttendance: optForceServerMeta ? false : (raw.fromAttendance === true)
  };
  if (!optForceServerMeta && attSessionId) {
    cleanLog.attendanceSessionId = attSessionId;
  }
  return { ok: true, log: cleanLog };
}

function validateAndNormalizeAttendanceSession_(raw, optActorName) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dữ liệu buổi điểm danh không hợp lệ.' };
  }
  let idStr = raw.id !== undefined && raw.id !== null ? String(raw.id).trim() : '';
  if (!idStr) {
    idStr = 'att_' + Date.now() + '_' + Utilities.getUuid().slice(0, 6);
  } else if (!SAFE_ID_REGEX.test(idStr)) {
    return { ok: false, error: 'ID buổi điểm danh không hợp lệ.' };
  }

  const titleStr = String(raw.title || '').trim();
  if (!titleStr || titleStr.length > 200) {
    return { ok: false, error: 'Tên buổi điểm danh không hợp lệ.' };
  }
  const typeStr = String(raw.type || 'Sinh hoạt định kỳ').trim().slice(0, 80);
  const dateStr = String(raw.date || '').trim();
  if (!SAFE_DATE_REGEX.test(dateStr)) {
    return { ok: false, error: 'Ngày điểm danh không hợp lệ (YYYY-MM-DD).' };
  }
  if (!Array.isArray(raw.records)) {
    return { ok: false, error: 'Danh sách bản ghi điểm danh không hợp lệ.' };
  }
  const cleanRecords = [];
  for (let i = 0; i < raw.records.length; i++) {
    const r = raw.records[i];
    if (!r || typeof r !== 'object') {
      return { ok: false, error: 'Bản ghi điểm danh không hợp lệ.' };
    }
    const mid = String(r.memberId || '').trim();
    if (!SAFE_ID_REGEX.test(mid)) {
      return { ok: false, error: 'ID thành viên trong điểm danh không hợp lệ.' };
    }
    const st = String(r.status || '').trim();
    if (ALLOWED_ATT_STATUSES.indexOf(st) === -1) {
      return { ok: false, error: 'Trạng thái điểm danh không hợp lệ: ' + st };
    }
    const lateMins = Number(r.lateMinutes || 0);
    if (!isFinite(lateMins) || lateMins < 0 || lateMins > 300) {
      return { ok: false, error: 'Số phút trễ không hợp lệ.' };
    }
    cleanRecords.push({
      memberId: mid,
      name: String(r.name || '').trim().slice(0, 120),
      status: st,
      lateMinutes: Math.round(lateMins),
      reason: String(r.reason || '').trim().slice(0, 200),
      excused: r.excused === true
    });
  }

  return {
    ok: true,
    session: {
      id: idStr,
      type: typeStr,
      title: titleStr,
      date: dateStr,
      createdBy: optActorName ? String(optActorName) : String(raw.createdBy || '').trim().slice(0, 120),
      records: cleanRecords
    }
  };
}

function validateAndNormalizeSettings_(raw, existingSettings) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dữ liệu cài đặt không hợp lệ.' };
  }
  const base = (existingSettings && typeof existingSettings === 'object') ? JSON.parse(JSON.stringify(existingSettings)) : {};
  const next = Object.assign({}, base);

  if (raw.primaryColor !== undefined) {
    const c = String(raw.primaryColor || '').trim();
    if (c && !SAFE_HEX_COLOR_REGEX.test(c)) {
      return { ok: false, error: 'Mã màu chủ đạo không hợp lệ (phải là mã hex #RRGGBB).' };
    }
    if (c) next.primaryColor = c;
  }
  if (raw.logoUrl !== undefined) {
    const lu = String(raw.logoUrl || '').trim();
    if (!isSafeImageUrl_(lu)) {
      return { ok: false, error: 'Đường dẫn Logo không hợp lệ hoặc không an toàn.' };
    }
    next.logoUrl = lu;
  }
  if (raw.logoSourceLabel !== undefined) next.logoSourceLabel = String(raw.logoSourceLabel || '').trim().slice(0, 120);
  if (raw.clubName !== undefined) next.clubName = String(raw.clubName || '').trim().slice(0, 120);
  if (raw.subtitle !== undefined) next.subtitle = String(raw.subtitle || '').trim().slice(0, 200);
  if (raw.academicYear !== undefined) next.academicYear = String(raw.academicYear || '').trim().slice(0, 60);
  if (raw.driveFolderUrl !== undefined) next.driveFolderUrl = String(raw.driveFolderUrl || '').trim().slice(0, 300);
  if (raw.alertEmails !== undefined) next.alertEmails = String(raw.alertEmails || '').trim().slice(0, 500);
  if (raw.monthsPerYear !== undefined) {
    const mpy = Number(raw.monthsPerYear);
    if (!Number.isInteger(mpy) || mpy < 1 || mpy > 12) {
      return { ok: false, error: 'Số tháng/năm phải là số nguyên từ 1 đến 12.' };
    }
    next.monthsPerYear = mpy;
  }

  if (raw.categories !== undefined) {
    if (!raw.categories || typeof raw.categories !== 'object' || Array.isArray(raw.categories)) {
      return { ok: false, error: 'Cấu trúc danh mục điểm không hợp lệ.' };
    }
    const cleanCats = { P: [], R: [], D: [] };
    for (let gi = 0; gi < ALLOWED_LOG_GROUPS.length; gi++) {
      const g = ALLOWED_LOG_GROUPS[gi];
      const arr = Array.isArray(raw.categories[g]) ? raw.categories[g] : [];
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it || typeof it !== 'object') return { ok: false, error: 'Hạng mục điểm không hợp lệ.' };
        const code = String(it.code || '').trim();
        if (!SAFE_CODE_REGEX.test(code)) {
          return { ok: false, error: 'Mã hạng mục điểm không hợp lệ: ' + code };
        }
        const pts = Number(it.points);
        if (!isFinite(pts) || pts <= 0 || pts > 100) {
          return { ok: false, error: 'Điểm của hạng mục "' + code + '" không hợp lệ.' };
        }
        const cap = Number(it.annualCap || 0);
        if (!isFinite(cap) || cap < 0 || cap > 500) {
          return { ok: false, error: 'Trần điểm/năm của hạng mục "' + code + '" không hợp lệ.' };
        }
        cleanCats[g].push({
          code: code,
          label: String(it.label || code).trim().slice(0, 200),
          points: Math.round(pts * 100) / 100,
          unit: String(it.unit || 'lần').trim().slice(0, 40),
          annualCap: g === 'P' ? Math.round(cap * 100) / 100 : 0,
          enabled: it.enabled !== false,
          isMonthly: it.isMonthly === true,
          hint: String(it.hint || '').trim().slice(0, 300)
        });
      }
    }
    next.categories = cleanCats;
  }

  if (raw.rules !== undefined) {
    if (!Array.isArray(raw.rules)) {
      return { ok: false, error: 'Danh sách điều khoản quy chế không hợp lệ.' };
    }
    const cleanRules = [];
    for (let i = 0; i < raw.rules.length; i++) {
      const r = raw.rules[i];
      if (!r || typeof r !== 'object') return { ok: false, error: 'Điều khoản quy chế không hợp lệ.' };
      let rid = String(r.id || '').trim();
      if (!rid) rid = 'rule_' + (i + 1);
      if (!SAFE_ID_REGEX.test(rid)) {
        return { ok: false, error: 'ID điều khoản quy chế không hợp lệ.' };
      }
      cleanRules.push({
        id: rid,
        title: String(r.title || '').trim().slice(0, 200),
        content: String(r.content || '').trim().slice(0, 3000)
      });
    }
    next.rules = cleanRules;
  }

  if (raw.uiLabels !== undefined) {
    if (!raw.uiLabels || typeof raw.uiLabels !== 'object' || Array.isArray(raw.uiLabels)) {
      return { ok: false, error: 'Danh sách nhãn giao diện không hợp lệ.' };
    }
    const cleanLabels = {};
    Object.keys(raw.uiLabels).forEach(function(k) {
      if (SAFE_ID_REGEX.test(k)) {
        cleanLabels[k] = String(raw.uiLabels[k] || '').trim().slice(0, 200);
      }
    });
    next.uiLabels = cleanLabels;
  }

  return { ok: true, settings: next };
}


// ==================== N5/N6: STRONG PASSWORD & CATEGORY VALIDATION ====================
const COMMON_WEAK_PASSWORDS = [
  '1234', '12345', '123456', '1234567', '12345678', '123456789', '1234567890',
  'password', 'password1', 'admin', 'admin123', 'qwerty', 'qwerty123', 'abc123',
  'cydmedia', 'cyd12345', '00000000', '11111111'
];

function validateStrongPassword_(plainPwd, username, mssv) {
  const pwd = String(plainPwd || '').trim();
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: 'Mật khẩu phải có ít nhất ' + MIN_PASSWORD_LENGTH + ' ký tự.' };
  }
  const lower = pwd.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.indexOf(lower) !== -1) {
    return { ok: false, error: 'Mật khẩu quá phổ biến, vui lòng chọn mật khẩu mạnh hơn.' };
  }
  const uLower = String(username || '').trim().toLowerCase();
  if (uLower && lower === uLower) {
    return { ok: false, error: 'Mật khẩu không được trùng với tên đăng nhập.' };
  }
  const mClean = String(mssv || '').trim().toLowerCase();
  if (mClean && (lower === mClean || (mClean.length >= 4 && lower === mClean.slice(-4)))) {
    return { ok: false, error: 'Mật khẩu không được trùng với MSSV hoặc 4 số cuối MSSV.' };
  }
  return { ok: true };
}

function findEnabledCategoryItem_(settings, group, code) {
  const cats = (settings && settings.categories && settings.categories[group]) || [];
  for (let i = 0; i < cats.length; i++) {
    const it = cats[i];
    if (it && String(it.code) === String(code) && it.enabled !== false) {
      return it;
    }
  }
  return null;
}

function checkDuplicateAttendanceRecords_(records) {
  const seen = {};
  for (let i = 0; i < records.length; i++) {
    const mid = String(records[i].memberId || '');
    if (!mid) continue;
    if (seen[mid]) {
      return { ok: false, error: 'Danh sách điểm danh bị trùng thành viên: ' + mid };
    }
    seen[mid] = true;
  }
  return { ok: true };
}


// ==================== B08 / B09: FORMULA INJECTION & ROLE FILTERING ====================
function sanitizeSpreadsheetCell_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val);
  if (/^[\s]*[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function filterSettingsForUser_(settingsObj, userAcc) {
  const copy = JSON.parse(JSON.stringify(settingsObj || {}));
  if (!hasPermission_(userAcc, 'manageSettings')) {
    delete copy.alertEmails;
    delete copy.driveFolderUrl;
  }
  return copy;
}

function getConfiguredDriveFolderUrl_(settings) {
  if (settings && settings.driveFolderUrl && String(settings.driveFolderUrl).trim()) {
    return String(settings.driveFolderUrl).trim();
  }
  try {
    const propUrl = PropertiesService.getScriptProperties().getProperty('DEFAULT_DRIVE_FOLDER_URL');
    if (propUrl && String(propUrl).trim()) return String(propUrl).trim();
  } catch (e) {}
  return '';
}

function validateBulkDataset_(membersArr, logsArr, sessionsArr, settingsObj, existingSettings) {
  const cleanMembers = [];
  if (Array.isArray(membersArr)) {
    for (let i = 0; i < membersArr.length; i++) {
      const r = validateAndNormalizeMember_(membersArr[i], false);
      if (!r.ok) return { ok: false, error: 'Thành viên #' + (i + 1) + ': ' + r.error };
      cleanMembers.push(r.member);
    }
  }
  const cleanLogs = [];
  if (Array.isArray(logsArr)) {
    for (let i = 0; i < logsArr.length; i++) {
      const r = validateAndNormalizeLog_(logsArr[i], '', false);
      if (!r.ok) return { ok: false, error: 'Nhật ký #' + (i + 1) + ': ' + r.error };
      cleanLogs.push(r.log);
    }
  }
  const cleanSessions = [];
  if (Array.isArray(sessionsArr)) {
    for (let i = 0; i < sessionsArr.length; i++) {
      const r = validateAndNormalizeAttendanceSession_(sessionsArr[i], '');
      if (!r.ok) return { ok: false, error: 'Điểm danh #' + (i + 1) + ': ' + r.error };
      cleanSessions.push(r.session);
    }
  }
  let cleanSettings = existingSettings || {};
  if (settingsObj && typeof settingsObj === 'object') {
    const rs = validateAndNormalizeSettings_(settingsObj, existingSettings || {});
    if (!rs.ok) return { ok: false, error: 'Cài đặt: ' + rs.error };
    cleanSettings = rs.settings;
  }
  return { ok: true, members: cleanMembers, logs: cleanLogs, attendanceSessions: cleanSessions, settings: cleanSettings };
}

function validateBulkFundDataset_(txsArr, cfgObj, existingCfg) {
  let cleanTxs = null;
  if (Array.isArray(txsArr)) {
    cleanTxs = [];
    for (let i = 0; i < txsArr.length; i++) {
      const r = validateAndNormalizeFundTx_(txsArr[i], '', false);
      if (!r.ok) return { ok: false, error: 'Phiếu quỹ #' + (i + 1) + ': ' + r.error };
      cleanTxs.push(r.tx);
    }
  }
  let cleanCfg = null;
  if (cfgObj && typeof cfgObj === 'object' && !Array.isArray(cfgObj)) {
    const rc = validateAndNormalizeFundConfig_(cfgObj, existingCfg || getDefaultFundConfig_());
    if (!rc.ok) return { ok: false, error: 'Cài đặt quỹ: ' + rc.error };
    cleanCfg = rc.config;
  }
  return { ok: true, fundTransactions: cleanTxs, fundConfig: cleanCfg };
}


function doGet(e) {
  return jsonResponse_(
    { ok: false, error: 'Trang nội bộ, vui lòng đăng nhập để truy cập dữ liệu.' },
    e && e.parameter && e.parameter.callback
  );
}

function doPost(e) {
  return handleRequest_(e);
}

function getDefaultMemberPassword_(mssv) {
  const clean = String(mssv || '').trim();
  return clean.length >= 4 ? clean.slice(-4) : (clean || '');
}

// B03: Xóa hoàn toàn mật khẩu Admin mặc định '1234' khỏi mã nguồn
function getFallbackSuperAdmins_() {
  return [];
}

function shortHash_(value) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(value || ''), Utilities.Charset.UTF_8);
  return digest.map(function(b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('').slice(0, 16);
}

function isMustChangePasswordRequired_(acc) {
  if (!acc) return false;
  if (acc.mustChangePassword === true) return true;
  if (acc.isSuperAdmin) {
    return verifyPassword_('1234', acc.password);
  }
  const defPwd = getDefaultMemberPassword_(acc.username);
  return Boolean(defPwd && verifyPassword_(defPwd, acc.password));
}

// D01: Hàm khởi tạo tài khoản Super Admin đầu tiên khi triển khai Sheet trống (chạy thủ công 1 lần trong Apps Script)
function setupInitialAdmin() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const existingAccs = readPartition_(ss, 'accounts');
  if (Array.isArray(existingAccs) && existingAccs.some(function(a) { return a && a.isSuperAdmin; })) {
    Logger.log('Hệ thống đã có tài khoản Super Admin, bỏ qua khởi tạo để tránh ghi đè dữ liệu hiện có.');
    return;
  }

  const username = String(props.getProperty('INIT_ADMIN_USERNAME') || 'Admin01').trim();
  const envPwd = String(props.getProperty('INIT_ADMIN_PASSWORD') || '').trim();
  const displayName = String(props.getProperty('INIT_ADMIN_DISPLAY_NAME') || ('Quản trị viên (' + username + ')')).trim();

  let initPwd = envPwd;
  let generated = false;
  if (initPwd.length < MIN_PASSWORD_LENGTH) {
    initPwd = 'CYD' + Utilities.getUuid().replace(/-/g, '').slice(0, 9);
    generated = true;
  }
  if (envPwd) {
    try { props.deleteProperty('INIT_ADMIN_PASSWORD'); } catch (e) {}
  }

  const nowStr = new Date().toISOString();
  const superAcc = {
    id: 'acc_super_admin_01',
    username: username,
    password: hashPassword_(initPwd),
    displayName: displayName,
    roleLabel: 'Super Admin • Quyền cao nhất',
    isSuperAdmin: true,
    active: true,
    mustChangePassword: true,
    tokenVersion: 1,
    permissions: {
      addP: true, addR: true, addD: true,
      manageMembers: true, attendance: true, deleteLogs: true,
      manageSettings: true, manageAccounts: true, manageFund: true, manageEvents: true
    }
  };

  if (!Array.isArray(readPartition_(ss, 'members'))) writePartition_(ss, 'members', [], 'setupInitialAdmin', nowStr);
  if (!Array.isArray(readPartition_(ss, 'logs'))) writePartition_(ss, 'logs', [], 'setupInitialAdmin', nowStr);
  if (!Array.isArray(readPartition_(ss, 'attendanceSessions'))) writePartition_(ss, 'attendanceSessions', [], 'setupInitialAdmin', nowStr);
  if (!readPartition_(ss, 'settings')) writePartition_(ss, 'settings', {}, 'setupInitialAdmin', nowStr);
  if (!Array.isArray(readPartition_(ss, 'fundTransactions'))) writePartition_(ss, 'fundTransactions', [], 'setupInitialAdmin', nowStr);
  if (!readPartition_(ss, 'fundConfig')) writePartition_(ss, 'fundConfig', getDefaultFundConfig_(), 'setupInitialAdmin', nowStr);
  if (!Array.isArray(readPartition_(ss, 'events'))) writePartition_(ss, 'events', [], 'setupInitialAdmin', nowStr);
  writePartition_(ss, 'accounts', [superAcc], 'setupInitialAdmin', nowStr);
  appendAuditLog_(ss, 'Hệ thống', 'SETUP_INITIAL_ADMIN', 'Khởi tạo tài khoản Super Admin đầu tiên: ' + username);

  Logger.log(
    'Khởi tạo thành công! Tài khoản: ' + username +
    (generated
      ? (' | Mật khẩu tạm: ' + initPwd + ' (hãy đổi ngay ở lần đăng nhập đầu tiên)')
      : ' (đã dùng INIT_ADMIN_PASSWORD và xóa khỏi ScriptProperties; bắt buộc đổi ở lần đăng nhập đầu)')
  );
}

// B13: Băm mật khẩu lặp nhiều vòng có salt ("sha256iter$<rounds>$<salt>$<hex>"), tương thích ngược "sha256$<salt>$<hex>"
const PASSWORD_HASH_ROUNDS = 2000;

function bytesToHex_(bytes) {
  return bytes.map(function(b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hashPasswordLegacy_(plainPwd, salt) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + String(plainPwd || ''), Utilities.Charset.UTF_8);
  return 'sha256$' + salt + '$' + bytesToHex_(digest);
}

function hashPassword_(plainPwd, optSalt, optRounds) {
  const pwd = String(plainPwd || '');
  const salt = optSalt || Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  const rounds = Math.max(1, Number(optRounds) || PASSWORD_HASH_ROUNDS);
  let cur = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pwd, Utilities.Charset.UTF_8);
  for (let i = 1; i < rounds; i++) {
    cur = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, cur);
  }
  return 'sha256iter$' + rounds + '$' + salt + '$' + bytesToHex_(cur);
}

function verifyPassword_(plainPwd, storedPwd) {
  const input = String(plainPwd || '');
  const stored = String(storedPwd || '');
  if (!stored) return false;
  if (stored.indexOf('sha256iter$') === 0) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const rounds = Number(parts[1]) || 1;
    const computed = hashPassword_(input, parts[2], rounds);
    return computed === stored;
  }
  if (stored.indexOf('sha256$') === 0) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const computed = hashPasswordLegacy_(input, parts[1]);
    return computed === stored;
  }
  // Tương thích mật khẩu dạng cũ (plaintext)
  return input === stored;
}

function normalizeAccountPasswordHash_(acc) {
  if (!acc || !acc.password) return acc;
  const p = String(acc.password);
  if (p.indexOf('sha256iter$') !== 0 && p.indexOf('sha256$') !== 0) {
    acc.password = hashPassword_(p);
  }
  return acc;
}

// Luôn bảo toàn Super Admin và trạng thái khóa/mở khóa thủ công (active)
function syncMemberAccountsServer_(members, incomingAccounts, existingServerAccounts, allowAdminEditAccounts, actor) {
  const baseList = Array.isArray(existingServerAccounts) && existingServerAccounts.length > 0
    ? JSON.parse(JSON.stringify(existingServerAccounts))
    : (Array.isArray(incomingAccounts) ? JSON.parse(JSON.stringify(incomingAccounts)) : []);

  baseList.forEach(function(a) {
    if (!a) return;
    normalizeAccountPasswordHash_(a);
    a.isSuperAdmin = (a.isSuperAdmin === true);
    a.permissions = normalizePermissions_(a.permissions, false).permissions;
  });

  if (allowAdminEditAccounts && Array.isArray(incomingAccounts) && incomingAccounts.length > 0) {
    const byId = {};
    const byUser = {};
    incomingAccounts.forEach(function(inc) {
      if (!inc) return;
      const copy = JSON.parse(JSON.stringify(inc));
      copy.permissions = normalizePermissions_(copy.permissions, false).permissions;
      copy.isSuperAdmin = (copy.isSuperAdmin === true);
      if (copy.avatarUrl !== undefined && !isSafeImageUrl_(copy.avatarUrl)) {
        copy.avatarUrl = '';
      }
      normalizeAccountPasswordHash_(copy);
      if (copy.id) byId[copy.id] = copy;
      if (copy.username) byUser[String(copy.username).trim().toLowerCase()] = copy;
    });

    const merged = [];
    baseList.forEach(function(existing) {
      const match = byId[existing.id] || byUser[String(existing.username || '').trim().toLowerCase()];
      if (match) {
        const actorIsSuper = Boolean(actor && actor.isSuperAdmin === true);
        // N2/N3: Không bao giờ nhận isSuperAdmin từ client; không cho người quyền thấp sửa tài khoản quyền cao hơn
        match.isSuperAdmin = (existing.isSuperAdmin === true);
        if (existing.isSuperAdmin === true) {
          if (!actorIsSuper) {
            merged.push(existing);
            return;
          }
          match.isSuperAdmin = true;
          match.active = true;
          match.permissions = { addP: true, addR: true, addD: true, manageMembers: true, attendance: true, deleteLogs: true, manageSettings: true, manageAccounts: true, manageFund: true, manageEvents: true };
        } else {
          if (actor && !actorIsSuper && accountHasHigherPermThanActor_(existing, actor)) {
            merged.push(existing);
            return;
          }
          match.permissions = normalizePermissions_(match.permissions, false).permissions;
        }
        const isResetDef = Boolean(match.resetPasswordToDefault === true);
        delete match.resetPasswordToDefault;
        if (isResetDef && !existing.isSuperAdmin) {
          match.password = hashPassword_(getDefaultMemberPassword_(existing.username));
          match.mustChangePassword = true;
        } else if (!match.password || match.password === existing.password) {
          match.password = existing.password;
        } else {
          const defPwd = getDefaultMemberPassword_(existing.username);
          if (!existing.isSuperAdmin && defPwd && verifyPassword_(defPwd, match.password)) {
            match.mustChangePassword = true;
          }
        }
        match.tokenVersion = Number(existing.tokenVersion) || 0;
        if (match.allowPublicHistory === undefined) {
          match.allowPublicHistory = (existing.allowPublicHistory !== false);
        } else {
          match.allowPublicHistory = (match.allowPublicHistory === true);
        }
        merged.push(Object.assign({}, existing, match));
      } else if (existing.isSuperAdmin) {
        merged.push(existing);
      }
    });

    incomingAccounts.forEach(function(inc) {
      if (!inc || !inc.username) return;
      const exists = merged.some(function(m) {
        return m.id === inc.id || String(m.username || '').trim().toLowerCase() === String(inc.username || '').trim().toLowerCase();
      });
      if (!exists) {
        const copy = JSON.parse(JSON.stringify(inc));
        copy.isSuperAdmin = false;
        copy.permissions = normalizePermissions_(copy.permissions, false).permissions;
        if (copy.avatarUrl !== undefined && !isSafeImageUrl_(copy.avatarUrl)) copy.avatarUrl = '';
        normalizeAccountPasswordHash_(copy);
        if (!copy.id || !isSafeId_(copy.id)) copy.id = 'acc_' + Utilities.getUuid().slice(0, 8);
        copy.allowPublicHistory = (copy.allowPublicHistory !== false);
        merged.push(copy);
      }
    });

    baseList.length = 0;
    merged.forEach(function(m) { baseList.push(m); });
  }

  // B03: Không tự chèn tài khoản Super Admin mặc định '1234'; chỉ chuẩn hóa hash các tài khoản hiện có
  baseList.forEach(function(a) {
    if (a) normalizeAccountPasswordHash_(a);
  });

  // Đồng bộ tài khoản thành viên theo danh sách members nhưng tôn trọng trạng thái khóa thủ công
  (members || []).forEach(function(m) {
    const mssv = String(m.mssv || '').trim().toUpperCase();
    if (!mssv) return;
    const statusLocked = (m.memberType === 'Rời CLB' || m.memberType === 'Đình chỉ');
    let acc = null;
    for (let i = 0; i < baseList.length; i++) {
      if (baseList[i].memberId === m.id || (!baseList[i].isSuperAdmin && String(baseList[i].username || '').trim().toUpperCase() === mssv)) {
        acc = baseList[i];
        break;
      }
    }
    if (!acc) {
      baseList.push({
        id: 'acc_mem_' + m.id,
        memberId: m.id,
        username: mssv,
        password: hashPassword_(getDefaultMemberPassword_(mssv)),
        displayName: m.name || mssv,
        roleLabel: m.role || 'Thành viên CLB',
        isSuperAdmin: false,
        active: !statusLocked,
        manualLocked: false,
        mustChangePassword: true,
        permissions: { addP: false, addR: false, addD: false, manageMembers: false, attendance: false, deleteLogs: false, manageSettings: false, manageAccounts: false, manageFund: false, manageEvents: false }
      });
    } else if (!acc.isSuperAdmin) {
      acc.memberId = m.id;
      acc.username = mssv;
      acc.displayName = m.name || acc.displayName;
      acc.roleLabel = m.role || acc.roleLabel || 'Thành viên CLB';
      if (statusLocked) {
        if (acc.active !== false) {
          acc.tokenVersion = revokeSessionsForAccount_(acc.id, acc.username);
        }
        acc.active = false;
      } else if (acc.manualLocked !== true) {
        acc.active = true;
      }
      if (!acc.password) {
        acc.password = hashPassword_(getDefaultMemberPassword_(mssv));
      } else {
        normalizeAccountPasswordHash_(acc);
      }
    }
  });

  return baseList;
}


function buildMemberPrivacyMap_(accounts) {
  const map = {};
  (accounts || []).forEach(function(a) {
    if (!a || !a.memberId) return;
    map[String(a.memberId)] = (a.allowPublicHistory !== false);
  });
  return map;
}

function buildPublicFundLogs_(txs) {
  return getActiveFundTxs_(txs).map(function(t) {
    return {
      id: t.id,
      createdAt: Number(t.createdAt) || 0,
      date: String(t.date || ''),
      month: String(t.month || ''),
      type: String(t.type || 'in'),
      category: String(t.category || ''),
      amount: Math.round(Number(t.amount) || 0),
      note: String(t.note || '')
    };
  });
}

function buildPersonalFundSummary_(ss, acc, members) {
  if (!acc) return null;
  const uname = String(acc.username || '').trim().toUpperCase();
  const linked = (members || []).find(function(m) {
    return (acc.memberId && m.id === acc.memberId) || (!acc.isSuperAdmin && String(m.mssv || '').trim().toUpperCase() === uname);
  });
  if (!linked) return null;
  const cfg = getFundConfigOrDefault_(ss);
  const txs = getActiveFundTxs_(readPartition_(ss, 'fundTransactions') || []);
  const startYm = cfg.startMonth || getCurrentMonthStr_();
  const curYm = getCurrentMonthStr_();
  const months = [];
  if (/^\d{4}-\d{2}$/.test(startYm) && /^\d{4}-\d{2}$/.test(curYm) && startYm <= curYm) {
    let [y, m] = startYm.split('-').map(Number);
    const [ey, em] = curYm.split('-').map(Number);
    let guard = 0;
    while ((y < ey || (y === ey && m <= em)) && guard < 36) {
      months.push(`${y}-${String(m).padStart(2, '0')}`);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
      guard += 1;
    }
  } else {
    months.push(curYm);
  }
  const history = months.slice().reverse().map(function(ym) {
    const paidTx = txs.find(function(t) { return t.type === 'in' && t.category === 'Quỹ tháng' && t.memberId === linked.id && t.month === ym; });
    const exList = (cfg.exemptByMonth && Array.isArray(cfg.exemptByMonth[ym])) ? cfg.exemptByMonth[ym] : [];
    const isExempt = !paidTx && (exList.indexOf(linked.id) !== -1 || linked.memberType === 'Tạm dừng');
    return {
      month: ym,
      status: paidTx ? 'PAID' : (isExempt ? 'EXEMPT' : 'UNPAID'),
      amount: paidTx ? Number(paidTx.amount) : Number(cfg.monthlyAmount || 20000),
      date: paidTx ? paidTx.date : '',
      hasReceipt: Boolean(paidTx && (paidTx.receiptFileId || paidTx.receiptUrl))
    };
  });
  const currentEntry = history.find(function(h) { return h.month === curYm; }) || { month: curYm, status: 'UNPAID', amount: Number(cfg.monthlyAmount || 20000) };
  const unpaidMonths = history.filter(function(h) { return h.status === 'UNPAID'; });
  return {
    memberId: linked.id,
    memberType: linked.memberType || 'Chính thức',
    monthlyAmount: Number(cfg.monthlyAmount || 20000),
    dueDay: Number(cfg.dueDay || 10),
    bankName: cfg.bankName || '',
    accountNumber: cfg.accountNumber || '',
    accountHolder: cfg.accountHolder || '',
    transferTemplate: cfg.transferTemplate || 'CYD QUY T{THANG} {MSSV}',
    currentMonth: curYm,
    currentMonthStatus: currentEntry.status,
    unpaidCount: unpaidMonths.length,
    unpaidTotal: unpaidMonths.length * Number(cfg.monthlyAmount || 20000),
    history: history
  };
}

function stripSensitiveAccountFields_(acc) {
  const copy = JSON.parse(JSON.stringify(acc || {}));
  delete copy.password;
  copy.allowPublicHistory = (copy.allowPublicHistory !== false);
  return copy;
}

function getTokenVersionKey_(accountId) {
  return 'TOKVER_' + shortHash_(accountId);
}

function getAccountTokenVersion_(acc) {
  if (!acc || !acc.id) return 0;
  try {
    const pv = PropertiesService.getScriptProperties().getProperty(getTokenVersionKey_(acc.id));
    if (pv !== null && pv !== '') return Number(pv) || 0;
  } catch (e) {}
  return Number(acc.tokenVersion) || 0;
}

function revokeSingleToken_(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return;
  try { CacheService.getScriptCache().remove(CACHE_TOKEN_PREFIX + cleanToken); } catch (e) {}
  try { PropertiesService.getScriptProperties().deleteProperty('TOK_' + cleanToken); } catch (e) {}
}

function revokeSessionsForAccount_(accountId, username) {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const verKey = getTokenVersionKey_(accountId);
  let nextVer = 1;
  try {
    const curVer = Number(props.getProperty(verKey)) || 0;
    nextVer = curVer + 1;
    props.setProperty(verKey, String(nextVer));
  } catch (e) {}

  try {
    const all = props.getProperties();
    const uLower = String(username || '').trim().toLowerCase();
    Object.keys(all).forEach(function(k) {
      if (k.indexOf('TOK_') !== 0) return;
      try {
        const s = JSON.parse(all[k]);
        if (s && (s.accountId === accountId || (uLower && String(s.username || '').trim().toLowerCase() === uLower))) {
          const tok = k.slice(4);
          cache.remove(CACHE_TOKEN_PREFIX + tok);
          props.deleteProperty(k);
        }
      } catch (e) {
        props.deleteProperty(k);
      }
    });
  } catch (e) {}
  return nextVer;
}

function cleanupExpiredTokens_(force) {
  try {
    const props = PropertiesService.getScriptProperties();
    const now = Date.now();
    const lastClean = Number(props.getProperty('META_TOK_CLEANUP_AT')) || 0;
    const all = props.getProperties();
    const keys = Object.keys(all);
    const tokKeys = keys.filter(function(k) { return k.indexOf('TOK_') === 0; });
    if (!force && (now - lastClean < TOK_CLEANUP_INTERVAL_MS) && tokKeys.length < TOK_CLEANUP_KEY_THRESHOLD) {
      return;
    }

    const cache = CacheService.getScriptCache();
    tokKeys.forEach(function(k) {
      try {
        const obj = JSON.parse(all[k]);
        if (!obj || Number(obj.expiresAt) < now) {
          cache.remove(CACHE_TOKEN_PREFIX + k.slice(4));
          props.deleteProperty(k);
        }
      } catch (e) {
        props.deleteProperty(k);
      }
    });
    keys.forEach(function(k) {
      if (k.indexOf('LF_') !== 0 && k.indexOf('SF_') !== 0 && k.indexOf('LA_') !== 0) return;
      try {
        const obj = JSON.parse(all[k]);
        const refTs = Number((obj && (obj.lastFailAt || obj.sentAt || obj.lockedUntil)) || 0);
        if (!obj || (now - refTs > 24 * 60 * 60 * 1000)) {
          props.deleteProperty(k);
        }
      } catch (e) {
        props.deleteProperty(k);
      }
    });
    props.setProperty('META_TOK_CLEANUP_AT', String(now));
  } catch (e) {}
}

// B10: Hàm chạy định kỳ bằng Time-driven Trigger trong Apps Script để dọn token hết hạn
function cleanupExpiredTokensTrigger() {
  cleanupExpiredTokens_(true);
}

// Quản lý Session Token có thời hạn, tokenVersion & cờ mustChangePassword
function issueSessionToken_(account, trustOfficeDevice, optMustChange) {
  cleanupExpiredTokens_(false);
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const ttl = DEFAULT_TOKEN_TTL_SECONDS;
  const expiresAt = Date.now() + ttl * 1000;
  const sessionObj = {
    token: token,
    accountId: account.id,
    username: account.username,
    ttlSeconds: ttl,
    expiresAt: expiresAt,
    mustChangePassword: Boolean(optMustChange),
    tokenVersion: getAccountTokenVersion_(account)
  };
  try {
    CacheService.getScriptCache().put(CACHE_TOKEN_PREFIX + token, JSON.stringify(sessionObj), Math.min(ttl, 21600));
  } catch (e) {}
  try {
    PropertiesService.getScriptProperties().setProperty('TOK_' + token, JSON.stringify(sessionObj));
  } catch (e) {}
  return { token: token, expiresAt: expiresAt, ttlSeconds: ttl, mustChangePassword: Boolean(optMustChange) };
}

function verifyAndRenewSession_(ss, token, optOptions) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return null;
  const opts = optOptions || {};

  let sessionObj = null;
  const cache = CacheService.getScriptCache();
  try {
    const rawC = cache.get(CACHE_TOKEN_PREFIX + cleanToken);
    if (rawC) sessionObj = JSON.parse(rawC);
  } catch (e) {}

  if (!sessionObj) {
    try {
      const rawP = PropertiesService.getScriptProperties().getProperty('TOK_' + cleanToken);
      if (rawP) sessionObj = JSON.parse(rawP);
    } catch (e) {}
  }

  if (!sessionObj || !sessionObj.accountId) return null;
  if (Number(sessionObj.expiresAt) < Date.now()) {
    revokeSingleToken_(cleanToken);
    return null;
  }

  const accounts = readPartition_(ss, 'accounts');
  if (!Array.isArray(accounts)) return null;
  const acc = accounts.find(function(a) {
    return a.id === sessionObj.accountId || String(a.username || '').toLowerCase() === String(sessionObj.username || '').toLowerCase();
  });
  if (!acc || acc.active === false) {
    revokeSingleToken_(cleanToken);
    return null;
  }

  // B10: Kiểm tra tokenVersion để thu hồi tức thì khi đổi MK / đặt lại MK / khóa TK
  if (Number(sessionObj.tokenVersion || 0) !== getAccountTokenVersion_(acc)) {
    revokeSingleToken_(cleanToken);
    return null;
  }

  // B03: Chặn mọi thao tác khi tài khoản chưa đổi mật khẩu mặc định (trừ CHANGE_PASSWORD / LOGOUT)
  const needChange = Boolean(sessionObj.mustChangePassword || isMustChangePasswordRequired_(acc));
  if (needChange && !opts.allowMustChangePassword) {
    return { blockedMustChangePassword: true, account: acc, session: sessionObj };
  }

  // Tự gia hạn TTL khi có hoạt động
  const ttl = Number(sessionObj.ttlSeconds) || DEFAULT_TOKEN_TTL_SECONDS;
  sessionObj.expiresAt = Date.now() + ttl * 1000;
  try {
    cache.put(CACHE_TOKEN_PREFIX + cleanToken, JSON.stringify(sessionObj), Math.min(ttl, 21600));
    PropertiesService.getScriptProperties().setProperty('TOK_' + cleanToken, JSON.stringify(sessionObj));
  } catch (e) {}

  return { account: acc, session: sessionObj, mustChangePassword: needChange };
}

// B11: Progressive cooldown thay cho khóa cứng 10 phút sau 6 lần đăng nhập sai
function checkLoginLockout_(usernameLower) {
  const key = 'LF_' + shortHash_(usernameLower);
  try {
    const raw = CacheService.getScriptCache().get(CACHE_FAIL_PREFIX + key)
      || PropertiesService.getScriptProperties().getProperty(key);
    if (!raw) return { locked: false, remainingSec: 0 };
    const info = JSON.parse(raw);
    if (info && info.nextAllowedAt && Number(info.nextAllowedAt) > Date.now()) {
      return { locked: true, remainingSec: Math.ceil((Number(info.nextAllowedAt) - Date.now()) / 1000) };
    }
  } catch (e) {}
  return { locked: false, remainingSec: 0 };
}

function recordFailedLogin_(ss, usernameLower) {
  const key = 'LF_' + shortHash_(usernameLower);
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const now = Date.now();
  let count = 0;
  try {
    const raw = cache.get(CACHE_FAIL_PREFIX + key) || props.getProperty(key);
    if (raw) {
      const info = JSON.parse(raw);
      if (info && now - (Number(info.lastFailAt) || 0) <= LOGIN_FAIL_RESET_MS) {
        count = Number(info.count) || 0;
      }
    }
  } catch (e) {}

  count += 1;
  let delaySec = 0;
  if (count > LOGIN_FREE_ATTEMPTS) {
    const idx = Math.min(count - LOGIN_FREE_ATTEMPTS - 1, LOGIN_BACKOFF_SCHEDULE_SEC.length - 1);
    delaySec = LOGIN_BACKOFF_SCHEDULE_SEC[idx];
  }
  const nextAllowedAt = delaySec > 0 ? (now + delaySec * 1000) : 0;
  const payload = JSON.stringify({ count: count, lastFailAt: now, nextAllowedAt: nextAllowedAt });
  try { props.setProperty(key, payload); } catch (e) {}
  try { cache.put(CACHE_FAIL_PREFIX + key, payload, Math.max(delaySec, 1800)); } catch (e) {}

  // Gửi cảnh báo BCN (giới hạn 15 phút/lần/tài khoản để chống spam)
  if (LOGIN_ALERT_THRESHOLDS.indexOf(count) !== -1) {
    const alertKey = 'LA_' + shortHash_(usernameLower);
    let canAlert = true;
    try {
      const rawA = props.getProperty(alertKey);
      if (rawA) {
        const aInfo = JSON.parse(rawA);
        if (aInfo && now - (Number(aInfo.sentAt) || 0) < LOGIN_ALERT_COOLDOWN_MS) canAlert = false;
      }
    } catch (e) {}
    if (canAlert) {
      try { props.setProperty(alertKey, JSON.stringify({ sentAt: now })); } catch (e) {}
      appendAuditLog_(ss, usernameLower, 'LOGIN_BRUTE_FORCE_ALERT', 'Đăng nhập sai liên tiếp ' + count + ' lần (đang áp độ trễ ' + delaySec + 's)');
      notifyBcnAlert_(
        ss,
        'Cảnh báo đăng nhập sai nhiều lần (' + usernameLower + ')',
        'Phát hiện tài khoản "' + usernameLower + '" bị nhập sai mật khẩu ' + count + ' lần liên tiếp.\nHệ thống đang áp độ trễ chống đoán mật khẩu (' + delaySec + ' giây/lần).'
      );
    }
  }
  return { count: count, throttled: delaySec > 0, delaySec: delaySec };
}

function clearFailedLogin_(usernameLower) {
  const key = 'LF_' + shortHash_(usernameLower);
  try { CacheService.getScriptCache().remove(CACHE_FAIL_PREFIX + key); } catch (e) {}
  try { PropertiesService.getScriptProperties().deleteProperty(key); } catch (e) {}
}

// B04: Giới hạn nhập sai mật khẩu xác thực (CHANGE_PASSWORD, PURGE_MEMBER, ARCHIVE_AND_NEW_YEAR)
function checkSensitiveVerifyLockout_(accountId) {
  const key = 'SF_' + shortHash_(accountId);
  try {
    const raw = CacheService.getScriptCache().get(CACHE_SFAIL_PREFIX + key)
      || PropertiesService.getScriptProperties().getProperty(key);
    if (!raw) return { locked: false, remainingSec: 0 };
    const info = JSON.parse(raw);
    if (info && info.lockedUntil && Number(info.lockedUntil) > Date.now()) {
      return { locked: true, remainingSec: Math.ceil((Number(info.lockedUntil) - Date.now()) / 1000) };
    }
  } catch (e) {}
  return { locked: false, remainingSec: 0 };
}

function recordSensitiveVerifyFailure_(ss, account, actionName) {
  const key = 'SF_' + shortHash_(account.id);
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const now = Date.now();
  let count = 0;
  try {
    const raw = cache.get(CACHE_SFAIL_PREFIX + key) || props.getProperty(key);
    if (raw) {
      const info = JSON.parse(raw);
      if (info && now - (Number(info.lastFailAt) || 0) <= SENSITIVE_LOCKOUT_SECONDS * 1000) {
        count = Number(info.count) || 0;
      }
    }
  } catch (e) {}
  count += 1;
  const locked = count >= MAX_SENSITIVE_FAIL_ATTEMPTS;
  const lockedUntil = locked ? (now + SENSITIVE_LOCKOUT_SECONDS * 1000) : 0;
  const payload = JSON.stringify({ count: count, lastFailAt: now, lockedUntil: lockedUntil });
  try { props.setProperty(key, payload); } catch (e) {}
  try { cache.put(CACHE_SFAIL_PREFIX + key, payload, SENSITIVE_LOCKOUT_SECONDS); } catch (e) {}

  if (locked) {
    revokeSessionsForAccount_(account.id, account.username);
    appendAuditLog_(ss, account.displayName + ' (' + account.username + ')', 'SENSITIVE_PWD_LOCKOUT', 'Sai MK xác thực ' + count + ' lần ở ' + actionName + ' -> khóa 10 phút & thu hồi phiên');
    notifyBcnAlert_(
      ss,
      'Khóa xác thực nhạy cảm (' + account.username + ')',
      'Tài khoản ' + account.displayName + ' (' + account.username + ') nhập sai mật khẩu xác thực ' + count + ' lần tại thao tác ' + actionName + '. Đã thu hồi phiên và khóa 10 phút.'
    );
  }
  return { count: count, locked: locked, remainingAttempts: Math.max(0, MAX_SENSITIVE_FAIL_ATTEMPTS - count), lockoutSeconds: SENSITIVE_LOCKOUT_SECONDS };
}

function clearSensitiveVerifyFailures_(accountId) {
  const key = 'SF_' + shortHash_(accountId);
  try { CacheService.getScriptCache().remove(CACHE_SFAIL_PREFIX + key); } catch (e) {}
  try { PropertiesService.getScriptProperties().deleteProperty(key); } catch (e) {}
}

const CHUNK_PREFIX = 'CHUNK:';

function stripChunkPrefix_(val) {
  const s = String(val === null || val === undefined ? '' : val);
  return s.indexOf(CHUNK_PREFIX) === 0 ? s.slice(CHUNK_PREFIX.length) : s;
}

function readSlotJson_(sh, colIndex, chunkCount) {
  if (!chunkCount || chunkCount <= 0) return null;
  const rows = sh.getRange(3, colIndex, chunkCount, 1).getValues();
  const rawJson = rows.map(function(r) { return stripChunkPrefix_(r[0]); }).join('');
  if (!rawJson) return null;
  return { rawJson: rawJson, parsed: JSON.parse(rawJson) };
}

function readPartition_(ss, partName) {
  const cacheKey = CACHE_PREFIX + partName;
  try {
    const cached = CacheService.getScriptCache().get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (e) {}

  const sh = getOrCreateSheet_(ss, PARTITION_SHEETS[partName]);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return null;
  const meta = sh.getRange(2, 1, 1, 6).getValues()[0];
  const updatedAt = meta[0] || '';
  const chunkCount = Number(meta[2]) || 0;
  const activeSlot = String(meta[4] || 'A').trim().toUpperCase();
  const prevChunkCount = Number(meta[5]) || 0;
  if (!updatedAt || chunkCount === 0 || lastRow < 2 + chunkCount) return null;

  const activeCol = (activeSlot === 'B') ? 2 : 1;
  const backupCol = (activeSlot === 'B') ? 1 : 2;
  let result = null;
  try {
    result = readSlotJson_(sh, activeCol, chunkCount);
  } catch (e) {
    // D02: Nếu khe chính bị lỗi, tự động đọc lại khe dự phòng
    if (prevChunkCount > 0 && lastRow >= 2 + prevChunkCount) {
      result = readSlotJson_(sh, backupCol, prevChunkCount);
    } else {
      throw e;
    }
  }
  if (!result) return null;

  try {
    if (result.rawJson.length <= 90000) {
      CacheService.getScriptCache().put(cacheKey, result.rawJson, 600);
    }
  } catch (e) {}
  return result.parsed;
}

// D02 + D04: Ghi 2 khe luân phiên (A/B) với tiền tố CHUNK:, đọc kiểm tra xong mới chuyển con trỏ; giữ nguyên bản trước
function getActiveLogs_(logs) {
  return Array.isArray(logs) ? logs.filter(function(l) { return l && !l.deletedAt; }) : [];
}

function writePartition_(ss, partName, value, updatedBy, nowStr) {
  const sh = getOrCreateSheet_(ss, PARTITION_SHEETS[partName]);
  const jsonStr = JSON.stringify(value);
  const chunkSize = 44000;
  const chunks = [];
  for (let i = 0; i < jsonStr.length; i += chunkSize) {
    chunks.push([CHUNK_PREFIX + jsonStr.substring(i, i + chunkSize)]);
  }

  const currentMeta = getGlobalMeta_(ss);
  const nextVer = (Number(currentMeta.partVersions[partName]) || 0) + 1;

  // Xác định khe hiện tại và khe đích (không bao giờ xóa khe đang hoạt động)
  let curSlot = 'A';
  let curChunkCount = 0;
  if (sh.getLastRow() >= 2) {
    const existingMeta = sh.getRange(2, 1, 1, 6).getValues()[0];
    if (existingMeta[0]) {
      curSlot = String(existingMeta[4] || 'A').trim().toUpperCase();
      curChunkCount = Number(existingMeta[2]) || 0;
    }
  }
  const nextSlot = (curSlot === 'A') ? 'B' : 'A';
  const targetCol = (nextSlot === 'A') ? 1 : 2;

  // Xóa cache trước khi ghi
  try {
    CacheService.getScriptCache().remove(CACHE_PREFIX + partName);
  } catch (e) {}

  // Chỉ xóa vùng dữ liệu cũ ở cột đích, giữ nguyên cột đang hoạt động
  const maxRow = sh.getLastRow();
  if (maxRow >= 3) {
    sh.getRange(3, targetCol, maxRow - 2, 1).clearContent();
  }
  if (chunks.length > 0) {
    const targetRange = sh.getRange(3, targetCol, chunks.length, 1);
    targetRange.setNumberFormat('@');
    targetRange.setValues(chunks);
  }
  SpreadsheetApp.flush();

  // D02: Đọc kiểm tra lại từ khe vừa ghi trước khi chuyển con trỏ
  const verifyRead = readSlotJson_(sh, targetCol, chunks.length);
  if (!verifyRead || verifyRead.rawJson !== jsonStr) {
    throw new Error('Kiểm tra toàn vẹn dữ liệu sau khi ghi phân vùng "' + partName + '" thất bại. Bản dữ liệu cũ vẫn được giữ nguyên.');
  }

  // Chốt tiêu đề & chuyển con trỏ ACTIVE_SLOT sang khe mới
  sh.getRange(1, 1, 1, 6).setValues([['UPDATED_AT', 'UPDATED_BY', 'CHUNK_COUNT', 'VERSION', 'ACTIVE_SLOT', 'PREV_CHUNK_COUNT']]);
  sh.getRange(2, 1, 1, 6).setValues([[nowStr, updatedBy || 'WebApp', chunks.length, nextVer, nextSlot, curChunkCount]]);
  SpreadsheetApp.flush();

  try {
    if (jsonStr.length <= 90000) {
      CacheService.getScriptCache().put(CACHE_PREFIX + partName, jsonStr, 600);
    }
  } catch (e) {}

  updateGlobalMeta_(ss, partName, updatedBy, nowStr, nextVer);
}

function updateGlobalMeta_(ss, changedPart, updatedBy, nowStr, newPartVer) {
  const metaSheet = getOrCreateSheet_(ss, 'STATE_META_V5');
  const existing = getGlobalMeta_(ss);
  existing.updatedAt = nowStr;
  existing.updatedBy = updatedBy || 'WebApp';
  existing.version = (Number(existing.version) || 0) + 1;
  existing.partTimestamps[changedPart] = nowStr;
  existing.partVersions[changedPart] = Number(newPartVer) || ((Number(existing.partVersions[changedPart]) || 0) + 1);

  metaSheet.clearContents();
  metaSheet.getRange(1, 1, 1, 5).setValues([['GLOBAL_UPDATED_AT', 'UPDATED_BY', 'PART_TIMESTAMPS_JSON', 'VERSION', 'PART_VERSIONS_JSON']]);
  metaSheet.getRange(2, 1, 1, 5).setValues([[
    nowStr,
    existing.updatedBy,
    JSON.stringify(existing.partTimestamps),
    existing.version,
    JSON.stringify(existing.partVersions)
  ]]);

  try {
    CacheService.getScriptCache().put(CACHE_META_KEY, JSON.stringify(existing), 600);
  } catch (e) {}
}

function getGlobalMeta_(ss) {
  try {
    const cached = CacheService.getScriptCache().get(CACHE_META_KEY);
    if (cached) {
      const p = JSON.parse(cached);
      if (p && p.updatedAt) {
        p.partVersions = p.partVersions || {};
        p.partTimestamps = p.partTimestamps || {};
        p.version = Number(p.version) || 1;
        return p;
      }
    }
  } catch (e) {}

  const metaSheet = getOrCreateSheet_(ss, 'STATE_META_V5');
  if (metaSheet.getLastRow() < 2) {
    return { updatedAt: '', updatedBy: '', partTimestamps: {}, version: 0, partVersions: {} };
  }
  const row = metaSheet.getRange(2, 1, 1, 5).getValues()[0];
  let partTs = {};
  let partVer = {};
  try { if (row[2]) partTs = JSON.parse(String(row[2])); } catch (e) {}
  try { if (row[4]) partVer = JSON.parse(String(row[4])); } catch (e) {}
  return {
    updatedAt: row[0] ? String(row[0]) : '',
    updatedBy: row[1] ? String(row[1]) : '',
    partTimestamps: partTs,
    version: Number(row[3]) || (row[0] ? 1 : 0),
    partVersions: partVer
  };
}

function appendAuditLog_(ss, actorLabel, actionName, detailText) {
  try {
    const sh = getOrCreateSheet_(ss, AUDIT_SHEET_NAME);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, 4).setValues([['THỜI GIAN', 'NGƯỜI THAO TÁC', 'HÀNH ĐỘNG', 'CHI TIẾT']]);
    }
    const ts = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
    sh.appendRow([ts, sanitizeSpreadsheetCell_(actorLabel || 'Hệ thống'), sanitizeSpreadsheetCell_(actionName || ''), sanitizeSpreadsheetCell_(String(detailText || '').slice(0, 1000))]);
  } catch (e) {}
}

function notifyBcnAlert_(ss, subjectSuffix, bodyText) {
  try {
    const settings = readPartition_(ss, 'settings') || {};
    const recipients = String(settings.alertEmails || '').trim();
    if (!recipients) return;
    MailApp.sendEmail({
      to: recipients,
      subject: '[CYD Media Cảnh báo] ' + subjectSuffix,
      body: bodyText + '\n\nThời gian: ' + new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    });
  } catch (e) {}
}

// Kiểm tra dữ liệu bất thường (mất > 20% members/logs hoặc đẩy nhầm dữ liệu mẫu)
function validateAntiCorruption_(ss, partName, nextValue, allowBulkShrink) {
  if (allowBulkShrink) return { ok: true };

  if (partName === 'members' && Array.isArray(nextValue)) {
    const cur = readPartition_(ss, 'members');
    if (Array.isArray(cur) && cur.length >= 5) {
      if (nextValue.length < Math.floor(cur.length * 0.8)) {
        return { ok: false, reason: 'Số lượng thành viên giảm bất thường từ ' + cur.length + ' xuống ' + nextValue.length + ' (>20%). Hệ thống đã chặn để tránh mất dữ liệu.' };
      }
      // Chặn ghi đè dữ liệu thật bằng bộ seed mẫu m1..m9
      const curIds = cur.map(function(m) { return m.id; });
      const nextIds = nextValue.map(function(m) { return m.id; });
      const isSeedOverwrite = !curIds.includes('m1') && nextIds.includes('m1') && nextIds.includes('m2') && nextValue.length <= 10;
      if (isSeedOverwrite) {
        return { ok: false, reason: 'Phát hiện dữ liệu mẫu mặc định có nguy cơ ghi đè dữ liệu CLB hiện tại. Đã chặn.' };
      }
    }
  }

  if (partName === 'logs' && Array.isArray(nextValue)) {
    const cur = readPartition_(ss, 'logs');
    if (Array.isArray(cur) && cur.length >= 10) {
      if (nextValue.length < Math.floor(cur.length * 0.8)) {
        return { ok: false, reason: 'Số lượng bản ghi nhật ký giảm bất thường từ ' + cur.length + ' xuống ' + nextValue.length + ' (>20%). Hệ thống đã chặn để tránh mất điểm.' };
      }
    }
  }

  if (partName === 'fundTransactions' && Array.isArray(nextValue)) {
    const cur = readPartition_(ss, 'fundTransactions');
    if (Array.isArray(cur) && cur.length >= 10) {
      if (nextValue.length < Math.floor(cur.length * 0.8)) {
        return { ok: false, reason: 'Số lượng giao dịch quỹ giảm bất thường từ ' + cur.length + ' xuống ' + nextValue.length + ' (>20%). Hệ thống đã chặn để tránh mất sổ quỹ.' };
      }
    }
  }

  return { ok: true };
}

function ensurePartitionedState_(ss) {
  const meta = getGlobalMeta_(ss);
  if (meta.updatedAt) return true;

  const legacySheet = ss.getSheetByName('SYSTEM_STATE_JSON');
  if (!legacySheet || legacySheet.getLastRow() < 2) return false;
  const legacyMeta = legacySheet.getRange(2, 1, 1, 3).getValues()[0];
  const updatedAt = legacyMeta[0] || '';
  const chunkCount = Number(legacyMeta[2]) || 0;
  if (!updatedAt || chunkCount === 0) return false;

  const rows = legacySheet.getRange(3, 1, chunkCount, 1).getValues();
  const fullJson = rows.map(function(r) { return r[0]; }).join('');
  const data = JSON.parse(fullJson);
  const nowStr = String(updatedAt) || new Date().toISOString();

  data.accounts = syncMemberAccountsServer_(data.members, data.accounts, [], true);
  PARTITIONS.forEach(function(p) {
    const val = (p === 'settings') ? (data.settings || {}) : ((p === 'fundConfig') ? (data.fundConfig || getDefaultFundConfig_()) : (Array.isArray(data[p]) ? data[p] : []));
    writePartition_(ss, p, val, 'Migration_V4_To_V6', nowStr);
  });
  return true;
}

function handleRequest_(e) {
  const callback = e && e.parameter && e.parameter.callback;
  let payload = {};
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    payload = JSON.parse(rawBody);
  } catch (parseErr) {
    return jsonResponse_({ ok: false, error: 'Dữ liệu yêu cầu JSON không hợp lệ.' }, callback);
  }
  const action = payload && payload.action ? String(payload.action) : '';

  // D06: Thao tác đọc không cần giữ khóa toàn cục để tránh nghẽn khi nhiều người cùng xem
  const READ_ONLY_ACTIONS = ['GET_BRANDING', 'FETCH_DELTA', 'LIST_BACKUPS', 'LIST_AUDIT_LOG', 'GET_FUND_RECEIPT'];
  const needsWriteLock = READ_ONLY_ACTIONS.indexOf(action) === -1;
  const lock = needsWriteLock ? LockService.getScriptLock() : null;
  if (lock) {
    try {
      lock.waitLock(20000);
    } catch (lockErr) {
      return jsonResponse_({ ok: false, error: 'Hệ thống đang bận xử lý thao tác khác, vui lòng thử lại sau 2 giây.' }, callback);
    }
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensurePartitionedState_(ss);
    ensureFundPartitionsSeeded_(ss, new Date().toISOString());

    // 0. LẤY LOGO & MÀU THƯƠNG HIỆU CHO CỔNG ĐĂNG NHẬP
    if (action === 'GET_BRANDING') {
      const s = readPartition_(ss, 'settings') || {};
      return jsonResponse_({
        ok: true,
        branding: {
          logoUrl: s.logoUrl || '',
          primaryColor: s.primaryColor || '#000000',
          clubName: s.clubName || 'CYD Media',
          subtitle: s.subtitle || ''
        }
      }, callback);
    }

    // 0B. ĐĂNG XUẤT — THU HỒI TOKEN PHÍA MÁY CHỦ (B10)
    if (action === 'LOGOUT') {
      if (payload.sessionToken) {
        revokeSingleToken_(payload.sessionToken);
      }
      cleanupExpiredTokens_(false);
      return jsonResponse_({ ok: true }, callback);
    }

    // 1. ĐĂNG NHẬP CẤP TOKEN PHIÊN & TẢI DELTA DATA (B03, B11, D01)
    if (action === 'LOGIN_AND_FETCH') {
      const u = String(payload.username || '').trim().toLowerCase();
      const p = String(payload.password || '').trim();
      const trustOffice = Boolean(payload.trustOfficeDevice);

      if (!u || !p) {
        return jsonResponse_({ ok: false, error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' }, callback);
      }

      const lockCheck = checkLoginLockout_(u);
      if (lockCheck.locked) {
        return jsonResponse_({
          ok: false,
          throttled: true,
          retryAfterSec: lockCheck.remainingSec,
          error: 'Nhập sai nhiều lần. Vui lòng chờ ' + lockCheck.remainingSec + ' giây rồi thử lại.'
        }, callback);
      }

      const meta = getGlobalMeta_(ss);
      const accounts = readPartition_(ss, 'accounts');
      if (!meta.updatedAt || !Array.isArray(accounts) || accounts.length === 0) {
        return jsonResponse_({
          ok: false,
          notInitialized: true,
          error: 'Hệ thống mới chưa được khởi tạo tài khoản quản trị. Vui lòng mở Google Apps Script và chạy hàm setupInitialAdmin() một lần đầu.'
        }, callback);
      }

      const matched = accounts.find(function(a) {
        return String(a.username || '').trim().toLowerCase() === u && verifyPassword_(p, a.password);
      });

      if (!matched) {
        const failInfo = recordFailedLogin_(ss, u);
        const msg = failInfo.throttled
          ? 'Tài khoản hoặc mật khẩu không chính xác. Vui lòng chờ ' + failInfo.delaySec + ' giây trước lần thử tiếp theo.'
          : 'Tài khoản hoặc mật khẩu không chính xác.';
        return jsonResponse_({ ok: false, throttled: failInfo.throttled, retryAfterSec: failInfo.delaySec, error: msg }, callback);
      }

      clearFailedLogin_(u);

      if (matched.active === false) {
        return jsonResponse_({ ok: false, error: 'Tài khoản đã bị khóa do Rời CLB, Đình chỉ hoặc khóa quản trị.' }, callback);
      }

      // B03: Bắt buộc đổi mật khẩu nếu đang dùng MK mặc định/tạm -> KHÔNG trả dữ liệu CLB
      const mustChange = isMustChangePasswordRequired_(matched);
      const sessionIssued = issueSessionToken_(matched, trustOffice, mustChange);
      if (mustChange) {
        return jsonResponse_({
          ok: true,
          empty: false,
          sessionToken: sessionIssued.token,
          expiresAt: sessionIssued.expiresAt,
          mustChangePassword: true,
          user: Object.assign(stripSensitiveAccountFields_(matched), { mustChangePassword: true }),
          updatedAt: meta.updatedAt,
          version: meta.version,
          changedParts: [],
          data: {}
        }, callback);
      }

      const clientPartVer = (payload.clientPartVersions && typeof payload.clientPartVersions === 'object') ? payload.clientPartVersions : {};
      const clientPartTs = (payload.clientPartTimestamps && typeof payload.clientPartTimestamps === 'object') ? payload.clientPartTimestamps : {};
      const canSeeAllAccounts = hasPermission_(matched, 'manageAccounts');

      const partialData = {};
      const changedParts = [];
      PARTITIONS.forEach(function(partName) {
        const sVer = Number(meta.partVersions[partName]) || 1;
        const cVer = Number(clientPartVer[partName]) || 0;
        const sTs = meta.partTimestamps[partName] || meta.updatedAt;
        const cTs = clientPartTs[partName] || '';

        const isChanged = (cVer > 0) ? (cVer !== sVer) : (!cTs || cTs !== sTs);
        if (isChanged) {
          changedParts.push(partName);
          if (partName === 'accounts') {
            partialData.accounts = canSeeAllAccounts
              ? accounts.map(stripSensitiveAccountFields_)
              : [stripSensitiveAccountFields_(matched)];
          } else if (partName === 'settings') {
            partialData.settings = filterSettingsForUser_(readPartition_(ss, 'settings') || {}, matched);
          } else if (partName === 'logs') {
            const val = readPartition_(ss, 'logs');
            partialData.logs = Array.isArray(val) ? val.filter(function(l) { return l && !l.deletedAt; }) : [];
          } else if (partName === 'attendanceSessions') {
            const canSeeAtt = hasPermission_(matched, 'attendance') || hasPermission_(matched, 'manageMembers');
            const val = canSeeAtt ? readPartition_(ss, 'attendanceSessions') : [];
            partialData.attendanceSessions = Array.isArray(val) ? val : [];
          } else if (partName === 'fundTransactions') {
            const val = hasFundViewAccess_(matched) ? readPartition_(ss, 'fundTransactions') : [];
            partialData.fundTransactions = getActiveFundTxs_(val);
          } else if (partName === 'fundConfig') {
            partialData.fundConfig = hasFundViewAccess_(matched) ? getFundConfigOrDefault_(ss) : {};
          } else {
            const val = readPartition_(ss, partName);
            partialData[partName] = Array.isArray(val) ? val : [];
          }
        }
      });

      return jsonResponse_({
        ok: true,
        empty: false,
        sessionToken: sessionIssued.token,
        expiresAt: sessionIssued.expiresAt,
        mustChangePassword: false,
        user: stripSensitiveAccountFields_(matched),
        updatedAt: meta.updatedAt,
        version: meta.version,
        partVersions: meta.partVersions,
        partTimestamps: meta.partTimestamps,
        changedParts: changedParts,
        memberPrivacy: buildMemberPrivacyMap_(accounts),
        personalFundSummary: buildPersonalFundSummary_(ss, matched, readPartition_(ss, 'members') || []),
        publicFundLogs: buildPublicFundLogs_(readPartition_(ss, 'fundTransactions') || []),
        data: partialData
      }, callback);
    }

    // 2. LÀM MỚI DỮ LIỆU BẰNG TOKEN PHIÊN (KHÔNG GỬI MẬT KHẨU)
    if (action === 'FETCH_DELTA') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi truy cập dữ liệu CLB.' }, callback);
      }
      const matched = auth.account;
      const meta = getGlobalMeta_(ss);
      const clientPartVer = (payload.clientPartVersions && typeof payload.clientPartVersions === 'object') ? payload.clientPartVersions : {};
      const canSeeAllAccounts = hasPermission_(matched, 'manageAccounts');
      const accounts = readPartition_(ss, 'accounts') || [];

      const partialData = {};
      const changedParts = [];
      PARTITIONS.forEach(function(partName) {
        const sVer = Number(meta.partVersions[partName]) || 1;
        const cVer = Number(clientPartVer[partName]) || 0;
        if (cVer !== sVer) {
          changedParts.push(partName);
          if (partName === 'accounts') {
            partialData.accounts = canSeeAllAccounts
              ? accounts.map(stripSensitiveAccountFields_)
              : [stripSensitiveAccountFields_(matched)];
          } else if (partName === 'settings') {
            partialData.settings = filterSettingsForUser_(readPartition_(ss, 'settings') || {}, matched);
          } else if (partName === 'logs') {
            const val = readPartition_(ss, 'logs');
            partialData.logs = Array.isArray(val) ? val.filter(function(l) { return l && !l.deletedAt; }) : [];
          } else if (partName === 'attendanceSessions') {
            const canSeeAtt = hasPermission_(matched, 'attendance') || hasPermission_(matched, 'manageMembers');
            const val = canSeeAtt ? readPartition_(ss, 'attendanceSessions') : [];
            partialData.attendanceSessions = Array.isArray(val) ? val : [];
          } else if (partName === 'fundTransactions') {
            const val = hasFundViewAccess_(matched) ? readPartition_(ss, 'fundTransactions') : [];
            partialData.fundTransactions = getActiveFundTxs_(val);
          } else if (partName === 'fundConfig') {
            partialData.fundConfig = hasFundViewAccess_(matched) ? getFundConfigOrDefault_(ss) : {};
          } else {
            const val = readPartition_(ss, partName);
            partialData[partName] = Array.isArray(val) ? val : [];
          }
        }
      });

      return jsonResponse_({
        ok: true,
        expiresAt: auth.session.expiresAt,
        user: stripSensitiveAccountFields_(matched),
        updatedAt: meta.updatedAt,
        version: meta.version,
        partVersions: meta.partVersions,
        partTimestamps: meta.partTimestamps,
        changedParts: changedParts,
        memberPrivacy: buildMemberPrivacyMap_(accounts),
        personalFundSummary: buildPersonalFundSummary_(ss, matched, readPartition_(ss, 'members') || []),
        publicFundLogs: buildPublicFundLogs_(readPartition_(ss, 'fundTransactions') || []),
        data: partialData
      }, callback);
    }

    // 3. ĐỔI MẬT KHẨU CÁ NHÂN (B03/B04/B10: bắt buộc token, tối thiểu 8 ký tự, đếm sai, thu hồi phiên cũ)
    if (action === 'CHANGE_PASSWORD') {
      if (!payload.sessionToken) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Bắt buộc phải có phiên đăng nhập hợp lệ để đổi mật khẩu.' }, callback);
      }
      const auth = verifyAndRenewSession_(ss, payload.sessionToken, { allowMustChangePassword: true });
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }, callback);
      }

      const sLock = checkSensitiveVerifyLockout_(auth.account.id);
      if (sLock.locked) {
        return jsonResponse_({ ok: false, locked: true, sessionExpired: true, error: 'Tài khoản tạm khóa xác thực mật khẩu. Vui lòng thử lại sau ' + sLock.remainingSec + ' giây.' }, callback);
      }

      const oldPwd = String(payload.oldPassword || '').trim();
      const newPwd = String(payload.newPassword || '').trim();
      if (!oldPwd || !verifyPassword_(oldPwd, auth.account.password)) {
        const fail = recordSensitiveVerifyFailure_(ss, auth.account, 'CHANGE_PASSWORD');
        const msg = fail.locked
          ? 'Nhập sai mật khẩu hiện tại ' + MAX_SENSITIVE_FAIL_ATTEMPTS + ' lần. Phiên đã bị thu hồi và khóa 10 phút.'
          : 'Mật khẩu hiện tại không chính xác (còn ' + fail.remainingAttempts + ' lần thử).';
        return jsonResponse_({ ok: false, locked: fail.locked, sessionExpired: fail.locked, error: msg }, callback);
      }

      clearSensitiveVerifyFailures_(auth.account.id);

      const pwdCheck = validateStrongPassword_(newPwd, auth.account.username, auth.account.memberId ? auth.account.username : '');
      if (!pwdCheck.ok) {
        return jsonResponse_({ ok: false, error: pwdCheck.error }, callback);
      }
      if (newPwd === oldPwd || verifyPassword_(newPwd, auth.account.password)) {
        return jsonResponse_({ ok: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' }, callback);
      }
      const defMemberPwd = getDefaultMemberPassword_(auth.account.username);
      if ((!auth.account.isSuperAdmin && defMemberPwd && newPwd === defMemberPwd) || (auth.account.isSuperAdmin && newPwd === '1234')) {
        return jsonResponse_({ ok: false, error: 'Mật khẩu mới không được trùng mật khẩu mặc định.' }, callback);
      }

      const accounts = readPartition_(ss, 'accounts');
      const targetAcc = Array.isArray(accounts) ? accounts.find(function(a) { return a.id === auth.account.id; }) : null;
      if (!targetAcc || targetAcc.active === false) {
        return jsonResponse_({ ok: false, error: 'Tài khoản không tồn tại hoặc đang bị khóa.' }, callback);
      }

      targetAcc.password = hashPassword_(newPwd);
      targetAcc.mustChangePassword = false;
      targetAcc.tokenVersion = revokeSessionsForAccount_(targetAcc.id, targetAcc.username);

      const nowStr = new Date().toISOString();
      writePartition_(ss, 'accounts', accounts, targetAcc.displayName + ' (Đổi MK)', nowStr);
      appendAuditLog_(ss, targetAcc.displayName + ' (' + targetAcc.username + ')', 'CHANGE_PASSWORD', 'Đổi mật khẩu cá nhân & thu hồi toàn bộ phiên cũ');

      const freshSession = issueSessionToken_(targetAcc, false, false);
      const meta = getGlobalMeta_(ss);
      return jsonResponse_({
        ok: true,
        mustChangePassword: false,
        sessionToken: freshSession.token,
        expiresAt: freshSession.expiresAt,
        updatedAt: nowStr,
        version: meta.version,
        partVersions: meta.partVersions,
        partTimestamps: meta.partTimestamps
      }, callback);
    }

    // 4. THỰC THI TỪNG THAO TÁC CỤ THỂ (OP-BASED) — KHÔNG ĐÈ DỮ LIỆU CHÉO
    if (action === 'APPLY_OP') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi thực hiện thao tác.' }, callback);
      }
      const actor = auth.account;
      const actorLabel = actor.displayName + ' (' + actor.username + ')';
      const opType = String(payload.opType || '');
      const opPayload = payload.opPayload || {};
      const nowStr = new Date().toISOString();

      const hasPermission = function(perm) {
        return hasPermission_(actor, perm);
      };

      // --- 4.1 Thêm log điểm (N1/B06: kiểm tra chặt id, group, code, memberId, date, points; server tự gán approver) ---
      if (opType === 'ADD_LOG') {
        const rawLog = opPayload.log;
        const valLog = validateAndNormalizeLog_(rawLog, actor.displayName || actor.username, true);
        if (!valLog.ok) {
          return jsonResponse_({ ok: false, error: valLog.error }, callback);
        }
        const newLog = valLog.log;
        const grp = newLog.group;
        const reqPerm = grp === 'R' ? 'addR' : (grp === 'D' ? 'addD' : 'addP');
        if (!hasPermission(reqPerm)) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền nhập điểm nhóm ' + grp + '.' }, callback);
        }
        const curMembers = readPartition_(ss, 'members') || [];
        if (!curMembers.some(function(m) { return m && String(m.id) === newLog.memberId; })) {
          return jsonResponse_({ ok: false, error: 'Thành viên không tồn tại trên hệ thống.' }, callback);
        }
        const curSettings = readPartition_(ss, 'settings') || {};
        const catItem = findEnabledCategoryItem_(curSettings, grp, newLog.code);
        if (!catItem) {
          return jsonResponse_({ ok: false, error: 'Mã hạng mục điểm không tồn tại hoặc đang tắt.' }, callback);
        }
        // N5 (Hướng B): mục 'V' cho sửa tay trong khoảng 1..50đ (ghi rõ vào AUDIT_LOG), các mục khác khóa cứng theo danh mục
        const rawPts = Number(rawLog.points);
        let manualOverride = false;
        if (grp === 'D' && newLog.code === 'V' && isFinite(rawPts) && rawPts >= 1 && rawPts <= 50) {
          newLog.points = Math.round(rawPts * 100) / 100;
          manualOverride = (newLog.points !== Math.round(Number(catItem.points) * 100) / 100);
        } else {
          newLog.points = Math.round(Number(catItem.points) * 100) / 100;
        }
        if (manualOverride) {
          newLog.note = (newLog.note + ' [Sửa tay mức ' + newLog.points + 'đ, gốc ' + catItem.points + 'đ]').slice(0, 500);
        }
        const logs = readPartition_(ss, 'logs') || [];
        if (!logs.some(function(x) { return x.id === newLog.id; })) {
          logs.unshift(newLog);
        }
        writePartition_(ss, 'logs', logs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, readPartition_(ss, 'members') || [], logs);
        appendAuditLog_(ss, actorLabel, 'ADD_LOG', 'Nhóm ' + grp + ' | ' + (newLog.points) + 'đ | TV: ' + newLog.memberId + ' | ' + (newLog.note || ''));
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, logs: getActiveLogs_(logs), updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }


      // --- 4.1B Chấm điểm hàng loạt 1 lô nguyên tử (D06) ---
      if (opType === 'ADD_LOGS_BATCH') {
        const rawLogs = Array.isArray(opPayload.logs) ? opPayload.logs : [];
        if (rawLogs.length === 0 || rawLogs.length > 200) {
          return jsonResponse_({ ok: false, error: 'Danh sách phiếu điểm hàng loạt không hợp lệ (1–200 mục).' }, callback);
        }
        const curMembers = readPartition_(ss, 'members') || [];
        const memSet = {};
        curMembers.forEach(function(m) { if (m && m.id) memSet[String(m.id)] = m; });
        const curSettings = readPartition_(ss, 'settings') || {};
        const validatedLogs = [];

        for (let i = 0; i < rawLogs.length; i++) {
          const valLog = validateAndNormalizeLog_(rawLogs[i], actor.displayName || actor.username, true);
          if (!valLog.ok) {
            return jsonResponse_({ ok: false, error: 'Phiếu #' + (i + 1) + ': ' + valLog.error }, callback);
          }
          const lg = valLog.log;
          const reqPerm = lg.group === 'R' ? 'addR' : (lg.group === 'D' ? 'addD' : 'addP');
          if (!hasPermission(reqPerm)) {
            return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền nhập điểm nhóm ' + lg.group + '.' }, callback);
          }
          if (!memSet[lg.memberId]) {
            return jsonResponse_({ ok: false, error: 'Thành viên ở phiếu #' + (i + 1) + ' không tồn tại.' }, callback);
          }
          const catItem = findEnabledCategoryItem_(curSettings, lg.group, lg.code);
          if (!catItem) {
            return jsonResponse_({ ok: false, error: 'Mã hạng mục điểm "' + lg.code + '" không tồn tại hoặc đang tắt.' }, callback);
          }
          const rawPts = Number(rawLogs[i] && rawLogs[i].points);
          let manualOverride = false;
          if (lg.group === 'D' && lg.code === 'V' && isFinite(rawPts) && rawPts >= 1 && rawPts <= 50) {
            lg.points = Math.round(rawPts * 100) / 100;
            manualOverride = (lg.points !== Math.round(Number(catItem.points) * 100) / 100);
          } else {
            lg.points = Math.round(Number(catItem.points) * 100) / 100;
          }
          if (manualOverride) {
            lg.note = (lg.note + ' [Sửa tay mức ' + lg.points + 'đ, gốc ' + catItem.points + 'đ]').slice(0, 500);
          }
          validatedLogs.push(lg);
        }

        const logs = readPartition_(ss, 'logs') || [];
        const existingIds = {};
        logs.forEach(function(x) { if (x && x.id) existingIds[x.id] = true; });
        const toInsert = validatedLogs.filter(function(x) { return !existingIds[x.id]; });
        const nextLogs = toInsert.concat(logs);
        const activeLogs = nextLogs.filter(function(x) { return x && !x.deletedAt; });
        writePartition_(ss, 'logs', nextLogs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, curMembers, activeLogs);
        appendAuditLog_(ss, actorLabel, 'ADD_LOGS_BATCH', 'Ghi hàng loạt ' + toInsert.length + ' phiếu (' + (toInsert[0] ? (toInsert[0].group + '/' + toInsert[0].code + ' • ' + toInsert[0].points + 'đ • ' + toInsert[0].note) : '') + ')');
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, logs: activeLogs, addedCount: toInsert.length, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }

      // --- 4.2 Xóa log điểm (N4: xóa mềm giữ nguyên bản gốc, attendanceSessionId & fromAttendance) ---
      if (opType === 'DELETE_LOG') {
        if (!hasPermission('deleteLogs')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền xóa dòng nhật ký.' }, callback);
        }
        const logId = String(opPayload.logId || '');
        const logs = readPartition_(ss, 'logs') || [];
        let foundLog = null;
        const nextLogs = logs.map(function(x) {
          if (x && x.id === logId) {
            foundLog = x;
            return Object.assign({}, x, { deletedAt: nowStr, deletedBy: actorLabel });
          }
          return x;
        });
        if (!foundLog) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy dòng nhật ký cần xóa.' }, callback);
        }
        const curMemsForDel = readPartition_(ss, 'members') || [];
        const delMemObj = curMemsForDel.find(function(m) { return m && m.id === foundLog.memberId; });
        const delDetail = 'Xóa mềm log ' + logId + ' | TV: ' + (delMemObj ? delMemObj.name : foundLog.memberId) + ' | ' + foundLog.group + '/' + foundLog.code + ' (' + foundLog.points + 'đ) | ' + String(foundLog.note || '').slice(0, 120);
        const activeLogs = nextLogs.filter(function(x) { return !x.deletedAt; });
        writePartition_(ss, 'logs', nextLogs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, curMemsForDel, activeLogs);
        appendAuditLog_(ss, actorLabel, 'DELETE_LOG', delDetail);
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, logs: activeLogs, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }

      // --- 4.2B Khôi phục log điểm đã xóa mềm (N4) ---
      if (opType === 'RESTORE_LOG') {
        if (!hasPermission('deleteLogs')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền khôi phục dòng nhật ký.' }, callback);
        }
        const logId = String(opPayload.logId || '');
        const logs = readPartition_(ss, 'logs') || [];
        let restored = false;
        const nextLogs = logs.map(function(x) {
          if (x && x.id === logId) {
            restored = true;
            const copy = Object.assign({}, x);
            delete copy.deletedAt;
            delete copy.deletedBy;
            return copy;
          }
          return x;
        });
        if (!restored) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy dòng nhật ký cần khôi phục.' }, callback);
        }
        const activeLogs = nextLogs.filter(function(x) { return !x.deletedAt; });
        writePartition_(ss, 'logs', nextLogs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, readPartition_(ss, 'members') || [], activeLogs);
        appendAuditLog_(ss, actorLabel, 'RESTORE_LOG', 'Khôi phục log ID: ' + logId);
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, logs: activeLogs, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }

      // --- 4.3 Thêm thành viên mới (N1: kiểm tra chặt id, year 1-3, memberType) ---
      if (opType === 'ADD_MEMBER') {
        if (!hasPermission('manageMembers')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền thêm thành viên.' }, callback);
        }
        const members = readPartition_(ss, 'members') || [];
        const valMem = validateAndNormalizeMember_(opPayload.member, false);
        if (!valMem.ok) {
          return jsonResponse_({ ok: false, error: valMem.error }, callback);
        }
        const newMem = valMem.member;
        const newMssvUp = String(newMem.mssv || '').trim().toUpperCase();
        if (members.some(function(m) { return m && String(m.mssv || '').trim().toUpperCase() === newMssvUp; })) {
          return jsonResponse_({ ok: false, error: 'MSSV "' + newMem.mssv + '" đã tồn tại trên hệ thống.' }, callback);
        }
        members.push(newMem);
        writePartition_(ss, 'members', members, actorLabel, nowStr);

        const curAccs = readPartition_(ss, 'accounts') || [];
        const syncedAccs = syncMemberAccountsServer_(members, [], curAccs, false);
        writePartition_(ss, 'accounts', syncedAccs, actorLabel, nowStr);
        syncReadableMembersSheet_(ss, members);
        appendAuditLog_(ss, actorLabel, 'ADD_MEMBER', 'Thêm TV: ' + newMem.name + ' (' + newMem.mssv + ')');
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, members: members, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }

      // --- 4.4 Cập nhật loại / thông tin thành viên (N1: kiểm tra chặt id, year 1-3, memberType) ---
      if (opType === 'UPDATE_MEMBER') {
        if (!hasPermission('manageMembers')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền cập nhật thành viên.' }, callback);
        }
        const members = readPartition_(ss, 'members') || [];
        const rawPatch = opPayload.member;
        if (!rawPatch || typeof rawPatch !== 'object' || !isSafeId_(String(rawPatch.id || ''))) {
          return jsonResponse_({ ok: false, error: 'Thiếu ID thành viên hợp lệ cần cập nhật.' }, callback);
        }
        const idx = members.findIndex(function(m) { return m && m.id === String(rawPatch.id).trim(); });
        if (idx < 0) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy thành viên trên hệ thống.' }, callback);
        }
        // D05: Chỉ cập nhật trường được phép trên nền hồ sơ cũ, không để payload thiếu trường làm mất thông tin
        const existingMem = members[idx];
        const allowedPatchFields = ['name', 'mssv', 'className', 'major', 'year', 'role', 'memberType', 'eligibleForK', 'inAveragePool', 'statusHistory'];
        const mergedCandidate = Object.assign({}, existingMem);
        allowedPatchFields.forEach(function(f) {
          if (rawPatch[f] !== undefined) mergedCandidate[f] = rawPatch[f];
        });
        const valMem = validateAndNormalizeMember_(mergedCandidate, true);
        if (!valMem.ok) {
          return jsonResponse_({ ok: false, error: valMem.error }, callback);
        }
        const updatedMem = valMem.member;
        const updMssvUp = String(updatedMem.mssv || '').trim().toUpperCase();
        if (members.some(function(m, i) { return i !== idx && m && String(m.mssv || '').trim().toUpperCase() === updMssvUp; })) {
          return jsonResponse_({ ok: false, error: 'MSSV "' + updatedMem.mssv + '" đã thuộc về một thành viên khác.' }, callback);
        }
        members[idx] = updatedMem;
        writePartition_(ss, 'members', members, actorLabel, nowStr);

        const curAccs = readPartition_(ss, 'accounts') || [];
        const syncedAccs = syncMemberAccountsServer_(members, [], curAccs, false);
        writePartition_(ss, 'accounts', syncedAccs, actorLabel, nowStr);
        syncReadableMembersSheet_(ss, members);
        appendAuditLog_(ss, actorLabel, 'UPDATE_MEMBER', 'Cập nhật TV ' + updatedMem.name + ' -> Loại: ' + updatedMem.memberType);
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, members: members, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }

      // --- 4.5 Lưu phiên điểm danh & ghi logs tự động ---
      if (opType === 'SAVE_ATTENDANCE') {
        if (!hasPermission('attendance')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền điểm danh.' }, callback);
        }
        const valAtt = validateAndNormalizeAttendanceSession_(opPayload.session, actor.displayName || actor.username);
        if (!valAtt.ok) {
          return jsonResponse_({ ok: false, error: valAtt.error }, callback);
        }
        const sessionObj = valAtt.session;
        const dupCheck = checkDuplicateAttendanceRecords_(sessionObj.records || []);
        if (!dupCheck.ok) {
          return jsonResponse_({ ok: false, error: dupCheck.error }, callback);
        }
        // B06: Server tự sinh log điểm danh từ records, không tin mảng log client gửi lên
        const addedLogs = buildAttendanceLogsServer_(sessionObj, actor.displayName || actor.username);

        const sessions = readPartition_(ss, 'attendanceSessions') || [];
        // Chặn trùng buổi cùng tên và ngày (trừ khi gửi forceDuplicate)
        const isDup = sessions.some(function(s) {
          return String(s.title || '').trim().toLowerCase() === String(sessionObj.title || '').trim().toLowerCase() &&
                 String(s.date || '').trim() === String(sessionObj.date || '').trim();
        });
        if (isDup && !opPayload.allowDuplicate && !payload.allowDuplicate) {
          return jsonResponse_({ ok: false, duplicateSession: true, error: 'Đã tồn tại buổi điểm danh "' + sessionObj.title + '" vào ngày ' + sessionObj.date + '.' }, callback);
        }

        sessions.unshift(sessionObj);
        writePartition_(ss, 'attendanceSessions', sessions, actorLabel, nowStr);

        let logs = readPartition_(ss, 'logs') || [];
        if (addedLogs.length > 0) {
          const existingIds = {};
          logs.forEach(function(l) { existingIds[l.id] = true; });
          const uniqueNew = addedLogs.filter(function(l) { return !existingIds[l.id]; });
          logs = uniqueNew.concat(logs);
          writePartition_(ss, 'logs', logs, actorLabel, nowStr);
          syncReadableLogsSheet_(ss, readPartition_(ss, 'members') || [], getActiveLogs_(logs));
        }

        appendAuditLog_(ss, actorLabel, 'SAVE_ATTENDANCE', 'Điểm danh: ' + sessionObj.title + ' (' + sessionObj.date + ') | +' + addedLogs.length + ' log');
        maybeHourlyDriveBackup_(ss, nowStr, true);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          attendanceSessions: sessions,
          logs: getActiveLogs_(logs),
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.5B Sửa buổi điểm danh đã lưu & tự động đồng bộ lại log liên quan ---
      if (opType === 'UPDATE_ATTENDANCE') {
        if (!hasPermission('attendance')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền sửa điểm danh.' }, callback);
        }
        const valAtt = validateAndNormalizeAttendanceSession_(opPayload.session, actor.displayName || actor.username);
        if (!valAtt.ok) {
          return jsonResponse_({ ok: false, error: valAtt.error }, callback);
        }
        const sessionObj = valAtt.session;
        const dupCheck = checkDuplicateAttendanceRecords_(sessionObj.records || []);
        if (!dupCheck.ok) {
          return jsonResponse_({ ok: false, error: dupCheck.error }, callback);
        }
        // B06: Server tự sinh lại log điểm danh từ records
        const replacementLogs = buildAttendanceLogsServer_(sessionObj, actor.displayName || actor.username);

        const sessions = readPartition_(ss, 'attendanceSessions') || [];
        const idx = sessions.findIndex(function(s) { return s.id === sessionObj.id; });
        if (idx < 0) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy buổi điểm danh cần sửa trên máy chủ.' }, callback);
        }
        const oldSession = sessions[idx];
        const isDupOther = sessions.some(function(s, i) {
          return i !== idx &&
                 String(s.title || '').trim().toLowerCase() === String(sessionObj.title || '').trim().toLowerCase() &&
                 String(s.date || '').trim() === String(sessionObj.date || '').trim();
        });
        if (isDupOther && !opPayload.allowDuplicate && !payload.allowDuplicate) {
          return jsonResponse_({ ok: false, duplicateSession: true, error: 'Đã tồn tại buổi điểm danh khác cùng tên "' + sessionObj.title + '" vào ngày ' + sessionObj.date + '.' }, callback);
        }

        sessions[idx] = sessionObj;
        writePartition_(ss, 'attendanceSessions', sessions, actorLabel, nowStr);

        let logs = readPartition_(ss, 'logs') || [];
        logs = logs.filter(function(l) { return !isLogLinkedToAttendanceSession_(l, oldSession); });
        if (replacementLogs.length > 0) {
          logs = replacementLogs.concat(logs);
        }
        writePartition_(ss, 'logs', logs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, readPartition_(ss, 'members') || [], getActiveLogs_(logs));

        appendAuditLog_(ss, actorLabel, 'UPDATE_ATTENDANCE', 'Sửa điểm danh: ' + sessionObj.title + ' (' + sessionObj.date + ') | ' + replacementLogs.length + ' log');
        maybeHourlyDriveBackup_(ss, nowStr, true);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          attendanceSessions: sessions,
          logs: getActiveLogs_(logs),
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.5C Xóa buổi điểm danh đã lưu & tự động xóa log liên quan ---
      if (opType === 'DELETE_ATTENDANCE') {
        if (!hasPermission('attendance')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền xóa buổi điểm danh.' }, callback);
        }
        const sessionId = String(opPayload.sessionId || '');
        const sessions = readPartition_(ss, 'attendanceSessions') || [];
        const oldSession = sessions.find(function(s) { return s.id === sessionId; });
        if (!oldSession) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy buổi điểm danh cần xóa.' }, callback);
        }

        const nextSessions = sessions.filter(function(s) { return s.id !== sessionId; });
        writePartition_(ss, 'attendanceSessions', nextSessions, actorLabel, nowStr);

        let logs = readPartition_(ss, 'logs') || [];
        const activeBefore = getActiveLogs_(logs);
        const beforeCount = activeBefore.length;
        logs = logs.filter(function(l) { return !isLogLinkedToAttendanceSession_(l, oldSession); });
        writePartition_(ss, 'logs', logs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, readPartition_(ss, 'members') || [], getActiveLogs_(logs));

        appendAuditLog_(ss, actorLabel, 'DELETE_ATTENDANCE', 'Xóa điểm danh: ' + oldSession.title + ' (' + oldSession.date + ') | Xóa ' + (beforeCount - getActiveLogs_(logs).length) + ' log liên quan');
        maybeHourlyDriveBackup_(ss, nowStr, true);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          attendanceSessions: nextSessions,
          logs: getActiveLogs_(logs),
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.6 Cập nhật cài đặt (N1: kiểm tra màu, URL ảnh, mã hạng mục, ID điều khoản) ---
      if (opType === 'UPDATE_SETTINGS') {
        if (!hasPermission('manageSettings')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền cập nhật cài đặt hệ thống.' }, callback);
        }
        const curSettings = readPartition_(ss, 'settings') || {};
        const valSet = validateAndNormalizeSettings_(opPayload.settings || {}, curSettings);
        if (!valSet.ok) {
          return jsonResponse_({ ok: false, error: valSet.error }, callback);
        }
        const nextSettings = valSet.settings;
        const changedSettingKeys = Object.keys(opPayload.settings || {}).filter(function(k) {
          return JSON.stringify(curSettings[k]) !== JSON.stringify(nextSettings[k]);
        });
        writePartition_(ss, 'settings', nextSettings, actorLabel, nowStr);
        appendAuditLog_(ss, actorLabel, 'UPDATE_SETTINGS', 'Cập nhật cấu hình: ' + (changedSettingKeys.length > 0 ? changedSettingKeys.join(', ') : 'không đổi'));
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({ ok: true, settings: nextSettings, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
      }

      // --- 4.7 Quản lý tài khoản (chỉ quyền manageAccounts / Super Admin) ---
      if (opType === 'MANAGE_ACCOUNTS') {
        if (!hasPermission('manageAccounts')) {
          return jsonResponse_({ ok: false, error: 'Chỉ tài khoản có quyền Quản lý tài khoản mới được thao tác mục này.' }, callback);
        }
        const curAccs = readPartition_(ss, 'accounts') || [];
        const curMems = readPartition_(ss, 'members') || [];
        const incomingAccs = Array.isArray(opPayload.accounts) ? opPayload.accounts : curAccs;

        // N1/N2/N3: Chuẩn hóa nghiêm ngặt phân quyền (chỉ boolean true/false, bỏ khóa lạ) & chặn đụng tài khoản quyền cao hơn
        if (!Array.isArray(opPayload.accounts)) {
          return jsonResponse_({ ok: false, error: 'Danh sách tài khoản không hợp lệ.' }, callback);
        }
        const curById = {};
        const curByUser = {};
        curAccs.forEach(function(a) {
          if (a && a.id) curById[a.id] = a;
          if (a && a.username) curByUser[String(a.username).trim().toLowerCase()] = a;
        });

        const normalizedIncoming = [];
        const seenExistingIds = {};
        const actorIsSuper = (actor.isSuperAdmin === true);
        const actorPerms = normalizePermissions_(actor.permissions, false).permissions;

        for (let i = 0; i < incomingAccs.length; i++) {
          const inc = incomingAccs[i];
          if (!inc || typeof inc !== 'object' || Array.isArray(inc)) {
            return jsonResponse_({ ok: false, error: 'Dữ liệu tài khoản không hợp lệ.' }, callback);
          }
          if (inc.id !== undefined && inc.id !== '' && !isSafeId_(String(inc.id))) {
            return jsonResponse_({ ok: false, error: 'ID tài khoản không hợp lệ.' }, callback);
          }
          if (inc.memberId !== undefined && inc.memberId !== '' && !isSafeId_(String(inc.memberId))) {
            return jsonResponse_({ ok: false, error: 'memberId trong tài khoản không hợp lệ.' }, callback);
          }
          if (inc.avatarUrl !== undefined && !isSafeImageUrl_(inc.avatarUrl)) {
            return jsonResponse_({ ok: false, error: 'Ảnh đại diện tài khoản không hợp lệ.' }, callback);
          }

          const existing = curById[inc.id] || curByUser[String(inc.username || '').trim().toLowerCase()];
          if (existing && existing.id) seenExistingIds[existing.id] = true;

          // N2: Kiểm tra nghiêm ngặt permissions (chặn giá trị 1, "true", khóa quyền lạ)
          let cleanPerms = existing ? normalizePermissions_(existing.permissions, false).permissions : normalizePermissions_(null, false).permissions;
          if (inc.permissions !== undefined) {
            const pCheck = normalizePermissions_(inc.permissions, true);
            if (!pCheck.ok) {
              return jsonResponse_({ ok: false, error: pCheck.error }, callback);
            }
            cleanPerms = pCheck.permissions;
          }

          if (!actorIsSuper) {
            // Chặn tự nâng quyền Super Admin (kể cả gửi giá trị truthy như 1 / "true")
            if (Boolean(inc.isSuperAdmin) && (!existing || existing.isSuperAdmin !== true)) {
              return jsonResponse_({ ok: false, error: 'Không được phép nâng quyền lên Super Admin.' }, callback);
            }

            // N3: Không được sửa, đổi MK, đặt lại MK, khóa hoặc thay đổi quyền của tài khoản có quyền cao hơn mình
            if (existing && accountHasHigherPermThanActor_(existing, actor)) {
              const existPerms = normalizePermissions_(existing.permissions, false).permissions;
              const permsDiff = ALLOWED_PERMISSION_KEYS.some(function(k) { return cleanPerms[k] !== existPerms[k]; });
              const pwdChanged = Boolean(inc.password && String(inc.password).trim() && inc.password !== existing.password);
              const resetRequested = (inc.resetPasswordToDefault === true);
              const userChanged = inc.username !== undefined && String(inc.username).trim().toLowerCase() !== String(existing.username || '').trim().toLowerCase();
              const nameChanged = inc.displayName !== undefined && String(inc.displayName) !== String(existing.displayName || '');
              const roleChanged = inc.roleLabel !== undefined && String(inc.roleLabel) !== String(existing.roleLabel || '');
              const activeChanged = inc.active !== undefined && Boolean(inc.active !== false) !== Boolean(existing.active !== false);
              const lockChanged = inc.manualLocked !== undefined && Boolean(inc.manualLocked === true) !== Boolean(existing.manualLocked === true);
              const avatarChanged = inc.avatarUrl !== undefined && String(inc.avatarUrl || '') !== String(existing.avatarUrl || '');
              if (permsDiff || pwdChanged || resetRequested || userChanged || nameChanged || roleChanged || activeChanged || lockChanged || avatarChanged) {
                return jsonResponse_({ ok: false, error: 'Bạn không được sửa, đổi mật khẩu, đặt lại mật khẩu hoặc khóa tài khoản có quyền cao hơn quyền của mình.' }, callback);
              }
            } else {
              // N2/B01: Không ai được cấp quyền mà chính mình không có (cho cả tài khoản mới lẫn tài khoản hiện tại)
              for (let j = 0; j < ALLOWED_PERMISSION_KEYS.length; j++) {
                const pk = ALLOWED_PERMISSION_KEYS[j];
                if (cleanPerms[pk] === true && actorPerms[pk] !== true) {
                  return jsonResponse_({ ok: false, error: 'Bạn không thể cấp quyền (' + pk + ') mà chính bạn không có.' }, callback);
                }
              }
            }
          }

          // N6: Kiểm tra mật khẩu mạnh ở mọi đường tạo/đổi mật khẩu trên máy chủ
          if (inc.password !== undefined && String(inc.password).trim() !== '') {
            const rawPwd = String(inc.password).trim();
            const isExistingHash = (existing && rawPwd === existing.password);
            if (!isExistingHash) {
              const uForPwd = existing ? existing.username : inc.username;
              const mForPwd = (existing && existing.memberId) ? existing.username : '';
              const pStrCheck = validateStrongPassword_(rawPwd, uForPwd, mForPwd);
              if (!pStrCheck.ok) {
                return jsonResponse_({ ok: false, error: pStrCheck.error }, callback);
              }
            }
          } else if (!existing) {
            return jsonResponse_({ ok: false, error: 'Tài khoản mới bắt buộc phải có mật khẩu tối thiểu 8 ký tự.' }, callback);
          }

          const cleanCopy = Object.assign({}, inc, {
            isSuperAdmin: existing ? (existing.isSuperAdmin === true) : false,
            permissions: cleanPerms
          });
          normalizedIncoming.push(cleanCopy);
        }

        // N3: Chặn xóa (bỏ khỏi mảng gửi lên) bất kỳ tài khoản nào có quyền cao hơn người thao tác
        if (!actorIsSuper) {
          for (let i = 0; i < curAccs.length; i++) {
            const ex = curAccs[i];
            if (ex && ex.id && !seenExistingIds[ex.id] && accountHasHigherPermThanActor_(ex, actor)) {
              return jsonResponse_({ ok: false, error: 'Bạn không được phép xóa tài khoản có quyền cao hơn quyền của mình.' }, callback);
            }
          }
        }

        const updatedAccs = syncMemberAccountsServer_(curMems, normalizedIncoming, curAccs, true, actor);
        curAccs.forEach(function(oldAcc) {
          const nextAcc = updatedAccs.find(function(n) { return n.id === oldAcc.id; });
          const removed = !nextAcc;
          const deactivated = nextAcc && oldAcc.active !== false && nextAcc.active === false;
          const pwdChanged = nextAcc && nextAcc.password !== oldAcc.password;
          if (removed || deactivated || pwdChanged) {
            const newVer = revokeSessionsForAccount_(oldAcc.id, oldAcc.username);
            if (nextAcc) nextAcc.tokenVersion = newVer;
          }
        });
        writePartition_(ss, 'accounts', updatedAccs, actorLabel, nowStr);
        appendAuditLog_(ss, actorLabel, 'MANAGE_ACCOUNTS', 'Cập nhật danh sách tài khoản/phân quyền (' + updatedAccs.length + ' TK)');
        const meta = getGlobalMeta_(ss);
        let actorRefreshedSession = null;
        const actorAfter = updatedAccs.find(function(a) { return a.id === actor.id; });
        if (actorAfter && actorAfter.password !== actor.password) {
          actorRefreshedSession = issueSessionToken_(actorAfter, false, isMustChangePasswordRequired_(actorAfter));
        }
        const respObj = {
          ok: true,
          accounts: updatedAccs.map(stripSensitiveAccountFields_),
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        };
        if (actorRefreshedSession) {
          respObj.sessionToken = actorRefreshedSession.token;
          respObj.expiresAt = actorRefreshedSession.expiresAt;
          respObj.mustChangePassword = actorRefreshedSession.mustChangePassword;
        }
        return jsonResponse_(respObj, callback);
      }

      // --- 4.8 Xóa thành viên (thường) ---
      if (opType === 'DELETE_MEMBER') {
        if (!hasPermission('manageMembers')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền xóa thành viên.' }, callback);
        }
        const memberId = String(opPayload.memberId || '').trim();
        if (!memberId) return jsonResponse_({ ok: false, error: 'Thiếu ID thành viên cần xóa.' }, callback);

        const members = readPartition_(ss, 'members') || [];
        const targetMem = members.find(function(m) { return m.id === memberId; });
        if (!targetMem) return jsonResponse_({ ok: false, error: 'Không tìm thấy thành viên trên hệ thống.' }, callback);

        // B07: Xóa mềm (chuyển trạng thái sang "Rời CLB", giữ nguyên toàn bộ điểm & nhật ký để khôi phục được; xóa vĩnh viễn bắt buộc qua PURGE_MEMBER có mật khẩu)
        const nextMembers = members.map(function(m) {
          if (m.id !== memberId) return m;
          const hist = Array.isArray(m.statusHistory) ? m.statusHistory.slice() : [];
          hist.push({
            date: nowStr.slice(0, 10),
            type: 'Rời CLB',
            reason: 'Chuyển sang Rời CLB / Xóa mềm (giữ điểm) bởi ' + actorLabel
          });
          return Object.assign({}, m, { memberType: 'Rời CLB', inAveragePool: false, statusHistory: hist });
        });
        const delTargetMssv = String(targetMem.mssv || '').trim().toUpperCase();
        const delAccs = readPartition_(ss, 'accounts') || [];
        let delAccChanged = false;
        delAccs.forEach(function(a) {
          if (!a.isSuperAdmin && (a.memberId === memberId || String(a.username || '').trim().toUpperCase() === delTargetMssv)) {
            a.active = false;
            a.tokenVersion = revokeSessionsForAccount_(a.id, a.username);
            delAccChanged = true;
          }
        });
        if (delAccChanged) writePartition_(ss, 'accounts', delAccs, actorLabel, nowStr);
        writePartition_(ss, 'members', nextMembers, actorLabel, nowStr);
        syncReadableMembersSheet_(ss, nextMembers);
        appendAuditLog_(ss, actorLabel, 'DELETE_MEMBER', 'Xóa mềm (chuyển Rời CLB, giữ điểm) TV: ' + targetMem.name + ' (' + targetMem.mssv + ')');
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          softDeleted: true,
          members: nextMembers,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.9 Xóa vĩnh viễn thành viên + xác thực mật khẩu thật trên server ---
      if (opType === 'PURGE_MEMBER') {
        if (!hasPermission('manageMembers')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền xóa vĩnh viễn thành viên.' }, callback);
        }
        const memberId = String(opPayload.memberId || '').trim();
        const verifyPwd = String(opPayload.password || '').trim();
        if (!memberId || !verifyPwd) {
          return jsonResponse_({ ok: false, error: 'Vui lòng nhập đầy đủ mật khẩu xác thực.' }, callback);
        }
        const sLock = checkSensitiveVerifyLockout_(actor.id);
        if (sLock.locked) {
          return jsonResponse_({ ok: false, locked: true, sessionExpired: true, error: 'Tài khoản tạm khóa xác thực mật khẩu. Vui lòng thử lại sau ' + sLock.remainingSec + ' giây.' }, callback);
        }
        if (!verifyPassword_(verifyPwd, actor.password)) {
          const fail = recordSensitiveVerifyFailure_(ss, actor, 'PURGE_MEMBER');
          const msg = fail.locked
            ? 'Nhập sai mật khẩu xác thực ' + MAX_SENSITIVE_FAIL_ATTEMPTS + ' lần. Phiên đã bị thu hồi và khóa 10 phút.'
            : 'Mật khẩu xác thực không chính xác (còn ' + fail.remainingAttempts + ' lần thử).';
          return jsonResponse_({ ok: false, locked: fail.locked, sessionExpired: fail.locked, error: msg }, callback);
        }
        clearSensitiveVerifyFailures_(actor.id);

        const members = readPartition_(ss, 'members') || [];
        const targetMem = members.find(function(m) { return m.id === memberId; });
        if (!targetMem) return jsonResponse_({ ok: false, error: 'Không tìm thấy thành viên cần xóa.' }, callback);

        const targetMssv = String(targetMem.mssv || '').trim().toUpperCase();
        const nextMembers = members.filter(function(m) { return m.id !== memberId; });
        const logs = readPartition_(ss, 'logs') || [];
        const nextLogs = logs.filter(function(l) { return l.memberId !== memberId; });
        const sessions = readPartition_(ss, 'attendanceSessions') || [];
        const nextSessions = sessions.map(function(sess) {
          return Object.assign({}, sess, {
            records: Array.isArray(sess.records) ? sess.records.filter(function(r) { return r.memberId !== memberId; }) : []
          });
        });
        const curAccs = readPartition_(ss, 'accounts') || [];
        const nextAccs = curAccs.filter(function(a) {
          const removeIt = !a.isSuperAdmin && (a.memberId === memberId || String(a.username || '').trim().toUpperCase() === targetMssv);
          if (removeIt) revokeSessionsForAccount_(a.id, a.username);
          return !removeIt;
        });

        writePartition_(ss, 'members', nextMembers, actorLabel, nowStr);
        writePartition_(ss, 'logs', nextLogs, actorLabel, nowStr);
        writePartition_(ss, 'attendanceSessions', nextSessions, actorLabel, nowStr);
        writePartition_(ss, 'accounts', nextAccs, actorLabel, nowStr);
        syncReadableMembersSheet_(ss, nextMembers);
        syncReadableLogsSheet_(ss, nextMembers, nextLogs);
        appendAuditLog_(ss, actorLabel, 'PURGE_MEMBER', 'Xóa vĩnh viễn TV: ' + targetMem.name + ' (' + targetMem.mssv + ')');
        maybeHourlyDriveBackup_(ss, nowStr, true);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          members: nextMembers,
          logs: getActiveLogs_(nextLogs),
          attendanceSessions: nextSessions,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.10 Tự cập nhật hồ sơ cá nhân (ảnh đại diện) ---
      if (opType === 'UPDATE_PROFILE') {
        const avatarUrl = opPayload.avatarUrl !== undefined ? String(opPayload.avatarUrl || '').trim() : undefined;
        if (avatarUrl !== undefined && !isSafeImageUrl_(avatarUrl)) {
          return jsonResponse_({ ok: false, error: 'Định dạng ảnh đại diện không hợp lệ hoặc không an toàn.' }, callback);
        }
        if (avatarUrl && avatarUrl.length > 180000) {
          return jsonResponse_({ ok: false, error: 'Ảnh đại diện quá lớn. Vui lòng chọn ảnh nhỏ hơn.' }, callback);
        }
        const accounts = readPartition_(ss, 'accounts') || [];
        const idx = accounts.findIndex(function(a) { return a.id === actor.id; });
        if (idx < 0) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy tài khoản trên hệ thống.' }, callback);
        }
        if (avatarUrl !== undefined) {
          accounts[idx].avatarUrl = avatarUrl;
        }
        if (opPayload.allowPublicHistory !== undefined) {
          accounts[idx].allowPublicHistory = (opPayload.allowPublicHistory === true);
        }
        writePartition_(ss, 'accounts', accounts, actorLabel, nowStr);
        appendAuditLog_(ss, actorLabel, 'UPDATE_PROFILE', avatarUrl ? 'Cập nhật ảnh đại diện cá nhân' : 'Xóa ảnh đại diện cá nhân');
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          user: stripSensitiveAccountFields_(accounts[idx]),
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }


      // --- 4.11 QUỸ CLB: THÊM KHOẢN THU / CHI (có tùy chọn upload hóa đơn lên Google Drive) ---
      if (opType === 'ADD_FUND_TX') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền quản lý quỹ CLB.' }, callback);
        }
        const rawTx = opPayload.tx;
        if (!rawTx || typeof rawTx !== 'object') {
          return jsonResponse_({ ok: false, error: 'Thiếu dữ liệu phiếu thu/chi.' }, callback);
        }
        const curSettings = readPartition_(ss, 'settings') || {};
        const curMembers = readPartition_(ss, 'members') || [];
        const hasUpload = Boolean(opPayload.receiptUpload && opPayload.receiptUpload.base64);

        const candidate = Object.assign({}, rawTx);
        if (!String(candidate.note || '').trim() && (hasUpload || String(candidate.receiptUrl || '').trim())) {
          candidate.note = 'Đính kèm hóa đơn / chứng từ';
        }
        if (!String(candidate.note || '').trim()) {
          return jsonResponse_({ ok: false, error: 'Vui lòng nhập ghi chú / minh chứng hoặc đính kèm ảnh hóa đơn.' }, callback);
        }
        const valTx = validateAndNormalizeFundTx_(candidate, actor.displayName || actor.username, true);
        if (!valTx.ok) {
          return jsonResponse_({ ok: false, error: valTx.error }, callback);
        }
        const newTx = valTx.tx;

        if (newTx.memberId) {
          const memObj = curMembers.find(function(m) { return m && m.id === newTx.memberId; });
          if (!memObj) {
            return jsonResponse_({ ok: false, error: 'Thành viên được chọn không tồn tại trên hệ thống.' }, callback);
          }
          newTx.memberName = String(memObj.name || '').trim();
        }

        const txs = readPartition_(ss, 'fundTransactions') || [];
        if (newTx.type === 'in' && newTx.category === 'Quỹ tháng' && newTx.memberId && newTx.month) {
          const dupPaid = txs.some(function(x) {
            return x && !x.deletedAt && x.type === 'in' && x.category === 'Quỹ tháng' &&
              x.memberId === newTx.memberId && x.month === newTx.month;
          });
          if (dupPaid) {
            return jsonResponse_({ ok: false, error: 'Thành viên này đã được ghi nhận đóng quỹ tháng ' + newTx.month + '.' }, callback);
          }
        }

        if (hasUpload) {
          const upRes = saveFundReceiptToDrive_(curSettings, opPayload.receiptUpload, { date: newTx.date, type: newTx.type, amount: newTx.amount });
          if (!upRes.ok) {
            return jsonResponse_({ ok: false, error: upRes.error }, callback);
          }
          newTx.receiptFileId = upRes.fileId;
          newTx.receiptUrl = upRes.url;
          newTx.receiptName = upRes.name;
        }

        let curCfg = getFundConfigOrDefault_(ss);
        let cfgChanged = false;
        if (newTx.type === 'in' && newTx.category === 'Quỹ tháng' && newTx.memberId && newTx.month) {
          if (curCfg.exemptByMonth && Array.isArray(curCfg.exemptByMonth[newTx.month])) {
            const filteredEx = curCfg.exemptByMonth[newTx.month].filter(function(id) { return id !== newTx.memberId; });
            if (filteredEx.length !== curCfg.exemptByMonth[newTx.month].length) {
              curCfg.exemptByMonth[newTx.month] = filteredEx;
              cfgChanged = true;
            }
          }
        }

        if (!txs.some(function(x) { return x && x.id === newTx.id; })) {
          txs.unshift(newTx);
        }
        writePartition_(ss, 'fundTransactions', txs, actorLabel, nowStr);
        if (cfgChanged) writePartition_(ss, 'fundConfig', curCfg, actorLabel, nowStr);
        const activeTxs = getActiveFundTxs_(txs);
        syncReadableFundSheet_(ss, curMembers, activeTxs, curCfg);
        appendAuditLog_(ss, actorLabel, 'ADD_FUND_TX', (newTx.type === 'in' ? 'THU' : 'CHI') + ' ' + newTx.amount + 'đ | ' + newTx.category + (newTx.memberName ? (' | TV: ' + newTx.memberName) : '') + (newTx.receiptName ? ' | có hóa đơn Drive' : '') + ' | ' + newTx.note.slice(0, 120));
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          fundTransactions: activeTxs,
          fundConfig: curCfg,
          addedTxId: newTx.id,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.12 QUỸ CLB: ĐÁNH DẤU ĐÃ ĐÓNG QUỸ THÁNG HÀNG LOẠT ---
      if (opType === 'MARK_FUND_PAID_BATCH') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền quản lý quỹ CLB.' }, callback);
        }
        const memberIds = Array.isArray(opPayload.memberIds) ? opPayload.memberIds : [];
        const monthStr = String(opPayload.month || '').trim();
        const dateStr = String(opPayload.date || nowStr.slice(0, 10)).trim();
        if (memberIds.length === 0 || memberIds.length > 200) {
          return jsonResponse_({ ok: false, error: 'Danh sách thành viên đóng quỹ không hợp lệ (1–200).' }, callback);
        }
        if (!SAFE_MONTH_REGEX.test(monthStr) || !SAFE_DATE_REGEX.test(dateStr)) {
          return jsonResponse_({ ok: false, error: 'Tháng hoặc ngày ghi nhận không hợp lệ.' }, callback);
        }
        const curCfg = getFundConfigOrDefault_(ss);
        const curMembers = readPartition_(ss, 'members') || [];
        const memMap = {};
        curMembers.forEach(function(m) { if (m && m.id) memMap[m.id] = m; });
        const curSettings = readPartition_(ss, 'settings') || {};

        let amountNum = Number(opPayload.amount !== undefined && opPayload.amount !== '' ? opPayload.amount : curCfg.monthlyAmount);
        if (!isFinite(amountNum) || amountNum <= 0 || amountNum > 50000000) {
          return jsonResponse_({ ok: false, error: 'Số tiền quỹ tháng không hợp lệ.' }, callback);
        }
        amountNum = Math.round(amountNum);

        let sharedReceipt = { fileId: '', url: '', name: '' };
        if (opPayload.receiptUpload && opPayload.receiptUpload.base64) {
          const upRes = saveFundReceiptToDrive_(curSettings, opPayload.receiptUpload, { date: dateStr, type: 'in', amount: amountNum });
          if (!upRes.ok) return jsonResponse_({ ok: false, error: upRes.error }, callback);
          sharedReceipt = { fileId: upRes.fileId, url: upRes.url, name: upRes.name };
        } else if (opPayload.receiptUrl && String(opPayload.receiptUrl).trim()) {
          const ru = String(opPayload.receiptUrl).trim();
          if (!isSafeReceiptUrl_(ru)) return jsonResponse_({ ok: false, error: 'Link hóa đơn không hợp lệ.' }, callback);
          sharedReceipt.url = ru;
        }

        const txs = readPartition_(ss, 'fundTransactions') || [];
        const existingPaid = {};
        txs.forEach(function(x) {
          if (x && !x.deletedAt && x.type === 'in' && x.category === 'Quỹ tháng' && x.month === monthStr && x.memberId) {
            existingPaid[x.memberId] = true;
          }
        });

        const baseTs = Date.now();
        const extraNote = String(opPayload.note || '').trim().slice(0, 200);
        const monthParts = monthStr.split('-');
        const monthLabel = monthParts[1] + '/' + monthParts[0];
        const created = [];
        const createdIds = [];
        const seenInBatch = {};

        for (let i = 0; i < memberIds.length; i++) {
          const mid = String(memberIds[i] || '').trim();
          if (!mid || seenInBatch[mid] || existingPaid[mid]) continue;
          const memObj = memMap[mid];
          if (!memObj) continue;
          seenInBatch[mid] = true;
          const txId = 'ftx_dues_' + (baseTs + i) + '_' + Utilities.getUuid().slice(0, 5);
          createdIds.push(txId);
          created.push({
            id: txId,
            createdAt: baseTs + i,
            type: 'in',
            category: 'Quỹ tháng',
            amount: amountNum,
            date: dateStr,
            month: monthStr,
            memberId: mid,
            memberName: String(memObj.name || '').trim(),
            note: 'Đóng quỹ tháng ' + monthLabel + ' - ' + String(memObj.name || '') + ' (' + String(memObj.mssv || '') + ')' + (extraNote ? (' • ' + extraNote) : ''),
            receiptUrl: sharedReceipt.url,
            receiptFileId: sharedReceipt.fileId,
            receiptName: sharedReceipt.name,
            fromDues: true,
            createdBy: actor.displayName || actor.username
          });
        }

        if (created.length === 0) {
          return jsonResponse_({ ok: false, error: 'Các thành viên đã chọn đều đã đóng quỹ tháng ' + monthLabel + ' rồi.' }, callback);
        }

        let cfgChanged = false;
        if (curCfg.exemptByMonth && Array.isArray(curCfg.exemptByMonth[monthStr])) {
          const nextEx = curCfg.exemptByMonth[monthStr].filter(function(id) { return !seenInBatch[id]; });
          if (nextEx.length !== curCfg.exemptByMonth[monthStr].length) {
            curCfg.exemptByMonth[monthStr] = nextEx;
            cfgChanged = true;
          }
        }

        const nextTxs = created.concat(txs);
        writePartition_(ss, 'fundTransactions', nextTxs, actorLabel, nowStr);
        if (cfgChanged) writePartition_(ss, 'fundConfig', curCfg, actorLabel, nowStr);
        const activeTxs = getActiveFundTxs_(nextTxs);
        syncReadableFundSheet_(ss, curMembers, activeTxs, curCfg);
        appendAuditLog_(ss, actorLabel, 'MARK_FUND_PAID_BATCH', 'Đánh dấu đóng quỹ tháng ' + monthLabel + ': ' + created.length + ' TV × ' + amountNum + 'đ');
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          addedCount: created.length,
          createdIds: createdIds,
          fundTransactions: activeTxs,
          fundConfig: curCfg,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.13 QUỸ CLB: SỬA KHOẢN THU / CHI ---
      if (opType === 'UPDATE_FUND_TX') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền sửa phiếu quỹ.' }, callback);
        }
        const rawTx = opPayload.tx;
        if (!rawTx || !isSafeId_(String(rawTx.id || ''))) {
          return jsonResponse_({ ok: false, error: 'Thiếu ID phiếu quỹ hợp lệ cần sửa.' }, callback);
        }
        const txs = readPartition_(ss, 'fundTransactions') || [];
        const idx = txs.findIndex(function(x) { return x && x.id === String(rawTx.id).trim() && !x.deletedAt; });
        if (idx < 0) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy phiếu quỹ cần sửa.' }, callback);
        }
        const existingTx = txs[idx];
        const curSettings = readPartition_(ss, 'settings') || {};
        const curMembers = readPartition_(ss, 'members') || [];
        const hasUpload = Boolean(opPayload.receiptUpload && opPayload.receiptUpload.base64);

        const merged = {
          id: existingTx.id,
          createdAt: existingTx.createdAt,
          type: rawTx.type !== undefined ? rawTx.type : existingTx.type,
          category: rawTx.category !== undefined ? rawTx.category : existingTx.category,
          amount: rawTx.amount !== undefined ? rawTx.amount : existingTx.amount,
          date: rawTx.date !== undefined ? rawTx.date : existingTx.date,
          month: rawTx.month !== undefined ? rawTx.month : existingTx.month,
          memberId: rawTx.memberId !== undefined ? rawTx.memberId : existingTx.memberId,
          memberName: existingTx.memberName,
          note: rawTx.note !== undefined ? rawTx.note : existingTx.note,
          receiptUrl: opPayload.removeReceipt ? '' : (rawTx.receiptUrl !== undefined ? rawTx.receiptUrl : existingTx.receiptUrl),
          receiptFileId: opPayload.removeReceipt ? '' : existingTx.receiptFileId,
          receiptName: opPayload.removeReceipt ? '' : existingTx.receiptName,
          fromDues: existingTx.fromDues === true,
          createdBy: existingTx.createdBy
        };
        if (rawTx.receiptUrl !== undefined && rawTx.receiptUrl !== existingTx.receiptUrl && !hasUpload) {
          merged.receiptFileId = '';
          merged.receiptName = '';
        }
        if (!String(merged.note || '').trim() && (hasUpload || String(merged.receiptUrl || '').trim())) {
          merged.note = 'Đính kèm hóa đơn / chứng từ';
        }
        if (!String(merged.note || '').trim()) {
          return jsonResponse_({ ok: false, error: 'Vui lòng nhập ghi chú / minh chứng hoặc đính kèm hóa đơn.' }, callback);
        }
        const valTx = validateAndNormalizeFundTx_(merged, existingTx.createdBy || actor.displayName, false);
        if (!valTx.ok) return jsonResponse_({ ok: false, error: valTx.error }, callback);
        const updatedTx = valTx.tx;
        updatedTx.createdAt = existingTx.createdAt;
        updatedTx.createdBy = existingTx.createdBy;
        updatedTx.fromDues = existingTx.fromDues === true;

        if (updatedTx.memberId) {
          const memObj = curMembers.find(function(m) { return m && m.id === updatedTx.memberId; });
          if (!memObj) return jsonResponse_({ ok: false, error: 'Thành viên được chọn không tồn tại.' }, callback);
          updatedTx.memberName = String(memObj.name || '').trim();
        } else {
          updatedTx.memberName = '';
        }

        if (updatedTx.type === 'in' && updatedTx.category === 'Quỹ tháng' && updatedTx.memberId && updatedTx.month) {
          const dupPaid = txs.some(function(x, i) {
            return i !== idx && x && !x.deletedAt && x.type === 'in' && x.category === 'Quỹ tháng' &&
              x.memberId === updatedTx.memberId && x.month === updatedTx.month;
          });
          if (dupPaid) {
            return jsonResponse_({ ok: false, error: 'Thành viên này đã có phiếu đóng quỹ tháng ' + updatedTx.month + '.' }, callback);
          }
        }

        if (hasUpload) {
          const upRes = saveFundReceiptToDrive_(curSettings, opPayload.receiptUpload, { date: updatedTx.date, type: updatedTx.type, amount: updatedTx.amount });
          if (!upRes.ok) return jsonResponse_({ ok: false, error: upRes.error }, callback);
          updatedTx.receiptFileId = upRes.fileId;
          updatedTx.receiptUrl = upRes.url;
          updatedTx.receiptName = upRes.name;
        }

        txs[idx] = updatedTx;
        writePartition_(ss, 'fundTransactions', txs, actorLabel, nowStr);
        const activeTxs = getActiveFundTxs_(txs);
        syncReadableFundSheet_(ss, curMembers, activeTxs, getFundConfigOrDefault_(ss));
        appendAuditLog_(ss, actorLabel, 'UPDATE_FUND_TX', 'Sửa phiếu ' + updatedTx.id + ' | ' + (updatedTx.type === 'in' ? 'THU' : 'CHI') + ' ' + updatedTx.amount + 'đ | ' + updatedTx.category + ' | ' + updatedTx.note.slice(0, 100));
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          fundTransactions: activeTxs,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.14 QUỸ CLB: XÓA MỀM KHOẢN THU / CHI ---
      if (opType === 'DELETE_FUND_TX') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền xóa phiếu quỹ.' }, callback);
        }
        const txId = String(opPayload.txId || '').trim();
        const txs = readPartition_(ss, 'fundTransactions') || [];
        let foundTx = null;
        const nextTxs = txs.map(function(x) {
          if (x && x.id === txId && !x.deletedAt) {
            foundTx = x;
            return Object.assign({}, x, { deletedAt: nowStr, deletedBy: actorLabel });
          }
          return x;
        });
        if (!foundTx) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy phiếu quỹ cần xóa.' }, callback);
        }
        writePartition_(ss, 'fundTransactions', nextTxs, actorLabel, nowStr);
        const activeTxs = getActiveFundTxs_(nextTxs);
        syncReadableFundSheet_(ss, readPartition_(ss, 'members') || [], activeTxs, getFundConfigOrDefault_(ss));
        appendAuditLog_(ss, actorLabel, 'DELETE_FUND_TX', 'Xóa mềm phiếu ' + txId + ' | ' + (foundTx.type === 'in' ? 'THU' : 'CHI') + ' ' + foundTx.amount + 'đ | ' + foundTx.category + ' | ' + String(foundTx.note || '').slice(0, 100));
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          fundTransactions: activeTxs,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.15 QUỸ CLB: KHÔI PHỤC PHIẾU ĐÃ XÓA MỀM ---
      if (opType === 'RESTORE_FUND_TX') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền khôi phục phiếu quỹ.' }, callback);
        }
        const txId = String(opPayload.txId || '').trim();
        const txs = readPartition_(ss, 'fundTransactions') || [];
        const targetTx = txs.find(function(x) { return x && x.id === txId; });
        if (!targetTx) {
          return jsonResponse_({ ok: false, error: 'Không tìm thấy phiếu quỹ cần khôi phục.' }, callback);
        }
        if (targetTx.type === 'in' && targetTx.category === 'Quỹ tháng' && targetTx.memberId && targetTx.month) {
          const dupActive = txs.some(function(x) {
            return x && x.id !== txId && !x.deletedAt && x.type === 'in' && x.category === 'Quỹ tháng' &&
              x.memberId === targetTx.memberId && x.month === targetTx.month;
          });
          if (dupActive) {
            return jsonResponse_({ ok: false, error: 'Thành viên đã có phiếu đóng quỹ tháng ' + targetTx.month + ' đang hoạt động.' }, callback);
          }
        }
        const nextTxs = txs.map(function(x) {
          if (x && x.id === txId) {
            const copy = Object.assign({}, x);
            delete copy.deletedAt;
            delete copy.deletedBy;
            return copy;
          }
          return x;
        });
        writePartition_(ss, 'fundTransactions', nextTxs, actorLabel, nowStr);
        const activeTxs = getActiveFundTxs_(nextTxs);
        syncReadableFundSheet_(ss, readPartition_(ss, 'members') || [], activeTxs, getFundConfigOrDefault_(ss));
        appendAuditLog_(ss, actorLabel, 'RESTORE_FUND_TX', 'Khôi phục phiếu quỹ: ' + txId);
        maybeHourlyDriveBackup_(ss, nowStr, false);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          fundTransactions: activeTxs,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.16 QUỸ CLB: ĐÁNH DẤU MIỄN ĐÓNG / HỦY MIỄN THEO THÁNG ---
      if (opType === 'SET_FUND_EXEMPT') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền cập nhật miễn đóng quỹ.' }, callback);
        }
        const memberId = String(opPayload.memberId || '').trim();
        const monthStr = String(opPayload.month || '').trim();
        const exempt = opPayload.exempt === true;
        if (!SAFE_ID_REGEX.test(memberId) || !SAFE_MONTH_REGEX.test(monthStr)) {
          return jsonResponse_({ ok: false, error: 'Dữ liệu thành viên hoặc tháng không hợp lệ.' }, callback);
        }
        const curCfg = getFundConfigOrDefault_(ss);
        if (!curCfg.exemptByMonth || typeof curCfg.exemptByMonth !== 'object') curCfg.exemptByMonth = {};
        const arr = Array.isArray(curCfg.exemptByMonth[monthStr]) ? curCfg.exemptByMonth[monthStr].slice() : [];
        const hasIt = arr.indexOf(memberId) !== -1;
        if (exempt && !hasIt) arr.push(memberId);
        if (!exempt && hasIt) arr.splice(arr.indexOf(memberId), 1);
        if (arr.length > 0) curCfg.exemptByMonth[monthStr] = arr;
        else delete curCfg.exemptByMonth[monthStr];
        writePartition_(ss, 'fundConfig', curCfg, actorLabel, nowStr);
        appendAuditLog_(ss, actorLabel, 'SET_FUND_EXEMPT', (exempt ? 'Miễn đóng' : 'Bỏ miễn đóng') + ' quỹ tháng ' + monthStr + ' | TV: ' + memberId);
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          fundConfig: curCfg,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      // --- 4.17 QUỸ CLB: CÀI ĐẶT STK, MỨC THU, NGÀY THU ---
      if (opType === 'UPDATE_FUND_CONFIG') {
        if (!hasPermission('manageFund')) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền cài đặt thông tin quỹ.' }, callback);
        }
        const curCfg = getFundConfigOrDefault_(ss);
        const valCfg = validateAndNormalizeFundConfig_(opPayload.config || {}, curCfg);
        if (!valCfg.ok) {
          return jsonResponse_({ ok: false, error: valCfg.error }, callback);
        }
        const nextCfg = valCfg.config;
        writePartition_(ss, 'fundConfig', nextCfg, actorLabel, nowStr);
        appendAuditLog_(ss, actorLabel, 'UPDATE_FUND_CONFIG', 'Cập nhật cài đặt quỹ: ' + nextCfg.monthlyAmount + 'đ/tháng, ngày ' + nextCfg.dueDay + ', NH: ' + (nextCfg.bankName || '—') + ', STK: ' + (nextCfg.accountNumber || '—'));
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          fundConfig: nextCfg,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }

      const eventResp = handleEventOp_(ss, actor, actorLabel, opType, opPayload, nowStr, callback);
      if (eventResp) return eventResp;

      return jsonResponse_({ ok: false, error: 'Thao tác opType không được hỗ trợ: ' + opType }, callback);
    }

    // 5. ĐẨY PHÂN VÙNG CÓ KIỂM TRA BASE VERSION & CHỐNG GHI ĐÈ BẤT THƯỜNG
    if (action === 'PUSH_PARTITIONS' && payload.parts && typeof payload.parts === 'object') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi thực hiện thao tác.' }, callback);
      }
      const actor = auth.account;
      if (!actor.isSuperAdmin) {
        return jsonResponse_({ ok: false, error: 'Chỉ Super Admin mới được phép đẩy toàn bộ phân vùng dữ liệu.' }, callback);
      }
      const actorLabel = actor.displayName + ' (' + actor.username + ')';
      const metaBefore = getGlobalMeta_(ss);
      const clientBaseVer = (payload.clientBaseVersions && typeof payload.clientBaseVersions === 'object')
        ? payload.clientBaseVersions
        : ((payload.clientPartVersions && typeof payload.clientPartVersions === 'object') ? payload.clientPartVersions : {});
      const incoming = payload.parts;

      // Kiểm tra baseVersion trước khi ghi
      if (!payload.forceOverwrite) {
        const conflictParts = [];
        Object.keys(incoming).forEach(function(p) {
          const sVer = Number(metaBefore.partVersions[p]) || 0;
          const cVer = Number(clientBaseVer[p]) || 0;
          if (sVer > 0 && cVer > 0 && sVer !== cVer) {
            conflictParts.push(p + ' (máy bạn v' + cVer + ' < server v' + sVer + ')');
          }
        });
        if (conflictParts.length > 0) {
          notifyBcnAlert_(ss, 'Từ chối ghi đè do lệch phiên bản', actorLabel + ' cố ghi đè các phân vùng cũ: ' + conflictParts.join(', '));
          return jsonResponse_({
            ok: false,
            conflict: true,
            conflictParts: conflictParts,
            error: 'Dữ liệu trên máy đã cũ so với máy chủ (' + conflictParts.join('; ') + '). Hệ thống từ chối ghi đè để bảo toàn dữ liệu mới nhất.'
          }, callback);
        }
      }

      // Kiểm tra phân quyền chi tiết & bất thường dữ liệu trước khi ghi
      const hasPartPerm_ = function(partName) {
        if (actor.isSuperAdmin) return true;
        const pm = actor.permissions || {};
        if (partName === 'members') return Boolean(pm.manageMembers);
        if (partName === 'logs') return Boolean(pm.addP || pm.addR || pm.addD || pm.deleteLogs || pm.attendance);
        if (partName === 'attendanceSessions') return Boolean(pm.attendance);
        if (partName === 'settings') return Boolean(pm.manageSettings);
        if (partName === 'accounts') return Boolean(pm.manageAccounts);
        if (partName === 'fundTransactions' || partName === 'fundConfig') return Boolean(pm.manageFund);
        if (partName === 'events') return Boolean(pm.manageEvents);
        return false;
      };
      const partsToWrite = {};
      for (const p of Object.keys(incoming)) {
        if (!hasPartPerm_(p)) {
          return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền ghi phân vùng: ' + p + '.' }, callback);
        }
        const check = validateAntiCorruption_(ss, p, incoming[p], Boolean(payload.allowBulkShrink));
        if (!check.ok) {
          notifyBcnAlert_(ss, 'Chặn ghi dữ liệu bất thường (' + p + ')', actorLabel + ': ' + check.reason);
          return jsonResponse_({ ok: false, error: check.reason }, callback);
        }
        partsToWrite[p] = incoming[p];
      }

      const nowStr = new Date().toISOString();

      const ppVal = validateBulkDataset_(
        Array.isArray(partsToWrite.members) ? partsToWrite.members : null,
        Array.isArray(partsToWrite.logs) ? partsToWrite.logs : null,
        Array.isArray(partsToWrite.attendanceSessions) ? partsToWrite.attendanceSessions : null,
        (partsToWrite.settings && typeof partsToWrite.settings === 'object') ? partsToWrite.settings : null,
        readPartition_(ss, 'settings') || {}
      );
      if (!ppVal.ok) {
        return jsonResponse_({ ok: false, error: 'Dữ liệu phân vùng không hợp lệ: ' + ppVal.error }, callback);
      }
      if (Array.isArray(partsToWrite.members)) partsToWrite.members = ppVal.members;
      if (Array.isArray(partsToWrite.logs)) partsToWrite.logs = ppVal.logs;
      if (Array.isArray(partsToWrite.attendanceSessions)) partsToWrite.attendanceSessions = ppVal.attendanceSessions;
      if (partsToWrite.settings && typeof partsToWrite.settings === 'object') partsToWrite.settings = ppVal.settings;

      if (Array.isArray(partsToWrite.members)) {
        writePartition_(ss, 'members', partsToWrite.members, actorLabel, nowStr);
        const latestAccounts = readPartition_(ss, 'accounts') || [];
        const syncedAccounts = syncMemberAccountsServer_(partsToWrite.members, [], latestAccounts, false);
        writePartition_(ss, 'accounts', syncedAccounts, actorLabel, nowStr);
        syncReadableMembersSheet_(ss, partsToWrite.members);
      }

      if (Array.isArray(partsToWrite.accounts)) {
        const latestAccounts = readPartition_(ss, 'accounts') || [];
        const currentMembers = Array.isArray(partsToWrite.members) ? partsToWrite.members : (readPartition_(ss, 'members') || []);
        const safeAccounts = syncMemberAccountsServer_(currentMembers, partsToWrite.accounts, latestAccounts, true, actor);
        writePartition_(ss, 'accounts', safeAccounts, actorLabel, nowStr);
      }

      if (Array.isArray(partsToWrite.logs)) {
        writePartition_(ss, 'logs', partsToWrite.logs, actorLabel, nowStr);
        const currentMembers = Array.isArray(partsToWrite.members) ? partsToWrite.members : (readPartition_(ss, 'members') || []);
        syncReadableLogsSheet_(ss, currentMembers, partsToWrite.logs);
      }

      if (Array.isArray(partsToWrite.attendanceSessions)) {
        writePartition_(ss, 'attendanceSessions', partsToWrite.attendanceSessions, actorLabel, nowStr);
      }

      if (partsToWrite.settings && typeof partsToWrite.settings === 'object') {
        writePartition_(ss, 'settings', partsToWrite.settings, actorLabel, nowStr);
      }

      if (partsToWrite.fundTransactions !== undefined || partsToWrite.fundConfig !== undefined) {
        const curFundCfg = getFundConfigOrDefault_(ss);
        const fVal = validateBulkFundDataset_(
          Array.isArray(partsToWrite.fundTransactions) ? partsToWrite.fundTransactions : null,
          (partsToWrite.fundConfig && typeof partsToWrite.fundConfig === 'object') ? partsToWrite.fundConfig : null,
          curFundCfg
        );
        if (!fVal.ok) {
          return jsonResponse_({ ok: false, error: fVal.error }, callback);
        }
        if (fVal.fundTransactions !== null) {
          writePartition_(ss, 'fundTransactions', fVal.fundTransactions, actorLabel, nowStr);
          const curMemsF = Array.isArray(partsToWrite.members) ? partsToWrite.members : (readPartition_(ss, 'members') || []);
          syncReadableFundSheet_(ss, curMemsF, getActiveFundTxs_(fVal.fundTransactions), fVal.fundConfig || curFundCfg);
        }
        if (fVal.fundConfig !== null) {
          writePartition_(ss, 'fundConfig', fVal.fundConfig, actorLabel, nowStr);
        }
      }

      if (Array.isArray(partsToWrite.events)) {
        writePartition_(ss, 'events', partsToWrite.events, actorLabel, nowStr);
        syncReadableEventsSheet_(ss, partsToWrite.events);
      }

      appendAuditLog_(ss, actorLabel, 'PUSH_PARTITIONS', 'Cập nhật phân vùng: ' + Object.keys(partsToWrite).join(', '));

      const meta = getGlobalMeta_(ss);
      let driveStatus = '';
      if (payload.triggerBackup) {
        driveStatus = backupPartitionedToDrive_(ss, nowStr);
      }

      return jsonResponse_({
        ok: true,
        updatedAt: nowStr,
        version: meta.version,
        partVersions: meta.partVersions,
        partTimestamps: meta.partTimestamps,
        driveBackup: driveStatus
      }, callback);
    }

    // 6. ĐẨY TOÀN BỘ DỮ LIỆU (CHỈ SUPER ADMIN & CÓ KIỂM TRA BẤT THƯỜNG)
    if (action === 'PUSH_STATE' && payload.data) {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi thực hiện thao tác.' }, callback);
      }
      const actor = auth.account;
      if (!actor.isSuperAdmin) {
        return jsonResponse_({ ok: false, error: 'Chỉ Super Admin mới được phép đồng bộ toàn bộ trạng thái.' }, callback);
      }

      const d = payload.data;
      for (const p of ['members', 'logs']) {
        const chk = validateAntiCorruption_(ss, p, d[p], Boolean(payload.allowBulkShrink));
        if (!chk.ok) {
          notifyBcnAlert_(ss, 'Chặn PUSH_STATE bất thường (' + p + ')', actor.displayName + ': ' + chk.reason);
          return jsonResponse_({ ok: false, error: chk.reason }, callback);
        }
      }

      const psVal = validateBulkDataset_(
        d.members || [],
        d.logs || [],
        d.attendanceSessions || [],
        d.settings || {},
        readPartition_(ss, 'settings') || {}
      );
      if (!psVal.ok) {
        return jsonResponse_({ ok: false, error: 'Dữ liệu đẩy lên không hợp lệ: ' + psVal.error }, callback);
      }
      const nowStr = new Date().toISOString();
      const actorLabel = actor.displayName + ' (' + actor.username + ')';
      const serverAccounts = readPartition_(ss, 'accounts') || [];
      const mergedAccounts = syncMemberAccountsServer_(psVal.members, d.accounts || [], serverAccounts, true, actor);

      writePartition_(ss, 'members', psVal.members, actorLabel, nowStr);
      writePartition_(ss, 'logs', psVal.logs, actorLabel, nowStr);
      writePartition_(ss, 'attendanceSessions', psVal.attendanceSessions, actorLabel, nowStr);
      writePartition_(ss, 'accounts', mergedAccounts, actorLabel, nowStr);
      writePartition_(ss, 'settings', psVal.settings, actorLabel, nowStr);

      if (Array.isArray(d.fundTransactions) || (d.fundConfig && typeof d.fundConfig === 'object')) {
        const curFCfg = getFundConfigOrDefault_(ss);
        const fChk = validateBulkFundDataset_(
          Array.isArray(d.fundTransactions) ? d.fundTransactions : null,
          (d.fundConfig && typeof d.fundConfig === 'object') ? d.fundConfig : null,
          curFCfg
        );
        if (!fChk.ok) return jsonResponse_({ ok: false, error: fChk.error }, callback);
        if (fChk.fundTransactions !== null) {
          writePartition_(ss, 'fundTransactions', fChk.fundTransactions, actorLabel, nowStr);
          syncReadableFundSheet_(ss, psVal.members, getActiveFundTxs_(fChk.fundTransactions), fChk.fundConfig || curFCfg);
        }
        if (fChk.fundConfig !== null) {
          writePartition_(ss, 'fundConfig', fChk.fundConfig, actorLabel, nowStr);
        }
      }

      if (Array.isArray(d.events)) {
        writePartition_(ss, 'events', d.events, actorLabel, nowStr);
        syncReadableEventsSheet_(ss, d.events);
      }

      syncReadableMembersSheet_(ss, psVal.members);
      syncReadableLogsSheet_(ss, psVal.members, psVal.logs);

      appendAuditLog_(ss, actorLabel, 'PUSH_STATE', 'Đồng bộ toàn bộ hệ thống');
      const driveStatus = backupPartitionedToDrive_(ss, nowStr);
      if (String(driveStatus).indexOf('ERR:') === 0) {
        notifyBcnAlert_(ss, 'Lỗi sao lưu Drive', driveStatus);
      }

      const meta = getGlobalMeta_(ss);
      return jsonResponse_({
        ok: true,
        updatedAt: nowStr,
        version: meta.version,
        partVersions: meta.partVersions,
        partTimestamps: meta.partTimestamps,
        driveBackup: driveStatus
      }, callback);
    }

    // 7. DANH SÁCH SNAPSHOT & KHÔI PHỤC TỪ DRIVE (CHỈ SUPER ADMIN)
    if (action === 'LIST_BACKUPS' || action === 'RESTORE_BACKUP') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi thực hiện thao tác.' }, callback);
      }
      if (!auth.account.isSuperAdmin) {
        return jsonResponse_({ ok: false, error: 'Chỉ Super Admin mới có quyền quản lý/khôi phục bản sao lưu.' }, callback);
      }
      const settings = readPartition_(ss, 'settings') || {};
      const folderId = extractDriveFolderId_(getConfiguredDriveFolderUrl_(settings));
      if (!folderId) return jsonResponse_({ ok: false, error: 'Chưa cấu hình thư mục Google Drive hợp lệ.' }, callback);

      const rootFolder = DriveApp.getFolderById(folderId);
      if (action === 'LIST_BACKUPS') {
        const list = [];
        const subIter = rootFolder.getFolders();
        while (subIter.hasNext()) {
          const df = subIter.next();
          const files = df.getFiles();
          while (files.hasNext()) {
            const fl = files.next();
            if (fl.getName().endsWith('.json')) {
              list.push({
                id: fl.getId(),
                folder: df.getName(),
                name: fl.getName(),
                updatedAt: fl.getLastUpdated().toISOString()
              });
            }
          }
        }
        list.sort(function(a, b) { return b.updatedAt.localeCompare(a.updatedAt); });
        return jsonResponse_({ ok: true, backups: list.slice(0, 50) }, callback);
      }

      if (action === 'RESTORE_BACKUP') {
        const fileId = String(payload.fileId || '').trim();
        if (!fileId) return jsonResponse_({ ok: false, error: 'Thiếu fileId cần khôi phục.' }, callback);
        const file = DriveApp.getFileById(fileId);
        let isInsideBackupRoot = false;
        try {
          const parents = file.getParents();
          while (parents.hasNext()) {
            const pFolder = parents.next();
            if (pFolder.getId() === rootFolder.getId()) { isInsideBackupRoot = true; break; }
            const gParents = pFolder.getParents();
            while (gParents.hasNext()) {
              if (gParents.next().getId() === rootFolder.getId()) { isInsideBackupRoot = true; break; }
            }
            if (isInsideBackupRoot) break;
          }
        } catch (parentErr) { isInsideBackupRoot = false; }
        if (!isInsideBackupRoot) {
          return jsonResponse_({ ok: false, error: 'Tệp sao lưu không nằm trong thư mục sao lưu hợp lệ của hệ thống.' }, callback);
        }
        const parsed = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
        const bData = parsed.data || parsed;
        if (!Array.isArray(bData.members) || !Array.isArray(bData.logs)) {
          return jsonResponse_({ ok: false, error: 'File sao lưu không hợp lệ.' }, callback);
        }
        const rbVal = validateBulkDataset_(
          bData.members,
          bData.logs,
          bData.attendanceSessions || [],
          bData.settings || settings,
          settings
        );
        if (!rbVal.ok) {
          return jsonResponse_({ ok: false, error: 'File sao lưu chứa dữ liệu không hợp lệ: ' + rbVal.error }, callback);
        }
        const nowStr = new Date().toISOString();
        const actorLabel = auth.account.displayName + ' (' + auth.account.username + ')';
        const curAccs = readPartition_(ss, 'accounts') || [];
        const restoredAccs = syncMemberAccountsServer_(rbVal.members, bData.accounts || [], curAccs, true, auth.account);

        writePartition_(ss, 'members', rbVal.members, actorLabel, nowStr);
        writePartition_(ss, 'logs', rbVal.logs, actorLabel, nowStr);
        writePartition_(ss, 'attendanceSessions', rbVal.attendanceSessions, actorLabel, nowStr);
        writePartition_(ss, 'accounts', restoredAccs, actorLabel, nowStr);
        writePartition_(ss, 'settings', rbVal.settings, actorLabel, nowStr);

        if (Array.isArray(bData.fundTransactions) || (bData.fundConfig && typeof bData.fundConfig === 'object')) {
          const curFCfgR = getFundConfigOrDefault_(ss);
          const fChkR = validateBulkFundDataset_(
            Array.isArray(bData.fundTransactions) ? bData.fundTransactions : null,
            (bData.fundConfig && typeof bData.fundConfig === 'object') ? bData.fundConfig : null,
            curFCfgR
          );
          if (!fChkR.ok) return jsonResponse_({ ok: false, error: 'File sao lưu quỹ không hợp lệ: ' + fChkR.error }, callback);
          if (fChkR.fundTransactions !== null) {
            writePartition_(ss, 'fundTransactions', fChkR.fundTransactions, actorLabel, nowStr);
            syncReadableFundSheet_(ss, rbVal.members, getActiveFundTxs_(fChkR.fundTransactions), fChkR.fundConfig || curFCfgR);
          }
          if (fChkR.fundConfig !== null) {
            writePartition_(ss, 'fundConfig', fChkR.fundConfig, actorLabel, nowStr);
          }
        }

        if (Array.isArray(bData.events)) {
          writePartition_(ss, 'events', bData.events, actorLabel, nowStr);
          syncReadableEventsSheet_(ss, bData.events);
        }

        syncReadableMembersSheet_(ss, rbVal.members);
        syncReadableLogsSheet_(ss, rbVal.members, rbVal.logs);
        appendAuditLog_(ss, actorLabel, 'RESTORE_BACKUP', 'Khôi phục từ file: ' + file.getName());
        const meta = getGlobalMeta_(ss);
        return jsonResponse_({
          ok: true,
          updatedAt: nowStr,
          version: meta.version,
          partVersions: meta.partVersions,
          partTimestamps: meta.partTimestamps
        }, callback);
      }
    }

    // 8. XEM NHẬT KÝ THAO TÁC HỆ THỐNG (AUDIT_LOG) — CHỈ SUPER ADMIN
    if (action === 'LIST_AUDIT_LOG') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi thực hiện thao tác.' }, callback);
      }
      if (!auth.account.isSuperAdmin) {
        return jsonResponse_({ ok: false, error: 'Chỉ Super Admin mới có quyền xem nhật ký thao tác hệ thống.' }, callback);
      }
      const sh = getOrCreateSheet_(ss, AUDIT_SHEET_NAME);
      const lastRow = sh.getLastRow();
      if (lastRow < 2) {
        return jsonResponse_({ ok: true, logs: [] }, callback);
      }
      const maxRows = 200;
      const startRow = Math.max(2, lastRow - maxRows + 1);
      const numRows = lastRow - startRow + 1;
      const values = sh.getRange(startRow, 1, numRows, 4).getValues();
      const logs = [];
      for (let i = values.length - 1; i >= 0; i--) {
        const r = values[i];
        logs.push({
          time: String(r[0] || ''),
          actor: String(r[1] || ''),
          action: String(r[2] || ''),
          detail: String(r[3] || '')
        });
      }
      return jsonResponse_({ ok: true, logs: logs, total: lastRow - 1 }, callback);
    }

    // 9. CHỐT & CHUYỂN NĂM HỌC MỚI (SAO LƯU DRIVE + LÀM MỚI ĐIỂM) — CHỈ SUPER ADMIN
    if (action === 'ARCHIVE_AND_NEW_YEAR') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi thực hiện thao tác.' }, callback);
      }
      if (!auth.account.isSuperAdmin) {
        return jsonResponse_({ ok: false, error: 'Chỉ Super Admin mới có quyền chốt & chuyển năm học mới.' }, callback);
      }
      const sLock = checkSensitiveVerifyLockout_(auth.account.id);
      if (sLock.locked) {
        return jsonResponse_({ ok: false, locked: true, sessionExpired: true, error: 'Tài khoản tạm khóa xác thực mật khẩu. Vui lòng thử lại sau ' + sLock.remainingSec + ' giây.' }, callback);
      }
      const verifyPwd = String(payload.password || '').trim();
      const newYearLabel = String(payload.newYearLabel || '').trim();
      const incrementYear = Boolean(payload.incrementMemberYear);
      if (!verifyPwd || !verifyPassword_(verifyPwd, auth.account.password)) {
        const fail = recordSensitiveVerifyFailure_(ss, auth.account, 'ARCHIVE_AND_NEW_YEAR');
        const msg = fail.locked
          ? 'Nhập sai mật khẩu xác thực ' + MAX_SENSITIVE_FAIL_ATTEMPTS + ' lần. Phiên đã bị thu hồi và khóa 10 phút.'
          : 'Mật khẩu xác thực không chính xác (còn ' + fail.remainingAttempts + ' lần thử).';
        return jsonResponse_({ ok: false, locked: fail.locked, sessionExpired: fail.locked, error: msg }, callback);
      }
      clearSensitiveVerifyFailures_(auth.account.id);
      if (!newYearLabel) {
        return jsonResponse_({ ok: false, error: 'Vui lòng nhập tên năm học mới (VD: 2027 - 2028).' }, callback);
      }

      const nowStr = new Date().toISOString();
      const actorLabel = auth.account.displayName + ' (' + auth.account.username + ')';

      // 1) Sao lưu bản chốt cuối năm lên Drive vào thư mục năm học riêng (không tự xóa)
      const driveStatus = backupPartitionedToDrive_(ss, nowStr, { archiveYearLabel: newYearLabel });
      if (String(driveStatus).indexOf('OK:') !== 0) {
        notifyBcnAlert_(ss, 'Hủy chuyển năm học do lỗi sao lưu Drive', actorLabel + ': ' + driveStatus);
        return jsonResponse_({
          ok: false,
          error: 'Sao lưu Google Drive thất bại (' + driveStatus + '). Hệ thống đã hủy thao tác chuyển năm để bảo toàn dữ liệu.'
        }, callback);
      }

      // 2) Cập nhật năm học cho thành viên nếu được chọn
      const curMembers = readPartition_(ss, 'members') || [];
      const nextMembers = curMembers.map(function(m) {
        const copy = Object.assign({}, m);
        const locked = (copy.memberType === 'Rời CLB' || copy.memberType === 'Đình chỉ');
        if (incrementYear && !locked) {
          const curY = Number(copy.year) || 1;
          if (curY < 3) copy.year = curY + 1;
          if (copy.memberType === 'Chính thức') copy.eligibleForK = true;
        }
        return copy;
      });

      // 3) Cập nhật phụ đề năm học mới trong settings
      const curSettings = readPartition_(ss, 'settings') || {};
      const oldSub = String(curSettings.subtitle || 'Trường Cao đẳng Y tế Đồng Nai');
      let nextSub = oldSub;
      if (/Năm học\s+[^•|]+/i.test(oldSub)) {
        nextSub = oldSub.replace(/Năm học\s+[^•|]+/i, 'Năm học ' + newYearLabel);
      } else {
        nextSub = oldSub.trim() + ' • Năm học ' + newYearLabel;
      }
      const nextSettings = Object.assign({}, curSettings, { subtitle: nextSub, academicYear: newYearLabel });

      // 4) Làm mới logs và attendanceSessions cho năm học mới; QUỸ TIỀN kết chuyển số dư đầu kỳ!
      const curFundTxs = readPartition_(ss, 'fundTransactions') || [];
      const curFundCfg = getFundConfigOrDefault_(ss);
      const fundBal = computeFundBalance_(curFundTxs);
      const nextFundTxs = [];
      if (fundBal.balance !== 0) {
        nextFundTxs.push({
          id: 'ftx_open_' + Date.now(),
          createdAt: Date.now(),
          type: fundBal.balance > 0 ? 'in' : 'out',
          category: fundBal.balance > 0 ? 'Số dư đầu kỳ' : 'Chi khác',
          amount: Math.abs(fundBal.balance),
          date: nowStr.slice(0, 10),
          month: '',
          memberId: '',
          memberName: '',
          note: (fundBal.balance > 0 ? 'Kết chuyển số dư cuối năm cũ sang năm học ' : 'Kết chuyển số dư âm năm cũ sang năm học ') + newYearLabel,
          receiptUrl: '',
          receiptFileId: '',
          receiptName: '',
          fromDues: false,
          createdBy: actorLabel
        });
      }

      writePartition_(ss, 'members', nextMembers, actorLabel, nowStr);
      writePartition_(ss, 'logs', [], actorLabel, nowStr);
      writePartition_(ss, 'attendanceSessions', [], actorLabel, nowStr);
      writePartition_(ss, 'settings', nextSettings, actorLabel, nowStr);
      writePartition_(ss, 'fundTransactions', nextFundTxs, actorLabel, nowStr);

      const curEvents = readPartition_(ss, 'events') || [];
      const nextEvents = curEvents.filter(function(ev) {
        return ev && !ev.deletedAt && ev.type === 'long' && ev.status !== 'completed' && ev.status !== 'cancelled';
      });
      writePartition_(ss, 'events', nextEvents, actorLabel, nowStr);

      syncReadableMembersSheet_(ss, nextMembers);
      syncReadableLogsSheet_(ss, nextMembers, []);
      syncReadableFundSheet_(ss, nextMembers, nextFundTxs, curFundCfg);
      syncReadableEventsSheet_(ss, nextEvents);
      appendAuditLog_(
        ss,
        actorLabel,
        'ARCHIVE_AND_NEW_YEAR',
        'Chốt & chuyển sang Năm học ' + newYearLabel + (incrementYear ? ' (Có tăng năm học TV)' : '') + ' | Kết chuyển quỹ: ' + fundBal.balance + 'đ | Drive: ' + driveStatus
      );

      const meta = getGlobalMeta_(ss);
      return jsonResponse_({
        ok: true,
        driveBackup: driveStatus,
        updatedAt: nowStr,
        version: meta.version,
        partVersions: meta.partVersions,
        partTimestamps: meta.partTimestamps
      }, callback);
    }

    // 10. XEM ẢNH HÓA ĐƠN QUỸ LƯU RIÊNG TRÊN GOOGLE DRIVE (Admin, CTV BCN & Thủ quỹ)
    if (action === 'GET_FUND_RECEIPT') {
      const auth = verifyAndRenewSession_(ss, payload.sessionToken);
      if (!auth) {
        return jsonResponse_({ ok: false, sessionExpired: true, error: 'Phiên đăng nhập đã hết hạn.' }, callback);
      }
      if (auth.blockedMustChangePassword) {
        return jsonResponse_({ ok: false, mustChangePassword: true, error: 'Vui lòng đổi mật khẩu mặc định trước khi truy cập.' }, callback);
      }
      if (!hasFundViewAccess_(auth.account)) {
        return jsonResponse_({ ok: false, error: 'Tài khoản không có quyền xem chứng từ quỹ CLB.' }, callback);
      }
      const fileId = String(payload.fileId || '').trim();
      if (!isSafeId_(fileId)) {
        return jsonResponse_({ ok: false, error: 'ID tệp hóa đơn không hợp lệ.' }, callback);
      }
      const settings = readPartition_(ss, 'settings') || {};
      const folderRes = getOrCreateFundReceiptFolder_(settings);
      if (!folderRes.ok) {
        return jsonResponse_({ ok: false, error: folderRes.error }, callback);
      }
      try {
        const file = DriveApp.getFileById(fileId);
        let insideReceiptFolder = false;
        const parents = file.getParents();
        while (parents.hasNext()) {
          if (parents.next().getId() === folderRes.receiptFolder.getId()) {
            insideReceiptFolder = true;
            break;
          }
        }
        if (!insideReceiptFolder) {
          return jsonResponse_({ ok: false, error: 'Tệp không nằm trong thư mục hóa đơn quỹ của hệ thống.' }, callback);
        }
        const sizeBytes = file.getSize();
        const viewUrl = file.getUrl();
        if (sizeBytes > 4 * 1024 * 1024) {
          return jsonResponse_({ ok: false, tooLarge: true, viewUrl: viewUrl, error: 'Ảnh hóa đơn lớn hơn 4MB, vui lòng bấm "Mở trên Google Drive".' }, callback);
        }
        const blob = file.getBlob();
        const mime = blob.getContentType() || 'image/jpeg';
        if (ALLOWED_RECEIPT_MIMES.indexOf(mime.toLowerCase()) === -1) {
          return jsonResponse_({ ok: false, viewUrl: viewUrl, error: 'Định dạng tệp không hỗ trợ xem trước trực tiếp.' }, callback);
        }
        const b64 = Utilities.base64Encode(blob.getBytes());
        return jsonResponse_({
          ok: true,
          name: file.getName(),
          mimeType: mime,
          viewUrl: viewUrl,
          dataUrl: 'data:' + mime + ';base64,' + b64
        }, callback);
      } catch (e) {
        return jsonResponse_({ ok: false, error: 'Không thể đọc ảnh hóa đơn từ Google Drive: ' + String(e) }, callback);
      }
    }

    return jsonResponse_({ ok: false, error: 'Yêu cầu không hợp lệ hoặc thiếu xác thực.' }, callback);
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) }, e && e.parameter && e.parameter.callback);
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function buildAttendanceLogsServer_(sessionObj, approverName) {
  const generated = [];
  const attTs = Date.now();
  const type = String(sessionObj.type || 'Sinh hoạt định kỳ').trim();
  const title = String(sessionObj.title || '').trim();
  const date = String(sessionObj.date || '').trim();
  const sessionId = String(sessionObj.id || '');
  const records = Array.isArray(sessionObj.records) ? sessionObj.records : [];

  records.forEach(function(r) {
    if (!r || !r.memberId) return;
    const mid = String(r.memberId);
    const st = String(r.status || 'ontime');
    const lateMins = Number(r.lateMinutes) || 0;
    const reason = String(r.reason || '').trim().slice(0, 200);
    const excused = Boolean(r.excused);

    if (st === 'ontime') {
      generated.push({
        id: 'log_att_' + attTs + '_' + mid,
        createdAt: attTs,
        attendanceSessionId: sessionId,
        memberId: mid,
        group: 'P',
        code: 'S',
        points: 1,
        date: date,
        month: '',
        note: '[Điểm danh • ' + type + '] ' + title + ': Đúng giờ',
        approver: approverName,
        fromAttendance: true
      });
    } else if (st === 'late' && lateMins > 15) {
      generated.push({
        id: 'log_att_' + attTs + '_' + mid,
        createdAt: attTs,
        attendanceSessionId: sessionId,
        memberId: mid,
        group: 'D',
        code: 'L',
        points: 1,
        date: date,
        month: '',
        note: '[Điểm danh • ' + type + '] ' + title + ': Trễ ' + lateMins + ' phút (>15p)',
        approver: approverName,
        fromAttendance: true
      });
    } else if (st === 'absent' && !excused) {
      generated.push({
        id: 'log_att_' + attTs + '_' + mid,
        createdAt: attTs,
        attendanceSessionId: sessionId,
        memberId: mid,
        group: 'D',
        code: 'A',
        points: 1,
        date: date,
        month: '',
        note: '[Điểm danh • ' + type + '] ' + title + ': Vắng không phép' + (reason ? ' (' + reason + ')' : ''),
        approver: approverName,
        fromAttendance: true
      });
    }
  });
  return generated;
}

function isLogLinkedToAttendanceSession_(log, session) {
  if (!log || !session) return false;
  if (log.attendanceSessionId && session.id && String(log.attendanceSessionId) === String(session.id)) {
    return true;
  }
  if (log.fromAttendance && String(log.date || '') === String(session.date || '')) {
    const noteStr = String(log.note || '');
    const titleStr = String(session.title || '').trim();
    if (titleStr && noteStr.indexOf(titleStr) !== -1) {
      return true;
    }
  }
  return false;
}

function maybeHourlyDriveBackup_(ss, nowIso, forceNow) {
  try {
    const slotKey = 'CYD_V6_BKP_SLOT_' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd_HH');
    const cache = CacheService.getScriptCache();
    if (!forceNow && cache.get(slotKey)) {
      return 'SKIPPED_RECENT';
    }
    const status = backupPartitionedToDrive_(ss, nowIso);
    if (String(status).indexOf('OK:') === 0) {
      cache.put(slotKey, '1', 600);
    } else if (String(status).indexOf('ERR:') === 0) {
      notifyBcnAlert_(ss, 'Lỗi sao lưu Drive theo giờ', status);
    }
    return status;
  } catch (e) {
    return 'ERR:' + String(e);
  }
}

function backupPartitionedToDrive_(ss, nowIso, optOpts) {
  const opts = optOpts || {};
  const settings = readPartition_(ss, 'settings') || {};
  const folderInput = getConfiguredDriveFolderUrl_(settings);
  if (!folderInput) return 'NO_DRIVE_FOLDER_CONFIGURED';

  const fullData = {
    members: readPartition_(ss, 'members') || [],
    logs: readPartition_(ss, 'logs') || [],
    attendanceSessions: readPartition_(ss, 'attendanceSessions') || [],
    accounts: (readPartition_(ss, 'accounts') || []).map(stripSensitiveAccountFields_),
    settings: settings,
    fundTransactions: readPartition_(ss, 'fundTransactions') || [],
    fundConfig: getFundConfigOrDefault_(ss),
    events: readPartition_(ss, 'events') || []
  };
  return backupDailyJsonToDrive_(folderInput, fullData, nowIso, opts);
}

function extractDriveFolderId_(urlOrId) {
  const str = String(urlOrId || '').trim();
  if (!str) return '';
  const m1 = str.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (m1 && m1[1]) return m1[1];
  const m2 = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2 && m2[1]) return m2[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(str)) return str;
  return '';
}

function backupDailyJsonToDrive_(folderUrlOrId, data, nowIso, optOpts) {
  try {
    const opts = optOpts || {};
    const folderId = extractDriveFolderId_(folderUrlOrId);
    if (!folderId) return 'INVALID_FOLDER_URL';
    const rootFolder = DriveApp.getFolderById(folderId);
    const tz = 'Asia/Ho_Chi_Minh';
    const nowDate = new Date();
    const todayStr = Utilities.formatDate(nowDate, tz, 'yyyy-MM-dd');
    const stampStr = Utilities.formatDate(nowDate, tz, 'HHmmss');

    const backupPayload = {
      app: 'CLB_CYD_Media_Points_System',
      version: '13.0',
      exportedAt: nowIso,
      data: data
    };
    const prettyJson = JSON.stringify(backupPayload, null, 2);

    // Chốt năm học: lưu vào thư mục riêng theo năm học, KHÔNG đưa vào diện dọn 7 ngày
    if (opts.archiveYearLabel) {
      const safeLabel = String(opts.archiveYearLabel).replace(/[^A-Za-z0-9_-]+/g, '_');
      const yearFolderName = 'Nam_Hoc_' + safeLabel;
      const yIter = rootFolder.getFoldersByName(yearFolderName);
      const yearFolder = yIter.hasNext() ? yIter.next() : rootFolder.createFolder(yearFolderName);
      const archiveName = 'CHOT_NAM_' + safeLabel + '_' + todayStr + '_' + stampStr + '.json';
      yearFolder.createFile(archiveName, prettyJson, MimeType.PLAIN_TEXT);
      return 'OK:' + yearFolderName + '/' + archiveName;
    }

    // Lưu tự động: tên file có HHmmss để tránh ghi đè trong cùng giờ
    const dIter = rootFolder.getFoldersByName(todayStr);
    const dayFolder = dIter.hasNext() ? dIter.next() : rootFolder.createFolder(todayStr);
    const fileName = 'CYD_Media_Backup_' + todayStr + '_' + stampStr + '.json';
    dayFolder.createFile(fileName, prettyJson, MimeType.PLAIN_TEXT);

    // Chỉ dọn thư mục đúng định dạng ngày YYYY-MM-DD (giữ 7 ngày gần nhất)
    const allSubs = rootFolder.getFolders();
    const datedFolders = [];
    while (allSubs.hasNext()) {
      const f = allSubs.next();
      const name = f.getName();
      if (/^\d{4}-\d{2}-\d{2}$/.test(name)) {
        datedFolders.push({ name: name, folder: f });
      }
    }
    datedFolders.sort(function(a, b) { return b.name.localeCompare(a.name); });
    for (let i = 7; i < datedFolders.length; i++) {
      datedFolders[i].folder.setTrashed(true);
    }
    return 'OK:' + todayStr;
  } catch (e) {
    return 'ERR:' + String(e);
  }
}

function getOrCreateSheet_(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function syncReadableMembersSheet_(ss, members) {
  const shMem = getOrCreateSheet_(ss, 'Thanh_Vien');
  shMem.clearContents();
  const memRows = [['ID', 'Họ và tên', 'MSSV', 'Ngành học', 'Năm', 'Chức vụ', 'Loại TV', 'Đủ ĐK K', 'Xét ĐTB']];
  (members || []).forEach(function(m) {
    memRows.push([
      sanitizeSpreadsheetCell_(m.id),
      sanitizeSpreadsheetCell_(m.name),
      sanitizeSpreadsheetCell_(String(m.mssv || '')),
      sanitizeSpreadsheetCell_(m.major),
      Number(m.year) || 1,
      sanitizeSpreadsheetCell_(m.role),
      sanitizeSpreadsheetCell_(m.memberType),
      m.eligibleForK ? 'Có' : 'Không',
      m.inAveragePool ? 'Có' : 'Không'
    ]);
  });
  shMem.getRange(1, 1, memRows.length, memRows[0].length).setValues(memRows);
  // Định dạng cột MSSV (cột C) là dạng text (@) để không biến thành số
  shMem.getRange(2, 3, Math.max(1, memRows.length - 1), 1).setNumberFormat('@');
}

function syncReadableLogsSheet_(ss, members, logs) {
  const shLog = getOrCreateSheet_(ss, 'Nhat_Ky_Diem');
  shLog.clearContents();
  const memMap = {};
  (members || []).forEach(function(m) { memMap[m.id] = m.name; });
  const logRows = [['Ngày', 'Thành viên', 'Nhóm', 'Mã mục', 'Số điểm', 'Tháng', 'Ghi chú / Minh chứng', 'Người duyệt']];
  (logs || []).forEach(function(l) {
    if (!l || l.deletedAt) return;
    logRows.push([
      sanitizeSpreadsheetCell_(l.date),
      sanitizeSpreadsheetCell_(memMap[l.memberId] || l.memberId),
      sanitizeSpreadsheetCell_(l.group),
      sanitizeSpreadsheetCell_(l.code),
      (l.group === 'D' ? -1 : 1) * Number(l.points),
      sanitizeSpreadsheetCell_(l.month || ''),
      sanitizeSpreadsheetCell_(l.note),
      sanitizeSpreadsheetCell_(l.approver)
    ]);
  });
  shLog.getRange(1, 1, logRows.length, logRows[0].length).setValues(logRows);
}

function syncReadableFundSheet_(ss, members, fundTxs, fundConfig) {
  try {
    const sh = getOrCreateSheet_(ss, 'So_Quy');
    sh.clearContents();
    const memMap = {};
    (members || []).forEach(function(m) { if (m && m.id) memMap[m.id] = m.name; });
    const active = getActiveFundTxs_(fundTxs).slice().sort(function(a, b) {
      const cmp = String(a.date || '').localeCompare(String(b.date || ''));
      if (cmp !== 0) return cmp;
      return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
    });
    const rows = [['Ngày', 'Loại', 'Hạng mục', 'Số tiền (VNĐ)', 'Thành viên', 'Tháng quỹ', 'Tồn lũy kế (VNĐ)', 'Ghi chú / Minh chứng', 'Link Hóa đơn', 'Người ghi nhận']];
    let running = 0;
    active.forEach(function(t) {
      const amt = Math.round(Number(t.amount) || 0);
      running += (t.type === 'in' ? amt : -amt);
      rows.push([
        sanitizeSpreadsheetCell_(t.date),
        t.type === 'in' ? 'Thu' : 'Chi',
        sanitizeSpreadsheetCell_(t.category),
        t.type === 'in' ? amt : -amt,
        sanitizeSpreadsheetCell_(t.memberId ? (memMap[t.memberId] || t.memberName || t.memberId) : (t.memberName || '')),
        sanitizeSpreadsheetCell_(t.month || ''),
        running,
        sanitizeSpreadsheetCell_(t.note || ''),
        sanitizeSpreadsheetCell_(t.receiptUrl || ''),
        sanitizeSpreadsheetCell_(t.createdBy || '')
      ]);
    });
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    if (rows.length > 1) {
      sh.getRange(2, 4, rows.length - 1, 1).setNumberFormat('#,##0');
      sh.getRange(2, 7, rows.length - 1, 1).setNumberFormat('#,##0');
    }
  } catch (e) {}
}


// ==================== V13: LỊCH HOẠT ĐỘNG & SỰ KIỆN ====================
function syncReadableEventsSheet_(ss, events) {
  try {
    const sh = getOrCreateSheet_(ss, 'Lich_Hoat_Dong');
    sh.clearContents();
    const rows = [['ID', 'Tiêu đề', 'Loại', 'Bắt đầu', 'Kết thúc', 'Trạng thái', 'Số TV', 'Điểm P']];
    (events || []).forEach(function(ev) {
      if (!ev || ev.deletedAt) return;
      const pts = (ev.rewardPoints && ev.rewardPoints.enabled) ? Number(ev.rewardPoints.points || 0) : 0;
      rows.push([
        sanitizeSpreadsheetCell_(ev.id),
        sanitizeSpreadsheetCell_(ev.title),
        ev.type === 'long' ? 'Dài hạn' : 'Ngắn hạn',
        sanitizeSpreadsheetCell_(ev.startDate || ''),
        sanitizeSpreadsheetCell_(ev.endDate || ''),
        sanitizeSpreadsheetCell_(ev.status || 'open'),
        Array.isArray(ev.participants) ? ev.participants.length : 0,
        pts
      ]);
    });
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  } catch (e) {}
}

function findLinkedMemberForActor_(actor, members) {
  if (!actor) return null;
  const uname = String(actor.username || '').trim().toUpperCase();
  return (members || []).find(function(m) {
    return (actor.memberId && m.id === actor.memberId) ||
      (!actor.isSuperAdmin && String(m.mssv || '').trim().toUpperCase() === uname);
  }) || null;
}

function handleEventOp_(ss, actor, actorLabel, opType, opPayload, nowStr, callback) {
  const members = readPartition_(ss, 'members') || [];
  const events = readPartition_(ss, 'events') || [];

  if (opType === 'SAVE_EVENT') {
    if (!hasPermission_(actor, 'manageEvents')) {
      return jsonResponse_({ ok: false, error: 'Thiếu quyền manageEvents.' }, callback);
    }
    const raw = opPayload.event || {};
    const id = isSafeId_(String(raw.id || '')) ? String(raw.id).trim() : ('ev_' + Date.now());
    const idx = events.findIndex(function(x) { return x && x.id === id; });
    const prev = idx >= 0 ? events[idx] : null;
    const evObj = {
      id: id,
      title: String(raw.title || '').trim().slice(0, 200),
      type: raw.type === 'long' ? 'long' : 'short',
      startDate: String(raw.startDate || nowStr.slice(0, 10)),
      endDate: String(raw.endDate || raw.startDate || nowStr.slice(0, 10)),
      startTime: String(raw.startTime || ''),
      endTime: String(raw.endTime || ''),
      location: String(raw.location || '').trim().slice(0, 200),
      lead: String(raw.lead || (prev ? prev.lead : '') || '').trim().slice(0, 120),
      description: String(raw.description || '').trim().slice(0, 2000),
      referenceUrl: String(raw.referenceUrl || '').trim().slice(0, 300),
      milestones: Array.isArray(raw.milestones) ? raw.milestones : (prev ? prev.milestones : []),
      rewardPoints: raw.rewardPoints || (prev ? prev.rewardPoints : { enabled: true, group: 'P', code: 'E', points: 2 }),
      participants: Array.isArray(raw.participants) ? raw.participants : (prev ? prev.participants : []),
      status: ['draft', 'open', 'closed', 'completed', 'cancelled'].indexOf(raw.status) !== -1 ? raw.status : (prev ? prev.status : 'open'),
      completedAt: prev ? prev.completedAt : '',
      completedBy: prev ? prev.completedBy : '',
      pointsAwardedAt: prev ? prev.pointsAwardedAt : ''
    };
    if (!evObj.title) return jsonResponse_({ ok: false, error: 'Thiếu tên sự kiện.' }, callback);
    if (idx >= 0) events[idx] = evObj; else events.unshift(evObj);
    writePartition_(ss, 'events', events, actorLabel, nowStr);
    syncReadableEventsSheet_(ss, events);
    appendAuditLog_(ss, actorLabel, opType, 'Sự kiện: ' + evObj.title + ' (' + evObj.id + ')');
    const meta = getGlobalMeta_(ss);
    return jsonResponse_({ ok: true, events: events, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
  }

  if (opType === 'DELETE_EVENT') {
    if (!hasPermission_(actor, 'manageEvents')) return jsonResponse_({ ok: false, error: 'Thiếu quyền manageEvents.' }, callback);
    const eventId = String(opPayload.eventId || '');
    const nextEvents = events.filter(function(x) { return x && x.id !== eventId; });
    writePartition_(ss, 'events', nextEvents, actorLabel, nowStr);
    syncReadableEventsSheet_(ss, nextEvents);
    appendAuditLog_(ss, actorLabel, 'DELETE_EVENT', 'Xóa sự kiện: ' + eventId);
    const meta = getGlobalMeta_(ss);
    return jsonResponse_({ ok: true, events: nextEvents, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
  }

  if (opType === 'JOIN_EVENT' || opType === 'LEAVE_EVENT') {
    const eventId = String(opPayload.eventId || '');
    const idx = events.findIndex(function(x) { return x && x.id === eventId && !x.deletedAt; });
    if (idx < 0) return jsonResponse_({ ok: false, error: 'Không tìm thấy sự kiện.' }, callback);
    const ev = events[idx];
    const mem = findLinkedMemberForActor_(actor, members);
    if (!mem || mem.memberType === 'Rời CLB' || mem.memberType === 'Đình chỉ') {
      return jsonResponse_({ ok: false, error: 'Tài khoản không thuộc diện tham gia sự kiện.' }, callback);
    }
    ev.participants = Array.isArray(ev.participants) ? ev.participants.slice() : [];
    if (opType === 'JOIN_EVENT') {
      if (ev.status !== 'open') return jsonResponse_({ ok: false, error: 'Sự kiện không mở đăng ký.' }, callback);
      if (!ev.participants.some(function(p) { return p.memberId === mem.id; })) {
        ev.participants.push({
          memberId: mem.id, mssv: mem.mssv, name: mem.name,
          role: String(opPayload.role || 'Thành viên').trim().slice(0, 80),
          joinedAt: nowStr, joinedBy: actorLabel,
          attendanceStatus: 'ontime', lateMinutes: 0, excused: false, note: ''
        });
      }
    } else {
      ev.participants = ev.participants.filter(function(p) { return p.memberId !== mem.id; });
    }
    events[idx] = ev;
    writePartition_(ss, 'events', events, actorLabel, nowStr);
    syncReadableEventsSheet_(ss, events);
    const meta = getGlobalMeta_(ss);
    return jsonResponse_({ ok: true, events: events, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
  }

  if (opType === 'ADMIN_UPDATE_EVENT_MEMBERS') {
    if (!hasPermission_(actor, 'manageEvents')) return jsonResponse_({ ok: false, error: 'Thiếu quyền manageEvents.' }, callback);
    const eventId = String(opPayload.eventId || '');
    const idx = events.findIndex(function(x) { return x && x.id === eventId; });
    if (idx < 0) return jsonResponse_({ ok: false, error: 'Không tìm thấy sự kiện.' }, callback);
    const ev = events[idx];
    const memMap = {};
    members.forEach(function(m) { if (m && m.id) memMap[m.id] = m; });
    let list = Array.isArray(ev.participants) ? ev.participants.slice() : [];
    const removeIds = Array.isArray(opPayload.removeMemberIds) ? opPayload.removeMemberIds : [];
    if (removeIds.length > 0) {
      list = list.filter(function(p) { return removeIds.indexOf(p.memberId) === -1; });
    }
    const addIds = Array.isArray(opPayload.addMemberIds) ? opPayload.addMemberIds : [];
    const roleStr = String(opPayload.role || 'Thành viên').trim().slice(0, 80);
    addIds.forEach(function(mid) {
      const m = memMap[mid];
      if (!m || m.memberType === 'Rời CLB' || m.memberType === 'Đình chỉ') return;
      if (!list.some(function(p) { return p.memberId === mid; })) {
        list.push({
          memberId: m.id, mssv: m.mssv, name: m.name, role: roleStr,
          joinedAt: nowStr, joinedBy: actorLabel,
          attendanceStatus: 'ontime', lateMinutes: 0, excused: false, note: ''
        });
      }
    });
    ev.participants = list;
    events[idx] = ev;
    writePartition_(ss, 'events', events, actorLabel, nowStr);
    syncReadableEventsSheet_(ss, events);
    const meta = getGlobalMeta_(ss);
    return jsonResponse_({ ok: true, events: events, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
  }

  if (opType === 'SAVE_EVENT_ATTENDANCE') {
    if (!hasPermission_(actor, 'manageEvents') && !hasPermission_(actor, 'attendance')) {
      return jsonResponse_({ ok: false, error: 'Thiếu quyền điểm danh sự kiện.' }, callback);
    }
    const eventId = String(opPayload.eventId || '');
    const idx = events.findIndex(function(x) { return x && x.id === eventId; });
    if (idx < 0) return jsonResponse_({ ok: false, error: 'Không tìm thấy sự kiện.' }, callback);
    const recMap = {};
    (Array.isArray(opPayload.records) ? opPayload.records : []).forEach(function(r) {
      if (r && r.memberId) recMap[r.memberId] = r;
    });
    const ev = events[idx];
    ev.participants = (ev.participants || []).map(function(p) {
      const r = recMap[p.memberId];
      if (!r) return p;
      const st = ALLOWED_ATT_STATUSES.indexOf(r.status) !== -1 ? r.status : 'ontime';
      return Object.assign({}, p, {
        attendanceStatus: st,
        lateMinutes: Math.max(0, Number(r.lateMinutes) || 0),
        excused: r.excused === true || r.excused === 'yes',
        note: String(r.note || p.note || '').slice(0, 200)
      });
    });
    events[idx] = ev;
    writePartition_(ss, 'events', events, actorLabel, nowStr);
    const meta = getGlobalMeta_(ss);
    return jsonResponse_({ ok: true, events: events, updatedAt: nowStr, version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps }, callback);
  }

  if (opType === 'COMPLETE_EVENT') {
    if (!hasPermission_(actor, 'manageEvents')) return jsonResponse_({ ok: false, error: 'Thiếu quyền manageEvents.' }, callback);
    const eventId = String(opPayload.eventId || '');
    const idx = events.findIndex(function(x) { return x && x.id === eventId; });
    if (idx < 0) return jsonResponse_({ ok: false, error: 'Không tìm thấy sự kiện.' }, callback);
    const ev = events[idx];
    const reward = Object.assign({ enabled: true, group: 'P', code: 'E', points: 2 }, ev.rewardPoints || {});
    if (opPayload.pointCode) reward.code = String(opPayload.pointCode).trim();
    if (opPayload.points !== undefined) reward.points = Math.max(0, Number(opPayload.points) || 0);

    let logs = readPartition_(ss, 'logs') || [];
    const alreadyAwarded = Boolean(ev.pointsAwardedAt) || logs.some(function(l) {
      return l && !l.deletedAt && l.sourceEventId === ev.id;
    });

    const newLogs = [];
    if (!alreadyAwarded && reward.enabled && reward.points > 0) {
      const ts = Date.now();
      (ev.participants || []).forEach(function(p, i) {
        if (!p || !p.memberId || p.attendanceStatus === 'absent') return;
        newLogs.push({
          id: 'log_ev_' + ev.id + '_' + p.memberId + '_' + (ts + i),
          createdAt: ts + i,
          sourceEventId: ev.id,
          memberId: p.memberId,
          group: 'P',
          code: SAFE_CODE_REGEX.test(reward.code) ? reward.code : 'E',
          points: reward.points,
          date: ev.endDate || ev.startDate || nowStr.slice(0, 10),
          month: '',
          note: '[Sự kiện] ' + ev.title + (p.role ? ' (' + p.role + ')' : ''),
          approver: actor.displayName || actor.username,
          fromAttendance: false
        });
      });
      if (newLogs.length > 0) {
        logs = newLogs.concat(logs);
        writePartition_(ss, 'logs', logs, actorLabel, nowStr);
        syncReadableLogsSheet_(ss, members, getActiveLogs_(logs));
      }
      ev.pointsAwardedAt = nowStr;
    }

    ev.status = 'completed';
    ev.completedAt = nowStr;
    ev.completedBy = actorLabel;
    ev.rewardPoints = reward;
    events[idx] = ev;
    writePartition_(ss, 'events', events, actorLabel, nowStr);
    syncReadableEventsSheet_(ss, events);
    appendAuditLog_(ss, actorLabel, 'COMPLETE_EVENT', 'Kết thúc ' + ev.title + ' | +' + newLogs.length + ' log');
    const meta = getGlobalMeta_(ss);
    return jsonResponse_({
      ok: true, events: events, logs: getActiveLogs_(logs),
      awardedCount: newLogs.length, updatedAt: nowStr,
      version: meta.version, partVersions: meta.partVersions, partTimestamps: meta.partTimestamps
    }, callback);
  }
  return null;
}

function jsonResponse_(obj, optCallback) {
  const body = JSON.stringify(obj);
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
