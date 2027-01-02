// =========================================================================
// 1. HẰNG SỐ & DỮ LIỆU MẶC ĐỊNH
// =========================================================================
const STORAGE_KEY = 'cyd_media_points_system_v5';
const DEFAULT_CLOUD_API_URL = 'https://script.google.com/macros/s/AKfycbyT1WIFHIhHRiFd9PJzGlqmMg4FwVgWY8ttUu-Ys-p8rgTNd62-gn98cc2AXZOr8t_2Cg/exec'; // Dán URL Google Apps Script /exec vào đây nếu muốn cố định sẵn trong file HTML
const DEFAULT_DRIVE_FOLDER_URL = '';
const BASE_SCORE = 10;
const YEAR2_PRIORITY_MAJORS = ['Điều dưỡng', 'Hộ sinh', 'Y sĩ đa khoa'];

const THEME_PRESETS = [
  { id: 'teal',   name: 'Xanh Y tế',     color: '#0f766e' },
  { id: 'navy',   name: 'Xanh Navy',     color: '#1e3a8a' },
  { id: 'green',  name: 'Xanh Lá',       color: '#15803d' },
  { id: 'purple', name: 'Tím Sáng Tạo',  color: '#6d28d9' },
  { id: 'crimson',name: 'Đỏ Đô',         color: '#9f1239' },
  { id: 'orange', name: 'Cam Năng Động', color: '#c2410c' }
];

const PERMISSION_LABELS = {
  addP: 'Nhập điểm cộng (P)',
  addR: 'Nhập điểm BCN (R)',
  addD: 'Nhập điểm trừ (D)',
  manageMembers: 'Quản lý TV & Loại TV',
  attendance: 'Điểm danh',
  deleteLogs: 'Xóa nhật ký',
  manageSettings: 'Cài đặt giao diện/quy chế',
  manageAccounts: 'Quản lý tài khoản',
  manageFund: 'Quản lý quỹ CLB (Thủ quỹ)',
  manageEvents: 'Quản lý lịch hoạt động & Sự kiện'
};

const FUND_CATEGORIES_IN = ['Quỹ tháng', 'Tài trợ / Ủng hộ', 'Doanh thu / Sự kiện', 'Hoàn ứng', 'Số dư đầu kỳ', 'Thu khác'];
const FUND_CATEGORIES_OUT = ['Đạo cụ / Thiết bị', 'In ấn / Truyền thông', 'Nước uống / Hậu cần', 'Quà / Khen thưởng', 'Tạm ứng', 'Chi khác'];

function getDefaultFundConfig() {
  return {
    monthlyAmount: 20000,
    dueDay: 10,
    startMonth: getLocalMonthString(),
    bankName: '',
    accountNumber: '',
    accountHolder: '',
    transferTemplate: 'CYD QUY T{THANG} {MSSV}',
    exemptByMonth: {},
    receiptFolderName: 'Hoa_Don_Quy'
  };
}

const MEMBER_TYPE_STYLES = {
  'Chính thức': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Dự bị':      'bg-sky-50 text-sky-700 border-sky-200',
  'Tạm dừng':   'bg-amber-50 text-amber-700 border-amber-200',
  'Đình chỉ':   'bg-rose-50 text-rose-700 border-rose-200',
  'Rời CLB':    'bg-slate-100 text-slate-600 border-slate-300'
};

const DEFAULT_LOGO_SVG = `
  <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
  </svg>
`;

function getDefaultAccounts() {
  return [
    {
      id: 'acc_super_admin_01',
      username: 'Admin01',
      password: '',
      displayName: 'Quản trị viên 01 (Admin01)',
      roleLabel: 'Super Admin • Quyền cao nhất',
      isSuperAdmin: true,
      active: true,
      permissions: {
        addP: true, addR: true, addD: true,
        manageMembers: true, attendance: true, deleteLogs: true,
        manageSettings: true, manageAccounts: true, manageFund: true, manageEvents: true
      }
    },
    {
      id: 'acc_super_admin_02',
      username: 'Admin02',
      password: '',
      displayName: 'Quản trị viên 02 (Admin02)',
      roleLabel: 'Super Admin • Quyền cao nhất',
      isSuperAdmin: true,
      active: true,
      permissions: {
        addP: true, addR: true, addD: true,
        manageMembers: true, attendance: true, deleteLogs: true,
        manageSettings: true, manageAccounts: true, manageFund: true, manageEvents: true
      }
    }
  ];
}

function getDefaultCategories() {
  return {
    P: [
      { code: 'S', label: 'Tham gia họp định kỳ đầy đủ, đúng giờ (S)', points: 1, unit: 'buổi', annualCap: 0, enabled: true, hint: 'Chỉ tính khi tham gia đầy đủ và đúng giờ.' },
      { code: 'E', label: 'Tham gia sự kiện CYD Media hoặc Đoàn trường (E)', points: 2, unit: 'sự kiện', annualCap: 0, enabled: true, hint: 'Tính cho thành viên thực tế tham gia và hoàn thành yêu cầu sự kiện.' },
      { code: 'I', label: 'Đóng góp ý tưởng mới được BCN ghi nhận (I)', points: 5, unit: 'lần', annualCap: 0, enabled: true, hint: 'Ý tưởng cụ thể, phù hợp định hướng CLB, không tính trùng.' },
      { code: 'C', label: 'Đại diện CLB tham gia cuộc thi / hội thi (C)', points: 7, unit: 'cuộc thi', annualCap: 0, enabled: true, hint: 'Tính theo từng cuộc thi, không tính lặp theo từng vòng thi.' },
      { code: 'N', label: 'Hoàn thành tốt nhiệm vụ được phân công (N)', points: 3, unit: 'nhiệm vụ', annualCap: 0, enabled: true, hint: 'Có đầu việc và kết quả cụ thể, được người phụ trách xác nhận.' },
      { code: 'M', label: 'Hoạt động tích cực nhóm trực tuyến (M)', points: 2, unit: 'tháng', annualCap: 6, enabled: true, isMonthly: true, hint: 'Tự động giới hạn trần tối đa 6 điểm/năm học.' }
    ],
    R: [
      { code: 'R_CN',  label: 'Trách nhiệm Chủ nhiệm CLB', points: 5, unit: 'tháng', annualCap: 0, enabled: true, isMonthly: true, hint: 'Xét theo từng tháng (≥ 15 ngày/tháng), KHÔNG nhân hệ số K.' },
      { code: 'R_PCN', label: 'Trách nhiệm Phó Chủ nhiệm CLB', points: 4, unit: 'tháng', annualCap: 0, enabled: true, isMonthly: true, hint: 'Xét theo từng tháng (≥ 15 ngày/tháng), KHÔNG nhân hệ số K.' },
      { code: 'R_UV',  label: 'Trách nhiệm Ủy viên BCN / Trưởng ban', points: 3, unit: 'tháng', annualCap: 0, enabled: true, isMonthly: true, hint: 'Xét theo từng tháng (≥ 15 ngày/tháng), KHÔNG nhân hệ số K.' },
      { code: 'R_PB',  label: 'Trách nhiệm Phó ban / Phụ trách nhóm', points: 2, unit: 'tháng', annualCap: 0, enabled: true, isMonthly: true, hint: 'Xét theo từng tháng (≥ 15 ngày/tháng), KHÔNG nhân hệ số K.' }
    ],
    D: [
      { code: 'L', label: 'Đi trễ hơn 15 phút (L)', points: 1, unit: 'lần', annualCap: 0, enabled: true, hint: 'Trừ trực tiếp vào tổng điểm cuối năm, không nhân hệ số K.' },
      { code: 'A', label: 'Vắng họp/hoạt động không lý do chính đáng (A)', points: 1, unit: 'lần', annualCap: 0, enabled: true, hint: 'Không áp dụng nếu đã trừ -5đ mục (X) cho cùng lần đó.' },
      { code: 'X', label: 'Đăng ký nhưng không tham gia, không báo (X)', points: 5, unit: 'lần', annualCap: 0, enabled: true, hint: 'Không trừ trùng thêm -1đ vắng mặt cho cùng hoạt động.' },
      { code: 'G', label: 'Không thực hiện phối hợp online có thời hạn (G)', points: 2, unit: 'lần', annualCap: 0, enabled: true, hint: 'Phải gắn với yêu cầu công việc cụ thể có thời hạn phản hồi.' },
      { code: 'H', label: 'Không phản hồi tin nhắn trực tiếp BCN (H)', points: 1, unit: 'lần', annualCap: 0, enabled: true, hint: 'Tin nhắn gửi trực tiếp có yêu cầu và thời hạn rõ ràng.' },
      { code: 'F', label: 'Không hoàn thành nhiệm vụ được giao (F)', points: 3, unit: 'lần', annualCap: 0, enabled: true, hint: 'Chỉ ghi nhận sau khi đã nhắc nhở và không có lý do hợp lệ.' },
      { code: 'V', label: 'Vi phạm nội quy, quy chế CLB (V)', points: 10, unit: 'lần', annualCap: 0, enabled: true, hint: 'Mức mặc định -10đ/lần; có thể sửa tay tùy mức độ.' }
    ]
  };
}

function getDefaultRules() {
  return [
    {
      id: 'rule_1',
      title: '1. Mục đích & Chu kỳ xét điểm (01 Năm học)',
      content: 'Điểm cống hiến được xét theo chu kỳ 01 năm học/lần và làm mới sau mỗi năm. Đầu năm học mỗi thành viên được cấp 10 điểm cơ sở. Mọi điểm cộng, điểm trừ phải có căn cứ ghi nhận và được Ban Chủ nhiệm xác nhận minh bạch.'
    },
    {
      id: 'rule_2',
      title: '2. Điều kiện hưởng hệ số K & Điểm trách nhiệm BCN (R)',
      content: 'Thành viên phải là thành viên Chính thức, gắn bó liên tục tối thiểu 01 năm học, có đóng góp và không bị đình chỉ sinh hoạt mới được hưởng hệ số K (1.25 hoặc 1.50). Điểm trách nhiệm Ban Chủ nhiệm (R) xét riêng từng tháng và KHÔNG nhân hệ số K.'
    },
    {
      id: 'rule_3',
      title: '3. Quy định Điểm danh & Chống trừ trùng',
      content: 'Họp định kỳ/sinh hoạt đúng giờ được cộng +1đ. Đi trễ quá 15 phút bị trừ -1đ; vắng không có lý do chính đáng bị trừ -1đ (vắng có phép được miễn trừ). Đã trừ -5đ vì đăng ký nhưng không tham gia thì không trừ thêm -1đ vắng mặt cho cùng lần đó.'
    },
    {
      id: 'rule_4',
      title: '4. Xếp loại khen thưởng & Xử lý cuối năm',
      content: 'Điểm trung bình (ĐTB) tính trên nhóm thành viên chính thức thuộc diện đánh giá. Top 1 được xem xét tri ân; thành viên vượt ĐTB (và ≥ 20đ) được xem xét khen thưởng/đề xuất điểm rèn luyện. Từ 7–<20đ nhắc nhở; 5–<7đ cảnh báo giải trình; dưới 5đ BCN xem xét tư cách thành viên.'
    }
  ];
}

const UI_LABEL_GROUPS = [
  {
    title: '1. Thanh điều hướng (7 Tab chính) & Nhãn đầu trang',
    items: [
      { key: 'headerBadge', label: 'Nhãn nhỏ cạnh tên CLB', defaultVal: 'Điểm Cống Hiến' },
      { key: 'tabRanking', label: 'Tên Tab 1 (Công khai)', defaultVal: 'Bảng xếp hạng' },
      { key: 'tabLogs', label: 'Tên Tab 2 (Công khai)', defaultVal: 'Nhật ký' },
      { key: 'tabRules', label: 'Tên Tab 3 (Công khai)', defaultVal: 'Quy chế' },
      { key: 'tabScoring', label: 'Tên Tab 4 (Sau đăng nhập)', defaultVal: 'Nhập điểm' },
      { key: 'tabMembers', label: 'Tên Tab 5 (Sau đăng nhập)', defaultVal: 'Thêm TV - Loại TV' },
      { key: 'tabAttendance', label: 'Tên Tab 6 (Sau đăng nhập)', defaultVal: 'Điểm danh' },
      { key: 'tabFund', label: 'Tên Tab Quỹ CLB (BCN / Thủ quỹ)', defaultVal: 'Quỹ CLB' },
      { key: 'tabSettings', label: 'Tên Tab 7 (Sau đăng nhập)', defaultVal: 'Cài đặt hệ thống' }
    ]
  },
  {
    title: '2. Tên 4 thẻ thống kê (KPI) ở Bảng xếp hạng',
    items: [
      { key: 'kpiTotal', label: 'Thẻ thống kê 1', defaultVal: 'Tổng thành viên' },
      { key: 'kpiAvg', label: 'Thẻ thống kê 2', defaultVal: 'Điểm trung bình (ĐTB)' },
      { key: 'kpiAbove', label: 'Thẻ thống kê 3', defaultVal: 'Vượt điểm trung bình' },
      { key: 'kpiWarning', label: 'Thẻ thống kê 4', defaultVal: 'Nhắc nhở / Cảnh báo' }
    ]
  },
  {
    title: '3. Tiêu đề chính trong từng trang & biểu mẫu',
    items: [
      { key: 'secRankingTitle', label: 'Tiêu đề bảng ở Tab Bảng xếp hạng', defaultVal: 'Bảng xếp hạng điểm cống hiến' },
      { key: 'secLogsTitle', label: 'Tiêu đề bảng ở Tab Nhật ký', defaultVal: 'Nhật ký ghi nhận điểm & Điểm danh toàn CLB' },
      { key: 'secRulesHeroTitle', label: 'Tiêu đề lớn ở Tab Quy chế', defaultVal: 'Công thức tính điểm cống hiến cuối năm' },
      { key: 'secRulesListTitle', label: 'Tiêu đề danh sách điều khoản Quy chế', defaultVal: 'Nội dung Quy chế & Điều khoản hiện hành' },
      { key: 'secScoringTitle', label: 'Tiêu đề khung đầu Tab Nhập điểm', defaultVal: 'Ghi nhận Điểm Cống Hiến' },
      { key: 'secScoringFormTitle', label: 'Tiêu đề phiếu nhập điểm', defaultVal: 'Phiếu ghi nhận điểm mới' },
      { key: 'secMemberAddTitle', label: 'Tiêu đề khung Thêm thành viên', defaultVal: 'Danh sách thành viên' },
      { key: 'secMemberStatusTitle', label: 'Tiêu đề khung Cập nhật loại TV', defaultVal: '2. Cập nhật Loại / Trạng thái thành viên' },
      { key: 'secAttendanceTitle', label: 'Tiêu đề khung Điểm danh', defaultVal: 'Điểm danh buổi sinh hoạt CLB' },
      { key: 'secAttendanceHistoryTitle', label: 'Tiêu đề Lịch sử điểm danh', defaultVal: 'Lịch sử các buổi đã điểm danh' }
    ]
  }
];

function getDefaultUiLabels() {
  return {
headerBadge: 'Điểm Cống Hiến',
tabRanking: 'Thông tin chung',
tabLogs: 'Nhật ký điểm',
tabRules: 'Quy chế',
tabScoring: 'Nhập điểm',
tabMembers: 'Cập nhật TV',
tabAttendance: 'Điểm danh',
tabFund: 'Quỹ Media',
tabSettings: 'Cài đặt hệ thống',
kpiTotal: 'Tổng thành viên',
kpiAvg: 'Điểm trung bình (ĐTB)',
kpiAbove: 'Vượt điểm trung bình',
kpiWarning: 'Nhắc nhở / Cảnh báo',
secRankingTitle: 'Bảng xếp hạng điểm cống hiến',
secLogsTitle: 'Nhật ký ghi nhận điểm & Điểm danh toàn CLB',
secRulesHeroTitle: 'Công thức tính điểm cống hiến cuối năm',
secRulesListTitle: 'Nội dung Quy chế & Điều khoản hiện hành',
secScoringTitle: 'Ghi nhận Điểm Cống Hiến',
secScoringFormTitle: 'Phiếu ghi nhận điểm mới',
secMemberAddTitle: 'Danh sách thành viên',
secMemberStatusTitle: '2. Cập nhật Loại / Trạng thái thành viên',
secAttendanceTitle: 'Điểm danh buổi sinh hoạt CLB',
secAttendanceHistoryTitle: 'Lịch sử các buổi đã điểm danh'
  };
}

function getDefaultSettings() {
  return {
clubName: 'CYD Media',
subtitle: 'Trường Cao đẳng Y tế Đồng Nai • Năm học 2026- 2027',
monthsPerYear: 10,
primaryColor: '#000000',
logoUrl: '', // Dán chuỗi "data:image/jpeg;base64,..." từ file JSON vào đây
logoSourceLabel: 'Ảnh tải lên: 5383bc63b89b38c5618a.jpg',
categories: getDefaultCategories(),
rules: getDefaultRules(),
uiLabels: getDefaultUiLabels(),
cloudApiUrl: DEFAULT_CLOUD_API_URL,
driveFolderUrl: DEFAULT_DRIVE_FOLDER_URL
  };
}

function getSeedData() {
  const members = [
    { id: 'm1', name: 'Nguyễn Hoàng Gia Bảo', mssv: 'CYD240012', major: 'Điều dưỡng', year: 3, role: 'Chủ nhiệm CLB', memberType: 'Chính thức', eligibleForK: true, inAveragePool: true, statusHistory: [{ type: 'Chính thức', date: '2024-09-15', reason: 'Kết nạp thành viên chính thức & bổ nhiệm Chủ nhiệm' }] },
    { id: 'm2', name: 'Trần Thị Minh Thư', mssv: 'CYD250045', major: 'Hộ sinh', year: 2, role: 'Trưởng ban Nội dung', memberType: 'Chính thức', eligibleForK: true, inAveragePool: true, statusHistory: [{ type: 'Chính thức', date: '2025-09-10', reason: 'Hoàn thành thử thách, lên thành viên chính thức' }] },
    { id: 'm3', name: 'Lê Quốc Khánh', mssv: 'CYD240108', major: 'Xét nghiệm', year: 3, role: 'Phó Chủ nhiệm', memberType: 'Chính thức', eligibleForK: true, inAveragePool: true, statusHistory: [{ type: 'Chính thức', date: '2024-09-15', reason: 'Thành viên nòng cốt Ban Kỹ thuật' }] },
    { id: 'm4', name: 'Phạm Ngọc Thảo Vy', mssv: 'CYD250219', major: 'Dược', year: 2, role: 'Phó ban Truyền thông', memberType: 'Chính thức', eligibleForK: true, inAveragePool: true, statusHistory: [{ type: 'Chính thức', date: '2025-09-10', reason: 'Thành viên chính thức Ban Truyền thông' }] },
    { id: 'm5', name: 'Đặng Minh Quân', mssv: 'CYD260034', major: 'Y sĩ đa khoa', year: 1, role: 'Thành viên Ban Kỹ thuật', memberType: 'Dự bị', eligibleForK: false, inAveragePool: true, statusHistory: [{ type: 'Dự bị', date: '2026-09-20', reason: 'Tân sinh viên tuyển mới đợt 1 năm học 2026-2027' }] },
    { id: 'm6', name: 'Võ Thị Thanh Trúc', mssv: 'CYD250177', major: 'Phục hồi chức năng', year: 2, role: 'Thành viên Ban Nội dung', memberType: 'Chính thức', eligibleForK: true, inAveragePool: true, statusHistory: [{ type: 'Chính thức', date: '2025-09-10', reason: 'Thành viên chính thức' }] },
    { id: 'm7', name: 'Huỳnh Tấn Phát', mssv: 'CYD250115', major: 'Điều dưỡng', year: 2, role: 'Thành viên Ban Sự kiện', memberType: 'Chính thức', eligibleForK: true, inAveragePool: true, statusHistory: [{ type: 'Chính thức', date: '2025-09-10', reason: 'Thành viên chính thức' }] },
    { id: 'm8', name: 'Bùi Khánh Linh', mssv: 'CYD260089', major: 'Dược', year: 1, role: 'Thành viên Ban Nội dung', memberType: 'Dự bị', eligibleForK: false, inAveragePool: true, statusHistory: [{ type: 'Dự bị', date: '2026-09-20', reason: 'Tân sinh viên tham gia thử việc' }] },
    { id: 'm9', name: 'Ngô Văn Tài', mssv: 'CYD240201', major: 'Y sĩ đa khoa', year: 3, role: 'Thành viên Ban Kỹ thuật', memberType: 'Tạm dừng', eligibleForK: true, inAveragePool: false, statusHistory: [{ type: 'Chính thức', date: '2024-09-15', reason: 'Thành viên chính thức' }, { type: 'Tạm dừng', date: '2026-10-01', reason: 'Xin tạm dừng 1 học kỳ để đi thực tập bệnh viện tuyến tỉnh' }] }
  ];

  const logs = [
    { id: 'l1', memberId: 'm1', group: 'P', code: 'C', points: 7, date: '2026-10-18', month: '', note: 'Đại diện CLB thi Clip Truyền thông Sức khỏe sinh viên tỉnh Đồng Nai', approver: 'Admin' },
    { id: 'l2', memberId: 'm1', group: 'P', code: 'I', points: 5, date: '2026-09-20', month: '', note: 'Đề xuất chuỗi Podcast "Chuyện trực viện"', approver: 'Admin' },
    { id: 'l3', memberId: 'm1', group: 'P', code: 'N', points: 3, date: '2026-10-05', month: '', note: 'Biên tập video Recap Lễ Khai giảng 2026–2027', approver: 'Admin' },
    { id: 'l4', memberId: 'm1', group: 'P', code: 'M', points: 2, date: '2026-10-30', month: '2026-10', note: 'Điều phối tích cực nhóm trực tuyến tháng 10', approver: 'Admin' },
    { id: 'l5', memberId: 'm1', group: 'R', code: 'R_CN', points: 5, date: '2026-09-30', month: '2026-09', note: 'Trách nhiệm Chủ nhiệm tháng 09/2026', approver: 'Admin' },
    { id: 'l6', memberId: 'm1', group: 'R', code: 'R_CN', points: 5, date: '2026-10-31', month: '2026-10', note: 'Trách nhiệm Chủ nhiệm tháng 10/2026', approver: 'Admin' },

    { id: 'l7', memberId: 'm2', group: 'P', code: 'I', points: 5, date: '2026-09-25', month: '', note: 'Ý tưởng chuyên mục Infographic Kiến thức Y khoa', approver: 'Admin' },
    { id: 'l8', memberId: 'm2', group: 'P', code: 'N', points: 3, date: '2026-10-12', month: '', note: 'Viết kịch bản & bài truyền thông 20/10', approver: 'Admin' },
    { id: 'l9', memberId: 'm2', group: 'P', code: 'E', points: 2, date: '2026-11-10', month: '', note: 'Tham gia hỗ trợ truyền thông Chào tân sinh viên', approver: 'Admin' },
    { id: 'l10', memberId: 'm2', group: 'P', code: 'M', points: 2, date: '2026-09-30', month: '2026-09', note: 'Hoạt động tích cực nhóm online tháng 09', approver: 'Admin' },
    { id: 'l11', memberId: 'm2', group: 'P', code: 'M', points: 2, date: '2026-10-31', month: '2026-10', note: 'Hoạt động tích cực nhóm online tháng 10', approver: 'Admin' },
    { id: 'l12', memberId: 'm2', group: 'R', code: 'R_UV', points: 3, date: '2026-09-30', month: '2026-09', note: 'Trách nhiệm Trưởng ban Nội dung tháng 09/2026', approver: 'Admin' },
    { id: 'l13', memberId: 'm2', group: 'R', code: 'R_UV', points: 3, date: '2026-10-31', month: '2026-10', note: 'Trách nhiệm Trưởng ban Nội dung tháng 10/2026', approver: 'Admin' },

    { id: 'l14', memberId: 'm3', group: 'P', code: 'N', points: 3, date: '2026-10-08', month: '', note: 'Quay phim & dựng hậu kỳ buổi tọa đàm nghề nghiệp', approver: 'Admin' },
    { id: 'l15', memberId: 'm3', group: 'P', code: 'N', points: 3, date: '2026-11-12', month: '', note: 'Thiết kế bộ ấn phẩm backdrop sự kiện 20/11', approver: 'Admin' },
    { id: 'l16', memberId: 'm3', group: 'P', code: 'S', points: 1, date: '2026-10-15', month: '', note: '[Điểm danh] Họp định kỳ tháng 10: Đúng giờ', approver: 'thuky', fromAttendance: true },
    { id: 'l17', memberId: 'm3', group: 'R', code: 'R_PCN', points: 4, date: '2026-10-31', month: '2026-10', note: 'Trách nhiệm Phó Chủ nhiệm tháng 10/2026', approver: 'Admin' },
    { id: 'l18', memberId: 'm3', group: 'D', code: 'L', points: 1, date: '2026-09-15', month: '', note: 'Đi họp trễ 20 phút buổi họp đầu năm', approver: 'Admin' },

    { id: 'l19', memberId: 'm4', group: 'P', code: 'E', points: 2, date: '2026-10-20', month: '', note: 'Chụp ảnh sự kiện Văn nghệ 20/10', approver: 'Admin' },
    { id: 'l20', memberId: 'm4', group: 'P', code: 'N', points: 3, date: '2026-11-02', month: '', note: 'Hoàn thành bộ ảnh truyền thông tuyển thành viên mới', approver: 'Admin' },
    { id: 'l21', memberId: 'm4', group: 'P', code: 'I', points: 5, date: '2026-11-14', month: '', note: 'Ý tưởng minigame ảnh đẹp áo blouse trắng', approver: 'Admin' },
    { id: 'l22', memberId: 'm4', group: 'R', code: 'R_PB', points: 2, date: '2026-10-31', month: '2026-10', note: 'Trách nhiệm Phó ban Truyền thông tháng 10/2026', approver: 'Admin' },

    { id: 'l23', memberId: 'm5', group: 'P', code: 'S', points: 1, date: '2026-10-15', month: '', note: '[Điểm danh] Họp định kỳ tháng 10: Đúng giờ', approver: 'thuky', fromAttendance: true },
    { id: 'l24', memberId: 'm5', group: 'P', code: 'E', points: 2, date: '2026-11-10', month: '', note: 'Hỗ trợ hậu cần kỹ thuật Chào tân sinh viên', approver: 'Admin' },
    { id: 'l25', memberId: 'm5', group: 'P', code: 'N', points: 3, date: '2026-11-15', month: '', note: 'Hoàn thành chỉnh sửa 30 ảnh sự kiện đúng hạn', approver: 'Admin' },
    { id: 'l26', memberId: 'm5', group: 'P', code: 'N', points: 3, date: '2026-11-19', month: '', note: 'Quay phỏng vấn nhanh sinh viên dịp 20/11', approver: 'Admin' },
    { id: 'l27', memberId: 'm5', group: 'P', code: 'M', points: 2, date: '2026-11-20', month: '2026-11', note: 'Tích cực trao đổi công việc nhóm trực tuyến tháng 11', approver: 'Admin' },

    { id: 'l28', memberId: 'm6', group: 'P', code: 'E', points: 2, date: '2026-10-20', month: '', note: 'Tham gia sự kiện 20/10 của Đoàn trường', approver: 'Admin' },
    { id: 'l29', memberId: 'm6', group: 'P', code: 'N', points: 3, date: '2026-11-05', month: '', note: 'Hỗ trợ viết bài đăng fanpage CLB', approver: 'Admin' },
    { id: 'l30', memberId: 'm6', group: 'D', code: 'G', points: 2, date: '2026-11-16', month: '', note: 'Không phản hồi phân công bài viết trên nhóm dù quá hạn', approver: 'Admin' },

    { id: 'l31', memberId: 'm7', group: 'P', code: 'E', points: 2, date: '2026-10-05', month: '', note: 'Tham gia hỗ trợ Lễ Khai giảng', approver: 'Admin' },
    { id: 'l32', memberId: 'm7', group: 'D', code: 'X', points: 5, date: '2026-11-10', month: '', note: 'Đăng ký trực kỹ thuật Chào tân sinh viên nhưng vắng không báo', approver: 'Admin' },
    { id: 'l33', memberId: 'm7', group: 'D', code: 'H', points: 1, date: '2026-11-18', month: '', note: 'Không phản hồi tin nhắn trực tiếp từ BCN sau 24h', approver: 'Admin' },

    { id: 'l34', memberId: 'm8', group: 'D', code: 'X', points: 5, date: '2026-11-12', month: '', note: 'Đăng ký viết bài 20/11 nhưng hủy sát giờ không lý do', approver: 'Admin' },
    { id: 'l35', memberId: 'm8', group: 'D', code: 'A', points: 1, date: '2026-10-15', month: '', note: '[Điểm danh] Họp định kỳ tháng 10: Vắng không phép', approver: 'thuky', fromAttendance: true }
  ];

  const attendanceSessions = [
    {
      id: 'att_1',
      type: 'Sinh hoạt định kỳ',
      title: 'Họp định kỳ CLB tháng 10/2026',
      date: '2026-10-15',
      createdBy: 'Thư ký Điểm danh',
      records: [
        { memberId: 'm1', name: 'Nguyễn Hoàng Gia Bảo', status: 'ontime', lateMinutes: 0, reason: '', excused: false },
        { memberId: 'm2', name: 'Trần Thị Minh Thư', status: 'ontime', lateMinutes: 0, reason: '', excused: false },
        { memberId: 'm3', name: 'Lê Quốc Khánh', status: 'ontime', lateMinutes: 0, reason: '', excused: false },
        { memberId: 'm5', name: 'Đặng Minh Quân', status: 'ontime', lateMinutes: 0, reason: '', excused: false },
        { memberId: 'm8', name: 'Bùi Khánh Linh', status: 'absent', lateMinutes: 0, reason: 'Không liên lạc được', excused: false }
      ]
    }
  ];

  return {
    members,
    logs,
    attendanceSessions,
    accounts: getDefaultAccounts(),
    settings: getDefaultSettings()
  };
}

// =========================================================================
// 2. TRẠNG THÁI ỨNG DỤNG, TOKEN PHIÊN & LƯU TRỮ CỤC BỘ (V6)
// =========================================================================
let appState = {
  members: [],
  logs: [],
  attendanceSessions: [],
  accounts: [],
  fundTransactions: [],
  fundConfig: getDefaultFundConfig(),
  events: [],
  settings: getDefaultSettings(),
  currentUser: null,
  activeTab: 'ranking',
  activeKpiPanel: null,
  activeSettingsSubtab: 'accounts'
};

const SESSION_TOKEN_KEY = 'cyd_media_session_token_v6';
let cachedAppsScriptCode = '';

async function loadAppsScriptSource() {
  // B13: Không tải công khai mã nguồn máy chủ ./Code.gs qua web
  return '// Mã nguồn máy chủ Code.gs không được tải công khai qua web vì lý do bảo mật (B13). Vui lòng mở file Code.gs trong gói cài đặt nội bộ.';
}
let sessionTokenState = null; // { token, expiresAt, username }
let isDataStale = false;
let mySessionOpUndoStack = []; // Chỉ hoàn tác thao tác của chính phiên hiện tại
let mySessionOpRedoStack = []; // Các thao tác vừa hoàn tác, có thể làm lại
function pushUndoOp(op) { mySessionOpUndoStack.push(op); mySessionOpRedoStack = []; }

function loadNoelEffectAfterAuth() {
  // B12: Đã vô hiệu hóa nạp script ngoài (noel.js) để không lộ sessionToken
}

function getDefaultMemberPassword(mssv) {
  const clean = String(mssv || '').trim();
  return clean.length >= 4 ? clean.slice(-4) : (clean || '1234');
}

function isMemberLockedStatus(memberType) {
  return memberType === 'Rời CLB' || memberType === 'Đình chỉ';
}

function syncMemberAccounts(membersList, accountsList) {
  const accs = Array.isArray(accountsList) ? [...accountsList] : getDefaultAccounts();
  const mList = Array.isArray(membersList) ? membersList : [];
  mList.forEach(m => {
    const mssv = String(m.mssv || '').trim().toUpperCase();
    if (!mssv) return;
    const statusLocked = isMemberLockedStatus(m.memberType || 'Chính thức');
    let acc = accs.find(a => a.memberId === m.id || (!a.isSuperAdmin && String(a.username || '').trim().toUpperCase() === mssv));
    if (!acc) {
      accs.push({
        id: 'acc_mem_' + m.id,
        memberId: m.id,
        username: mssv,
        password: '',
        displayName: m.name || mssv,
        roleLabel: m.role || 'Thành viên CLB',
        isSuperAdmin: false,
        active: !statusLocked,
        manualLocked: false,
        permissions: {
          addP: false, addR: false, addD: false,
          manageMembers: false, attendance: false, deleteLogs: false,
          manageSettings: false, manageAccounts: false, manageFund: false, manageEvents: false
        }
      });
    } else if (!acc.isSuperAdmin) {
      acc.memberId = m.id;
      acc.username = mssv;
      acc.displayName = m.name || acc.displayName;
      acc.roleLabel = m.role || acc.roleLabel || 'Thành viên CLB';
      if (statusLocked) {
        acc.active = false;
      } else if (acc.manualLocked !== true) {
        acc.active = true;
      }
    }
  });
  return accs;
}

function saveSessionToken(tokenObj) {
  if (!tokenObj || !tokenObj.token) return;
  sessionTokenState = {
    token: String(tokenObj.token),
    expiresAt: Number(tokenObj.expiresAt) || (Date.now() + 3600 * 1000),
    username: String(tokenObj.username || ''),
    mustChangePassword: Boolean(tokenObj.mustChangePassword)
  };
  try {
    sessionStorage.setItem(SESSION_TOKEN_KEY, JSON.stringify(sessionTokenState));
    if (tokenObj.trustOfficeDevice && !sessionTokenState.mustChangePassword) {
      localStorage.setItem(SESSION_TOKEN_KEY, JSON.stringify(sessionTokenState));
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch (e) {}
}

function getSessionTokenData() {
  if (sessionTokenState && sessionTokenState.token) {
    if (Number(sessionTokenState.expiresAt) > Date.now()) return sessionTokenState;
  }
  try {
    const rawS = sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (rawS) {
      const p = JSON.parse(rawS);
      if (p && p.token && Number(p.expiresAt) > Date.now()) {
        sessionTokenState = p;
        return p;
      }
    }
    const rawL = localStorage.getItem(SESSION_TOKEN_KEY);
    if (rawL) {
      const p = JSON.parse(rawL);
      if (p && p.token && Number(p.expiresAt) > Date.now()) {
        sessionTokenState = p;
        sessionStorage.setItem(SESSION_TOKEN_KEY, JSON.stringify(p));
        return p;
      }
    }
  } catch (e) {}
  return null;
}


let sessionExpiryTimer = null;
function startSessionExpiryWatcher() {
  if (sessionExpiryTimer) clearInterval(sessionExpiryTimer);
  sessionExpiryTimer = setInterval(() => {
    if (!appState.currentUser) return;
    const tok = getSessionTokenData();
    if (!tok || Number(tok.expiresAt) <= Date.now()) {
      clearInterval(sessionExpiryTimer);
      sessionExpiryTimer = null;
      logoutUser(true);
      showToast('Phiên đăng nhập 1 tiếng đã hết hạn, hệ thống đã tự đăng xuất.', 'info');
    }
  }, 15000);
}

function clearSessionToken() {
  sessionTokenState = null;
  try { sessionStorage.removeItem(SESSION_TOKEN_KEY); } catch (e) {}
  try { localStorage.removeItem(SESSION_TOKEN_KEY); } catch (e) {}
}

function loadState() {
  const tok = getSessionTokenData();
  const defSet = getDefaultSettings();
  try {
    // Dọn dữ liệu thành viên còn sót từ bản cũ trong localStorage (B13)
    const rawLocal = localStorage.getItem(STORAGE_KEY);
    if (rawLocal) {
      const parsedLocal = JSON.parse(rawLocal);
      if (parsedLocal && parsedLocal.settings) {
        if (parsedLocal.settings.logoUrl) defSet.logoUrl = parsedLocal.settings.logoUrl;
        if (parsedLocal.settings.logoSourceLabel) defSet.logoSourceLabel = parsedLocal.settings.logoSourceLabel;
        if (parsedLocal.settings.primaryColor) defSet.primaryColor = parsedLocal.settings.primaryColor;
        if (parsedLocal.settings.clubName) defSet.clubName = parsedLocal.settings.clubName;
        if (parsedLocal.settings.subtitle) defSet.subtitle = parsedLocal.settings.subtitle;
        if (parsedLocal.settings.cloudApiUrl) defSet.cloudApiUrl = parsedLocal.settings.cloudApiUrl;
      }
      if (parsedLocal && (parsedLocal.members || parsedLocal.logs || parsedLocal.accounts)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          settings: {
            logoUrl: defSet.logoUrl,
            logoSourceLabel: defSet.logoSourceLabel,
            primaryColor: defSet.primaryColor,
            clubName: defSet.clubName,
            subtitle: defSet.subtitle,
            cloudApiUrl: defSet.cloudApiUrl
          }
        }));
      }
    }
    const raw = sessionStorage.getItem(STORAGE_KEY + '_session');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (tok && !tok.mustChangePassword && Array.isArray(parsed.members) && Array.isArray(parsed.logs)) {
        appState.members = parsed.members;
        appState.logs = parsed.logs;
        appState.attendanceSessions = Array.isArray(parsed.attendanceSessions) ? parsed.attendanceSessions : [];
        appState.fundTransactions = Array.isArray(parsed.fundTransactions) ? parsed.fundTransactions : [];
        appState.fundConfig = { ...getDefaultFundConfig(), ...((parsed.fundConfig && typeof parsed.fundConfig === 'object') ? parsed.fundConfig : {}) };
        publicFundLogsState = Array.isArray(parsed.publicFundLogs) ? parsed.publicFundLogs : [];
        appState.events = Array.isArray(parsed.events) ? parsed.events : [];
        appState.accounts = syncMemberAccounts(appState.members, (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) ? parsed.accounts : getDefaultAccounts());
        appState.settings = {
          ...defSet,
          ...(parsed.settings || {}),
          categories: (parsed.settings && parsed.settings.categories) ? parsed.settings.categories : defSet.categories,
          rules: (parsed.settings && Array.isArray(parsed.settings.rules)) ? parsed.settings.rules : defSet.rules,
          uiLabels: { ...getDefaultUiLabels(), ...((parsed.settings && parsed.settings.uiLabels) || {}) }
        };
        if (parsed.partVersions && typeof parsed.partVersions === 'object') {
          lastKnownPartVersions = parsed.partVersions;
        }
        if (parsed.updatedAt) {
          lastKnownCloudTimestamp = String(parsed.updatedAt);
        }
        const matched = appState.accounts.find(a =>
          String(a.username || '').toLowerCase() === String(tok.username || '').toLowerCase() &&
          a.active !== false
        );
        if (matched && String(matched.username || '').toLowerCase() === String(tok.username || '').toLowerCase()) {
          appState.currentUser = matched;
          return;
        } else {
          // Xóa cache cũ nếu không khớp token hiện tại
          sessionStorage.removeItem(STORAGE_KEY + '_session');
        }
      }
    }
  } catch (e) {
    console.warn('Lỗi đọc dữ liệu cục bộ:', e);
  }

  appState.members = [];
  appState.logs = [];
  appState.attendanceSessions = [];
  appState.fundTransactions = [];
  appState.fundConfig = getDefaultFundConfig();
  appState.events = [];
  appState.accounts = getDefaultAccounts();
  appState.settings = defSet;
  appState.currentUser = null;
}

function updateGlobalUndoRedoUI() {
  const btnUndo = document.getElementById('btnGlobalUndo');
  const btnRedo = document.getElementById('btnGlobalRedo');
  const canEdit = ['addP', 'addR', 'addD', 'manageMembers', 'deleteLogs', 'attendance', 'manageFund', 'manageEvents'].some(k => hasPerm(k));
  const row = document.getElementById('toolsUndoRedoRow');
  if (row) row.classList.toggle('hidden', !canEdit);
  [btnUndo, btnRedo].forEach(b => {
    if (!b) return;
    b.classList.toggle('hidden', !canEdit);
  });
  if (btnUndo) {
    btnUndo.disabled = mySessionOpUndoStack.length === 0;
    btnUndo.title = mySessionOpUndoStack.length > 0
      ? `Hoàn tác thao tác của bạn (${mySessionOpUndoStack.length})`
      : 'Chưa có thao tác nào của bạn để hoàn tác';
  }
  if (btnRedo) {
    btnRedo.disabled = mySessionOpRedoStack.length === 0;
    btnRedo.title = mySessionOpRedoStack.length > 0
      ? `Làm lại thao tác vừa hoàn tác (${mySessionOpRedoStack.length})`
      : 'Chưa có thao tác nào vừa hoàn tác để làm lại';
  }
}

function refreshAfterUndoRedo() {
  populateLogMemberFilter();
  renderRanking();
  renderLogs();
  if (appState.activeTab === 'members') renderMembersTab();
  if (appState.activeTab === 'fund') renderFundTab();
  if (appState.activeTab === 'events') renderEventsTab();
}

// Hoàn tác đúng thao tác của chính phiên hiện tại (không khôi phục snapshot của người khác)
async function performGlobalUndo() {
  if (!appState.currentUser || mySessionOpUndoStack.length === 0) return;
  const lastOp = mySessionOpUndoStack.pop();

  if (lastOp.type === 'ADD_LOG') {
    const log = appState.logs.find(l => l.id === lastOp.logId);
    appState.logs = appState.logs.filter(l => l.id !== lastOp.logId);
    saveState(true, false);
    await applyServerOperation('DELETE_LOG', { logId: lastOp.logId });
    if (log) mySessionOpRedoStack.push({ type: 'ADD_LOG', log });
    showToast('↶ Đã hoàn tác lượt ghi điểm của bạn!', 'info');
  } else if (lastOp.type === 'ADD_LOGS_BATCH' && Array.isArray(lastOp.logIds)) {
    for (const lid of lastOp.logIds) {
      appState.logs = appState.logs.filter(l => l.id !== lid);
      await applyServerOperation('DELETE_LOG', { logId: lid });
    }
    saveState(true, false);
    mySessionOpRedoStack.push({ type: 'ADD_LOGS_BATCH', logIds: lastOp.logIds });
    refreshAfterUndoRedo();
    showToast(`↶ Đã hoàn tác lô ${lastOp.logIds.length} lượt ghi điểm!`, 'info');
  } else if (lastOp.type === 'DELETE_LOG' && lastOp.deletedLog) {
    appState.logs.unshift(lastOp.deletedLog);
    saveState(true, false);
    await applyServerOperation('RESTORE_LOG', { logId: lastOp.deletedLog.id });
    mySessionOpRedoStack.push({ type: 'DELETE_LOG', deletedLog: lastOp.deletedLog });
    showToast('↶ Đã khôi phục dòng nhật ký vừa xóa!', 'info');
  } else if (lastOp.type === 'UPDATE_MEMBER' && lastOp.prevMember) {
    const idx = appState.members.findIndex(m => m.id === lastOp.prevMember.id);
    if (idx >= 0) {
      const current = JSON.parse(JSON.stringify(appState.members[idx]));
      appState.members[idx] = lastOp.prevMember;
      saveState(true, false);
      await applyServerOperation('UPDATE_MEMBER', { member: lastOp.prevMember });
      mySessionOpRedoStack.push({ type: 'UPDATE_MEMBER', prevMember: current, redoOf: lastOp.prevMember });
      showToast('↶ Đã hoàn tác cập nhật thành viên của bạn!', 'info');
    }
  } else if (lastOp.type === 'ADD_FUND_TX' && lastOp.txId) {
    const res = await applyServerOperation('DELETE_FUND_TX', { txId: lastOp.txId });
    if (res && res.ok) {
      mySessionOpRedoStack.push({ type: 'ADD_FUND_TX', txId: lastOp.txId });
      showToast('↶ Đã hoàn tác phiếu quỹ vừa ghi!', 'info');
    }
  } else if (lastOp.type === 'ADD_FUND_BATCH' && Array.isArray(lastOp.txIds)) {
    for (const tid of lastOp.txIds) {
      await applyServerOperation('DELETE_FUND_TX', { txId: tid });
    }
    mySessionOpRedoStack.push({ type: 'ADD_FUND_BATCH', txIds: lastOp.txIds });
    showToast(`↶ Đã hoàn tác lô ${lastOp.txIds.length} phiếu đóng quỹ!`, 'info');
  } else if (lastOp.type === 'DELETE_FUND_TX' && lastOp.txId) {
    const res = await applyServerOperation('RESTORE_FUND_TX', { txId: lastOp.txId });
    if (res && res.ok) {
      mySessionOpRedoStack.push({ type: 'DELETE_FUND_TX', txId: lastOp.txId });
      showToast('↶ Đã khôi phục phiếu quỹ vừa xóa!', 'info');
    }
  } else if (lastOp.type === 'CREATE_EVENT' && lastOp.event) {
    const deletedEvent = { ...lastOp.event, deletedAt: new Date().toISOString() };
    const res = await applyServerOperation('SAVE_EVENT', { event: deletedEvent });
    if (res && res.ok) {
      appState.events = (appState.events || []).filter(x => x.id !== lastOp.event.id && !x.deletedAt);
      saveState(true, false);
      if (activeEventId === lastOp.event.id) {
        activeEventId = '';
        closeEventDrawer();
      }
      mySessionOpRedoStack.push({ type: 'CREATE_EVENT', event: lastOp.event });
      showToast('↶ Đã hoàn tác tạo sự kiện!', 'info');
    }
  } else if (lastOp.type === 'PURGE_EVENT' && lastOp.event) {
    const restoredEvent = { ...lastOp.event };
    delete restoredEvent.deletedAt;
    const res = await applyServerOperation('SAVE_EVENT', { event: restoredEvent });
    if (res && res.ok) {
      const list = (appState.events || []).filter(x => x.id !== restoredEvent.id && !x.deletedAt);
      list.push(restoredEvent);
      appState.events = sortEventsList(list);
      saveState(true, false);
      mySessionOpRedoStack.push({ type: 'PURGE_EVENT', event: lastOp.event });
      showToast('↶ Đã khôi phục sự kiện vừa xóa!', 'info');
    }
  }
  updateGlobalUndoRedoUI();
  refreshAfterUndoRedo();
}

// Làm lại thao tác vừa hoàn tác (chỉ dùng được sau khi bấm Hoàn tác)
async function performGlobalRedo() {
  if (!appState.currentUser || mySessionOpRedoStack.length === 0) return;
  const op = mySessionOpRedoStack.pop();

  if (op.type === 'ADD_LOG' && op.log) {
    appState.logs.unshift(op.log);
    saveState(true, false);
    await applyServerOperation('ADD_LOG', { group: op.log.group, log: op.log });
    mySessionOpUndoStack.push({ type: 'ADD_LOG', logId: op.log.id });
    showToast('↷ Đã làm lại lượt ghi điểm!', 'info');
  } else if (op.type === 'ADD_LOGS_BATCH' && Array.isArray(op.logIds)) {
    for (const lid of op.logIds) {
      await applyServerOperation('RESTORE_LOG', { logId: lid });
    }
    mySessionOpUndoStack.push({ type: 'ADD_LOGS_BATCH', logIds: op.logIds });
    showToast(`↷ Đã làm lại lô ${op.logIds.length} lượt ghi điểm!`, 'info');
  } else if (op.type === 'DELETE_LOG' && op.deletedLog) {
    appState.logs = appState.logs.filter(l => l.id !== op.deletedLog.id);
    saveState(true, false);
    await applyServerOperation('DELETE_LOG', { logId: op.deletedLog.id });
    mySessionOpUndoStack.push({ type: 'DELETE_LOG', deletedLog: op.deletedLog });
    showToast('↷ Đã làm lại thao tác xóa dòng nhật ký!', 'info');
  } else if (op.type === 'UPDATE_MEMBER' && op.prevMember) {
    const idx = appState.members.findIndex(m => m.id === op.prevMember.id);
    if (idx >= 0) {
      const before = JSON.parse(JSON.stringify(appState.members[idx]));
      appState.members[idx] = op.prevMember;
      saveState(true, false);
      await applyServerOperation('UPDATE_MEMBER', { member: op.prevMember });
      mySessionOpUndoStack.push({ type: 'UPDATE_MEMBER', prevMember: before });
      showToast('↷ Đã làm lại cập nhật thành viên!', 'info');
    }
  } else if (op.type === 'ADD_FUND_TX' && op.txId) {
    const res = await applyServerOperation('RESTORE_FUND_TX', { txId: op.txId });
    if (res && res.ok) {
      mySessionOpUndoStack.push({ type: 'ADD_FUND_TX', txId: op.txId });
      showToast('↷ Đã làm lại phiếu quỹ!', 'info');
    }
  } else if (op.type === 'ADD_FUND_BATCH' && Array.isArray(op.txIds)) {
    for (const tid of op.txIds) {
      await applyServerOperation('RESTORE_FUND_TX', { txId: tid });
    }
    mySessionOpUndoStack.push({ type: 'ADD_FUND_BATCH', txIds: op.txIds });
    showToast(`↷ Đã làm lại lô ${op.txIds.length} phiếu đóng quỹ!`, 'info');
  } else if (op.type === 'DELETE_FUND_TX' && op.txId) {
    const res = await applyServerOperation('DELETE_FUND_TX', { txId: op.txId });
    if (res && res.ok) {
      mySessionOpUndoStack.push({ type: 'DELETE_FUND_TX', txId: op.txId });
      showToast('↷ Đã làm lại xóa phiếu quỹ!', 'info');
    }
  } else if (op.type === 'CREATE_EVENT' && op.event) {
    const restoredEvent = { ...op.event };
    delete restoredEvent.deletedAt;
    const res = await applyServerOperation('SAVE_EVENT', { event: restoredEvent });
    if (res && res.ok) {
      const list = (appState.events || []).filter(x => x.id !== restoredEvent.id && !x.deletedAt);
      list.push(restoredEvent);
      appState.events = sortEventsList(list);
      saveState(true, false);
      mySessionOpUndoStack.push({ type: 'CREATE_EVENT', event: restoredEvent });
      showToast('↷ Đã khôi phục sự kiện vừa hoàn tác!', 'info');
    }
  } else if (op.type === 'PURGE_EVENT' && op.event) {
    const deletedEvent = { ...op.event, deletedAt: new Date().toISOString() };
    const res = await applyServerOperation('SAVE_EVENT', { event: deletedEvent });
    if (res && res.ok) {
      appState.events = (appState.events || []).filter(x => x.id !== op.event.id && !x.deletedAt);
      if (activeEventId === op.event.id) {
        activeEventId = '';
        closeEventDrawer();
      }
      saveState(true, false);
      mySessionOpUndoStack.push({ type: 'PURGE_EVENT', event: op.event });
      showToast('↷ Đã làm lại thao tác xóa sự kiện!', 'info');
    }
  }
  updateGlobalUndoRedoUI();
  refreshAfterUndoRedo();
}

function saveState(skipCloudPush = false, recordUndo = false) {
  if (Array.isArray(appState.members) && appState.members.length > 0) {
    appState.accounts = syncMemberAccounts(appState.members, appState.accounts);
  }
  updateGlobalUndoRedoUI();

  try {
    // B13: Lưu dữ liệu thành viên/điểm/tài khoản trong sessionStorage (tự xóa khi đóng tab)
    sessionStorage.setItem(STORAGE_KEY + '_session', JSON.stringify({
      members: appState.members,
      logs: appState.logs,
      attendanceSessions: appState.attendanceSessions,
      fundTransactions: appState.fundTransactions,
      fundConfig: appState.fundConfig,
      publicFundLogs: publicFundLogsState,
      events: appState.events,
      accounts: appState.accounts,
      settings: appState.settings,
      partVersions: lastKnownPartVersions,
      updatedAt: lastKnownCloudTimestamp
    }));
    // Chỉ giữ cài đặt nhận diện công khai & URL kết nối trong localStorage
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      settings: {
        logoUrl: appState.settings ? (appState.settings.logoUrl || '') : '',
        logoSourceLabel: appState.settings ? (appState.settings.logoSourceLabel || '') : '',
        primaryColor: appState.settings ? (appState.settings.primaryColor || '#0f766e') : '#0f766e',
        clubName: appState.settings ? (appState.settings.clubName || 'CYD Media') : 'CYD Media',
        subtitle: appState.settings ? (appState.settings.subtitle || '') : '',
        cloudApiUrl: appState.settings ? (appState.settings.cloudApiUrl || '') : ''
      }
    }));
  } catch (e) {
    showToast('Bộ nhớ trình duyệt đầy, không thể lưu dữ liệu quá lớn.', 'error');
  }
  if (!skipCloudPush && getCloudApiUrl()) {
    queueCloudPush();
  }
}

// =========================================================================
// 3. HỆ THỐNG PHÂN QUYỀN & ĐĂNG NHẬP TOKEN (V6)
// =========================================================================
function hasPerm(permKey) {
  const u = appState.currentUser;
  if (!u) return false;
  if (u.isSuperAdmin === true) return true;
  return Boolean(u.permissions && u.permissions[permKey] === true);
}

function canAccessScoring() {
  return hasPerm('addP') || hasPerm('addR') || hasPerm('addD');
}

function canAccessSettings() {
  return hasPerm('manageSettings') || hasPerm('manageAccounts');
}

function canViewFund() {
  return hasPerm('manageFund');
}

let memberPrivacyMap = {};
let personalFundSummaryState = null;
let publicFundLogsState = [];
let fundReminderDismissedMonth = '';

function canViewMemberHistory(memberId) {
  if (!memberId) return true;
  if (isSuperAdmin()) return true;
  const linked = findLinkedMemberForUser(appState.currentUser);
  if (linked && linked.id === memberId) return true;
  if (memberPrivacyMap && memberPrivacyMap[memberId] === false) return false;
  return true;
}

function canManageFund() {
  return hasPerm('manageFund');
}

function isSuperAdmin() {
  return Boolean(appState.currentUser && appState.currentUser.isSuperAdmin === true);
}

function canManageTargetAccount(targetAcc) {
  const u = appState.currentUser;
  if (!u || !targetAcc || !hasPerm('manageAccounts')) return false;
  if (u.isSuperAdmin === true) return true;
  if (targetAcc.isSuperAdmin === true) return false;
  const tPerms = targetAcc.permissions || {};
  return !Object.keys(PERMISSION_LABELS).some(k => tPerms[k] === true && !hasPerm(k));
}

async function fetchPublicBrandingForGate() {
  const url = getCloudApiUrl();
  if (!url || appState.currentUser) return;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'GET_BRANDING' })
    });
    const json = await res.json();
    if (json && json.ok && json.branding && !appState.currentUser) {
      const b = json.branding;
      if (b.logoUrl !== undefined) appState.settings.logoUrl = b.logoUrl;
      if (b.primaryColor) appState.settings.primaryColor = b.primaryColor;
      if (b.clubName) appState.settings.clubName = b.clubName;
      if (b.subtitle) appState.settings.subtitle = b.subtitle;
      applyThemeAndBranding();
    }
  } catch (e) {}
}

function showGateError(msg) {
  const errEl = document.getElementById('loginGateError');
  if (!errEl) return;
  if (!msg) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  } else {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }
}

function openLoginModal() {
  const modal = document.getElementById('loginModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  showGateError('');
  const uInp = document.getElementById('loginUsername');
  const pInp = document.getElementById('loginPassword');
  if (uInp) uInp.value = '';
  if (pInp) pInp.value = '';
  setTimeout(() => { if (uInp) uInp.focus(); }, 50);
}

function closeLoginModal() {
  if (!appState.currentUser) return;
  const modal = document.getElementById('loginModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  showGateError('');
}

function applyCloudPayloadAfterAuth(json) {
  if (json && json.mustChangePassword === true) {
    appState.members = [];
    appState.logs = [];
    appState.attendanceSessions = [];
    appState.fundTransactions = [];
    appState.fundConfig = getDefaultFundConfig();
  appState.events = [];
    appState.accounts = [];
    appState.currentUser = json.user || {
      username: (sessionTokenState && sessionTokenState.username) || '',
      displayName: (sessionTokenState && sessionTokenState.username) || ''
    };
    isDataStale = true;
    return { ok: true, user: appState.currentUser, mustChangePassword: true };
  }
  const payloadData = json.data || {};
  const defSet = getDefaultSettings();
  const currentUrl = getCloudApiUrl();
  const resolvedDriveUrl = (payloadData.settings && payloadData.settings.driveFolderUrl && String(payloadData.settings.driveFolderUrl).trim())
    ? String(payloadData.settings.driveFolderUrl).trim()
    : getDriveFolderUrl();

  appState.members = Array.isArray(payloadData.members) ? payloadData.members : [];
  appState.logs = Array.isArray(payloadData.logs) ? payloadData.logs : [];
  appState.attendanceSessions = Array.isArray(payloadData.attendanceSessions) ? payloadData.attendanceSessions : [];
  appState.fundTransactions = Array.isArray(payloadData.fundTransactions) ? payloadData.fundTransactions : [];
  appState.events = Array.isArray(payloadData.events) ? payloadData.events : [];
  appState.fundConfig = { ...getDefaultFundConfig(), ...((payloadData.fundConfig && typeof payloadData.fundConfig === 'object') ? payloadData.fundConfig : {}) };
  const rawAccs = (Array.isArray(payloadData.accounts) && payloadData.accounts.length > 0)
    ? payloadData.accounts
    : (json.user ? [json.user] : getDefaultAccounts());
  appState.accounts = syncMemberAccounts(appState.members, rawAccs);
  appState.settings = {
    ...defSet,
    ...(payloadData.settings || {}),
    categories: (payloadData.settings && payloadData.settings.categories) ? payloadData.settings.categories : defSet.categories,
    rules: (payloadData.settings && Array.isArray(payloadData.settings.rules)) ? payloadData.settings.rules : defSet.rules,
    uiLabels: { ...getDefaultUiLabels(), ...((payloadData.settings && payloadData.settings.uiLabels) || {}) },
    cloudApiUrl: currentUrl,
    driveFolderUrl: resolvedDriveUrl
  };

  if (json.updatedAt) lastKnownCloudTimestamp = String(json.updatedAt);
  if (json.partVersions && typeof json.partVersions === 'object') lastKnownPartVersions = json.partVersions;

  const userObj = json.user || appState.accounts.find(a => String(a.username || '').toLowerCase() === String(sessionTokenState.username || '').toLowerCase());
  if (!userObj || userObj.active === false) {
    return { ok: false, error: 'Tài khoản không hợp lệ hoặc đã bị khóa.' };
  }

  if (json.memberPrivacy && typeof json.memberPrivacy === 'object') memberPrivacyMap = json.memberPrivacy;
  if (json.personalFundSummary !== undefined) personalFundSummaryState = json.personalFundSummary;
  if (Array.isArray(json.publicFundLogs)) publicFundLogsState = json.publicFundLogs;
  appState.currentUser = userObj;
  isDataStale = false;
  refreshBaselinePartHashes();
  saveState(true, false);
  loadNoelEffectAfterAuth();
  return { ok: true, user: userObj, mustChangePassword: Boolean(json.mustChangePassword) };
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const u = document.getElementById('loginUsername').value.trim();
  const p = document.getElementById('loginPassword').value.trim();
  const remember = Boolean(document.getElementById('loginRememberDevice') && document.getElementById('loginRememberDevice').checked);
  attemptLogin(u, p, false, remember);
}

async function attemptLogin(username, password, silent = false, trustOfficeDevice = false) {
  if (!username || !password) return false;
  const url = getCloudApiUrl();
  if (!url) {
    if (!silent) showGateError('Chưa cấu hình địa chỉ máy chủ Apps Script để xác thực.');
    return false;
  }

  const btn = document.getElementById('btnLoginSubmit');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Đang xác thực...';
  }
  showGateError('');

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'LOGIN_AND_FETCH',
        username: username,
        password: password,
        trustOfficeDevice: trustOfficeDevice
      })
    });
    const json = await res.json();
    if (!json || !json.ok || json.empty || !json.sessionToken) {
      const errMsg = (json && json.error) ? json.error : 'Tài khoản hoặc mật khẩu không chính xác.';
      if (!silent) showGateError(errMsg);
      return false;
    }

    saveSessionToken({
      token: json.sessionToken,
      expiresAt: json.expiresAt,
      username: json.user ? json.user.username : username,
      mustChangePassword: Boolean(json.mustChangePassword),
      trustOfficeDevice: trustOfficeDevice
    });

    const applied = applyCloudPayloadAfterAuth(json);
    if (!applied.ok) {
      clearSessionToken();
      if (!silent) showGateError(applied.error);
      return false;
    }

    if (applied.mustChangePassword) {
      closeLoginModal();
      openChangePasswordModal(true);
      if (!silent) {
        showToast('Vui lòng đổi mật khẩu mới (tối thiểu 8 ký tự) trước khi truy cập dữ liệu CLB.', 'info');
      }
      return true;
    }

    startSessionExpiryWatcher();
    closeLoginModal();
    applyThemeAndBranding();
    populateLogMemberFilter();
    updateAuthUI();
    renderRanking();
    renderLogs();
    renderRulesTab();
    switchTab('ranking');
    if (!silent) {
      showToast(`Xin chào ${appState.currentUser.displayName}!`, 'success');
    }
    maybeShowFundReminderModal();
    return true;
  } catch (err) {
    console.warn('Lỗi xác thực đăng nhập:', err);
    if (!silent) showGateError('Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra mạng.');
    return false;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Tiếp tục';
    }
  }
}

let forcedPasswordChangeActive = false;

function openChangePasswordModal(isForced = false) {
  const u = appState.currentUser;
  if (!u) return;
  forcedPasswordChangeActive = Boolean(isForced);
  document.getElementById('changePwdUserSubtitle').textContent = `Tài khoản: ${u.displayName || u.username} (${u.username})`;
  document.getElementById('cpOldPassword').value = '';
  document.getElementById('cpNewPassword').value = '';
  document.getElementById('cpConfirmPassword').value = '';

  toggleEl('cpCloseBtn', !forcedPasswordChangeActive);
  toggleEl('cpForcedNotice', forcedPasswordChangeActive);
  toggleEl('cpLogoutBtn', forcedPasswordChangeActive);

  const modal = document.getElementById('changePasswordModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => document.getElementById('cpOldPassword').focus(), 50);
}

function closeChangePasswordModal(forceClose = false) {
  if (forcedPasswordChangeActive && !forceClose) return;
  const modal = document.getElementById('changePasswordModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function handleChangePasswordSubmit(e) {
  e.preventDefault();
  const u = appState.currentUser;
  const tok = getSessionTokenData();
  if (!u || !tok) return;
  const oldPwd = document.getElementById('cpOldPassword').value.trim();
  const newPwd = document.getElementById('cpNewPassword').value.trim();
  const confirmPwd = document.getElementById('cpConfirmPassword').value.trim();

  if (!oldPwd || newPwd.length < 8) {
    showToast('Mật khẩu mới phải có ít nhất 8 ký tự.', 'error');
    return;
  }
  if (newPwd === oldPwd) {
    showToast('Mật khẩu mới phải khác mật khẩu hiện tại.', 'error');
    return;
  }
  if (newPwd !== confirmPwd) {
    showToast('Xác nhận mật khẩu mới không khớp.', 'error');
    return;
  }

  const url = getCloudApiUrl();
  if (!url) {
    showToast('Chưa có kết nối máy chủ để đổi mật khẩu.', 'error');
    return;
  }

  showToast('Đang cập nhật mật khẩu mới...', 'info');
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'CHANGE_PASSWORD',
        sessionToken: tok.token,
        oldPassword: oldPwd,
        newPassword: newPwd
      })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      if (json && json.sessionExpired) logoutUser(true);
      showToast((json && json.error) || 'Không thể đổi mật khẩu.', 'error');
      return;
    }

    if (json.sessionToken) {
      saveSessionToken({
        token: json.sessionToken,
        expiresAt: json.expiresAt,
        username: u.username,
        mustChangePassword: false
      });
    }
    const wasForced = forcedPasswordChangeActive;
    forcedPasswordChangeActive = false;
    closeChangePasswordModal(true);

    if (json.updatedAt) lastKnownCloudTimestamp = String(json.updatedAt);
    if (json.partVersions) lastKnownPartVersions = json.partVersions;

    if (wasForced) {
      lastKnownPartVersions = {};
      startSessionExpiryWatcher();
      loadNoelEffectAfterAuth();
      await syncFromCloud(true);
      switchTab('ranking');
    } else {
      saveState(true, false);
    }
    showToast('Đã đổi mật khẩu an toàn và thu hồi các phiên đăng nhập cũ!', 'success');
  } catch (err) {
    showToast('Lỗi kết nối khi đổi mật khẩu.', 'error');
  }
}

function logoutUser(skipServerLogout = false) {
  const tok = getSessionTokenData();
  const keepLogo = appState.settings ? appState.settings.logoUrl : '';
  const keepColor = appState.settings ? appState.settings.primaryColor : '#000000';
  const keepName = appState.settings ? appState.settings.clubName : 'CYD Media';
  const keepSub = appState.settings ? appState.settings.subtitle : '';
  const keepApi = getCloudApiUrl();
  const keepDrive = getDriveFolderUrl();
  if (!skipServerLogout && tok && keepApi) {
    try {
      fetch(keepApi, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'LOGOUT', sessionToken: tok.token })
      }).catch(() => {});
    } catch (e) {}
  }
  forcedPasswordChangeActive = false;
  closeChangePasswordModal(true);
  clearSessionToken();
  mySessionOpUndoStack = [];
  mySessionOpRedoStack = [];
  memberPrivacyMap = {};
  personalFundSummaryState = null;
  publicFundLogsState = [];
  fundReminderDismissedMonth = '';
  closeFundReminderModal();
  appState.currentUser = null;
  appState.members = [];
  appState.logs = [];
  appState.attendanceSessions = [];
  appState.fundTransactions = [];
  appState.fundConfig = getDefaultFundConfig();
  appState.events = [];
  appState.accounts = getDefaultAccounts();
  appState.settings = {
    ...getDefaultSettings(),
    logoUrl: keepLogo,
    primaryColor: keepColor,
    clubName: keepName,
    subtitle: keepSub,
    cloudApiUrl: keepApi,
    driveFolderUrl: keepDrive
  };
  try {
    sessionStorage.removeItem(STORAGE_KEY + '_session');
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      settings: {
        logoUrl: keepLogo,
        primaryColor: keepColor,
        clubName: keepName,
        subtitle: keepSub,
        cloudApiUrl: keepApi
      }
    }));
  } catch (e) {}
  applyThemeAndBranding();
  updateAuthUI();
  renderRanking();
  renderLogs();
  openLoginModal();
  showToast('Đã đăng xuất khỏi hệ thống.', 'info');
}


function toggleLoginPasswordVisibility() {
  const inp = document.getElementById('loginPassword');
  const eyeOpen = document.getElementById('loginEyeOpen');
  const eyeClosed = document.getElementById('loginEyeClosed');
  if (!inp) return;
  if (inp.type === 'password') {
    inp.type = 'text';
    if (eyeOpen) eyeOpen.classList.add('hidden');
    if (eyeClosed) eyeClosed.classList.remove('hidden');
  } else {
    inp.type = 'password';
    if (eyeOpen) eyeOpen.classList.remove('hidden');
    if (eyeClosed) eyeClosed.classList.add('hidden');
  }
}


function toggleAccPasswordVisibility() {
  const inp = document.getElementById('accPassword');
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function findLinkedMemberForUser(u) {
  if (!u) return null;
  if (u.memberId) {
    const byId = appState.members.find(m => m.id === u.memberId);
    if (byId) return byId;
  }
  const uname = String(u.username || '').trim().toUpperCase();
  return appState.members.find(m => String(m.mssv || '').trim().toUpperCase() === uname) || null;
}

function openProfileModal() {
  const u = appState.currentUser;
  if (!u) return;
  renderProfileModalContent();
  const modal = document.getElementById('profileModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeProfileModal() {
  const modal = document.getElementById('profileModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function renderProfileModalContent() {
  const u = appState.currentUser;
  const body = document.getElementById('profileModalBody');
  if (!u || !body) return;

  const initials = getInitials(u.displayName || u.username);
  const linkedMem = findLinkedMemberForUser(u);
  let memberScoreHtml = '';

  if (linkedMem) {
    const { ranked } = computeAllMemberScores();
    const m = ranked.find(x => x.id === linkedMem.id);
    if (m) {
      memberScoreHtml = `
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-bold uppercase text-slate-400">Thành tích cá nhân</div>
              <div class="text-xs font-semibold text-slate-700 mt-0.5">${escapeHtml(m.major)} • Năm ${escapeHtml(m.year)}${getMemberClassLabel(m) ? ' • Lớp ' + escapeHtml(getMemberClassLabel(m)) : ''}</div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold border ${escapeAttr(m.badgeClass)}">${m.rank ? 'Hạng #' + escapeHtml(m.rank) + ' • ' : ''}${escapeHtml(m.statusLabel)}</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center text-xs">
            <div class="bg-white p-2 rounded-xl border border-slate-200">
              <span class="text-slate-400 block text-xs">Tổng T</span>
              <strong class="text-base text-theme">${formatNum(m.T)}</strong>
            </div>
            <div class="bg-white p-2 rounded-xl border border-slate-200">
              <span class="text-emerald-600 block text-xs">Điểm P</span>
              <strong>+${formatNum(m.P)}</strong>
            </div>
            <div class="bg-white p-2 rounded-xl border border-slate-200">
              <span class="text-sky-600 block text-xs">BCN (R)</span>
              <strong>+${formatNum(m.R)}</strong>
            </div>
            <div class="bg-white p-2 rounded-xl border border-slate-200">
              <span class="text-rose-600 block text-xs">Trừ (D)</span>
              <strong>−${formatNum(m.D)}</strong>
            </div>
          </div>
          <button type="button" data-act="profile-member-detail" data-id="${escapeAttr(m.id)}" class="w-full py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-theme transition cursor-pointer">
            Xem chi tiết công thức & lịch sử điểm của tôi →
          </button>
        </div>
      `;
    }
  }

  const permsList = u.isSuperAdmin
    ? '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-theme-soft text-theme border border-theme-soft">Toàn quyền quản trị (Super Admin)</span>'
    : Object.keys(PERMISSION_LABELS).filter(k => u.permissions && u.permissions[k]).map(k =>
        `<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">${PERMISSION_LABELS[k]}</span>`
      ).join('') || '<span class="text-xs text-slate-400">Tài khoản thành viên (chỉ xem)</span>';

  body.innerHTML = `
    <div class="flex flex-col items-center text-center space-y-3">
      <div class="relative">
        ${sanitizeSafeUrl(u.avatarUrl)
          ? `<img src="${escapeAttr(sanitizeSafeUrl(u.avatarUrl))}" alt="Avatar" class="w-20 h-20 rounded-full object-cover border-2 border-slate-200 shadow-sm" />`
          : `<div class="w-20 h-20 rounded-full theme-gradient text-white text-2xl font-extrabold flex items-center justify-center shadow-sm">${escapeHtml(initials)}</div>`}
      </div>
      <div>
        <div class="text-base font-extrabold text-slate-900">${escapeHtml(u.displayName)}</div>
        <div class="text-xs text-slate-500 mt-0.5">
          <span class="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">${escapeHtml(u.username)}</span>
          <span class="ml-1">• ${escapeHtml(u.roleLabel || 'Thành viên CLB')}</span>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <label class="px-3.5 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer shadow-xs">
          📷 Đổi ảnh đại diện
          <input type="file" accept="image/png,image/jpeg,image/webp" data-change-act="upload-avatar" class="hidden" />
        </label>
        ${sanitizeSafeUrl(u.avatarUrl) ? `<button type="button" data-act="remove-avatar" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer">Xóa ảnh</button>` : ''}
      </div>
    </div>

    ${memberScoreHtml}

    ${buildProfilePrivacyAndFundHtml(u, linkedMem)}

    <div class="space-y-2">
      <div class="text-xs font-bold text-slate-700">Quyền hạn tài khoản:</div>
      <div class="flex flex-wrap gap-1.5">${permsList}</div>
    </div>

    <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
      <button type="button" data-act="profile-change-pwd" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer">Đổi mật khẩu</button>
      <button type="button" data-act="close-profile" class="px-4 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer">Đóng</button>
    </div>
  `;
}

function handleAvatarUpload(e) {
  const file = e.target.files && e.target.files[0];
  if (!file || !appState.currentUser) return;
  if (file.size > 3 * 1024 * 1024) {
    showToast('Ảnh vượt quá 3MB. Vui lòng chọn ảnh nhỏ hơn.', 'error');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = async () => {
      try {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const ratio = Math.max(size / img.width, size / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.8);

        appState.currentUser.avatarUrl = compressedUrl;
        const idx = appState.accounts.findIndex(a => a.id === appState.currentUser.id);
        if (idx >= 0) appState.accounts[idx].avatarUrl = compressedUrl;
        saveState(true, false);
        updateAuthUI();
        renderProfileModalContent();

        const res = await applyServerOperation('UPDATE_PROFILE', { avatarUrl: compressedUrl });
        if (res && res.ok) {
          showToast('Đã cập nhật ảnh đại diện thành công!', 'success');
        }
      } catch (err) {
        showToast('Không thể xử lý ảnh này.', 'error');
      }
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

async function removeProfileAvatar() {
  if (!appState.currentUser) return;
  appState.currentUser.avatarUrl = '';
  const idx = appState.accounts.findIndex(a => a.id === appState.currentUser.id);
  if (idx >= 0) appState.accounts[idx].avatarUrl = '';
  saveState(true, false);
  updateAuthUI();
  renderProfileModalContent();
  const res = await applyServerOperation('UPDATE_PROFILE', { avatarUrl: '' });
  if (res && res.ok) {
    showToast('Đã xóa ảnh đại diện.', 'info');
  }
}


function toggleToolsMenuPopover(e) {
  if (e) e.stopPropagation();
  closeUserMenuPopover();
  const pop = document.getElementById('toolsMenuPopover');
  const btn = document.getElementById('btnToolsMenu');
  const chev = document.getElementById('toolsMenuChevron');
  if (!pop) return;
  const isOpen = pop.classList.toggle('tools-popover-open');
  if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  if (chev) chev.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
}

function closeToolsMenuPopover() {
  const pop = document.getElementById('toolsMenuPopover');
  const btn = document.getElementById('btnToolsMenu');
  const chev = document.getElementById('toolsMenuChevron');
  if (pop) pop.classList.remove('tools-popover-open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  if (chev) chev.style.transform = 'rotate(0deg)';
}

function toggleSecretInput(inputId) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function toggleUserMenuPopover(e) {
  closeToolsMenuPopover();
  if (e) e.stopPropagation();
  const menu = document.getElementById('userMenuPopover');
  if (menu) menu.classList.toggle('hidden');
}

function closeUserMenuPopover() {
  const menu = document.getElementById('userMenuPopover');
  if (menu) menu.classList.add('hidden');
}

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function updateAuthUI() {
  updateGlobalUndoRedoUI();
  const authArea = document.getElementById('headerAuthArea');
  const loginModal = document.getElementById('loginModal');
  const u = appState.currentUser;

  if (u) {
    if (loginModal) {
      loginModal.classList.add('hidden');
      loginModal.classList.remove('flex');
    }
    const initials = getInitials(u.displayName || u.username);
    const safeAvatar = sanitizeSafeUrl(u.avatarUrl);
    authArea.innerHTML = `
      <button type="button" data-act="toggle-user-menu" class="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 transition cursor-pointer shadow-2xs">
        ${safeAvatar
          ? `<img src="${escapeAttr(safeAvatar)}" alt="Avatar" class="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0" />`
          : `<span class="w-7 h-7 rounded-full theme-gradient text-white text-xs font-extrabold flex items-center justify-center shrink-0">${escapeHtml(initials)}</span>`}
        <span class="hidden sm:flex flex-col text-left leading-tight max-w-[185px]">
          <span class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(u.displayName)}</span>
          <span class="text-xs font-semibold text-theme truncate">${escapeHtml(u.roleLabel || u.username)}</span>
        </span>
        <svg class="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
      </button>

      <div id="userMenuPopover" class="hidden absolute right-0 top-12 w-60 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2 z-50 animate-fade-in">
        <div class="px-4 py-2.5 border-b border-slate-100">
          <div class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(u.displayName)}</div>
          <div class="text-xs text-slate-500 truncate">${escapeHtml(u.username)} • ${escapeHtml(u.roleLabel || 'Thành viên')}</div>
        </div>
        <div class="p-1.5 space-y-0.5">
          <button type="button" data-act="menu-profile" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer text-left">
            <svg class="w-4 h-4 text-theme shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
            <span>Thông tin tài khoản</span>
          </button>
          <button type="button" data-act="menu-change-pwd" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer text-left">
            <svg class="w-4 h-4 text-theme shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"/></svg>
            <span>Đổi mật khẩu</span>
          </button>
          <button type="button" data-act="menu-pwa" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer text-left">
            <svg class="w-4 h-4 text-theme shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
            <span>Cài App lên điện thoại</span>
          </button>
          <div class="my-1 border-t border-slate-100"></div>
          <button type="button" data-act="menu-logout" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer text-left">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    `;
  } else {
    if (loginModal) {
      loginModal.classList.remove('hidden');
      loginModal.classList.add('flex');
    }
    authArea.innerHTML = `
      <button type="button" data-act="open-login" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold btn-theme shadow-xs cursor-pointer">
        <span>Đăng nhập</span>
      </button>
    `;
  }

  const showScoring = canAccessScoring();
  const showMembers = hasPerm('manageMembers');
  const showAttendance = hasPerm('attendance');
  const showFund = canViewFund();
  const showSettings = canAccessSettings();
  const hasAnyAdmin = showScoring || showMembers || showAttendance || showFund || showSettings;

  toggleEl('sidebarAdminGroup', hasAnyAdmin);
  toggleEl('tab-btn-scoring', showScoring);
  toggleEl('tab-btn-members', showMembers);
  toggleEl('tab-btn-attendance', showAttendance);
  toggleEl('tab-btn-fund', showFund);
  toggleEl('tab-btn-settings', showSettings);
  toggleEl('btnCreateEvent', canManageEvents());

  renderMobileBottomNavAndSheet();

  toggleEl('btnEditRulesShortcut', hasPerm('manageSettings'));
  toggleEl('btnShortcutEditCats', hasPerm('manageSettings'));
  toggleEl('btnScoringExportCsv', isSuperAdmin());

  renderLogs();
  if (appState.activeTab === 'scoring') renderScoringTab();
  if (appState.activeTab === 'members') renderMembersTab();
  if (appState.activeTab === 'attendance') renderAttendanceTab();
  if (appState.activeTab === 'fund') renderFundTab();
  if (appState.activeTab === 'events') renderEventsTab();
  if (appState.activeTab === 'settings') renderSettingsTab();
}

function toggleEl(id, show) {
  const el = document.getElementById(id);
  if (!el) return;
  if (show) el.classList.remove('hidden');
  else el.classList.add('hidden');
}

// =========================================================================
// 4. THEME & BRANDING ĐỘNG
// =========================================================================
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function shadeHex(hex, percent) {
  const { r, g, b } = hexToRgb(hex);
  const adjust = (c) => Math.max(0, Math.min(255, percent < 0 ? Math.round(c * (1 + percent)) : Math.round(c + (255 - c) * percent)));
  return '#' + [adjust(r), adjust(g), adjust(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

function handleLogoImgError(imgEl) {
  if (!imgEl || !imgEl.parentElement) return;
  const p = imgEl.parentElement;
  p.classList.add('theme-gradient');
  p.classList.remove('bg-white', 'border', 'border-slate-200');
  p.innerHTML = DEFAULT_LOGO_SVG;
}

function applyThemeAndBranding() {
  const s = appState.settings;
  const primary = sanitizeSafeColor(s.primaryColor || '#0f766e');
  const root = document.documentElement;
  root.style.setProperty('--primary', primary);
  root.style.setProperty('--primary-dark', shadeHex(primary, -0.22));
  root.style.setProperty('--primary-light', shadeHex(primary, 0.25));
  root.style.setProperty('--primary-soft', shadeHex(primary, 0.92));
  root.style.setProperty('--primary-border', shadeHex(primary, 0.72));

  document.getElementById('headerClubName').textContent = s.clubName || 'CLB CYD Media';
  const mobSub = document.getElementById('mobileClubSubtitle');
  if (mobSub) mobSub.textContent = s.clubName || 'CLB CYD Media';
  document.getElementById('headerSubtitle').textContent = s.subtitle || '';
  document.getElementById('footerBrandText').textContent = `© 2026 ${s.clubName || 'CLB CYD Media'} — ${s.subtitle.split('•')[0].trim()}`;
  document.title = `${s.clubName || 'CLB CYD Media'} — Hệ thống Quản lý Điểm Cống Hiến`;

  const safeLogoUrl = sanitizeSafeUrl(s.logoUrl);
  ['headerLogoContainer', 'mobileLogoContainer', 'settingsLogoPreview', 'pwaModalLogoPreview', 'gateLogoContainer'].forEach(elId => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (safeLogoUrl) {
      el.classList.remove('theme-gradient');
      el.classList.add('bg-white', 'border', 'border-slate-200');
      el.innerHTML = '';
      const img = document.createElement('img');
      img.src = safeLogoUrl;
      img.alt = 'Logo CLB';
      img.className = 'w-full h-full object-cover';
      img.addEventListener('error', () => handleLogoImgError(img));
      el.appendChild(img);
    } else {
      el.classList.add('theme-gradient');
      el.classList.remove('bg-white', 'border', 'border-slate-200');
      el.innerHTML = DEFAULT_LOGO_SVG;
    }
  });

  const picker = document.getElementById('customColorPicker');
  const hexLabel = document.getElementById('currentColorHex');
  if (picker) picker.value = primary;
  if (hexLabel) hexLabel.textContent = primary.toUpperCase();
  const logoInfo = document.getElementById('logoSourceInfo');
  if (logoInfo) logoInfo.textContent = s.logoUrl ? (s.logoSourceLabel || 'Logo tùy chỉnh') : 'Đang dùng logo mặc định (SVG)';
  syncBrowserIconAndPwaManifest();
  applyCustomLabels();
}

let currentManifestBlobUrl = '';

function buildDefaultSvgDataUrl(primaryHex) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${primaryHex}"/><stop offset="100%" stop-color="${shadeHex(primaryHex, -0.22)}"/></linearGradient></defs><circle cx="64" cy="64" r="64" fill="url(#g)"/><g fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" transform="translate(24,24) scale(3.33)"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/></g></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function renderPngIconFromSource(srcUrl, size, callback, isCircle = false) {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (isCircle) {
          ctx.beginPath();
          ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const ratio = isCircle
          ? Math.max(size / img.width, size / img.height)
          : Math.min(size / img.width, size / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        callback(canvas.toDataURL('image/png'));
      } catch (e) {
        callback(srcUrl);
      }
    };
    img.onerror = () => callback(srcUrl);
    img.src = srcUrl;
  } catch (e) {
    callback(srcUrl);
  }
}

function syncBrowserIconAndPwaManifest() {
  const s = appState.settings || {};
  const primary = s.primaryColor || '#0f766e';
  const clubName = s.clubName || 'CLB CYD Media';
  const subtitle = s.subtitle || 'Hệ thống Quản lý Điểm Cống Hiến';
  const fallbackSvg = buildDefaultSvgDataUrl(primary);
  const rawLogo = (s.logoUrl && String(s.logoUrl).trim()) ? String(s.logoUrl).trim() : fallbackSvg;

  const metaTheme = document.getElementById('metaThemeColor');
  if (metaTheme) metaTheme.setAttribute('content', primary);
  const metaAppleTitle = document.getElementById('metaAppleTitle');
  if (metaAppleTitle) metaAppleTitle.setAttribute('content', clubName);
  const pwaAppName = document.getElementById('pwaModalAppName');
  if (pwaAppName) pwaAppName.textContent = `Cài đặt Ứng dụng ${clubName}`;

  const faviconEl = document.getElementById('dynamicFavicon');
  const appleIconEl = document.getElementById('dynamicAppleIcon');
  const manifestEl = document.getElementById('dynamicManifest');

  if (faviconEl) {
    faviconEl.type = rawLogo.startsWith('data:image/svg') ? 'image/svg+xml' : 'image/png';
    faviconEl.href = rawLogo;
  }

  const isDirectHttpLogo = /^https?:\/\//i.test(rawLogo);
  renderPngIconFromSource(rawLogo, 512, (png512Url) => {
    const iconForManifest = isDirectHttpLogo ? rawLogo : png512Url;
    const iconMime = isDirectHttpLogo
      ? (rawLogo.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : (rawLogo.toLowerCase().endsWith('.jpg') || rawLogo.toLowerCase().endsWith('.jpeg')) ? 'image/jpeg' : 'image/png')
      : 'image/png';

    if (appleIconEl) appleIconEl.href = iconForManifest;
    if (faviconEl && !rawLogo.startsWith('data:image/svg')) {
      renderPngIconFromSource(rawLogo, 128, (roundFaviconUrl) => {
        faviconEl.type = 'image/png';
        faviconEl.href = roundFaviconUrl;
      }, true);
    }
    if (manifestEl) {
      const baseUrl = window.location.href.split('#')[0].split('?')[0];
      const dirUrl = baseUrl.endsWith('/') ? baseUrl : baseUrl.substring(0, baseUrl.lastIndexOf('/') + 1);
      const manifestObj = {
        id: dirUrl,
        name: `${clubName} — Điểm Cống Hiến`,
        short_name: clubName,
        description: subtitle,
        start_url: baseUrl,
        scope: dirUrl,
        display: 'standalone',
        background_color: '#f8fafc',
        theme_color: primary,
        orientation: 'portrait-primary',
        icons: [
          { src: iconForManifest, sizes: '192x192', type: iconMime, purpose: 'any' },
          { src: iconForManifest, sizes: '512x512', type: iconMime, purpose: 'any' }
        ]
      };
      const manifestDataUrl = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifestObj));
      manifestEl.href = manifestDataUrl;
    }
  });
}

let deferredPwaPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  const box = document.getElementById('pwaNativePromptBox');
  if (box) box.classList.remove('hidden');
});

window.addEventListener('appinstalled', () => {
  deferredPwaPrompt = null;
  const box = document.getElementById('pwaNativePromptBox');
  if (box) box.classList.add('hidden');
  closePwaInstallModal();
  showToast('Đã cài đặt ứng dụng lên màn hình chính thành công!', 'success');
});

function openPwaInstallModal() {
  const modal = document.getElementById('pwaInstallModal');
  if (!modal) return;
  const box = document.getElementById('pwaNativePromptBox');
  if (box) {
    if (deferredPwaPrompt) box.classList.remove('hidden');
    else box.classList.add('hidden');
  }
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closePwaInstallModal() {
  const modal = document.getElementById('pwaInstallModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function triggerNativePwaInstall() {
  if (!deferredPwaPrompt) return;
  deferredPwaPrompt.prompt();
  const { outcome } = await deferredPwaPrompt.userChoice;
  if (outcome === 'accepted') {
    deferredPwaPrompt = null;
  }
}

function applyCustomLabels() {
  const defaults = getDefaultUiLabels();
  const custom = (appState.settings && appState.settings.uiLabels) || {};
  document.querySelectorAll('[data-ui-label]').forEach(el => {
    const key = el.getAttribute('data-ui-label');
    const val = (custom[key] !== undefined && String(custom[key]).trim() !== '') ? custom[key] : defaults[key];
    if (val !== undefined) el.textContent = val;
  });
}

// =========================================================================
// 5. CÔNG THỨC TÍNH ĐIỂM T = 10 + (P * K) + R - D
// =========================================================================
function getCategoryMeta(group, code) {
  const list = (appState.settings.categories && appState.settings.categories[group]) || [];
  return list.find(c => c.code === code) || { code, label: `Hạng mục (${code})`, points: 0, unit: 'lần', annualCap: 0 };
}

function calculateCoefficientK(major, year, eligibleForK, memberType = 'Chính thức') {
  if (memberType !== 'Chính thức' || !eligibleForK) return 1.00;
  const yr = Number(year);
  if (yr === 3) return 1.50;
  if (yr === 2 && YEAR2_PRIORITY_MAJORS.includes(major)) return 1.25;
  return 1.00;
}

function computeAllMemberScores() {
  const pCats = appState.settings.categories.P || [];
  const capMap = {};
  pCats.forEach(c => {
    if (Number(c.annualCap) > 0) capMap[c.code] = Number(c.annualCap);
  });

  const computed = appState.members.map(member => {
    const mLogs = appState.logs.filter(l => l.memberId === member.id);
    const pByCode = {};
    let R = 0;
    let D = 0;

    mLogs.forEach(log => {
      const pts = Number(log.points) || 0;
      if (log.group === 'P') pByCode[log.code] = (pByCode[log.code] || 0) + pts;
      else if (log.group === 'R') R += pts;
      else if (log.group === 'D') D += pts;
    });

    let P = 0;
    const cappedDetails = [];
    Object.keys(pByCode).forEach(code => {
      const raw = pByCode[code];
      const cap = capMap[code];
      if (cap && cap > 0) {
        const capped = Math.min(raw, cap);
        P += capped;
        cappedDetails.push({ code, raw, capped, cap });
      } else {
        P += raw;
      }
    });

    const mType = member.memberType || 'Chính thức';
    const K = calculateCoefficientK(member.major, member.year, member.eligibleForK, mType);
    const T = Math.round((BASE_SCORE + (P * K) + R - D) * 100) / 100;

    return {
      ...member,
      memberType: mType,
      logs: mLogs,
      pByCode,
      cappedDetails,
      P: Math.round(P * 100) / 100,
      K,
      R: Math.round(R * 100) / 100,
      D: Math.round(D * 100) / 100,
      T
    };
  });

  computed.sort((a, b) => {
    if (b.T !== a.T) return b.T - a.T;
    if ((b.P * b.K) !== (a.P * a.K)) return (b.P * b.K) - (a.P * a.K);
    return a.name.localeCompare(b.name, 'vi');
  });

  const poolMembers = computed.filter(m => m.inAveragePool && m.memberType !== 'Đình chỉ' && m.memberType !== 'Rời CLB');
  const avgScore = poolMembers.length > 0
    ? Math.round((poolMembers.reduce((sum, m) => sum + m.T, 0) / poolMembers.length) * 100) / 100
    : 0;
  const months = Math.max(1, Number(appState.settings.monthsPerYear) || 10);
  const avgMonthly = Math.round((avgScore / months) * 100) / 100;

  const activeOnly = computed.filter(m => !isMemberLockedStatus(m.memberType));
  const topScore = activeOnly.length > 0 ? activeOnly[0].T : null;
  let activeRankCounter = 0;
  const ranked = computed.map((m) => {
    const locked = isMemberLockedStatus(m.memberType);
    const rank = locked ? null : (++activeRankCounter);
    const isTop1 = !locked && rank === 1 && m.T >= 20 && topScore !== null;

    let statusKey = 'STANDARD';
    let statusLabel = 'Ổn định (≥20đ)';
    let badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';

    if (m.T < 5) {
      statusKey = 'REVIEW';
      statusLabel = 'Xem xét tư cách TV';
      badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
    } else if (m.T < 7) {
      statusKey = 'WARNING';
      statusLabel = 'Cảnh báo & Giải trình';
      badgeClass = 'bg-orange-50 text-orange-700 border-orange-200';
    } else if (m.T < 20) {
      statusKey = 'REMIND';
      statusLabel = 'Nhắc nhở';
      badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
    } else if (m.T > avgScore) {
      statusKey = 'ABOVE_AVG';
      statusLabel = 'Vượt ĐTB • Khen thưởng';
      badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }

    return { ...m, rank, isTop1, statusKey, statusLabel, badgeClass };
  });

  return { ranked, avgScore, avgMonthly, months, poolMembers };
}



// =========================================================================
// 6. ĐIỀU HƯỚNG TAB (DESKTOP SIDEBAR + MOBILE BOTTOM NAV + MORE SHEET)
// =========================================================================
const TAB_TITLE_MAP = {
  ranking: { labelKey: 'tabRanking', fallback: 'Bảng xếp hạng' },
  logs: { labelKey: 'tabLogs', fallback: 'Nhật ký' },
  rules: { labelKey: 'tabRules', fallback: 'Quy chế' },
  scoring: { labelKey: 'tabScoring', fallback: 'Nhập điểm' },
  members: { labelKey: 'tabMembers', fallback: 'Quản lý thành viên' },
  attendance: { labelKey: 'tabAttendance', fallback: 'Điểm danh' },
  fund: { labelKey: 'tabFund', fallback: 'Quỹ Media' },
  events: { labelKey: '', fallback: 'Sự kiện' },
  settings: { labelKey: 'tabSettings', fallback: 'Cài đặt hệ thống' }
};

function openMobileMoreSheet() {
  const sheet = document.getElementById('mobileMoreSheet');
  if (!sheet) return;
  sheet.classList.remove('hidden');
  sheet.classList.add('flex');
}

function closeMobileMoreSheet() {
  const sheet = document.getElementById('mobileMoreSheet');
  if (!sheet) return;
  sheet.classList.add('hidden');
  sheet.classList.remove('flex');
}

function updateTopbarTitle(tabId) {
  const el = document.getElementById('topbarPageTitle');
  if (!el) return;
  const meta = TAB_TITLE_MAP[tabId] || { labelKey: '', fallback: 'CYD Media' };
  const customLabels = (appState.settings && appState.settings.uiLabels) || {};
  const defaults = getDefaultUiLabels();
  el.textContent = (meta.labelKey && customLabels[meta.labelKey]) || (meta.labelKey && defaults[meta.labelKey]) || meta.fallback;
}


const MOBILE_NAV_META = {
  ranking: {
    label: 'Thông tin',
    fullLabel: 'Thông tin chung',
    sheetTitle: '📊 Thông tin chung',
    sheetSub: 'Bảng xếp hạng & KPI CLB',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>'
  },
  logs: {
    label: 'Nhật ký',
    fullLabel: 'Nhật ký điểm & quỹ',
    sheetTitle: '🕒 Nhật ký',
    sheetSub: 'Nhật ký điểm & Nhật ký quỹ',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>'
  },
  rules: {
    label: 'Quy chế',
    fullLabel: 'Quy chế',
    sheetTitle: '📜 Quy chế',
    sheetSub: 'Công thức & bảng điểm',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>'
  },
  scoring: {
    label: 'Nhập điểm',
    fullLabel: 'Nhập điểm',
    sheetTitle: '✏️ Nhập điểm',
    sheetSub: 'Ghi nhận điểm P, R, D',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>'
  },
  attendance: {
    label: 'Điểm danh',
    fullLabel: 'Điểm danh',
    sheetTitle: '✅ Điểm danh',
    sheetSub: 'Điểm danh buổi sinh hoạt',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>'
  },
  members: {
    label: 'Quản lý TV',
    fullLabel: 'Quản lý TV',
    sheetTitle: '👥 Quản lý TV',
    sheetSub: 'Thêm, sửa, trạng thái',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>'
  },
  fund: {
    label: 'Quỹ Media',
    fullLabel: 'Quỹ Media',
    sheetTitle: '💰 Quỹ Media',
    sheetSub: 'Thu chi & đóng quỹ 20k/tháng',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>'
  },
  settings: {
    label: 'Cài đặt',
    fullLabel: 'Cài đặt hệ thống',
    sheetTitle: '⚙️ Cài đặt',
    sheetSub: 'Tài khoản, màu sắc, Cloud',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>'
  },
  profile: {
    label: 'Tài khoản',
    fullLabel: 'Tài khoản cá nhân',
    sheetTitle: '👤 Tài khoản',
    sheetSub: 'Hồ sơ, đóng quỹ & riêng tư',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>'
  },
  events: {
    label: 'Sự kiện',
    fullLabel: 'Sự kiện & Lịch hoạt động',
    sheetTitle: '📅 Sự kiện',
    sheetSub: 'Deadline, đăng ký & điểm danh',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>'
  },
  more: {
    label: 'Menu',
    fullLabel: 'Menu chức năng',
    icon: '<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>'
  }
};

// Tài khoản không vào được Quỹ Media có mục "Đóng quỹ" riêng trong Menu
function getMobileNavLayoutForUser() {
  const layout = getBaseMobileNavLayout();
  if (!layout.bar.includes('events') && !layout.sheet.includes('events')) {
    layout.sheet = ['events', ...layout.sheet];
  }
  if (!layout.bar.includes('logs') && !layout.sheet.includes('logs')) {
    layout.sheet = ['logs', ...layout.sheet];
  }
  if (appState.currentUser && !canViewFund()) layout.sheet = ['dues', ...layout.sheet];
  return layout;
}

function getBaseMobileNavLayout() {
  const showScoring = canAccessScoring();
  const showAttendance = hasPerm('attendance');
  const showMembers = hasPerm('manageMembers');
  const showFund = canViewFund();
  const showSettings = canAccessSettings();
  const hasOtherBcnPerms = showScoring || showAttendance || showMembers || showSettings;

  // 1. Super Admin: Thông tin chung > Nhập điểm > Điểm danh > Quỹ Media > Menu
  if (isSuperAdmin()) {
    return {
      bar: ['ranking', 'scoring', 'attendance', 'fund', 'more'],
      sheet: ['events', 'logs', 'rules', 'members', 'settings', 'profile', 'pwa']
    };
  }

  // 2. Thủ quỹ thuần (chỉ có manageFund, không có quyền BCN khác):
  // Thông tin chung > Sự kiện > Quỹ Media > Tài khoản > Menu
  if (showFund && !hasOtherBcnPerms) {
    return {
      bar: ['ranking', 'events', 'fund', 'profile', 'more'],
      sheet: ['logs', 'rules', 'changepwd', 'pwa']
    };
  }

  // 3. CTV BCN: Thông tin chung > Sự kiện > [ưu tiên: Nhập điểm > Quỹ Media (nếu có) > Điểm danh > Quản lý TV] > Menu
  if (hasOtherBcnPerms) {
    const bcnPriority = [];
    if (showScoring) bcnPriority.push('scoring');
    if (showFund) bcnPriority.push('fund');
    if (showAttendance) bcnPriority.push('attendance');
    if (showMembers) bcnPriority.push('members');
    if (showSettings) bcnPriority.push('settings');

    const bar = ['ranking', 'events'];
    const overflow = [];
    bcnPriority.forEach(k => {
      if (bar.length < 4) bar.push(k);
      else overflow.push(k);
    });
    // Đảm bảo tối thiểu 5 công cụ (kể cả Menu)
    if (bar.length < 4) bar.push('rules');
    if (bar.length < 4) bar.push('profile');
    bar.push('more');

    const sheet = ['logs', ...overflow];
    if (!bar.includes('rules')) sheet.push('rules');
    if (!bar.includes('profile')) sheet.push('profile');
    sheet.push('pwa');
    return { bar, sheet };
  }

  // 4. Thành viên thường: Thông tin chung > Sự kiện > Quy chế > Tài khoản > Menu
  return {
    bar: ['ranking', 'events', 'rules', 'profile', 'more'],
    sheet: ['logs', 'changepwd', 'pwa']
  };
}

function renderMobileBottomNavAndSheet() {
  const barEl = document.getElementById('mobileBottomNavBar');
  const gridEl = document.getElementById('mobileMoreSheetGrid');
  if (!barEl || !gridEl) return;

  const layout = getMobileNavLayoutForUser();
  const activeTab = appState.activeTab || 'ranking';
  const activeInBar = layout.bar.includes(activeTab);

  barEl.innerHTML = layout.bar.map(key => {
    const meta = MOBILE_NAV_META[key];
    if (!meta) return '';
    const isMore = key === 'more';
    const isProfile = key === 'profile';
    const isActive = isMore ? !activeInBar : (key === activeTab);
    const act = isMore ? 'mnav-more' : (isProfile ? 'mnav-profile' : 'mnav-tab');
    return `
      <button type="button" data-act="${act}" ${!isMore && !isProfile ? `data-tab="${escapeAttr(key)}"` : ''} id="mnav-${escapeAttr(key)}" class="mnav-btn name-pill-btn cursor-pointer ${isActive ? 'bottom-nav-active' : ''}" aria-label="${escapeAttr(meta.fullLabel)}">
        ${meta.icon}
        <span class="name-pill-label">${escapeHtml(meta.label)}</span>
      </button>
    `;
  }).join('');

  gridEl.innerHTML = layout.sheet.map(key => {
    if (key === 'pwa') {
      return `
        <button type="button" data-act="msheet-pwa" class="p-3.5 rounded-2xl bg-theme-soft border border-theme-soft text-left cursor-pointer">
          <div class="text-sm font-bold text-theme">📲 Cài App</div>
          <div class="text-xs text-slate-600 mt-0.5">Lưu ra màn hình chính</div>
        </button>
      `;
    }
    if (key === 'dues') {
      return `
        <button type="button" data-act="msheet-dues" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left cursor-pointer">
          <div class="text-sm font-bold text-slate-900">💳 Đóng quỹ</div>
          <div class="text-xs text-slate-500 mt-0.5">Mã QR, số tài khoản</div>
        </button>
      `;
    }
    if (key === 'changepwd') {
      return `
        <button type="button" data-act="msheet-changepwd" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left cursor-pointer">
          <div class="text-sm font-bold text-slate-900">🔑 Đổi mật khẩu</div>
          <div class="text-xs text-slate-500 mt-0.5">Cập nhật mật khẩu mới</div>
        </button>
      `;
    }
    if (key === 'quicksearch') {
      return `
        <button type="button" data-act="msheet-quicksearch" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left cursor-pointer">
          <div class="text-sm font-bold text-slate-900">🔍 Tìm nhanh</div>
          <div class="text-xs text-slate-500 mt-0.5">Tra cứu TV, điểm, mục</div>
        </button>
      `;
    }
    if (key === 'profile') {
      const m = MOBILE_NAV_META.profile;
      return `
        <button type="button" data-act="msheet-profile" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left cursor-pointer">
          <div class="text-sm font-bold text-slate-900">${m.sheetTitle}</div>
          <div class="text-xs text-slate-500 mt-0.5">${m.sheetSub}</div>
        </button>
      `;
    }
    const meta = MOBILE_NAV_META[key];
    if (!meta) return '';
    return `
      <button type="button" data-act="msheet-tab" data-tab="${escapeAttr(key)}" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left cursor-pointer">
        <div class="text-sm font-bold text-slate-900">${meta.sheetTitle}</div>
        <div class="text-xs text-slate-500 mt-0.5">${meta.sheetSub}</div>
      </button>
    `;
  }).join('');
}

function switchTab(tabId) {
  if (tabId === 'scoring' && !canAccessScoring()) { openLoginModal(); return; }
  if (tabId === 'members' && !hasPerm('manageMembers')) { openLoginModal(); return; }
  if (tabId === 'attendance' && !hasPerm('attendance')) { openLoginModal(); return; }
  if (tabId === 'fund' && !canViewFund()) { showToast('Tạm thời chỉ Admin và CTV BCN mới được xem quỹ CLB.', 'error'); return; }
  if (tabId === 'settings' && !canAccessSettings()) { openLoginModal(); return; }

  appState.activeTab = tabId;
  updateTopbarTitle(tabId);

  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  const target = document.getElementById(`tab-${tabId}`);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('sidebar-item-active'));
  const activeBtn = document.getElementById(`tab-btn-${tabId}`);
  if (activeBtn) activeBtn.classList.add('sidebar-item-active');

  renderMobileBottomNavAndSheet();

  if (tabId === 'ranking') renderRanking();
  if (tabId === 'logs') { renderLogs(); switchLogsSubtab(activeLogsSubtab); }
  if (tabId === 'rules') renderRulesTab();
  if (tabId === 'scoring') renderScoringTab();
  if (tabId === 'members') renderMembersTab();
  if (tabId === 'attendance') renderAttendanceTab();
  if (tabId === 'fund') renderFundTab();
  if (tabId === 'events') renderEventsTab();
  if (tabId === 'settings') renderSettingsTab();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =========================================================================
// 7. TAB 1: BẢNG XẾP HẠNG (KPI + BỘ LỌC GỌN + TABLE DESKTOP / CARD MOBILE)
// =========================================================================
function toggleRankingFilters() {
  const box = document.getElementById('rankingFilterDropdowns');
  if (!box) return;
  box.classList.toggle('hidden');
  box.classList.toggle('grid');
}

function resetRankingFilters() {
  document.getElementById('filterSearch').value = '';
  document.getElementById('filterMajor').value = 'ALL';
  document.getElementById('filterYear').value = 'ALL';
  document.getElementById('filterStatus').value = 'ALL';
  appState.activeKpiPanel = null;
  renderRanking();
}

function handleKpiClick(kpiType) {
  if (appState.activeKpiPanel === kpiType) {
    appState.activeKpiPanel = null;
    document.getElementById('filterStatus').value = 'ALL';
  } else {
    appState.activeKpiPanel = kpiType;
    if (kpiType === 'total' || kpiType === 'avg') document.getElementById('filterStatus').value = 'ALL';
    if (kpiType === 'above') document.getElementById('filterStatus').value = 'ABOVE_AVG';
    if (kpiType === 'warning') document.getElementById('filterStatus').value = 'UNDER_20';
  }
  renderRanking();
}

function closeKpiPanel() {
  appState.activeKpiPanel = null;
  document.getElementById('filterStatus').value = 'ALL';
  renderRanking();
}

function renderKpiDetailPanel(data) {
  const panel = document.getElementById('kpiDetailPanel');
  document.querySelectorAll('.kpi-card').forEach(c => c.classList.remove('kpi-card-active'));

  if (!appState.activeKpiPanel) {
    panel.classList.add('hidden');
    return;
  }

  const activeCard = document.getElementById(`kpi-card-${appState.activeKpiPanel}`);
  if (activeCard) activeCard.classList.add('kpi-card-active');
  panel.classList.remove('hidden');

  const { ranked, avgScore, avgMonthly, months, poolMembers } = data;
  const activeRanked = ranked.filter(m => !isMemberLockedStatus(m.memberType));

  if (appState.activeKpiPanel === 'total') {
    const counts = {};
    ranked.forEach(m => { counts[m.memberType] = (counts[m.memberType] || 0) + 1; });
    panel.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-extrabold text-slate-900">Phân bổ Thành viên CLB (${ranked.length} hồ sơ)</h3>
          <p class="text-xs text-slate-500 mt-0.5">Đang hoạt động: <strong>${activeRanked.length}</strong> TV. Nhóm Rời CLB / Đình chỉ được quản lý trong mục Thành viên.</p>
        </div>
        <button type="button" data-act="close-kpi" class="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0">Đóng ✕</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3">
        ${['Chính thức', 'Dự bị', 'Tạm dừng', 'Đình chỉ', 'Rời CLB'].map(t => `
          <div class="p-2.5 rounded-xl border ${MEMBER_TYPE_STYLES[t]}">
            <div class="text-xs font-bold">${t}</div>
            <div class="text-lg font-extrabold mt-0.5">${counts[t] || 0}</div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (appState.activeKpiPanel === 'avg') {
    panel.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-extrabold text-slate-900">Chi tiết Điểm trung bình Năm & Tháng</h3>
          <p class="text-xs text-slate-500 mt-0.5">Tính trên <strong>${poolMembers.length} thành viên</strong> thuộc diện xét ĐTB.</p>
        </div>
        <button type="button" data-act="close-kpi" class="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0">Đóng ✕</button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
        <div class="p-3 rounded-xl bg-theme-soft border border-theme-soft">
          <div class="text-xs font-bold text-theme-dark">Điểm trung bình năm</div>
          <div class="text-xl font-extrabold text-theme mt-0.5">${avgScore.toFixed(2)} điểm</div>
        </div>
        <div class="p-3 rounded-xl bg-sky-50 border border-sky-200">
          <div class="text-xs font-bold text-sky-900">Điểm trung bình / tháng (${months} tháng)</div>
          <div class="text-xl font-extrabold text-sky-700 mt-0.5">${avgMonthly.toFixed(2)} điểm / tháng</div>
        </div>
      </div>
    `;
  } else if (appState.activeKpiPanel === 'above') {
    const list = activeRanked.filter(m => m.statusKey === 'ABOVE_AVG');
    panel.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-extrabold text-emerald-800">Vượt Điểm Trung Bình — Diện Khen thưởng (${list.length} TV)</h3>
          <p class="text-xs text-slate-500 mt-0.5">Đã lọc các thành viên có điểm T &gt; ${avgScore.toFixed(2)} và ≥ 20đ.</p>
        </div>
        <button type="button" data-act="close-kpi" class="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0">Bỏ lọc ✕</button>
      </div>
      <div class="mt-3 flex flex-wrap gap-1.5">
        ${list.length === 0 ? '<span class="text-xs text-slate-400">Chưa có thành viên nào vượt ĐTB.</span>' : list.map(m => `
          <button type="button" data-act="member-detail" data-id="${escapeAttr(m.id)}" class="px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer">
            ${m.isTop1 ? '👑 ' : ''}#${escapeHtml(m.rank)} ${escapeHtml(m.name)} (${escapeHtml(formatNum(m.T))}đ)
          </button>
        `).join('')}
      </div>
    `;
  } else if (appState.activeKpiPanel === 'warning') {
    const remind = activeRanked.filter(m => m.statusKey === 'REMIND');
    const warn = activeRanked.filter(m => m.statusKey === 'WARNING');
    const review = activeRanked.filter(m => m.statusKey === 'REVIEW');
    panel.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-extrabold text-amber-800">Nhóm Nhắc nhở / Cảnh báo (Dưới 20 điểm)</h3>
          <p class="text-xs text-slate-500 mt-0.5">Bảng bên dưới đã lọc toàn bộ thành viên dưới 20 điểm.</p>
        </div>
        <button type="button" data-act="close-kpi" class="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0">Bỏ lọc ✕</button>
      </div>
      <div class="grid grid-cols-3 gap-2 mt-3">
        <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
          <div class="text-xs font-bold text-amber-800">Nhắc nhở</div>
          <div class="text-lg font-extrabold text-amber-700">${remind.length}</div>
        </div>
        <div class="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-center">
          <div class="text-xs font-bold text-orange-800">Cảnh báo</div>
          <div class="text-lg font-extrabold text-orange-700">${warn.length}</div>
        </div>
        <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-center">
          <div class="text-xs font-bold text-rose-800">Xem xét</div>
          <div class="text-lg font-extrabold text-rose-700">${review.length}</div>
        </div>
      </div>
    `;
  }
}

function renderRanking() {
  const data = computeAllMemberScores();
  const { ranked, avgScore, avgMonthly, poolMembers } = data;
  const activeRanked = ranked.filter(m => !isMemberLockedStatus(m.memberType));

  document.getElementById('kpiTotalMembers').textContent = activeRanked.length;
  document.getElementById('kpiPoolCount').textContent = `${poolMembers.length} diện ĐTB`;
  document.getElementById('kpiAvgScore').textContent = avgScore.toFixed(2);
  document.getElementById('kpiAvgMonthly').textContent = avgMonthly.toFixed(2);
  document.getElementById('kpiAboveAvg').textContent = activeRanked.filter(m => m.statusKey === 'ABOVE_AVG').length;
  document.getElementById('kpiWarningCount').textContent = activeRanked.filter(m => m.T < 20).length;
  document.getElementById('logCountBadge').textContent = appState.logs.length;

  renderMyScoreCard(data);
  renderKpiDetailPanel(data);

  const q = document.getElementById('filterSearch').value.trim().toLowerCase();
  const fMajor = document.getElementById('filterMajor').value;
  const fYear = document.getElementById('filterYear').value;
  const fStatus = document.getElementById('filterStatus').value;

  const activeFilterCount = (fMajor !== 'ALL' ? 1 : 0) + (fYear !== 'ALL' ? 1 : 0) + (fStatus !== 'ALL' ? 1 : 0);
  const badgeEl = document.getElementById('rankingFilterBadge');
  if (badgeEl) {
    badgeEl.textContent = activeFilterCount;
    if (activeFilterCount > 0) badgeEl.classList.remove('hidden');
    else badgeEl.classList.add('hidden');
  }
  toggleEl('btnResetRankingFilters', activeFilterCount > 0 || q.length > 0);

  const filtered = activeRanked.filter(m => {
    if (q && !`${m.name} ${m.mssv} ${m.role} ${m.major} ${getMemberClassLabel(m)} ${m.memberType}`.toLowerCase().includes(q)) return false;
    if (fMajor !== 'ALL' && m.major !== fMajor) return false;
    if (fYear !== 'ALL' && String(m.year) !== fYear) return false;
    if (fStatus === 'UNDER_20') {
      if (m.T >= 20) return false;
    } else if (fStatus !== 'ALL' && m.statusKey !== fStatus) {
      return false;
    }
    return true;
  });

  document.getElementById('rankingCountInfo').textContent = `${filtered.length} / ${activeRanked.length} TV`;

  const tbody = document.getElementById('rankingTableBody');
  const mobileList = document.getElementById('rankingMobileList');

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-12 text-center text-slate-400">Không tìm thấy thành viên nào phù hợp.</td></tr>`;
    mobileList.innerHTML = `<div class="py-10 text-center text-sm text-slate-400">Không tìm thấy thành viên nào phù hợp.</div>`;
    return;
  }

  tbody.innerHTML = filtered.map(m => {
    let rankDisplay = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold bg-slate-100 text-slate-600">#${m.rank}</span>`;
    if (m.rank === 1) rankDisplay = `<span class="inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-extrabold bg-amber-100 text-amber-700 ring-2 ring-amber-300">👑 1</span>`;
    else if (m.rank === 2) rankDisplay = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold bg-slate-200 text-slate-700">2</span>`;
    else if (m.rank === 3) rankDisplay = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold bg-orange-100 text-orange-700">3</span>`;

    const typeBadge = `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-bold border ${MEMBER_TYPE_STYLES[m.memberType] || MEMBER_TYPE_STYLES['Chính thức']}">${escapeHtml(m.memberType)}</span>`;
    const topBadge = m.isTop1 ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 mr-1 mb-0.5">👑 Top 1</span>` : '';
    const scoreColor = m.T < 5 ? 'text-rose-600' : m.T < 20 ? 'text-amber-600' : 'text-theme';

    return `
      <tr data-act="member-detail" data-id="${escapeAttr(m.id)}" class="hover:bg-slate-50 transition-colors cursor-pointer group">
        <td class="py-3 px-4 text-center">${rankDisplay}</td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-slate-900 group-hover:text-theme transition-colors">${escapeHtml(m.name)}</span>
            ${typeBadge}
          </div>
          <div class="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
            <span class="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">${escapeHtml(m.mssv)}</span>
            <span>•</span>
            <span class="truncate max-w-[170px]">${escapeHtml(m.role)}</span>
          </div>
        </td>
        <td class="py-3 px-4">
          <div class="text-xs font-bold text-theme">${getMemberClassLabel(m) ? 'Lớp ' + escapeHtml(getMemberClassLabel(m)) : '<span class="text-slate-400 font-normal">Chưa rõ lớp</span>'}</div>
          <div class="text-xs font-medium text-slate-700 mt-0.5">${escapeHtml(m.major)} • N${escapeHtml(m.year)}</div>
        </td>
        <td class="py-3 px-3 text-center">
          <span class="inline-flex px-2 py-0.5 rounded-lg text-xs font-bold ${m.K > 1 ? 'bg-theme-soft text-theme border border-theme-soft' : 'bg-slate-100 text-slate-600'}">×${escapeHtml(m.K.toFixed(2))}</span>
        </td>
        <td class="py-3 px-3 text-center font-semibold text-emerald-700">+${escapeHtml(formatNum(m.P))}</td>
        <td class="py-3 px-3 text-center font-semibold text-sky-700">${m.R > 0 ? '+' + escapeHtml(formatNum(m.R)) : '<span class="text-slate-300">0</span>'}</td>
        <td class="py-3 px-3 text-center font-semibold ${m.D > 0 ? 'text-rose-600' : 'text-slate-300'}">${m.D > 0 ? '−' + escapeHtml(formatNum(m.D)) : '0'}</td>
        <td class="py-3 px-4 text-right">
          <span class="text-base font-extrabold ${scoreColor}">${escapeHtml(formatNum(m.T))}</span>
        </td>
        <td class="py-3 px-4">
          <div class="flex flex-wrap items-center">
            ${topBadge}
            <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${escapeAttr(m.badgeClass)}">${escapeHtml(m.statusLabel)}</span>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  mobileList.innerHTML = filtered.map(m => {
    let rankChip = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold bg-slate-100 text-slate-600 shrink-0">#${m.rank}</span>`;
    if (m.rank === 1) rankChip = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold bg-amber-100 text-amber-700 ring-2 ring-amber-300 shrink-0">👑</span>`;
    else if (m.rank === 2) rankChip = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold bg-slate-200 text-slate-700 shrink-0">2</span>`;
    else if (m.rank === 3) rankChip = `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold bg-orange-100 text-orange-700 shrink-0">3</span>`;

    const scoreColor = m.T < 5 ? 'text-rose-600' : m.T < 20 ? 'text-amber-600' : 'text-theme';
    return `
      <div data-act="member-detail" data-id="${escapeAttr(m.id)}" class="p-3.5 hover:bg-slate-50 active:bg-slate-100 transition cursor-pointer flex items-center justify-between gap-3">
        <div class="flex items-start gap-2.5 min-w-0">
          ${rankChip}
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-sm text-slate-900 truncate">${escapeHtml(m.name)}</span>
              <span class="inline-flex px-1.5 py-0.5 rounded text-xs font-bold border ${MEMBER_TYPE_STYLES[m.memberType] || MEMBER_TYPE_STYLES['Chính thức']}">${escapeHtml(m.memberType)}</span>
            </div>
            <div class="text-xs text-slate-500 mt-0.5 truncate">
              <span class="font-mono">${escapeHtml(m.mssv)}</span> • ${escapeHtml(m.major)} N${escapeHtml(m.year)}${m.K > 1 ? ` • <strong class="text-theme">×${escapeHtml(m.K.toFixed(2))}</strong>` : ''}
            </div>
            <div class="mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span class="inline-flex px-2 py-0.5 rounded-full text-xs font-bold border ${escapeAttr(m.badgeClass)}">${m.isTop1 ? '👑 ' : ''}${escapeHtml(m.statusLabel)}</span>
            </div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-xl font-extrabold ${scoreColor} leading-none">${escapeHtml(formatNum(m.T))}</div>
          <div class="text-xs text-slate-400 mt-1">P:+${escapeHtml(formatNum(m.P))} D:−${escapeHtml(formatNum(m.D))}</div>
        </div>
      </div>
    `;
  }).join('');
}

function openPurgeMemberModal(memberId) {
  if (!hasPerm('manageMembers')) { showToast('Bạn không có quyền xóa thành viên.', 'error'); return; }
  const m = appState.members.find(x => x.id === memberId);
  if (!m) return;
  const logCount = appState.logs.filter(l => l.memberId === memberId).length;
  document.getElementById('purgeTargetMemberId').value = m.id;
  document.getElementById('purgeVerifyPassword').value = '';
  document.getElementById('purgeMemberSummary').innerHTML = `
    Bạn sắp xóa vĩnh viễn thành viên <strong>${escapeHtml(m.name)}</strong> (MSSV: <strong>${escapeHtml(m.mssv)}</strong>, trạng thái: <strong>${escapeHtml(m.memberType)}</strong>) cùng toàn bộ <strong>${logCount} bản ghi điểm</strong>, dữ liệu điểm danh và tài khoản đăng nhập liên quan.
  `;
  const modal = document.getElementById('purgeMemberModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => document.getElementById('purgeVerifyPassword').focus(), 50);
}

function closePurgeMemberModal() {
  const modal = document.getElementById('purgeMemberModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.getElementById('purgeTargetMemberId').value = '';
  document.getElementById('purgeVerifyPassword').value = '';
}

async function handlePurgeMemberSubmit(e) {
  e.preventDefault();
  if (!hasPerm('manageMembers') || !appState.currentUser) { showToast('Bạn không có quyền thực hiện thao tác này.', 'error'); return; }
  const memberId = document.getElementById('purgeTargetMemberId').value;
  const enteredPwd = document.getElementById('purgeVerifyPassword').value.trim();
  if (!enteredPwd) { showToast('Vui lòng nhập mật khẩu xác thực.', 'error'); return; }

  const targetMember = appState.members.find(x => x.id === memberId);
  if (!targetMember) { closePurgeMemberModal(); return; }

  const res = await applyServerOperation('PURGE_MEMBER', { memberId, password: enteredPwd });
  if (!res || !res.ok) {
    if (res && res.sessionExpired) closePurgeMemberModal();
    return;
  }

  const targetMssv = String(targetMember.mssv || '').trim().toUpperCase();
  appState.accounts = appState.accounts.filter(a =>
    a.isSuperAdmin || (a.memberId !== memberId && String(a.username || '').trim().toUpperCase() !== targetMssv)
  );
  saveState(true, false);
  closePurgeMemberModal();
  renderRanking();
  populateLogMemberFilter();
  renderLogs();
  if (appState.activeTab === 'members') renderMembersTab();
  showToast(`Đã xác thực & xóa vĩnh viễn thành viên ${targetMember.name}!`, 'success');
}

function switchMemberTab(tabId) {
  ['points', 'fund', 'status'].forEach(k => {
    toggleEl(`member-panel-${k}`, k === tabId);
    const btn = document.getElementById(`member-tabbtn-${k}`);
    if (btn) btn.classList.toggle('subtab-active-theme', k === tabId);
  });
}

// Quỹ cá nhân: chỉ Admin/Thủ quỹ hoặc chính chủ được xem
function buildMemberFundHtml(memberId) {
  const empty = text => `<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">${text}</p>`;
  const linked = findLinkedMemberForUser(appState.currentUser);
  const isOwn = Boolean(linked && linked.id === memberId);
  if (!canViewFund() && !isOwn) return empty('🔒 Chỉ chính chủ, Admin hoặc Thủ quỹ xem được nhật ký quỹ.');

  const row = (title, sub, value, valueClass) => `
    <div class="p-3 rounded-2xl border border-slate-200/80 bg-white flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="text-xs font-bold text-slate-800">${escapeHtml(title)}</div>
        <div class="text-xs text-slate-500 mt-1">${escapeHtml(sub)}</div>
      </div>
      <div class="text-sm font-extrabold shrink-0 ${valueClass}">${value}</div>
    </div>`;

  if (canViewFund()) {
    const txs = getActiveFundTxs()
      .filter(t => t.memberId === memberId)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    if (!txs.length) return empty('Chưa có khoản thu/chi nào gắn với thành viên này.');
    return `<div class="space-y-2">${txs.map(t => row(
      `${t.category || 'Khác'}${t.month && t.category === 'Quỹ tháng' ? ' • Tháng ' + formatMonthVN(t.month) : ''}`,
      `Ngày ${formatDateVN(t.date)}${t.note ? ' • ' + t.note : ''}`,
      `${t.type === 'in' ? '+' : '−'}${formatVND(t.amount)}`,
      t.type === 'in' ? 'text-emerald-600' : 'text-rose-600'
    )).join('')}</div>`;
  }

  const sum = personalFundSummaryState;
  const history = sum && (!sum.memberId || sum.memberId === memberId) && Array.isArray(sum.history) ? sum.history : [];
  if (!history.length) return empty('Chưa có dữ liệu quỹ cá nhân.');
  return `<div class="space-y-2">${history.map(h => row(
    `Quỹ tháng ${formatMonthVN(h.month)}`,
    h.status === 'PAID' ? `Đã đóng${h.date ? ' ngày ' + formatDateVN(h.date) : ''}` : h.status === 'EXEMPT' ? 'Miễn đóng' : 'Chưa đóng',
    formatVND(h.amount),
    h.status === 'PAID' ? 'text-emerald-600' : h.status === 'EXEMPT' ? 'text-slate-500' : 'text-rose-600'
  )).join('')}</div>`;
}

function openMemberDetail(memberId) {
  const { ranked, avgScore } = computeAllMemberScores();
  const m = ranked.find(item => item.id === memberId);
  if (!m) return;

  document.getElementById('modalMemberHeader').innerHTML = `
    <div class="flex items-center gap-2 flex-wrap">
      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/20">Hạng #${escapeHtml(m.rank)}</span>
      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/20">${escapeHtml(m.memberType)}</span>
      ${m.isTop1 ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400 text-amber-950">👑 Top 1 Tri ân</span>' : ''}
    </div>
    <h3 class="text-lg sm:text-xl font-extrabold mt-1.5">${escapeHtml(m.name)}</h3>
    <p class="text-xs text-white/85 mt-0.5">${escapeHtml(m.mssv)} • ${escapeHtml(m.major)} (Năm ${escapeHtml(m.year)}) • ${escapeHtml(m.role)}</p>
  `;

  const sortedLogs = [...m.logs].sort((a, b) => b.date.localeCompare(a.date) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const statusHist = Array.isArray(m.statusHistory) ? [...m.statusHistory].reverse() : [];

  const capBarsHtml = m.cappedDetails.length > 0 ? `
    <div class="mt-4 pt-3 border-t border-slate-200/80 space-y-2">
      ${m.cappedDetails.map(cd => {
        const meta = getCategoryMeta('P', cd.code);
        const pct = Math.min(100, Math.round((cd.capped / cd.cap) * 100));
        return `
          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="font-semibold text-slate-700">Trần điểm/năm: ${escapeHtml(meta.label)}</span>
              <span class="font-bold ${cd.raw > cd.cap ? 'text-amber-600' : 'text-theme'}">${cd.capped} / ${cd.cap}đ ${cd.raw > cd.cap ? `(Thực ghi ${cd.raw}đ)` : ''}</span>
            </div>
            <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div class="h-full bg-theme rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  ` : '';

  document.getElementById('modalMemberBody').innerHTML = `
    <div class="bg-slate-50 rounded-2xl p-4 border border-slate-200/80">
      <div class="flex items-center justify-between flex-wrap gap-2 mb-3">
        <span class="text-xs font-bold uppercase tracking-wider text-slate-500">T = 10 + (P × K) + R − D</span>
        <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${m.badgeClass}">${m.statusLabel}</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
        <div class="bg-white rounded-xl p-2.5 border border-slate-200">
          <div class="text-xs text-slate-500">Cơ sở</div>
          <div class="text-base font-extrabold text-slate-800">10</div>
        </div>
        <div class="bg-white rounded-xl p-2.5 border border-emerald-200">
          <div class="text-xs text-emerald-700">P × K</div>
          <div class="text-base font-extrabold text-emerald-700">${formatNum(m.P)} × ${m.K.toFixed(2)}</div>
          <div class="text-xs text-slate-400">= +${formatNum(Math.round(m.P * m.K * 100) / 100)}</div>
        </div>
        <div class="bg-white rounded-xl p-2.5 border border-sky-200">
          <div class="text-xs text-sky-700">BCN (R)</div>
          <div class="text-base font-extrabold text-sky-700">+${formatNum(m.R)}</div>
          <div class="text-xs text-slate-400">Không nhân K</div>
        </div>
        <div class="bg-white rounded-xl p-2.5 border border-rose-200">
          <div class="text-xs text-rose-700">Trừ (D)</div>
          <div class="text-base font-extrabold text-rose-600">−${formatNum(m.D)}</div>
          <div class="text-xs text-slate-400">Không nhân K</div>
        </div>
        <div class="col-span-2 sm:col-span-1 bg-theme text-white rounded-xl p-2.5">
          <div class="text-xs text-white/80">Tổng T</div>
          <div class="text-lg font-extrabold">${formatNum(m.T)}</div>
          <div class="text-xs text-white/80">ĐTB: ${avgScore.toFixed(2)}</div>
        </div>
      </div>
      ${capBarsHtml}
    </div>

    <div class="pill-tabs-bar pill-tabs-always-label">
      <button type="button" id="member-tabbtn-points" data-act="member-tab" data-val="points" class="pill-tab-btn subtab-active-theme cursor-pointer">Nhật ký điểm</button>
      <button type="button" id="member-tabbtn-fund" data-act="member-tab" data-val="fund" class="pill-tab-btn cursor-pointer">Nhật ký quỹ</button>
      <button type="button" id="member-tabbtn-status" data-act="member-tab" data-val="status" class="pill-tab-btn cursor-pointer">Trạng thái</button>
    </div>

    <div id="member-panel-points">
      <h4 class="text-sm font-bold text-slate-900 mb-3">Lịch sử cộng / trừ điểm (${canViewMemberHistory(m.id) ? sortedLogs.length + ' lượt' : 'Đang ẩn'})</h4>
      ${!canViewMemberHistory(m.id)
        ? '<div class="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">🔒 Thành viên này đã tắt quyền cho người khác xem lịch sử cá nhân. (Admin vẫn xem được để đối soát.)</div>'
        : sortedLogs.length === 0
          ? '<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Chưa có lịch sử ghi nhận điểm nào.</p>'
          : `<div class="space-y-2">
              ${sortedLogs.map(log => {
                const meta = getCategoryMeta(log.group, log.code);
                const isMinus = log.group === 'D';
                const badgeStyle = log.group === 'P' ? 'bg-emerald-50 text-emerald-700' : log.group === 'R' ? 'bg-sky-50 text-sky-700' : 'bg-rose-50 text-rose-700';
                return `
                  <div class="p-3 rounded-2xl border border-slate-200/80 flex items-start justify-between gap-3 bg-white">
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="px-2 py-0.5 rounded-md text-xs font-bold ${badgeStyle}">${log.group === 'P' ? 'Hoạt động (P)' : log.group === 'R' ? 'BCN (R)' : 'Vi phạm (D)'}</span>
                        <span class="text-xs font-bold text-slate-800">${escapeHtml(meta.label)}</span>
                      </div>
                      <p class="text-xs text-slate-600 mt-1">${escapeHtml(log.note)}</p>
                      <div class="text-xs text-slate-400 mt-1">Ngày ${escapeHtml(formatDateVN(log.date))}${log.month ? ` • Tháng ${escapeHtml(log.month)}` : ''} • ${escapeHtml(log.approver)}</div>
                    </div>
                    <div class="text-sm font-extrabold shrink-0 ${isMinus ? 'text-rose-600' : log.group === 'R' ? 'text-sky-700' : 'text-emerald-600'}">
                      ${isMinus ? '−' : '+'}${escapeHtml(formatNum(log.points))}đ
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`
      }
    </div>

    <div id="member-panel-fund" class="hidden">${buildMemberFundHtml(m.id)}</div>

    <div id="member-panel-status" class="hidden">
    ${statusHist.length > 0 ? `
      <div>
        <h4 class="text-sm font-bold text-slate-900 mb-2">Lịch sử Loại / Trạng thái</h4>
        <div class="space-y-1.5">
          ${statusHist.map(sh => `
            <div class="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="inline-flex px-2 py-0.5 rounded font-bold border ${MEMBER_TYPE_STYLES[sh.type] || 'bg-slate-100 text-slate-700'}">${escapeHtml(sh.type)}</span>
                <span class="text-slate-700 ml-2">${escapeHtml(sh.reason)}</span>
              </div>
              <span class="text-xs font-semibold text-slate-400">${escapeHtml(formatDateVN(sh.date))}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Chưa có thay đổi trạng thái.</p>'}
    </div>
  `;

  const modal = document.getElementById('memberModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeMemberModal() {
  const modal = document.getElementById('memberModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

// =========================================================================
// 8. TAB 2: NHẬT KÝ (LỌC THÁNG + XÁC NHẬN XÓA + MOBILE TIMELINE)
// =========================================================================
let activeLogsSubtab = 'points';
let logsPageSize = 50;
let logsCurrentPage = 1;
let publicFundLogPageSize = 50;
let publicFundLogCurrentPage = 1;

function switchLogsSubtab(subId) {
  activeLogsSubtab = subId === 'fund' ? 'fund' : 'points';
  toggleEl('logs-panel-points', activeLogsSubtab === 'points');
  toggleEl('logs-panel-fund', activeLogsSubtab === 'fund');
  document.querySelectorAll('.logs-subtab-btn').forEach(b => b.classList.remove('subtab-active-theme'));
  const btn = document.getElementById(`logs-subbtn-${activeLogsSubtab}`);
  if (btn) btn.classList.add('subtab-active-theme');
  if (activeLogsSubtab === 'fund') renderPublicFundLogs();
}

function resetPublicFundLogPaginationAndRender() {
  publicFundLogCurrentPage = 1;
  renderPublicFundLogs();
}

function resetPublicFundLogFilters() {
  const s = document.getElementById('publicFundLogSearch');
  const t = document.getElementById('publicFundLogType');
  const m = document.getElementById('publicFundLogMonth');
  if (s) s.value = '';
  if (t) t.value = 'ALL';
  if (m) m.value = '';
  resetPublicFundLogPaginationAndRender();
}

function changePublicFundLogPage(delta) {
  publicFundLogCurrentPage = Math.max(1, publicFundLogCurrentPage + delta);
  renderPublicFundLogs();
}

function getPublicFundLogsList() {
  const raw = (canViewFund() && Array.isArray(appState.fundTransactions) && appState.fundTransactions.length > 0)
    ? getActiveFundTxs()
    : (Array.isArray(publicFundLogsState) ? publicFundLogsState : []);
  return raw.slice().sort((a, b) => {
    const cmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (cmp !== 0) return cmp;
    return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
  });
}

function renderPublicFundLogs() {
  const tbody = document.getElementById('publicFundLogTableBody');
  const mobileList = document.getElementById('publicFundLogMobileList');
  const pagerEl = document.getElementById('publicFundLogPaginationBar');
  const countEl = document.getElementById('publicFundLogCountInfo');
  if (!tbody || !mobileList) return;

  const q = (document.getElementById('publicFundLogSearch') ? document.getElementById('publicFundLogSearch').value : '').trim().toLowerCase();
  const fType = document.getElementById('publicFundLogType') ? document.getElementById('publicFundLogType').value : 'ALL';
  const fMonth = document.getElementById('publicFundLogMonth') ? document.getElementById('publicFundLogMonth').value : '';
  toggleEl('btnResetPublicFundLog', Boolean(q || fType !== 'ALL' || fMonth));

  const filtered = getPublicFundLogsList().filter(t => {
    if (fType !== 'ALL' && t.type !== fType) return false;
    if (fMonth) {
      const mk = t.month || String(t.date || '').slice(0, 7);
      if (mk !== fMonth) return false;
    }
    if (q) {
      const hay = `${t.note || ''} ${t.category || ''} ${t.month || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    if (countEl) countEl.textContent = '0 khoản';
    tbody.innerHTML = '<tr><td colspan="4" class="py-12 text-center text-slate-400">Chưa có khoản thu/chi nào phù hợp.</td></tr>';
    mobileList.innerHTML = '<div class="py-10 text-center text-sm text-slate-400">Chưa có khoản thu/chi nào phù hợp.</div>';
    if (pagerEl) pagerEl.classList.add('hidden');
    return;
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / publicFundLogPageSize));
  if (publicFundLogCurrentPage > totalPages) publicFundLogCurrentPage = totalPages;
  const startIdx = (publicFundLogCurrentPage - 1) * publicFundLogPageSize;
  const pageItems = filtered.slice(startIdx, startIdx + publicFundLogPageSize);
  if (countEl) countEl.textContent = `${filtered.length} khoản • Trang ${publicFundLogCurrentPage}/${totalPages}`;

  tbody.innerHTML = pageItems.map(t => {
    const isIn = t.type === 'in';
    const badge = isIn
      ? '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700">Thu</span>'
      : '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700">Chi</span>';
    return `
      <tr class="hover:bg-slate-50/70 transition-colors">
        <td class="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-600">
          <div>${escapeHtml(formatDateVN(t.date))}</div>
          ${t.month ? `<div class="text-slate-400">Quỹ T${escapeHtml(formatMonthVN(t.month))}</div>` : ''}
        </td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-1.5 flex-wrap mb-1">${badge}</div>
          <div class="text-xs font-semibold text-slate-700">${escapeHtml(t.category)}</div>
        </td>
        <td class="py-3 px-4 text-xs text-slate-700 max-w-xs">${escapeHtml(t.note)}</td>
        <td class="py-3 px-4 text-right whitespace-nowrap font-extrabold ${isIn ? 'text-emerald-600' : 'text-rose-600'}">${isIn ? '+' : '−'}${formatVND(t.amount)}</td>
      </tr>
    `;
  }).join('');

  mobileList.innerHTML = pageItems.map(t => {
    const isIn = t.type === 'in';
    return `
      <div class="p-3.5 space-y-1.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded text-xs font-bold ${isIn ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${isIn ? 'Thu' : 'Chi'}</span>
              <span class="text-xs font-bold text-slate-800">${escapeHtml(t.category)}</span>
            </div>
            <div class="text-xs text-slate-400 mt-0.5">${escapeHtml(formatDateVN(t.date))}${t.month ? ` • T${escapeHtml(formatMonthVN(t.month))}` : ''}</div>
          </div>
          <div class="text-base font-extrabold shrink-0 ${isIn ? 'text-emerald-600' : 'text-rose-600'}">${isIn ? '+' : '−'}${formatVND(t.amount)}</div>
        </div>
        <p class="text-xs text-slate-600">${escapeHtml(t.note)}</p>
      </div>
    `;
  }).join('');

  if (pagerEl) {
    if (filtered.length <= publicFundLogPageSize) {
      pagerEl.classList.add('hidden');
      pagerEl.innerHTML = '';
    } else {
      pagerEl.classList.remove('hidden');
      pagerEl.innerHTML = `
        <span><strong>${startIdx + 1}–${Math.min(filtered.length, startIdx + publicFundLogPageSize)}</strong> / <strong>${filtered.length}</strong></span>
        <div class="flex items-center gap-1.5">
          <button type="button" data-act="public-fund-log-page" data-arg="-1" ${publicFundLogCurrentPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40 cursor-pointer">← Trước</button>
          <span class="px-2 font-bold text-slate-800">${publicFundLogCurrentPage}/${totalPages}</span>
          <button type="button" data-act="public-fund-log-page" data-arg="1" ${publicFundLogCurrentPage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40 cursor-pointer">Sau →</button>
        </div>
      `;
    }
  }
}

function resetLogsPaginationAndRender() {
  logsCurrentPage = 1;
  renderLogs();
}

function resetLogFilters() {
  document.getElementById('logFilterSearch').value = '';
  document.getElementById('logFilterMember').value = 'ALL';
  document.getElementById('logFilterGroup').value = 'ALL';
  document.getElementById('logFilterMonth').value = '';
  resetLogsPaginationAndRender();
}

function changeLogsPage(delta) {
  logsCurrentPage = Math.max(1, logsCurrentPage + delta);
  renderLogs();
}

function populateLogMemberFilter() {
  const sel = document.getElementById('logFilterMember');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="ALL">Tất cả thành viên</option>' +
    appState.members.map(m => `<option value="${escapeAttr(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.mssv)})</option>`).join('');
  if (current && (current === 'ALL' || appState.members.some(m => m.id === current))) sel.value = current;
}

function renderLogs() {
  const q = document.getElementById('logFilterSearch').value.trim().toLowerCase();
  const fMem = document.getElementById('logFilterMember').value;
  const fGrp = document.getElementById('logFilterGroup').value;
  const fMonth = document.getElementById('logFilterMonth').value;
  const canDel = hasPerm('deleteLogs');

  toggleEl('logActionColHeader', canDel);
  toggleEl('btnResetLogFilters', Boolean(q || fMem !== 'ALL' || fGrp !== 'ALL' || fMonth));
  const memberMap = Object.fromEntries(appState.members.map(m => [m.id, m]));

  const filtered = [...appState.logs]
    .sort((a, b) => b.date.localeCompare(a.date) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
    .filter(log => {
      if (fMem !== 'ALL' && log.memberId !== fMem) return false;
      if (fGrp === 'ATT') {
        if (!log.fromAttendance) return false;
      } else if (fGrp !== 'ALL' && log.group !== fGrp) {
        return false;
      }
      if (fMonth) {
        const logMonth = log.month || String(log.date || '').slice(0, 7);
        if (logMonth !== fMonth) return false;
      }
      if (q) {
        const mem = memberMap[log.memberId];
        const meta = getCategoryMeta(log.group, log.code);
        const hay = `${log.note} ${log.approver} ${meta.label} ${mem ? mem.name : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  document.getElementById('logCountBadge').textContent = appState.logs.length;

  const tbody = document.getElementById('logsTableBody');
  const mobileList = document.getElementById('logsMobileList');
  const pagerEl = document.getElementById('logsPaginationBar');

  if (filtered.length === 0) {
    document.getElementById('logsFilteredInfo').textContent = '0 bản ghi';
    tbody.innerHTML = `<tr><td colspan="${canDel ? 7 : 6}" class="py-12 text-center text-slate-400">Không có bản ghi nhật ký nào phù hợp.</td></tr>`;
    mobileList.innerHTML = `<div class="py-10 text-center text-sm text-slate-400">Không có bản ghi nhật ký nào phù hợp.</div>`;
    if (pagerEl) pagerEl.classList.add('hidden');
    return;
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / logsPageSize));
  if (logsCurrentPage > totalPages) logsCurrentPage = totalPages;
  const startIdx = (logsCurrentPage - 1) * logsPageSize;
  const pageItems = filtered.slice(startIdx, startIdx + logsPageSize);

  document.getElementById('logsFilteredInfo').textContent = `${filtered.length} bản ghi • Trang ${logsCurrentPage}/${totalPages}`;

  tbody.innerHTML = pageItems.map(log => {
    const mem = memberMap[log.memberId];
    const meta = getCategoryMeta(log.group, log.code);
    const isMinus = log.group === 'D';
    const grpBadge = log.group === 'P'
      ? '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700">Hoạt động (P)</span>'
      : log.group === 'R'
        ? '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-700">BCN (R)</span>'
        : '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700">Trừ điểm (D)</span>';

    return `
      <tr class="hover:bg-slate-50/70 transition-colors">
        <td class="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-600">
          <div>${escapeHtml(formatDateVN(log.date))}</div>
          ${log.month ? `<div class="text-xs text-slate-400">Tháng ${escapeHtml(log.month)}</div>` : ''}
        </td>
        <td class="py-3 px-4">
          <div class="font-bold text-slate-900 text-sm">${mem ? escapeHtml(mem.name) : '<span class="text-slate-400">Đã xóa</span>'}</div>
          ${mem ? `<div class="text-xs text-slate-400 font-mono">${escapeHtml(mem.mssv)}</div>` : ''}
        </td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-1.5 flex-wrap mb-1">
            ${grpBadge}
            ${log.fromAttendance ? '<span class="px-1.5 py-0.5 rounded text-xs font-bold bg-indigo-50 text-indigo-700">Điểm danh</span>' : ''}
          </div>
          <div class="text-xs font-semibold text-slate-700">${escapeHtml(meta.label)}</div>
        </td>
        <td class="py-3 px-4 text-xs text-slate-600 max-w-xs">${canViewMemberHistory(log.memberId) ? escapeHtml(log.note) : '<span class="italic text-slate-400">🔒 Đã ẩn theo cài đặt riêng tư</span>'}</td>
        <td class="py-3 px-3 text-right whitespace-nowrap font-extrabold ${isMinus ? 'text-rose-600' : log.group === 'R' ? 'text-sky-700' : 'text-emerald-600'}">
          ${isMinus ? '−' : '+'}${escapeHtml(formatNum(log.points))}đ
        </td>
        <td class="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">${escapeHtml(log.approver)}</td>
        ${canDel ? `
          <td class="py-3 px-3 text-center">
            <button type="button" data-act="delete-log" data-id="${escapeAttr(log.id)}" title="Xóa dòng nhập nhầm" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </td>
        ` : ''}
      </tr>
    `;
  }).join('');

  mobileList.innerHTML = pageItems.map(log => {
    const mem = memberMap[log.memberId];
    const meta = getCategoryMeta(log.group, log.code);
    const isMinus = log.group === 'D';
    const grpBadge = log.group === 'P'
      ? '<span class="px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-700">P</span>'
      : log.group === 'R'
        ? '<span class="px-1.5 py-0.5 rounded text-xs font-bold bg-sky-50 text-sky-700">R</span>'
        : '<span class="px-1.5 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-700">D</span>';
    return `
      <div class="p-3.5 space-y-1.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-sm text-slate-900 truncate">${mem ? escapeHtml(mem.name) : '<span class="text-slate-400">Đã xóa</span>'}</div>
            <div class="text-xs text-slate-400">${escapeHtml(formatDateVN(log.date))}${log.month ? ` • T${escapeHtml(log.month)}` : ''} • ${escapeHtml(log.approver)}</div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-base font-extrabold ${isMinus ? 'text-rose-600' : log.group === 'R' ? 'text-sky-700' : 'text-emerald-600'}">${isMinus ? '−' : '+'}${escapeHtml(formatNum(log.points))}đ</span>
            ${canDel ? `<button type="button" data-act="delete-log" data-id="${escapeAttr(log.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 bg-slate-50 cursor-pointer" aria-label="Xóa">✕</button>` : ''}
          </div>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          ${grpBadge}
          ${log.fromAttendance ? '<span class="px-1.5 py-0.5 rounded text-xs font-bold bg-indigo-50 text-indigo-700">Điểm danh</span>' : ''}
          <span class="text-xs font-semibold text-slate-700">${escapeHtml(meta.label)}</span>
        </div>
        <p class="text-xs text-slate-600">${canViewMemberHistory(log.memberId) ? escapeHtml(log.note) : '<span class="italic text-slate-400">🔒 Đã ẩn theo cài đặt riêng tư</span>'}</p>
      </div>
    `;
  }).join('');

  if (pagerEl) {
    if (filtered.length <= logsPageSize) {
      pagerEl.classList.add('hidden');
      pagerEl.innerHTML = '';
    } else {
      pagerEl.classList.remove('hidden');
      pagerEl.innerHTML = `
        <span><strong>${startIdx + 1}–${Math.min(filtered.length, startIdx + logsPageSize)}</strong> / <strong>${filtered.length}</strong></span>
        <div class="flex items-center gap-1.5">
          <button type="button" data-act="logs-page" data-arg="-1" ${logsCurrentPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40 cursor-pointer">← Trước</button>
          <span class="px-2 font-bold text-slate-800">${logsCurrentPage}/${totalPages}</span>
          <button type="button" data-act="logs-page" data-arg="1" ${logsCurrentPage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40 cursor-pointer">Sau →</button>
        </div>
      `;
    }
  }
}

function confirmDeleteLogEntry(logId) {
  if (!hasPerm('deleteLogs')) return;
  const target = appState.logs.find(l => l.id === logId);
  if (!target) return;
  const mem = appState.members.find(m => m.id === target.memberId);
  openConfirmModal(
    'Xóa dòng nhật ký điểm?',
    `Xóa lượt ${target.group === 'D' ? '−' : '+'}${target.points}đ của ${mem ? mem.name : 'thành viên'} ("${target.note}")?`,
    () => deleteLogEntry(logId)
  );
}

async function deleteLogEntry(logId) {
  if (!hasPerm('deleteLogs')) return;
  const target = appState.logs.find(l => l.id === logId);
  const res = await applyServerOperation('DELETE_LOG', { logId });
  if (!res || !res.ok) {
    renderLogs();
    renderRanking();
    return;
  }
  if (target) {
    pushUndoOp({ type: 'DELETE_LOG', deletedLog: target });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
  }
  renderLogs();
  renderRanking();
  showToast('Đã xóa dòng nhật ký và tính lại tổng điểm.', 'info', { showUndo: true });
}

// =========================================================================
// 9. TAB 3: QUY CHẾ (SUB-TABS + TÌM KIẾM NHANH)
// =========================================================================
let activeRulesSubtab = 'formula';

function switchRulesSubtab(subId) {
  activeRulesSubtab = subId;
  document.querySelectorAll('.rules-subpanel').forEach(p => p.classList.add('hidden'));
  const panel = document.getElementById(`rules-panel-${subId}`);
  if (panel) panel.classList.remove('hidden');

  document.querySelectorAll('.rules-subtab-btn').forEach(b => b.classList.remove('subtab-active-theme'));
  const btn = document.getElementById(`rules-subbtn-${subId}`);
  if (btn) btn.classList.add('subtab-active-theme');
}

function renderRulesTab() {
  const qEl = document.getElementById('rulesQuickSearch');
  const q = qEl ? qEl.value.trim().toLowerCase() : '';

  if (q) {
    document.querySelectorAll('.rules-subpanel').forEach(p => p.classList.remove('hidden'));
    document.querySelectorAll('.rules-subtab-btn').forEach(b => b.classList.remove('subtab-active-theme'));
  } else {
    switchRulesSubtab(activeRulesSubtab);
  }

  const renderCatRows = (group, colorClass, sign) => {
    let items = (appState.settings.categories[group] || []).filter(c => c.enabled !== false);
    if (q) items = items.filter(c => `${c.label} ${c.hint || ''} ${c.unit || ''}`.toLowerCase().includes(q));
    if (items.length === 0) return '<tr><td colspan="2" class="py-4 text-center text-xs text-slate-400">Không có hạng mục khớp từ khóa.</td></tr>';
    return items.map(c => `
      <tr>
        <td class="py-2.5 pr-3 text-slate-700">
          <div class="font-medium text-xs sm:text-sm">${escapeHtml(c.label)}</div>
          ${Number(c.annualCap) > 0 ? `<span class="text-xs text-amber-600 font-semibold">Trần tối đa ${escapeHtml(formatNum(c.annualCap))} điểm/năm</span>` : ''}
          ${c.hint ? `<div class="text-xs text-slate-400">${escapeHtml(c.hint)}</div>` : ''}
        </td>
        <td class="py-2.5 text-right font-bold text-xs sm:text-sm ${colorClass} whitespace-nowrap align-top">${sign}${escapeHtml(formatNum(c.points))}đ / ${escapeHtml(c.unit)}</td>
      </tr>
    `).join('');
  };

  document.getElementById('rulesTableP').innerHTML = renderCatRows('P', 'text-emerald-600', '+');
  document.getElementById('rulesTableR').innerHTML = renderCatRows('R', 'text-sky-700', '+');
  document.getElementById('rulesTableD').innerHTML = renderCatRows('D', 'text-rose-600', '−');

  const rulesContainer = document.getElementById('dynamicRuleSectionsContainer');
  let rules = appState.settings.rules || [];
  if (q) rules = rules.filter(r => `${r.title} ${r.content}`.toLowerCase().includes(q));
  rulesContainer.innerHTML = rules.length === 0
    ? '<div class="col-span-2 bg-white rounded-2xl p-6 text-center text-xs text-slate-400 border border-slate-200">Không tìm thấy điều khoản phù hợp.</div>'
    : rules.map(r => `
        <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h4 class="text-sm font-extrabold text-theme mb-2">${escapeHtml(r.title)}</h4>
          <p class="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">${escapeHtml(r.content)}</p>
        </div>
      `).join('');
}

// =========================================================================
// 10. TAB 4: NHẬP ĐIỂM (SEARCHABLE MULTI-SELECT BATCH + GIỮ GHI CHÚ)
// =========================================================================
let selectedScoringMemberIds = new Set();

function renderScoringTab() {
  if (!canAccessScoring()) return;

  const activeMembers = appState.members.filter(m => !isMemberLockedStatus(m.memberType));
  const activeIds = new Set(activeMembers.map(m => m.id));
  selectedScoringMemberIds.forEach(id => { if (!activeIds.has(id)) selectedScoringMemberIds.delete(id); });
  // U01: Không tự chọn sẵn người đầu danh sách để tránh chấm nhầm

  if (!document.getElementById('entryDate').value) document.getElementById('entryDate').value = getLocalDateString();
  if (!document.getElementById('entryMonth').value) document.getElementById('entryMonth').value = getLocalMonthString();

  const allowedGroups = [];
  if (hasPerm('addP')) allowedGroups.push('P');
  if (hasPerm('addR')) allowedGroups.push('R');
  if (hasPerm('addD')) allowedGroups.push('D');

  ['P', 'R', 'D'].forEach(g => {
    const btn = document.getElementById(`grp-btn-${g}`);
    if (!btn) return;
    if (allowedGroups.includes(g)) {
      btn.disabled = false;
      btn.classList.remove('opacity-40', 'cursor-not-allowed');
    } else {
      btn.disabled = true;
      btn.classList.add('opacity-40', 'cursor-not-allowed');
    }
  });

  let currentGrp = document.getElementById('entryGroup').value;
  if (!allowedGroups.includes(currentGrp)) currentGrp = allowedGroups[0] || 'P';
  renderScoringMemberPicker();
  selectPointGroup(currentGrp);
  renderScoringRecentLogs();
}

function getFilteredScoringMembers() {
  const q = (document.getElementById('scoringMemberSearch') ? document.getElementById('scoringMemberSearch').value : '').trim().toLowerCase();
  return appState.members.filter(m => {
    if (isMemberLockedStatus(m.memberType)) return false;
    if (!q) return true;
    return `${m.name} ${m.mssv} ${m.role} ${m.major} ${getMemberClassLabel(m)}`.toLowerCase().includes(q);
  });
}

function renderScoringMemberPicker() {
  const container = document.getElementById('scoringMemberPickerList');
  if (!container) return;
  const list = getFilteredScoringMembers();
  if (list.length === 0) {
    container.innerHTML = '<div class="py-5 text-center text-xs text-slate-400">Không tìm thấy thành viên nào.</div>';
  } else {
    container.innerHTML = list.map(m => {
      const checked = selectedScoringMemberIds.has(m.id);
      return `
        <label class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition ${checked ? 'bg-theme-soft' : 'hover:bg-slate-50'}">
          <div class="flex items-center gap-2.5 min-w-0">
            <input type="checkbox" ${checked ? 'checked' : ''} data-change-act="toggle-scoring-member" data-id="${escapeAttr(m.id)}" class="w-4 h-4 rounded border-slate-300 shrink-0" />
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(m.name)}</div>
              <div class="text-xs text-slate-500 truncate">${escapeHtml(m.mssv)} • ${escapeHtml(m.role)}</div>
            </div>
          </div>
          <span class="text-xs font-bold px-1.5 py-0.5 rounded border shrink-0 ${MEMBER_TYPE_STYLES[m.memberType] || ''}">${escapeHtml(m.memberType)}</span>
        </label>
      `;
    }).join('');
  }
  updateScoringSelectionUI();
}

function toggleScoringMember(memberId) {
  if (selectedScoringMemberIds.has(memberId)) selectedScoringMemberIds.delete(memberId);
  else selectedScoringMemberIds.add(memberId);
  renderScoringMemberPicker();
  updateEntryFormContext();
}

function selectAllFilteredScoringMembers() {
  getFilteredScoringMembers().forEach(m => selectedScoringMemberIds.add(m.id));
  renderScoringMemberPicker();
  updateEntryFormContext();
}

function clearSelectedScoringMembers() {
  selectedScoringMemberIds.clear();
  renderScoringMemberPicker();
  updateEntryFormContext();
}

function updateScoringSelectionUI() {
  const count = selectedScoringMemberIds.size;
  const badge = document.getElementById('scoringSelectedBadge');
  const btnLbl = document.getElementById('btnSubmitPointLabel');
  const submitBtn = document.getElementById('btnSubmitPointEntry');
  if (badge) badge.textContent = `Đã chọn: ${count} TV`;
  if (btnLbl) {
    btnLbl.textContent = count === 0
      ? 'Chọn thành viên để lưu điểm'
      : (count > 1 ? `Lưu ghi nhận điểm cho ${count} thành viên` : 'Lưu ghi nhận điểm');
  }
  if (submitBtn) {
    submitBtn.disabled = (count === 0);
    submitBtn.classList.toggle('opacity-50', count === 0);
    submitBtn.classList.toggle('cursor-not-allowed', count === 0);
  }
}

function selectPointGroup(group) {
  if ((group === 'P' && !hasPerm('addP')) || (group === 'R' && !hasPerm('addR')) || (group === 'D' && !hasPerm('addD'))) {
    showToast('Tài khoản của bạn không được cấp quyền nhập nhóm điểm này.', 'error');
    return;
  }

  document.getElementById('entryGroup').value = group;
  const styles = {
    P: 'bg-emerald-50 border-emerald-500 text-emerald-800',
    R: 'bg-sky-50 border-sky-500 text-sky-800',
    D: 'bg-rose-50 border-rose-500 text-rose-800'
  };
  ['P', 'R', 'D'].forEach(g => {
    const btn = document.getElementById(`grp-btn-${g}`);
    if (!btn) return;
    const disabled = btn.disabled;
    btn.className = g === group
      ? `grp-btn py-2.5 px-2 rounded-xl border-2 text-xs font-bold transition cursor-pointer text-center ${styles[g]}`
      : `grp-btn py-2.5 px-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold transition text-center ${disabled ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-50 cursor-pointer'}`;
  });

  const catSelect = document.getElementById('entryCategory');
  const activeList = (appState.settings.categories[group] || []).filter(c => c.enabled !== false);
  catSelect.innerHTML = activeList.length === 0
    ? '<option value="">-- Chưa có hạng mục nào đang bật --</option>'
    : activeList.map(c => `<option value="${escapeAttr(c.code)}">${escapeHtml(c.label)} (${group === 'D' ? '−' : '+'}${escapeHtml(formatNum(c.points))}đ/${escapeHtml(c.unit)})</option>`).join('');

  handleCategoryChange();
}

function handleCategoryChange() {
  const group = document.getElementById('entryGroup').value;
  const code = document.getElementById('entryCategory').value;
  const meta = getCategoryMeta(group, code);

  document.getElementById('entryPoints').value = meta.points || 1;
  const ptsSign = document.getElementById('entryPointsSign');
  if (group === 'D') {
    ptsSign.textContent = 'điểm (−)';
    ptsSign.className = 'absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-rose-600 pointer-events-none';
  } else if (group === 'R') {
    ptsSign.textContent = 'điểm (+) • Ko K';
    ptsSign.className = 'absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-sky-700 pointer-events-none';
  } else {
    ptsSign.textContent = 'điểm (+)';
    ptsSign.className = 'absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-600 pointer-events-none';
  }

  const showMonth = group === 'R' || meta.isMonthly || (meta.unit && meta.unit.toLowerCase().includes('tháng'));
  toggleEl('entryMonthWrapper', showMonth);
  updateEntryFormContext();
}

function updateEntryFormContext() {
  const group = document.getElementById('entryGroup').value;
  const code = document.getElementById('entryCategory').value;
  const meta = getCategoryMeta(group, code);
  const hintEl = document.getElementById('entryCategoryHint');
  const selectedArr = Array.from(selectedScoringMemberIds);

  let msg = meta.hint || '';
  if (group === 'P' && Number(meta.annualCap) > 0 && selectedArr.length === 1) {
    const cur = appState.logs.filter(l => l.memberId === selectedArr[0] && l.group === 'P' && l.code === code).reduce((s, l) => s + Number(l.points), 0);
    msg = cur >= meta.annualCap
      ? `⚠️ Thành viên đã đạt trần ${meta.annualCap}/${meta.annualCap} điểm/năm cho mục này.`
      : `Hiện có ${cur}/${meta.annualCap} điểm trần năm. ${msg}`;
  }
  if (msg) { hintEl.textContent = msg; hintEl.classList.remove('hidden'); }
  else hintEl.classList.add('hidden');

  const preview = document.getElementById('scoringMemberPreview');
  if (!preview) return;

  if (selectedArr.length === 0) {
    preview.innerHTML = `<div class="text-center py-6 text-xs text-slate-400">Vui lòng tích chọn ít nhất 1 thành viên ở danh sách bên trái.</div>`;
  } else if (selectedArr.length === 1) {
    const { ranked } = computeAllMemberScores();
    const m = ranked.find(x => x.id === selectedArr[0]);
    if (m) {
      preview.innerHTML = `
        <div class="flex items-center justify-between gap-2 mb-3">
          <div>
            <div class="text-xs font-bold text-slate-400 uppercase">Đang chọn 1 thành viên</div>
            <div class="text-base font-extrabold text-slate-900 mt-0.5">${escapeHtml(m.name)}</div>
            <div class="text-xs text-slate-500">${escapeHtml(m.major)} • Năm ${escapeHtml(m.year)} • ${escapeHtml(m.memberType)}</div>
          </div>
          <div class="text-right">
            <div class="text-xs text-slate-400">Tổng điểm T</div>
            <div class="text-2xl font-extrabold text-theme">${formatNum(m.T)}đ</div>
          </div>
        </div>
        <div class="grid grid-cols-4 gap-2 text-center text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
          <div><span class="text-slate-400 block">K</span><strong>×${m.K.toFixed(2)}</strong></div>
          <div><span class="text-emerald-600 block">P</span><strong>+${formatNum(m.P)}</strong></div>
          <div><span class="text-sky-600 block">R</span><strong>+${formatNum(m.R)}</strong></div>
          <div><span class="text-rose-600 block">D</span><strong>−${formatNum(m.D)}</strong></div>
        </div>
      `;
    }
  } else {
    const names = selectedArr.map(id => {
      const m = appState.members.find(x => x.id === id);
      return m ? m.name : id;
    });
    preview.innerHTML = `
      <div>
        <div class="text-xs font-bold text-theme uppercase">Chế độ nhập hàng loạt</div>
        <div class="text-base font-extrabold text-slate-900 mt-0.5">Đang chọn ${selectedArr.length} thành viên</div>
        <p class="text-xs text-slate-500 mt-1">Khi bấm Lưu, hệ thống sẽ tạo phiếu điểm giống nhau cho toàn bộ danh sách sau:</p>
        <div class="mt-3 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
          ${names.map((nm, i) => `
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
              ${escapeHtml(nm)}
              <button type="button" data-act="toggle-scoring-member" data-id="${escapeAttr(selectedArr[i])}" class="text-slate-400 hover:text-rose-600 ml-0.5 cursor-pointer">✕</button>
            </span>
          `).join('')}
        </div>
      </div>
    `;
  }
}

function renderScoringRecentLogs() {
  const container = document.getElementById('scoringRecentLogs');
  if (!container) return;
  const memberMap = Object.fromEntries(appState.members.map(m => [m.id, m]));
  const recent = [...appState.logs].slice(0, 5);
  container.innerHTML = recent.length === 0
    ? '<p class="text-xs text-slate-400">Chưa có ghi nhận nào.</p>'
    : recent.map(l => {
        const mem = memberMap[l.memberId];
        const isMinus = l.group === 'D';
        return `
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <div class="font-bold text-slate-800 truncate">${mem ? escapeHtml(mem.name) : 'N/A'}</div>
              <div class="text-slate-500 truncate">${escapeHtml(l.note)}</div>
            </div>
            <span class="font-extrabold shrink-0 ${isMinus ? 'text-rose-600' : l.group === 'R' ? 'text-sky-700' : 'text-emerald-600'}">${isMinus ? '−' : '+'}${escapeHtml(formatNum(l.points))}đ</span>
          </div>
        `;
      }).join('');
}

async function submitPointEntry(e) {
  e.preventDefault();
  const targetIds = Array.from(selectedScoringMemberIds);
  const group = document.getElementById('entryGroup').value;
  if ((group === 'P' && !hasPerm('addP')) || (group === 'R' && !hasPerm('addR')) || (group === 'D' && !hasPerm('addD'))) {
    showToast('Bạn không có quyền thực hiện thao tác nhập điểm này.', 'error');
    return;
  }
  const code = document.getElementById('entryCategory').value;
  const points = Number(document.getElementById('entryPoints').value);
  const date = document.getElementById('entryDate').value;
  const monthWrap = document.getElementById('entryMonthWrapper');
  const month = !monthWrap.classList.contains('hidden') ? document.getElementById('entryMonth').value : '';
  const note = document.getElementById('entryNote').value.trim();

  if (targetIds.length === 0) { showToast('Vui lòng tích chọn ít nhất 1 thành viên.', 'error'); return; }
  if (!code || !note || points <= 0) { showToast('Vui lòng nhập đầy đủ thông tin hợp lệ.', 'error'); return; }

  // Kiểm tra luật chống trừ trùng giữa mục X (-5đ) và mục A (-1đ) trong cùng ngày
  if (group === 'D' && (code === 'A' || code === 'X')) {
    const conflictCode = code === 'A' ? 'X' : 'A';
    const dupNames = targetIds.filter(mid =>
      appState.logs.some(l => l.memberId === mid && l.group === 'D' && l.code === conflictCode && l.date === date)
    ).map(mid => {
      const mm = appState.members.find(x => x.id === mid);
      return mm ? mm.name : mid;
    });
    if (dupNames.length > 0 && !e._confirmedDupPenalty) {
      openConfirmModal(
        'Cảnh báo chống trừ trùng (Quy chế)',
        `Thành viên ${dupNames.join(', ')} đã bị trừ mục (${conflictCode}) trong ngày ${formatDateVN(date)}. Theo quy chế, không trừ trùng thêm mục (${code}) cho cùng một hoạt động. Bạn vẫn muốn tiếp tục ghi?`,
        () => submitPointEntry({ preventDefault: () => {}, _confirmedDupPenalty: true })
      );
      return;
    }
  }

  const submitBtn = document.getElementById('btnSubmitPointEntry');
  const btnLbl = document.getElementById('btnSubmitPointLabel');
  if (submitBtn) submitBtn.disabled = true;

  const approver = appState.currentUser ? appState.currentUser.displayName : 'Admin01';
  const baseTs = Date.now();
  if (btnLbl) btnLbl.textContent = targetIds.length > 1 ? `Đang lưu ${targetIds.length} phiếu...` : 'Đang lưu...';

  const batchLogs = targetIds.map((memberId, i) => ({
    id: 'log_' + (baseTs + i),
    createdAt: baseTs + i,
    memberId, group, code, points, date, month, note, approver
  }));

  const res = batchLogs.length === 1
    ? await applyServerOperation('ADD_LOG', { group, log: batchLogs[0] })
    : await applyServerOperation('ADD_LOGS_BATCH', { logs: batchLogs });

  if (submitBtn) submitBtn.disabled = false;
  updateScoringSelectionUI();

  if (!res || !res.ok) {
    renderRanking();
    renderLogs();
    updateEntryFormContext();
    renderScoringRecentLogs();
    return;
  }

  if (batchLogs.length === 1) {
    pushUndoOp({ type: 'ADD_LOG', logId: batchLogs[0].id });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
  } else if (batchLogs.length > 1 && hasPerm('deleteLogs')) {
    pushUndoOp({ type: 'ADD_LOGS_BATCH', logIds: batchLogs.map(x => x.id) });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
  }

  const keepNote = document.getElementById('keepScoringNote') && document.getElementById('keepScoringNote').checked;
  if (!keepNote) document.getElementById('entryNote').value = '';

  renderRanking();
  renderLogs();
  updateEntryFormContext();
  renderScoringRecentLogs();

  if (batchLogs.length === 1) {
    const member = appState.members.find(m => m.id === targetIds[0]);
    showToast(`Đã lưu ${group === 'D' ? '−' : '+'}${points}đ cho ${member ? member.name : 'thành viên'}!`, 'success', { showUndo: true });
  } else {
    showToast(`Đã lưu hàng loạt ${group === 'D' ? '−' : '+'}${points}đ cho ${batchLogs.length} thành viên!`, 'success');
  }
}


// =========================================================================
// 11. TAB 5: QUẢN LÝ THÀNH VIÊN (FULL-WIDTH DIRECTORY + SLIDE-OVER DRAWER)
// =========================================================================
let activeMemberDirFilter = 'ACTIVE';

function setMemberDirFilter(filterKey) {
  activeMemberDirFilter = filterKey;
  document.querySelectorAll('.mem-dir-pill').forEach(btn => btn.classList.remove('pill-active-theme'));
  const pill = document.getElementById(`mem-pill-${filterKey}`);
  if (pill) pill.classList.add('pill-active-theme');
  renderMembersManageList();
}

function openMemberDrawer(mode, memberId = null) {
  if (!hasPerm('manageMembers')) { showToast('Bạn không có quyền quản lý thành viên.', 'error'); return; }
  const drawer = document.getElementById('memberDrawerModal');
  const addForm = document.getElementById('memberForm');
  const editForm = document.getElementById('memberStatusForm');
  const titleEl = document.getElementById('memberDrawerTitle');
  const subEl = document.getElementById('memberDrawerSubtitle');

  if (mode === 'add') {
    titleEl.textContent = 'Thêm thành viên mới';
    subEl.textContent = 'Tự động xác định hệ số K theo ngành, năm & loại TV.';
    addForm.classList.remove('hidden');
    editForm.classList.add('hidden');
    updateNewMemberKPreview();
  } else {
    const m = appState.members.find(x => x.id === memberId);
    if (!m) return;
    titleEl.textContent = `Cập nhật: ${m.name}`;
    subEl.textContent = `${m.mssv} • Trạng thái hiện tại: ${m.memberType || 'Chính thức'}`;
    addForm.classList.add('hidden');
    editForm.classList.remove('hidden');

    document.getElementById('statusMemberId').value = m.id;
    document.getElementById('statusNewType').value = m.memberType || 'Chính thức';
    document.getElementById('statusTime').value = getLocalDateString();
    document.getElementById('statusNewName').value = m.name || '';
    document.getElementById('statusNewMssv').value = m.mssv || '';
    document.getElementById('statusNewClass').value = getMemberClassLabel(m);
    if (m.major) document.getElementById('statusNewMajor').value = m.major;
    if (m.year) document.getElementById('statusNewYear').value = String(m.year);
    document.getElementById('statusNewRole').value = m.role || '';
    document.getElementById('statusEligibleK').checked = Boolean(m.eligibleForK);
    document.getElementById('statusInAvgPool').checked = m.inAveragePool !== false;
    document.getElementById('statusReason').value = '';
  }

  drawer.classList.remove('hidden');
  drawer.classList.add('flex');
}

function closeMemberDrawer() {
  const drawer = document.getElementById('memberDrawerModal');
  if (!drawer) return;
  drawer.classList.add('hidden');
  drawer.classList.remove('flex');
}

function renderMembersTab() {
  if (!hasPerm('manageMembers')) return;
  setMemberDirFilter(activeMemberDirFilter);
}

function getMemberClassLabel(m) {
  if (!m) return '';
  if (m.className) return m.className;
  const r = String(m.role || '');
  if (r.startsWith('Lớp ')) return r.replace(/^Lớp\s+/i, '').trim();
  return '';
}

function applyPresetRole(roleTitle) {
  const roleInput = document.getElementById('statusNewRole');
  if (!roleInput) return;
  const cur = roleInput.value.trim();
  if (!cur || cur === 'Thành viên') roleInput.value = roleTitle;
  else if (!cur.toLowerCase().includes(roleTitle.toLowerCase())) roleInput.value = `${cur} • ${roleTitle}`;
}

function updateNewMemberKPreview() {
  const major = document.getElementById('memMajor').value;
  const year = Number(document.getElementById('memYear').value);
  const eligible = document.getElementById('memEligibleK').checked;
  const type = document.getElementById('memType').value;
  const K = calculateCoefficientK(major, year, eligible, type);
  document.getElementById('previewNewMemberK').textContent = `×${K.toFixed(2)}`;
}

async function submitNewMember(e) {
  e.preventDefault();
  if (!hasPerm('manageMembers')) { showToast('Bạn không có quyền quản lý thành viên.', 'error'); return; }
  const name = document.getElementById('memName').value.trim();
  const mssv = document.getElementById('memMssv').value.trim().toUpperCase();
  const major = document.getElementById('memMajor').value;
  const year = Number(document.getElementById('memYear').value);
  const className = document.getElementById('memClass') ? document.getElementById('memClass').value.trim() : '';
  const role = document.getElementById('memRole').value.trim() || 'Thành viên';
  const memberType = document.getElementById('memType').value;
  const eligibleForK = document.getElementById('memEligibleK').checked;
  const inAveragePool = document.getElementById('memInAvgPool').checked;

  if (!name || !mssv) return;

  const newMemObj = {
    id: 'm_' + Date.now(),
    name, mssv, className, major, year, role, memberType, eligibleForK, inAveragePool,
    statusHistory: [{
      type: memberType,
      date: getLocalDateString(),
      reason: `Khởi tạo hồ sơ thành viên (${appState.currentUser ? appState.currentUser.displayName : 'Admin'})`
    }]
  };
  const res = await applyServerOperation('ADD_MEMBER', { member: newMemObj });
  if (!res || !res.ok) return;

  document.getElementById('memName').value = '';
  document.getElementById('memMssv').value = '';
  if (document.getElementById('memClass')) document.getElementById('memClass').value = '';
  document.getElementById('memRole').value = 'Thành viên';
  document.getElementById('memEligibleK').checked = false;
  document.getElementById('memInAvgPool').checked = true;

  closeMemberDrawer();
  renderMembersTab();
  renderRanking();
  populateLogMemberFilter();
  showToast(`Đã thêm thành viên ${name} vào CLB!`, 'success');
}

async function submitMemberStatusChange(e) {
  e.preventDefault();
  if (!hasPerm('manageMembers')) { showToast('Bạn không có quyền cập nhật thành viên.', 'error'); return; }
  const memberId = document.getElementById('statusMemberId').value;
  const newType = document.getElementById('statusNewType').value;
  const newName = document.getElementById('statusNewName').value.trim();
  const newMssv = document.getElementById('statusNewMssv').value.trim().toUpperCase();
  const newClass = document.getElementById('statusNewClass').value.trim();
  const newMajor = document.getElementById('statusNewMajor').value;
  const newYear = Number(document.getElementById('statusNewYear').value) || 0;
  const newRole = document.getElementById('statusNewRole').value.trim();
  const time = document.getElementById('statusTime').value;
  const reason = document.getElementById('statusReason').value.trim();

  const m = appState.members.find(x => x.id === memberId);
  if (!m || !reason) return;
  const prevMemberSnapshot = JSON.parse(JSON.stringify(m));

  const oldName = m.name || '';
  const oldMssv = m.mssv || '';
  const oldClass = getMemberClassLabel(m);
  const oldMajor = m.major || '';
  const oldYear = Number(m.year) || 1;
  const oldRole = m.role || '';
  const notes = [];

  if (newName && newName !== oldName) { m.name = newName; notes.push(`Họ tên: "${oldName}" → "${newName}"`); }
  if (newMssv && newMssv !== oldMssv) { m.mssv = newMssv; notes.push(`MSSV: "${oldMssv}" → "${newMssv}"`); }
  if (newMajor && newMajor !== oldMajor) { m.major = newMajor; notes.push(`Ngành: "${oldMajor}" → "${newMajor}"`); }
  if (newYear && newYear !== oldYear) { m.year = newYear; notes.push(`Năm học: Năm ${oldYear} → Năm ${newYear}`); }
  if (newClass) {
    m.className = newClass;
    if (newClass !== oldClass) {
      notes.push(`Lớp: "${oldClass || '—'}" → "${newClass}"`);
      if (!newRole || oldRole.startsWith('Lớp ')) m.role = `Lớp ${newClass}`;
    }
  }
  if (newRole && newRole !== m.role) { m.role = newRole; notes.push(`Chức vụ: "${oldRole}" → "${newRole}"`); }
  else if (newRole && !m.role) { m.role = newRole; notes.push(`Chức vụ: ${newRole}`); }

  const oldElig = Boolean(m.eligibleForK);
  const oldPool = m.inAveragePool !== false;
  m.eligibleForK = Boolean(document.getElementById('statusEligibleK').checked);
  if (m.eligibleForK !== oldElig) notes.push(`≥1 năm: ${m.eligibleForK ? 'Bật' : 'Tắt'}`);

  m.inAveragePool = Boolean(document.getElementById('statusInAvgPool').checked);
  m.memberType = newType;
  if (newType === 'Đình chỉ' || newType === 'Rời CLB') m.inAveragePool = false;
  if (m.inAveragePool !== oldPool) notes.push(`Xét ĐTB: ${m.inAveragePool ? 'Có' : 'Không'}`);

  if (!Array.isArray(m.statusHistory)) m.statusHistory = [];
  const extraNote = notes.length > 0 ? ` • ${notes.join(' • ')}` : '';
  m.statusHistory.push({
    type: newType,
    date: time,
    reason: `${reason}${extraNote} (Cập nhật bởi: ${appState.currentUser ? appState.currentUser.displayName : 'Admin'})`
  });

  const res = await applyServerOperation('UPDATE_MEMBER', { member: JSON.parse(JSON.stringify(m)) });
  if (!res || !res.ok) {
    Object.assign(m, prevMemberSnapshot);
    renderMembersTab();
    renderRanking();
    return;
  }
  pushUndoOp({ type: 'UPDATE_MEMBER', prevMember: prevMemberSnapshot });
  if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
  updateGlobalUndoRedoUI();

  closeMemberDrawer();
  renderMembersTab();
  renderRanking();
  populateLogMemberFilter();
  showToast(`Đã cập nhật thông tin thành viên ${m.name}!`, 'success', { showUndo: true });
}

function renderMembersManageList() {
  const container = document.getElementById('membersManageList');
  if (!container) return;

  const q = (document.getElementById('memberDirSearch') ? document.getElementById('memberDirSearch').value : '').trim().toLowerCase();
  const all = appState.members || [];
  const cActive = all.filter(m => !isMemberLockedStatus(m.memberType) && m.memberType !== 'Tạm dừng').length;
  const cPaused = all.filter(m => m.memberType === 'Tạm dừng').length;
  const cInactive = all.filter(m => isMemberLockedStatus(m.memberType)).length;

  const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  setTxt('memCountActive', cActive);
  setTxt('memCountPaused', cPaused);
  setTxt('memCountInactive', cInactive);
  setTxt('memCountAll', all.length);

  const filtered = all.filter(m => {
    const mt = m.memberType || 'Chính thức';
    if (activeMemberDirFilter === 'ACTIVE' && (isMemberLockedStatus(mt) || mt === 'Tạm dừng')) return false;
    if (activeMemberDirFilter === 'PAUSED' && mt !== 'Tạm dừng') return false;
    if (activeMemberDirFilter === 'INACTIVE' && !isMemberLockedStatus(mt)) return false;
    if (q && !`${m.name} ${m.mssv} ${m.major} ${m.role} ${getMemberClassLabel(m)} ${mt}`.toLowerCase().includes(q)) return false;
    return true;
  });

  setTxt('memberDirCountInfo', `${filtered.length} thành viên`);

  if (filtered.length === 0) {
    container.innerHTML = `<div class="py-10 text-center text-sm text-slate-400">Không có thành viên nào trong mục này.</div>`;
    return;
  }

  container.innerHTML = filtered.map(m => {
    const mType = m.memberType || 'Chính thức';
    const K = calculateCoefficientK(m.major, m.year, m.eligibleForK, mType);
    const lastHist = (m.statusHistory && m.statusHistory.length > 0) ? m.statusHistory[m.statusHistory.length - 1] : null;
    const isLocked = isMemberLockedStatus(mType);

    return `
      <div class="p-4 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" data-act="member-detail" data-id="${escapeAttr(m.id)}" class="text-sm font-bold text-slate-900 hover:text-theme cursor-pointer text-left">${escapeHtml(m.name)}</button>
            <span class="inline-flex px-2 py-0.5 rounded text-xs font-bold border ${MEMBER_TYPE_STYLES[mType] || ''}">${escapeHtml(mType)}</span>
          </div>
          <div class="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span class="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-xs">${escapeHtml(m.mssv)}</span>
            <span>•</span>
            <span>${escapeHtml(m.major)} N${escapeHtml(m.year)}</span>
            ${getMemberClassLabel(m) ? `<span>• Lớp ${escapeHtml(getMemberClassLabel(m))}</span>` : ''}
            <span>• <strong class="text-theme">K=${escapeHtml(K.toFixed(2))}</strong></span>
          </div>
          ${lastHist ? `<div class="text-xs text-slate-400 mt-1 truncate">Gần nhất (${escapeHtml(formatDateVN(lastHist.date))}): ${escapeHtml(lastHist.reason)}</div>` : ''}
        </div>

        <div class="flex items-center gap-1.5 flex-wrap shrink-0">
          <button type="button" data-act="toggle-member-flag" data-id="${escapeAttr(m.id)}" data-flag="eligibleForK" title="Đủ điều kiện gắn bó ≥ 1 năm học (được nhân hệ số K). Bấm để ${m.eligibleForK ? 'tắt' : 'bật'}." aria-pressed="${m.eligibleForK ? 'true' : 'false'}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${m.eligibleForK ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-white text-slate-500 border-slate-300 border-dashed'}">${m.eligibleForK ? '✓' : '✕'} ≥1 năm</button>
          <button type="button" data-act="toggle-member-flag" data-id="${escapeAttr(m.id)}" data-flag="inAveragePool" title="Thuộc diện xét điểm trung bình (ĐTB). Bấm để ${m.inAveragePool ? 'tắt' : 'bật'}." aria-pressed="${m.inAveragePool ? 'true' : 'false'}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${m.inAveragePool ? 'bg-sky-50 text-sky-700 border-sky-300' : 'bg-white text-slate-500 border-slate-300 border-dashed'}">${m.inAveragePool ? '✓' : '✕'} ĐTB</button>
          <button type="button" data-act="edit-member" data-id="${escapeAttr(m.id)}" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer">✎ Sửa</button>
          ${isLocked ? `
            <button type="button" data-act="purge-member" data-id="${escapeAttr(m.id)}" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 transition cursor-pointer">Xóa vĩnh viễn</button>
          ` : `
            <button type="button" data-act="delete-member" data-id="${escapeAttr(m.id)}" title="Chuyển Rời CLB (Xóa mềm)" aria-label="Xóa mềm thành viên" class="ml-2 px-2.5 py-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition cursor-pointer">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          `}
        </div>
      </div>
    `;
  }).join('');
}

async function toggleMemberFlag(memberId, flag) {
  if (!hasPerm('manageMembers')) { showToast('Bạn không có quyền cập nhật thành viên.', 'error'); return; }
  const m = appState.members.find(x => x.id === memberId);
  if (!m) return;
  const nextVal = !m[flag];
  const flagLabel = flag === 'eligibleForK'
    ? 'điều kiện gắn bó ≥ 1 năm (nhân hệ số K)'
    : 'diện xét điểm trung bình (ĐTB)';
  openConfirmModal(
    'Xác nhận thay đổi cách tính điểm?',
    `${nextVal ? 'Bật' : 'Tắt'} ${flagLabel} cho thành viên "${m.name}"? Thay đổi này sẽ tính lại bảng xếp hạng ngay.`,
    async () => {
      const prevMemberSnapshot = JSON.parse(JSON.stringify(m));
      m[flag] = nextVal;
      const res = await applyServerOperation('UPDATE_MEMBER', { member: JSON.parse(JSON.stringify(m)) });
      if (!res || !res.ok) {
        Object.assign(m, prevMemberSnapshot);
        renderMembersManageList();
        renderRanking();
        return;
      }
      pushUndoOp({ type: 'UPDATE_MEMBER', prevMember: prevMemberSnapshot });
      if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
      updateGlobalUndoRedoUI();
      renderMembersManageList();
      renderRanking();
      showToast(`Đã ${nextVal ? 'bật' : 'tắt'} ${flagLabel} cho ${m.name}.`, 'info', { showUndo: true });
    }
  );
}

function confirmDeleteMember(memberId) {
  if (!hasPerm('manageMembers')) { showToast('Bạn không có quyền xóa thành viên.', 'error'); return; }
  const m = appState.members.find(x => x.id === memberId);
  if (!m) return;
  openConfirmModal(
    'Chuyển thành viên sang Rời CLB (Xóa mềm)?',
    `Chuyển "${m.name}" sang trạng thái Rời CLB và khóa đăng nhập. Toàn bộ điểm & nhật ký vẫn được giữ nguyên để có thể khôi phục (muốn xóa vĩnh viễn hãy dùng nút "Xóa vĩnh viễn" có xác thực mật khẩu).`,
    () => {
      applyServerOperation('DELETE_MEMBER', { memberId }).then(res => {
        if (!res || !res.ok) return;
        renderMembersTab();
        renderRanking();
        populateLogMemberFilter();
        renderLogs();
        showToast(`Đã chuyển ${m.name} sang Rời CLB (giữ nguyên điểm).`, 'info');
      });
    }
  );
}

// =========================================================================
// 12. TAB 6: ĐIỂM DANH (2 SUB-TABS + QUICK SEARCH + STICKY BAR)
// =========================================================================
let attendanceDraft = {};
let editingAttendanceSessionId = null;
let activeAttendanceSubtab = 'take';
let attFilterStatus = 'ALL';

function switchAttendanceSubtab(subId) {
  activeAttendanceSubtab = subId;
  toggleEl('att-panel-take', subId === 'take');
  toggleEl('att-panel-history', subId === 'history');
  document.querySelectorAll('.att-subtab-btn').forEach(b => b.classList.remove('subtab-active-theme'));
  const btn = document.getElementById(`att-subbtn-${subId}`);
  if (btn) btn.classList.add('subtab-active-theme');
  if (subId === 'history') renderAttendanceHistory();
}

function setAttFilterStatus(st) {
  attFilterStatus = st;
  document.querySelectorAll('.att-filter-pill').forEach(b => b.classList.remove('pill-active-theme'));
  const p = document.getElementById(`att-fpill-${st}`);
  if (p) p.classList.add('pill-active-theme');
  renderAttendanceListOnly();
}

function isLogLinkedToAttendanceSession(log, session) {
  if (!log || !session) return false;
  if (log.attendanceSessionId && session.id && String(log.attendanceSessionId) === String(session.id)) return true;
  if (log.fromAttendance && String(log.date || '') === String(session.date || '')) {
    const noteStr = String(log.note || '');
    const titleStr = String(session.title || '').trim();
    if (titleStr && noteStr.indexOf(titleStr) !== -1) return true;
  }
  return false;
}

function updateAttendanceEditModeUI() {
  const banner = document.getElementById('attEditingBanner');
  const bannerText = document.getElementById('attEditingBannerText');
  const btnCancel = document.getElementById('btnCancelEditAttBottom');
  const btnLabel = document.getElementById('btnSaveAttendanceLabel');
  if (editingAttendanceSessionId) {
    const s = (appState.attendanceSessions || []).find(x => x.id === editingAttendanceSessionId);
    if (banner) banner.classList.remove('hidden');
    if (bannerText) bannerText.textContent = s ? `Đang chỉnh sửa buổi: "${s.title}" (${formatDateVN(s.date)})` : 'Đang chỉnh sửa buổi điểm danh...';
    if (btnCancel) btnCancel.classList.remove('hidden');
    if (btnLabel) btnLabel.textContent = 'Cập nhật & Đồng bộ Nhật ký';
  } else {
    if (banner) banner.classList.add('hidden');
    if (btnCancel) btnCancel.classList.add('hidden');
    if (btnLabel) btnLabel.textContent = 'Lưu điểm danh & Ghi Nhật ký';
  }
}

function startEditAttendanceSession(sessionId) {
  if (!hasPerm('attendance')) { showToast('Bạn không có quyền sửa điểm danh.', 'error'); return; }
  const s = (appState.attendanceSessions || []).find(x => x.id === sessionId);
  if (!s) return;
  editingAttendanceSessionId = s.id;
  document.getElementById('attSessionType').value = s.type || 'Sinh hoạt định kỳ';
  document.getElementById('attSessionTitle').value = s.title || '';
  document.getElementById('attSessionDate').value = s.date || getLocalDateString();

  attendanceDraft = {};
  (s.records || []).forEach(r => {
    attendanceDraft[r.memberId] = {
      status: r.status || 'ontime',
      lateMinutes: Number(r.lateMinutes) || 10,
      reason: r.reason || '',
      excused: Boolean(r.excused)
    };
  });
  switchAttendanceSubtab('take');
  renderAttendanceTab();
  showToast(`Đã nạp buổi "${s.title}" để chỉnh sửa.`, 'info');
}

function cancelEditAttendanceSession() {
  editingAttendanceSessionId = null;
  attendanceDraft = {};
  document.getElementById('attSessionTitle').value = 'Họp định kỳ CLB tháng ' + (new Date().getMonth() + 1);
  document.getElementById('attSessionDate').value = getLocalDateString();
  renderAttendanceTab();
}

function confirmDeleteAttendanceSession(sessionId) {
  if (!hasPerm('attendance')) { showToast('Bạn không có quyền xóa buổi điểm danh.', 'error'); return; }
  const s = (appState.attendanceSessions || []).find(x => x.id === sessionId);
  if (!s) return;
  const linkedCount = appState.logs.filter(l => isLogLinkedToAttendanceSession(l, s)).length;
  openConfirmModal(
    'Xóa buổi điểm danh đã lưu?',
    `Xóa buổi "${s.title}" (${formatDateVN(s.date)}) sẽ đồng thời xóa ${linkedCount} bản ghi điểm liên quan trong Nhật ký.`,
    async () => {
      const res = await applyServerOperation('DELETE_ATTENDANCE', { sessionId });
      if (!res || !res.ok) return;
      if (editingAttendanceSessionId === sessionId) {
        editingAttendanceSessionId = null;
        attendanceDraft = {};
      }
      renderAttendanceTab();
      renderRanking();
      renderLogs();
      showToast(`Đã xóa buổi "${s.title}" và đồng bộ lại Nhật ký!`, 'success');
    }
  );
}

function renderAttendanceTab() {
  if (!hasPerm('attendance')) return;
  if (!document.getElementById('attSessionDate').value) {
    document.getElementById('attSessionDate').value = getLocalDateString();
  }
  const titleEl = document.getElementById('attSessionTitle');
  if (titleEl && !editingAttendanceSessionId && !titleEl.value.trim()) {
    const nowD = new Date();
    titleEl.value = `Họp định kỳ CLB tháng ${nowD.getMonth() + 1}/${nowD.getFullYear()}`;
  }
  const badge = document.getElementById('attHistoryCountBadge');
  if (badge) badge.textContent = (appState.attendanceSessions || []).length;

  switchAttendanceSubtab(activeAttendanceSubtab);
  updateAttendanceEditModeUI();
  setAttFilterStatus(attFilterStatus);
  renderAttendanceHistory();
}

function renderAttendanceListOnly() {
  const activeMembers = appState.members.filter(m => !['Rời CLB', 'Đình chỉ', 'Tạm dừng'].includes(m.memberType));
  activeMembers.forEach(m => {
    if (!attendanceDraft[m.id]) {
      attendanceDraft[m.id] = { status: 'ontime', lateMinutes: 10, reason: '', excused: false };
    }
  });

  const q = (document.getElementById('attSearchInput') ? document.getElementById('attSearchInput').value : '').trim().toLowerCase();
  const filtered = activeMembers.filter(m => {
    const st = attendanceDraft[m.id] ? attendanceDraft[m.id].status : 'ontime';
    if (attFilterStatus !== 'ALL' && st !== attFilterStatus) return false;
    if (q && !`${m.name} ${m.mssv} ${m.role}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const container = document.getElementById('attendanceMembersList');
  if (!container) return;

  if (filtered.length === 0) {
    container.innerHTML = '<p class="text-sm text-slate-400 text-center py-8">Không có thành viên nào khớp bộ lọc điểm danh.</p>';
  } else {
    container.innerHTML = filtered.map((m, idx) => {
      const d = attendanceDraft[m.id];
      const isLatePenalty = d.status === 'late' && Number(d.lateMinutes) > 15;
      return `
        <div class="p-3.5 rounded-2xl border border-slate-200/80 bg-white hover:border-slate-300 transition">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-xs font-bold text-slate-400">${idx + 1}.</span>
                <span class="text-sm font-bold text-slate-900 truncate">${escapeHtml(m.name)}</span>
                <span class="text-xs font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">${escapeHtml(m.mssv)}</span>
              </div>
              <div class="text-xs text-slate-500 ml-5 truncate">${escapeHtml(m.major)} • N${escapeHtml(m.year)} • ${escapeHtml(m.role)}</div>
            </div>

            <div class="flex items-center gap-1.5 flex-wrap">
              <button type="button" data-act="set-att-status" data-id="${escapeAttr(m.id)}" data-status="ontime" class="px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${d.status === 'ontime' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">✓ Đúng giờ</button>
              <button type="button" data-act="set-att-status" data-id="${escapeAttr(m.id)}" data-status="late" class="px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${d.status === 'late' ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">⏱ Trễ</button>
              <button type="button" data-act="set-att-status" data-id="${escapeAttr(m.id)}" data-status="absent" class="px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${d.status === 'absent' ? 'bg-rose-600 text-white border-rose-600 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">✕ Vắng</button>
            </div>
          </div>

          ${d.status === 'late' ? `
            <div class="mt-3 pt-3 border-t border-amber-100 flex flex-wrap items-center gap-3 bg-amber-50/60 p-3 rounded-xl">
              <label class="text-xs font-bold text-amber-900">Số phút trễ:</label>
              <input type="number" min="1" max="180" value="${escapeAttr(d.lateMinutes)}" data-input-act="att-field" data-id="${escapeAttr(m.id)}" data-field="lateMinutes" class="w-20 px-2.5 py-1.5 text-sm font-bold rounded-lg border border-amber-300 bg-white outline-none" />
              <span id="att-late-hint-${escapeAttr(m.id)}" class="text-xs font-semibold ${isLatePenalty ? 'text-rose-600' : 'text-amber-700'}">
                ${isLatePenalty ? '⚠️ > 15p: Trừ −1 điểm (L)' : '≤ 15p: Nhắc nhở (0đ)'}
              </span>
            </div>
          ` : ''}

          ${d.status === 'absent' ? `
            <div class="mt-3 pt-3 border-t border-rose-100 flex flex-col sm:flex-row sm:items-center gap-2.5 bg-rose-50/60 p-3 rounded-xl">
              <input type="text" value="${escapeAttr(d.reason)}" data-input-act="att-field" data-id="${escapeAttr(m.id)}" data-field="reason" placeholder="Nhập lý do vắng..." class="flex-1 px-3 py-1.5 text-xs rounded-lg border border-rose-200 bg-white outline-none" />
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-act="att-excused" data-id="${escapeAttr(m.id)}" data-val="true" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${d.excused ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200'}">Có phép (0đ)</button>
                <button type="button" data-act="att-excused" data-id="${escapeAttr(m.id)}" data-val="false" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${!d.excused ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200'}">Không phép (−1đ)</button>
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }
  updateAttendanceSummary(activeMembers);
}

function setAttStatus(memberId, status) {
  if (!attendanceDraft[memberId]) attendanceDraft[memberId] = { status: 'ontime', lateMinutes: 10, reason: '', excused: false };
  attendanceDraft[memberId].status = status;
  renderAttendanceListOnly();
}

function updateAttField(memberId, field, value) {
  if (!attendanceDraft[memberId]) return;
  attendanceDraft[memberId][field] = field === 'lateMinutes' ? Number(value) : value;
  if (field === 'excused') {
    renderAttendanceListOnly();
  } else if (field === 'lateMinutes') {
    const hintEl = document.getElementById(`att-late-hint-${memberId}`);
    if (hintEl) {
      const isPen = Number(value) > 15;
      hintEl.className = `text-xs font-semibold ${isPen ? 'text-rose-600' : 'text-amber-700'}`;
      hintEl.textContent = isPen ? '⚠️ > 15p: Trừ −1 điểm (L)' : '≤ 15p: Nhắc nhở (0đ)';
    }
  }
}

function markAllAttendance(status) {
  Object.keys(attendanceDraft).forEach(id => { attendanceDraft[id].status = status; });
  renderAttendanceListOnly();
}

function updateAttendanceSummary(activeMembers) {
  let ontime = 0, late = 0, absent = 0;
  activeMembers.forEach(m => {
    const st = attendanceDraft[m.id] ? attendanceDraft[m.id].status : 'ontime';
    if (st === 'ontime') ontime++;
    else if (st === 'late') late++;
    else absent++;
  });
  const el = document.getElementById('attendanceLiveSummary');
  if (el) {
    el.innerHTML = `
      Tổng <strong>${activeMembers.length}</strong> TV •
      <span class="text-emerald-700">Đúng giờ: <strong>${ontime}</strong></span> •
      <span class="text-amber-600">Trễ: <strong>${late}</strong></span> •
      <span class="text-rose-600">Vắng: <strong>${absent}</strong></span>
    `;
  }
}

async function saveAttendanceSession(skipConfirm = false) {
  if (!hasPerm('attendance')) { showToast('Bạn không có quyền điểm danh.', 'error'); return; }
  const type = document.getElementById('attSessionType').value;
  const title = document.getElementById('attSessionTitle').value.trim();
  const date = document.getElementById('attSessionDate').value;
  if (!title || !date) { showToast('Vui lòng nhập tên buổi sinh hoạt và ngày diễn ra.', 'error'); return; }

  const isEditMode = Boolean(editingAttendanceSessionId);
  const isDupLocal = (appState.attendanceSessions || []).some(s =>
    (!isEditMode || s.id !== editingAttendanceSessionId) &&
    String(s.title || '').trim().toLowerCase() === title.toLowerCase() &&
    String(s.date || '').trim() === date
  );
  if (isDupLocal) { showToast(`Đã tồn tại buổi điểm danh "${title}" vào ngày ${formatDateVN(date)}!`, 'error'); return; }

  const sessionId = isEditMode ? editingAttendanceSessionId : ('att_' + Date.now());
  const activeMembers = appState.members.filter(m => !['Rời CLB', 'Đình chỉ', 'Tạm dừng'].includes(m.memberType));
  const approver = appState.currentUser ? appState.currentUser.displayName : 'Admin';
  const records = [];
  const generatedLogs = [];
  const attTs = Date.now();

  activeMembers.forEach(m => {
    const d = attendanceDraft[m.id] || { status: 'ontime', lateMinutes: 0, reason: '', excused: false };
    records.push({
      memberId: m.id, name: m.name, status: d.status,
      lateMinutes: d.lateMinutes || 0, reason: d.reason || '', excused: Boolean(d.excused)
    });

    if (d.status === 'ontime') {
      generatedLogs.push({
        id: 'log_att_' + attTs + '_' + m.id, createdAt: attTs, attendanceSessionId: sessionId,
        memberId: m.id, group: 'P', code: 'S', points: 1, date, month: '',
        note: `[Điểm danh • ${type}] ${title}: Đúng giờ`, approver, fromAttendance: true
      });
    } else if (d.status === 'late' && Number(d.lateMinutes) > 15) {
      generatedLogs.push({
        id: 'log_att_' + attTs + '_' + m.id, createdAt: attTs, attendanceSessionId: sessionId,
        memberId: m.id, group: 'D', code: 'L', points: 1, date, month: '',
        note: `[Điểm danh • ${type}] ${title}: Trễ ${d.lateMinutes} phút (>15p)`, approver, fromAttendance: true
      });
    } else if (d.status === 'absent' && !d.excused) {
      generatedLogs.push({
        id: 'log_att_' + attTs + '_' + m.id, createdAt: attTs, attendanceSessionId: sessionId,
        memberId: m.id, group: 'D', code: 'A', points: 1, date, month: '',
        note: `[Điểm danh • ${type}] ${title}: Vắng không phép${d.reason ? ' (' + d.reason + ')' : ''}`, approver, fromAttendance: true
      });
    }
  });

  const sessionObj = { id: sessionId, type, title, date, createdBy: approver, records };

  // U02: Hộp xác nhận tóm tắt số Đúng giờ / Trễ / Vắng trước khi lưu để tránh chạm nhầm
  if (!skipConfirm) {
    const cntOntime = records.filter(r => r.status === 'ontime').length;
    const cntLate = records.filter(r => r.status === 'late').length;
    const cntAbsent = records.filter(r => r.status === 'absent').length;
    openConfirmModal(
      isEditMode ? 'Xác nhận cập nhật buổi điểm danh?' : 'Xác nhận lưu điểm danh?',
      `Buổi "${title}" (${formatDateVN(date)}): Đúng giờ: ${cntOntime} • Trễ: ${cntLate} • Vắng: ${cntAbsent}. Hệ thống sẽ tự động ghi ${generatedLogs.length} lượt điểm tương ứng.`,
      () => saveAttendanceSession(true)
    );
    return;
  }

  if (isEditMode) {
    const res = await applyServerOperation('UPDATE_ATTENDANCE', { session: sessionObj });
    if (!res || !res.ok) return;
    editingAttendanceSessionId = null;
    attendanceDraft = {};
    renderAttendanceTab();
    renderRanking();
    renderLogs();
    showToast(`Đã cập nhật buổi "${title}" & đồng bộ lại điểm!`, 'success');
  } else {
    const res = await applyServerOperation('SAVE_ATTENDANCE', { session: sessionObj });
    if (!res || !res.ok) return;
    renderAttendanceTab();
    renderRanking();
    renderLogs();
    showToast(`Đã lưu điểm danh & tự động ghi ${generatedLogs.length} lượt điểm!`, 'success');
  }
}

function renderAttendanceHistory() {
  const container = document.getElementById('attendanceHistoryList');
  if (!container) return;
  if (!appState.attendanceSessions || appState.attendanceSessions.length === 0) {
    container.innerHTML = '<p class="text-xs text-slate-400">Chưa có buổi điểm danh nào được lưu.</p>';
    return;
  }

  const canEditAtt = hasPerm('attendance');
  container.innerHTML = appState.attendanceSessions.map(s => {
    const ontime = (s.records || []).filter(r => r.status === 'ontime').length;
    const late = (s.records || []).filter(r => r.status === 'late').length;
    const absent = (s.records || []).filter(r => r.status === 'absent').length;
    const isEditingThis = editingAttendanceSessionId === s.id;
    return `
      <div class="p-4 rounded-2xl border ${isEditingThis ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200/80 bg-slate-50/70'}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="inline-flex px-2 py-0.5 rounded-md text-xs font-bold ${s.type === 'Sinh hoạt gấp' ? 'bg-amber-100 text-amber-800' : 'bg-theme-soft text-theme'}">${escapeHtml(s.type)}</span>
            <span class="font-bold text-sm text-slate-900 ml-1.5">${escapeHtml(s.title)}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-semibold text-slate-500">${escapeHtml(formatDateVN(s.date))} • ${escapeHtml(s.createdBy)}</span>
            ${canEditAtt ? `
              <button type="button" data-act="edit-att-session" data-id="${escapeAttr(s.id)}" class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer">✎ Sửa</button>
              <button type="button" data-act="delete-att-session" data-id="${escapeAttr(s.id)}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer">✕ Xóa</button>
            ` : ''}
          </div>
        </div>
        <div class="mt-2 flex items-center gap-3 text-xs font-semibold">
          <span class="text-emerald-700">Đúng giờ: ${ontime}</span>
          <span class="text-amber-600">Trễ: ${late}</span>
          <span class="text-rose-600">Vắng: ${absent}</span>
        </div>
      </div>
    `;
  }).join('');
}

// =========================================================================
// 13. TAB 7: CÀI ĐẶT HỆ THỐNG (5 SUB-TABS GỌN + FILTER TÀI KHOẢN + MODAL)
// =========================================================================
let activeAccFilterGroup = 'ADMIN';

function renderSettingsTab() {
  if (!canAccessSettings()) return;
  const canAcc = hasPerm('manageAccounts');
  const canSet = hasPerm('manageSettings');
  const superAdmin = isSuperAdmin();

  toggleEl('subtab-btn-accounts', canAcc);
  toggleEl('subtab-btn-branding', canSet);
  toggleEl('subtab-btn-categories', canSet);
  toggleEl('subtab-btn-rules', canSet);
  toggleEl('subtab-btn-data', superAdmin);

  let sub = appState.activeSettingsSubtab;
  if (sub === 'cloud') sub = 'data';
  if (sub === 'labels') sub = 'branding';
  if (sub === 'data' && !superAdmin) sub = canSet ? 'branding' : 'accounts';
  if (sub === 'accounts' && !canAcc) sub = canSet ? 'branding' : 'accounts';
  if (sub !== 'accounts' && !canSet) sub = 'accounts';
  switchSettingsSubtab(sub);
}

function switchSettingsSubtab(subId) {
  appState.activeSettingsSubtab = subId;
  document.querySelectorAll('.settings-subtab-panel').forEach(p => p.classList.add('hidden'));
  const panel = document.getElementById(`subtab-${subId}`);
  if (panel) panel.classList.remove('hidden');

  document.querySelectorAll('.settings-subtab-btn').forEach(btn => btn.classList.remove('subtab-active-theme'));
  const activeBtn = document.getElementById(`subtab-btn-${subId}`);
  if (activeBtn) activeBtn.classList.add('subtab-active-theme');

  if (subId === 'accounts') setAccFilterGroup(activeAccFilterGroup);
  if (subId === 'branding') { renderSettingsBranding(); renderSettingsLabelsEditor(); }
  if (subId === 'categories') renderSettingsCategories();
  if (subId === 'rules') renderSettingsRulesEditor();
  if (subId === 'data') renderSettingsCloudSync();
}

function openSettingsCategories() { switchTab('settings'); switchSettingsSubtab('categories'); }
function openSettingsRules() { switchTab('settings'); switchSettingsSubtab('rules'); }

// --- 7.1 Tài khoản & Phân quyền ---
function setAccFilterGroup(grp) {
  activeAccFilterGroup = grp;
  document.querySelectorAll('.acc-filter-pill').forEach(b => b.classList.remove('pill-active-theme'));
  const p = document.getElementById(`acc-pill-${grp}`);
  if (p) p.classList.add('pill-active-theme');
  renderAccountsManager();
}

function openAccountModal(accId = null) {
  if (accId) {
    const targetAcc = appState.accounts.find(a => a.id === accId);
    if (targetAcc && !canManageTargetAccount(targetAcc)) {
      showToast('Bạn không được phép sửa tài khoản có quyền cao hơn quyền của mình.', 'error');
      return;
    }
  }
  resetAccountForm();
  if (accId) editAccount(accId);
  const modal = document.getElementById('accountFormModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeAccountModal() {
  const modal = document.getElementById('accountFormModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function renderAccountsManager() {
  const container = document.getElementById('accountsListContainer');
  if (!container) return;
  const q = (document.getElementById('accSearchInput') ? document.getElementById('accSearchInput').value : '').trim().toLowerCase();

  const filtered = (appState.accounts || []).filter(acc => {
    const hasAnyPerm = acc.isSuperAdmin || Object.keys(PERMISSION_LABELS).some(k => acc.permissions && acc.permissions[k]);
    const isLocked = acc.active === false;
    if (activeAccFilterGroup === 'ADMIN' && (!hasAnyPerm && acc.memberId)) return false;
    if (activeAccFilterGroup === 'MEMBER' && (acc.isSuperAdmin || !acc.memberId)) return false;
    if (activeAccFilterGroup === 'LOCKED' && !isLocked) return false;
    if (q && !`${acc.displayName} ${acc.username} ${acc.roleLabel || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  document.getElementById('accountsCountBadge').textContent = `${filtered.length} / ${appState.accounts.length} TK`;

  if (filtered.length === 0) {
    container.innerHTML = `<div class="md:col-span-2 bg-white rounded-2xl p-8 text-center text-sm text-slate-400 border border-slate-200/80">Không tìm thấy tài khoản nào phù hợp.</div>`;
    return;
  }

  container.innerHTML = filtered.map(acc => {
    const permBadges = acc.isSuperAdmin
      ? '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-theme-soft text-theme border border-theme-soft">Toàn quyền (Super Admin)</span>'
      : Object.keys(PERMISSION_LABELS).filter(k => acc.permissions && acc.permissions[k]).map(k =>
          `<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">${PERMISSION_LABELS[k]}</span>`
        ).join('') || '<span class="text-xs text-slate-400">Tài khoản xem điểm</span>';

    return `
      <div class="p-4 rounded-2xl border border-slate-200/80 ${acc.active === false ? 'bg-slate-50 opacity-75' : 'bg-white'} shadow-2xs flex flex-col justify-between gap-3">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-extrabold text-sm text-slate-900 truncate">${escapeHtml(acc.displayName)}</span>
                ${acc.isSuperAdmin ? '<span class="px-1.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">👑 Super</span>' : ''}
                ${acc.active === false ? '<span class="px-1.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">Đã khóa</span>' : ''}
              </div>
              <div class="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                <span class="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${escapeHtml(acc.username)}</span>
                <span class="truncate">${escapeHtml(acc.roleLabel || '')}</span>
              </div>
            </div>
          </div>
          <div class="mt-2.5 flex flex-wrap gap-1">${permBadges}</div>
        </div>

        <div class="pt-2.5 border-t border-slate-100 flex items-center justify-end gap-1.5 flex-wrap">
          ${canManageTargetAccount(acc) ? `
            <button type="button" data-act="edit-account" data-id="${escapeAttr(acc.id)}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer">Sửa</button>
            ${!acc.isSuperAdmin ? `
              ${acc.memberId ? `<button type="button" data-act="reset-acc-pwd" data-id="${escapeAttr(acc.id)}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 cursor-pointer">Đặt lại MK</button>` : ''}
              <button type="button" data-act="toggle-acc-active" data-id="${escapeAttr(acc.id)}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${acc.active !== false ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}">
                ${acc.active !== false ? 'Khóa' : 'Mở khóa'}
              </button>
              <button type="button" data-act="delete-account" data-id="${escapeAttr(acc.id)}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer">Xóa</button>
            ` : ''}
          ` : '<span class="text-[11px] text-slate-400 italic">Quyền cao hơn — chỉ xem</span>'}
        </div>
      </div>
    `;
  }).join('');
}

function editAccount(accId) {
  const acc = appState.accounts.find(a => a.id === accId);
  if (!acc) return;
  document.getElementById('editAccountId').value = acc.id;
  document.getElementById('accountFormTitle').textContent = `Sửa tài khoản: ${acc.username}`;
  document.getElementById('btnSubmitAccount').textContent = 'Lưu thay đổi';

  document.getElementById('accUsername').value = acc.username;
  document.getElementById('accUsername').disabled = Boolean(acc.isSuperAdmin);
  document.getElementById('accPassword').value = acc.password || '';
  document.getElementById('accPassword').required = !acc.id;
  document.getElementById('accPassword').placeholder = 'Để trống nếu giữ MK cũ';
  document.getElementById('accDisplayName').value = acc.displayName;
  document.getElementById('accRoleLabel').value = acc.roleLabel || '';

  Object.keys(PERMISSION_LABELS).forEach(k => {
    const cb = document.getElementById(`perm_${k}`);
    if (cb) {
      cb.checked = acc.isSuperAdmin === true ? true : Boolean(acc.permissions && acc.permissions[k] === true);
      cb.disabled = Boolean(acc.isSuperAdmin === true || !hasPerm(k));
    }
  });
}

function resetAccountForm() {
  document.getElementById('editAccountId').value = '';
  document.getElementById('accountFormTitle').textContent = 'Tạo tài khoản dưới quyền mới';
  document.getElementById('btnSubmitAccount').textContent = '+ Tạo tài khoản phụ';
  document.getElementById('accUsername').value = '';
  document.getElementById('accUsername').disabled = false;
  document.getElementById('accPassword').value = '';
  document.getElementById('accPassword').required = true;
  document.getElementById('accPassword').placeholder = 'Tối thiểu 8 ký tự...';
  document.getElementById('accDisplayName').value = '';
  document.getElementById('accRoleLabel').value = 'Cộng tác viên quản lý';
  Object.keys(PERMISSION_LABELS).forEach(k => {
    const cb = document.getElementById(`perm_${k}`);
    if (cb) { cb.checked = false; cb.disabled = !hasPerm(k); }
  });
}

async function submitAccountForm(e) {
  e.preventDefault();
  if (!hasPerm('manageAccounts')) { showToast('Bạn không có quyền quản lý tài khoản.', 'error'); return; }
  const editId = document.getElementById('editAccountId').value;
  const username = document.getElementById('accUsername').value.trim();
  const password = document.getElementById('accPassword').value.trim();
  const displayName = document.getElementById('accDisplayName').value.trim();
  const roleLabel = document.getElementById('accRoleLabel').value.trim();

  const permissions = {};
  Object.keys(PERMISSION_LABELS).forEach(k => {
    const cb = document.getElementById(`perm_${k}`);
    permissions[k] = cb ? cb.checked : false;
  });

  if (editId) {
    const acc = appState.accounts.find(a => a.id === editId);
    if (!acc) return;
    if (!canManageTargetAccount(acc)) {
      showToast('Bạn không được phép sửa tài khoản có quyền cao hơn quyền của mình.', 'error');
      return;
    }
    if (!acc.isSuperAdmin) {
      const dup = appState.accounts.some(a => a.id !== editId && a.username.toLowerCase() === username.toLowerCase());
      if (dup) { showToast('Tên đăng nhập này đã tồn tại.', 'error'); return; }
      acc.username = username;
      acc.permissions = permissions;
    }
    if (password) acc.password = password;
    acc.displayName = displayName;
    acc.roleLabel = roleLabel;
    const res = await applyServerOperation('MANAGE_ACCOUNTS', { accounts: appState.accounts });
    if (!res || !res.ok) {
      renderAccountsManager();
      return;
    }
    if (appState.currentUser && appState.currentUser.id === acc.id) {
      const freshMe = appState.accounts.find(a => a.id === acc.id);
      if (freshMe) appState.currentUser = freshMe;
    }
    closeAccountModal();
    renderAccountsManager();
    updateAuthUI();
    showToast('Đã cập nhật thông tin tài khoản!', 'success');
  } else {
    if (appState.accounts.some(a => a.username.toLowerCase() === username.toLowerCase())) {
      showToast('Tên đăng nhập đã tồn tại, vui lòng chọn tên khác.', 'error');
      return;
    }
    const nextAccs = [
      ...appState.accounts,
      {
        id: 'acc_' + Date.now(),
        username, password, displayName, roleLabel,
        isSuperAdmin: false, active: true, permissions
      }
    ];
    const res = await applyServerOperation('MANAGE_ACCOUNTS', { accounts: nextAccs });
    if (!res || !res.ok) {
      renderAccountsManager();
      return;
    }
    closeAccountModal();
    renderAccountsManager();
    showToast(`Đã tạo tài khoản phụ "${username}" thành công!`, 'success');
  }
}

async function resetMemberPasswordToDefault(accId) {
  if (!hasPerm('manageAccounts')) { showToast('Bạn không có quyền đặt lại mật khẩu.', 'error'); return; }
  const acc = appState.accounts.find(a => a.id === accId);
  if (!acc || !canManageTargetAccount(acc) || acc.isSuperAdmin) { showToast('Không thể đặt lại mật khẩu tài khoản này.', 'error'); return; }
  const payloadAccs = appState.accounts.map(a => {
    if (a.id !== accId) return a;
    const copy = { ...a, resetPasswordToDefault: true, mustChangePassword: true };
    delete copy.password;
    return copy;
  });
  const res = await applyServerOperation('MANAGE_ACCOUNTS', { accounts: payloadAccs });
  if (!res || !res.ok) { renderAccountsManager(); return; }
  renderAccountsManager();
  showToast(`Đã đặt lại mật khẩu của ${acc.displayName} (${acc.username}) về mặc định và thu hồi phiên cũ.`, 'success');
}

async function toggleAccountActive(accId) {
  if (!hasPerm('manageAccounts')) { showToast('Bạn không có quyền khóa/mở khóa tài khoản.', 'error'); return; }
  const acc = appState.accounts.find(a => a.id === accId);
  if (!acc || !canManageTargetAccount(acc) || acc.isSuperAdmin) { showToast('Không thể khóa/mở khóa tài khoản này.', 'error'); return; }
  const nextActive = acc.active === false ? true : false;
  const payloadAccs = appState.accounts.map(a => a.id === accId ? { ...a, active: nextActive, manualLocked: !nextActive } : a);
  const res = await applyServerOperation('MANAGE_ACCOUNTS', { accounts: payloadAccs });
  if (!res || !res.ok) { renderAccountsManager(); return; }
  renderAccountsManager();
  showToast(nextActive ? `Đã mở khóa tài khoản ${acc.username}.` : `Đã khóa tài khoản ${acc.username}.`, 'info');
}

function confirmDeleteAccount(accId) {
  if (!hasPerm('manageAccounts')) { showToast('Bạn không có quyền xóa tài khoản.', 'error'); return; }
  const acc = appState.accounts.find(a => a.id === accId);
  if (!acc || !canManageTargetAccount(acc) || acc.isSuperAdmin) { showToast('Không thể xóa tài khoản có quyền cao hơn.', 'error'); return; }
  openConfirmModal(
    'Xóa tài khoản phụ?',
    `Bạn có chắc muốn xóa tài khoản "${acc.username}" (${acc.displayName})?`,
    async () => {
      const nextAccs = appState.accounts.filter(a => a.id !== accId);
      const res = await applyServerOperation('MANAGE_ACCOUNTS', { accounts: nextAccs });
      if (!res || !res.ok) { renderAccountsManager(); return; }
      renderAccountsManager();
      showToast(`Đã xóa tài khoản ${acc.username}.`, 'info');
    }
  );
}

// --- 7.2 Giao diện & Thương hiệu + Nhãn hiển thị ---
function renderSettingsBranding() {
  const grid = document.getElementById('themePresetsGrid');
  const current = (appState.settings.primaryColor || '#0f766e').toLowerCase();
  grid.innerHTML = THEME_PRESETS.map(p => {
    const safeCol = sanitizeSafeColor(p.color);
    return `
      <button type="button" data-act="apply-theme-color" data-color="${escapeAttr(safeCol)}" class="flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition cursor-pointer ${safeCol.toLowerCase() === current ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/10' : 'border-slate-200 hover:border-slate-300 bg-white'}">
        <span class="w-6 h-6 rounded-lg shrink-0 shadow-xs" style="background-color: ${safeCol}"></span>
        <span class="text-xs font-bold text-slate-800 truncate">${escapeHtml(p.name)}</span>
      </button>
    `;
  }).join('');

  document.getElementById('settingClubName').value = appState.settings.clubName || '';
  document.getElementById('settingSubtitle').value = appState.settings.subtitle || '';
  document.getElementById('settingMonthsPerYear').value = appState.settings.monthsPerYear || 10;
  document.getElementById('logoUrlInput').value = (appState.settings.logoUrl && !appState.settings.logoUrl.startsWith('data:')) ? appState.settings.logoUrl : '';
  applyThemeAndBranding();
}

function persistSettingsToServer() {
  saveState(true, false);
  return applyServerOperation('UPDATE_SETTINGS', { settings: appState.settings });
}

async function applyCustomPrimaryColor(hex) {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const prevColor = appState.settings.primaryColor;
  appState.settings.primaryColor = hex;
  applyThemeAndBranding();
  renderSettingsBranding();
  const res = await persistSettingsToServer();
  if (!res || !res.ok) {
    appState.settings.primaryColor = prevColor;
    applyThemeAndBranding();
    renderSettingsBranding();
  }
}

function handleLogoFileUpload(e) {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('Ảnh vượt quá 2MB. Vui lòng chọn ảnh nhỏ hơn.', 'error');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = ev => {
    const rawDataUrl = ev.target.result;
    renderPngIconFromSource(rawDataUrl, 256, (optUrl) => {
      const finalUrl = (optUrl && optUrl.length < String(rawDataUrl).length) ? optUrl : rawDataUrl;
      const prevLogo = appState.settings.logoUrl;
      const prevLabel = appState.settings.logoSourceLabel;
      appState.settings.logoUrl = finalUrl;
      appState.settings.logoSourceLabel = `Ảnh tối ưu: ${file.name}`;
      applyThemeAndBranding();
      persistSettingsToServer().then(res => {
        if (res && res.ok) {
          showToast('Đã tối ưu & cập nhật Logo CLB mới!', 'success');
        } else {
          appState.settings.logoUrl = prevLogo;
          appState.settings.logoSourceLabel = prevLabel;
          applyThemeAndBranding();
        }
      });
    }, true);
  };
  reader.readAsDataURL(file);
}

async function applyLogoFromUrl() {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const url = document.getElementById('logoUrlInput').value.trim();
  if (!url) { showToast('Vui lòng dán đường link ảnh hợp lệ.', 'error'); return; }
  const prevLogo = appState.settings.logoUrl;
  const prevLabel = appState.settings.logoSourceLabel;
  appState.settings.logoUrl = url;
  appState.settings.logoSourceLabel = `URL: ${url}`;
  applyThemeAndBranding();
  const res = await persistSettingsToServer();
  if (res && res.ok) {
    showToast('Đã áp dụng Logo từ URL!', 'success');
  } else {
    appState.settings.logoUrl = prevLogo;
    appState.settings.logoSourceLabel = prevLabel;
    applyThemeAndBranding();
  }
}

async function resetDefaultLogo() {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const prevLogo = appState.settings.logoUrl;
  const prevLabel = appState.settings.logoSourceLabel;
  appState.settings.logoUrl = '';
  appState.settings.logoSourceLabel = 'Đang dùng logo mặc định (SVG)';
  document.getElementById('logoFileInput').value = '';
  document.getElementById('logoUrlInput').value = '';
  applyThemeAndBranding();
  const res = await persistSettingsToServer();
  if (res && res.ok) {
    showToast('Đã khôi phục Logo mặc định.', 'info');
  } else {
    appState.settings.logoUrl = prevLogo;
    appState.settings.logoSourceLabel = prevLabel;
    applyThemeAndBranding();
  }
}

async function saveBrandingText(e) {
  e.preventDefault();
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const prev = JSON.parse(JSON.stringify(appState.settings));
  appState.settings.clubName = document.getElementById('settingClubName').value.trim() || 'CLB CYD Media';
  appState.settings.subtitle = document.getElementById('settingSubtitle').value.trim();
  appState.settings.monthsPerYear = Math.max(1, Math.min(12, Number(document.getElementById('settingMonthsPerYear').value) || 10));
  applyThemeAndBranding();
  renderRanking();
  const res = await persistSettingsToServer();
  if (res && res.ok) {
    showToast('Đã lưu thông tin hệ thống!', 'success');
  } else {
    appState.settings = prev;
    applyThemeAndBranding();
    renderRanking();
  }
}

// --- 7.3 Danh mục soạn sẵn ---
function renderSettingsCategories() {
  const container = document.getElementById('settingsCategoriesList');
  const groups = [
    { key: 'P', title: 'Nhóm P: Điểm cộng hoạt động (Nhân hệ số K)', badge: 'bg-emerald-50 text-emerald-700', sign: '+' },
    { key: 'R', title: 'Nhóm R: Điểm trách nhiệm BCN (Không nhân K)', badge: 'bg-sky-50 text-sky-700', sign: '+' },
    { key: 'D', title: 'Nhóm D: Điểm trừ vi phạm (Không nhân K)', badge: 'bg-rose-50 text-rose-700', sign: '−' }
  ];

  container.innerHTML = groups.map(g => {
    const list = appState.settings.categories[g.key] || [];
    return `
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div class="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between">
          <h4 class="text-sm font-bold text-slate-900">${g.title}</h4>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${g.badge}">${list.length} mục</span>
        </div>
        <div class="divide-y divide-slate-100">
          ${list.map(item => `
            <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${item.enabled === false ? 'bg-slate-50/70 opacity-65' : ''}">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-sm text-slate-900">${escapeHtml(item.label)}</span>
                  <span class="px-2 py-0.5 rounded-md text-xs font-extrabold ${g.badge}">${g.sign}${escapeHtml(formatNum(item.points))}đ / ${escapeHtml(item.unit)}</span>
                  ${Number(item.annualCap) > 0 ? `<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-700">Trần ${escapeHtml(formatNum(item.annualCap))}đ/năm</span>` : ''}
                </div>
                ${item.hint ? `<p class="text-xs text-slate-500 mt-1">${escapeHtml(item.hint)}</p>` : ''}
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" data-act="toggle-cat" data-group="${escapeAttr(g.key)}" data-code="${escapeAttr(item.code)}" class="px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${item.enabled !== false ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-500 border-slate-200'}">
                  ${item.enabled !== false ? 'Đang bật' : 'Đang ẩn'}
                </button>
                <button type="button" data-act="edit-cat" data-group="${escapeAttr(g.key)}" data-code="${escapeAttr(item.code)}" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer">Sửa</button>
                <button type="button" data-act="delete-cat" data-group="${escapeAttr(g.key)}" data-code="${escapeAttr(item.code)}" class="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">✕</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function addNewCategory(e) {
  e.preventDefault();
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const group = document.getElementById('newCatGroup').value;
  const label = document.getElementById('newCatLabel').value.trim();
  const points = Number(document.getElementById('newCatPoints').value);
  const unit = document.getElementById('newCatUnit').value.trim() || 'lần';
  const hint = document.getElementById('newCatHint').value.trim();
  const annualCap = Number(document.getElementById('newCatCap').value) || 0;
  if (!label || points <= 0) return;

  appState.settings.categories[group].push({
    code: `${group}_CUSTOM_${Date.now().toString().slice(-5)}`,
    label, points, unit, annualCap: group === 'P' ? annualCap : 0,
    enabled: true, isMonthly: group === 'R' || unit.toLowerCase().includes('tháng'), hint
  });
  persistSettingsToServer();
  document.getElementById('newCatLabel').value = '';
  document.getElementById('newCatHint').value = '';
  document.getElementById('newCatCap').value = '0';
  renderSettingsCategories();
  renderRulesTab();
  showToast('Đã thêm hạng mục soạn sẵn mới!', 'success');
}

function toggleCategoryEnabled(group, code) {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const item = (appState.settings.categories[group] || []).find(c => c.code === code);
  if (!item) return;
  item.enabled = item.enabled === false ? true : false;
  persistSettingsToServer();
  renderSettingsCategories();
  renderRulesTab();
  showToast(item.enabled ? 'Đã bật hạng mục.' : 'Đã ẩn hạng mục khỏi form nhập điểm.', 'info');
}

function openEditCategoryModal(group, code) {
  const item = (appState.settings.categories[group] || []).find(c => c.code === code);
  if (!item) return;
  document.getElementById('editCatGroup').value = group;
  document.getElementById('editCatCode').value = code;
  document.getElementById('editCatLabel').value = item.label;
  document.getElementById('editCatPoints').value = item.points;
  document.getElementById('editCatUnit').value = item.unit || 'lần';
  document.getElementById('editCatCap').value = item.annualCap || 0;
  document.getElementById('editCatHint').value = item.hint || '';
  const modal = document.getElementById('editCategoryModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeEditCategoryModal() {
  const modal = document.getElementById('editCategoryModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function saveEditedCategory(e) {
  e.preventDefault();
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const group = document.getElementById('editCatGroup').value;
  const code = document.getElementById('editCatCode').value;
  const item = (appState.settings.categories[group] || []).find(c => c.code === code);
  if (!item) return;
  item.label = document.getElementById('editCatLabel').value.trim();
  item.points = Number(document.getElementById('editCatPoints').value);
  item.unit = document.getElementById('editCatUnit').value.trim() || 'lần';
  item.annualCap = group === 'P' ? (Number(document.getElementById('editCatCap').value) || 0) : 0;
  item.hint = document.getElementById('editCatHint').value.trim();
  persistSettingsToServer();
  closeEditCategoryModal();
  renderSettingsCategories();
  renderRulesTab();
  renderRanking();
  showToast('Đã cập nhật hạng mục điểm!', 'success');
}

function confirmDeleteCategory(group, code) {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  openConfirmModal('Xóa hạng mục điểm?', 'Bạn có chắc muốn xóa hạng mục này khỏi danh sách?', () => {
    appState.settings.categories[group] = (appState.settings.categories[group] || []).filter(c => c.code !== code);
    persistSettingsToServer();
    renderSettingsCategories();
    renderRulesTab();
    showToast('Đã xóa hạng mục.', 'info');
  });
}

function confirmResetCategories() {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  openConfirmModal('Khôi phục danh mục mặc định?', 'Đặt lại 3 nhóm điểm (P, R, D) về đúng quy chế ban đầu?', () => {
    appState.settings.categories = getDefaultCategories();
    persistSettingsToServer();
    renderSettingsCategories();
    renderRulesTab();
    renderRanking();
    showToast('Đã khôi phục danh mục mặc định!', 'success');
  });
}

// --- 7.4 Biên tập Quy chế ---
function renderSettingsRulesEditor() {
  const container = document.getElementById('settingsRulesEditorList');
  const rules = appState.settings.rules || [];
  container.innerHTML = rules.map((r, idx) => `
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-extrabold uppercase text-slate-400">Mục #${idx + 1}</span>
        <button type="button" data-act="delete-rule" data-id="${escapeAttr(r.id)}" class="text-xs font-bold text-rose-600 hover:underline cursor-pointer">Xóa mục</button>
      </div>
      <input id="rule-title-${escapeAttr(r.id)}" type="text" value="${escapeAttr(r.title)}" class="w-full px-3.5 py-2 text-sm font-bold rounded-xl border border-slate-300 focus-theme outline-none" />
      <textarea id="rule-content-${escapeAttr(r.id)}" rows="3" class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus-theme outline-none">${escapeHtml(r.content)}</textarea>
      <div class="flex justify-end">
        <button type="button" data-act="save-rule" data-id="${escapeAttr(r.id)}" class="px-4 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer">Lưu mục này</button>
      </div>
    </div>
  `).join('');
}

function saveRuleSection(ruleId) {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const rule = (appState.settings.rules || []).find(r => r.id === ruleId);
  if (!rule) return;
  rule.title = document.getElementById(`rule-title-${ruleId}`).value.trim() || rule.title;
  rule.content = document.getElementById(`rule-content-${ruleId}`).value.trim();
  persistSettingsToServer();
  renderRulesTab();
  showToast('Đã lưu quy chế & cập nhật sang Tab Quy chế!', 'success');
}

function addNewRuleSection() {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  appState.settings.rules.push({
    id: 'rule_' + Date.now(),
    title: `${appState.settings.rules.length + 1}. Quy định bổ sung`,
    content: 'Nhập nội dung quy định mới tại đây...'
  });
  persistSettingsToServer();
  renderSettingsRulesEditor();
  renderRulesTab();
}

function deleteRuleSection(ruleId) {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  openConfirmModal('Xóa mục quy chế?', 'Xóa mục này khỏi Tab Quy chế?', () => {
    appState.settings.rules = appState.settings.rules.filter(r => r.id !== ruleId);
    persistSettingsToServer();
    renderSettingsRulesEditor();
    renderRulesTab();
  });
}

function confirmResetRules() {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  openConfirmModal('Khôi phục quy chế gốc?', 'Đặt lại nội dung quy chế về bản mặc định ban đầu?', () => {
    appState.settings.rules = getDefaultRules();
    persistSettingsToServer();
    renderSettingsRulesEditor();
    renderRulesTab();
    showToast('Đã khôi phục quy chế gốc!', 'success');
  });
}

// --- Tùy chỉnh tiêu đề ---
function renderSettingsLabelsEditor() {
  const container = document.getElementById('uiLabelsEditorContainer');
  if (!container) return;
  const defaults = getDefaultUiLabels();
  const current = { ...defaults, ...((appState.settings && appState.settings.uiLabels) || {}) };

  container.innerHTML = UI_LABEL_GROUPS.map(group => `
    <div class="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
      <h4 class="text-xs font-extrabold text-theme uppercase">${escapeHtml(group.title)}</h4>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${group.items.map(item => `
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">
              ${escapeHtml(item.label)}
              <span class="font-normal text-slate-400 ml-1">(Gốc: ${escapeHtml(item.defaultVal)})</span>
            </label>
            <input id="uilabel_${item.key}" type="text" value="${escapeAttr(current[item.key] || item.defaultVal)}" placeholder="${escapeAttr(item.defaultVal)}" class="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus-theme outline-none" />
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function saveUiLabels(e) {
  if (e) e.preventDefault();
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  const defaults = getDefaultUiLabels();
  const updated = {};
  Object.keys(defaults).forEach(key => {
    const input = document.getElementById(`uilabel_${key}`);
    const val = input ? input.value.trim() : '';
    updated[key] = val || defaults[key];
  });
  appState.settings.uiLabels = updated;
  persistSettingsToServer();
  applyCustomLabels();
  updateTopbarTitle(appState.activeTab);
  showToast('Đã lưu và cập nhật toàn bộ tiêu đề!', 'success');
}

function confirmResetUiLabels() {
  if (!hasPerm('manageSettings')) { showToast('Bạn không có quyền thay đổi cài đặt.', 'error'); return; }
  openConfirmModal('Khôi phục tiêu đề mặc định?', 'Đặt lại toàn bộ tên tab, thẻ thống kê và tiêu đề về mặc định?', () => {
    appState.settings.uiLabels = getDefaultUiLabels();
    persistSettingsToServer();
    applyCustomLabels();
    updateTopbarTitle(appState.activeTab);
    renderSettingsLabelsEditor();
    showToast('Đã khôi phục toàn bộ tiêu đề mặc định!', 'success');
  });
}

// --- 7.5 Sao lưu / Phục hồi / CSV ---
function exportFullBackupJSON() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền sao lưu dữ liệu.', 'error'); return; }
  const payload = {
    app: 'CLB_CYD_Media_Points_System', version: '3.0', exportedAt: new Date().toISOString(),
    data: {
      members: appState.members, logs: appState.logs,
      attendanceSessions: appState.attendanceSessions, accounts: appState.accounts, settings: appState.settings,
      fundTransactions: appState.fundTransactions, fundConfig: appState.fundConfig,
      events: appState.events
    }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CYD_Media_Backup_${getLocalDateString()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Đã tải xuống file sao lưu toàn bộ (.json)!', 'success');
}

function handleImportBackupJSON(e) {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền phục hồi dữ liệu.', 'error'); if (e && e.target) e.target.value = ''; return; }
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const data = parsed.data || parsed;
      if (!Array.isArray(data.members) || !Array.isArray(data.logs)) {
        showToast('File sao lưu không đúng định dạng hệ thống.', 'error');
        return;
      }
      openConfirmModal('Phục hồi dữ liệu từ file sao lưu?', 'Toàn bộ dữ liệu hiện tại sẽ được thay thế bằng nội dung trong file .json này.', () => {
        const defSet = getDefaultSettings();
        appState.members = data.members;
        appState.logs = data.logs;
        appState.attendanceSessions = Array.isArray(data.attendanceSessions) ? data.attendanceSessions : [];
        if (Array.isArray(data.fundTransactions)) appState.fundTransactions = data.fundTransactions;
        if (Array.isArray(data.events)) appState.events = data.events;
        if (data.fundConfig && typeof data.fundConfig === 'object') appState.fundConfig = { ...getDefaultFundConfig(), ...data.fundConfig };
        appState.accounts = (Array.isArray(data.accounts) && data.accounts.length > 0) ? data.accounts : getDefaultAccounts();
        appState.settings = {
          ...defSet, ...(data.settings || {}),
          categories: (data.settings && data.settings.categories) ? data.settings.categories : defSet.categories,
          rules: (data.settings && Array.isArray(data.settings.rules)) ? data.settings.rules : defSet.rules,
          uiLabels: { ...getDefaultUiLabels(), ...((data.settings && data.settings.uiLabels) || {}) },
          cloudApiUrl: (data.settings && data.settings.cloudApiUrl) ? data.settings.cloudApiUrl : getCloudApiUrl()
        };
        saveState(true, false);
        const url = getCloudApiUrl();
        const tok = getSessionTokenData();
        if (url && tok && isSuperAdmin()) {
          fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'PUSH_STATE',
              sessionToken: tok.token,
              forceOverwrite: true,
              allowBulkShrink: true,
              data: {
                members: appState.members,
                logs: appState.logs,
                attendanceSessions: appState.attendanceSessions,
                accounts: appState.accounts,
                settings: appState.settings,
                fundTransactions: appState.fundTransactions,
                fundConfig: appState.fundConfig,
                events: appState.events
              }
            })
          }).then(r => r.json()).then(j => {
            if (j && j.ok) {
              if (j.updatedAt) lastKnownCloudTimestamp = String(j.updatedAt);
              if (j.partVersions) lastKnownPartVersions = j.partVersions;
              refreshBaselinePartHashes();
              showToast('Đã đồng bộ bản phục hồi lên Google Sheets!', 'success');
            }
          }).catch(() => {});
        }
        applyThemeAndBranding();
        populateLogMemberFilter();
        renderRanking();
        renderLogs();
        renderRulesTab();
        updateAuthUI();
        showToast('Đã phục hồi toàn bộ dữ liệu thành công!', 'success');
      });
    } catch (err) {
      showToast('Không thể đọc file JSON. Vui lòng kiểm tra lại file.', 'error');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsText(file, 'UTF-8');
}

function exportCSV() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền xuất dữ liệu CSV.', 'error'); return; }
  const { ranked, avgScore } = computeAllMemberScores();
  const headers = ['Hạng', 'Họ và tên', 'MSSV', 'Ngành học', 'Năm', 'Chức vụ', 'Loại TV', 'Hệ số K', 'Điểm P', 'BCN (R)', 'Trừ (D)', 'Tổng điểm T', 'ĐTB năm', 'Xếp loại'];
  const escCsv = val => {
    let s = String(val ?? '');
    if (typeof val === 'string' && /^[\s]*[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = ranked.map(m => [
    m.rank, m.name, m.mssv, m.major, `Năm ${m.year}`, m.role, m.memberType,
    m.K.toFixed(2), formatNum(m.P), formatNum(m.R), formatNum(m.D), formatNum(m.T),
    avgScore.toFixed(2), m.statusLabel
  ].map(escCsv).join(','));

  const csvContent = '\uFEFF' + [headers.map(escCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bang_Diem_Cong_Hien_CYD_Media_${getLocalDateString()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Đã xuất bảng xếp hạng ra file .CSV!', 'success');
}

function confirmFactoryReset() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền khôi phục mặc định.', 'error'); return; }
  openConfirmModal('Đặt lại bộ nhớ cục bộ trên trình duyệt?', 'Thao tác này CHỈ đặt lại dữ liệu xem tạm trên trình duyệt về dữ liệu mẫu (KHÔNG xóa dữ liệu thật trên Google Sheets).', () => {
    sessionStorage.removeItem(STORAGE_KEY + '_session');
    localStorage.removeItem(STORAGE_KEY);
    const seed = getSeedData();
    appState.members = seed.members;
    appState.logs = seed.logs;
    appState.attendanceSessions = seed.attendanceSessions;
    appState.accounts = seed.accounts;
    appState.settings = seed.settings;
    appState.currentUser = appState.accounts[0];
    attendanceDraft = {};
    saveState(true, false);
    applyThemeAndBranding();
    populateLogMemberFilter();
    renderRanking();
    renderLogs();
    renderRulesTab();
    updateAuthUI();
    showToast('Đã khôi phục hệ thống về mặc định!', 'success');
  });
}

// =========================================================================
// 13B. ĐỒNG BỘ TRỰC TUYẾN V6 (BASE VERSION, OP-BASED, STALE FLAG & TOKEN)
// =========================================================================
let cloudSyncTimer = null;
let isCloudSyncing = false;
let hasPendingLocalPush = false;
let lastKnownCloudTimestamp = '';
let lastKnownPartVersions = {};
let dirtyPartitions = new Set();
let baselinePartHashes = {};

function computePartHash(partName) {
  try {
    if (partName === 'settings') return JSON.stringify(appState.settings || {});
    return JSON.stringify(appState[partName] || []);
  } catch (e) {
    return String(Date.now());
  }
}

function refreshBaselinePartHashes() {
  ['members', 'logs', 'attendanceSessions', 'accounts', 'settings', 'fundTransactions', 'fundConfig', 'events'].forEach(p => {
    baselinePartHashes[p] = computePartHash(p);
  });
}

function detectChangedPartitions() {
  const changed = [];
  ['members', 'logs', 'attendanceSessions', 'settings'].forEach(p => {
    const curHash = computePartHash(p);
    if (baselinePartHashes[p] !== curHash) {
      changed.push(p);
    }
  });
  return changed;
}

function getCloudApiUrl() {
  return ((appState.settings && appState.settings.cloudApiUrl) || DEFAULT_CLOUD_API_URL || '').trim();
}

function getDriveFolderUrl() {
  const url = (appState.settings && appState.settings.driveFolderUrl) ? String(appState.settings.driveFolderUrl).trim() : '';
  return url || DEFAULT_DRIVE_FOLDER_URL;
}

function setStaleState(stale) {
  isDataStale = Boolean(stale);
  updateCloudSyncUI(isDataStale ? 'stale' : 'ok');
}

function updateCloudSyncUI(status = 'idle', customMsg = '') {
  const url = getCloudApiUrl();
  const btnRefresh = document.getElementById('btnCloudSyncNow');
  const statusText = document.getElementById('syncStatusText');
  const spinner = document.getElementById('syncSpinnerIcon');
  const footerStatus = document.getElementById('footerSyncStatus');
  const badge = document.getElementById('cloudConnectionBadge');
  const topDot = document.getElementById('topbarSyncDot');
  const sideDot = document.getElementById('sidebarSyncDot');
  const sideLbl = document.getElementById('sidebarSyncLabel');
  const popDot = document.getElementById('popoverSyncDot');
  const popSub = document.getElementById('toolsSyncSubtext');
  const setDot = (cls, lbl) => {
    if (topDot) topDot.className = 'absolute -top-1 -right-1 w-2 h-2 rounded-full ring-2 ring-white ' + cls;
    if (popDot) popDot.className = 'w-2.5 h-2.5 rounded-full shrink-0 ' + cls;
    if (sideDot) sideDot.className = 'w-2 h-2 rounded-full shrink-0 ' + cls;
    if (sideLbl && lbl) sideLbl.textContent = lbl;
    if (popSub && lbl) popSub.textContent = lbl;
  };

  if (!url) {
    if (btnRefresh) btnRefresh.classList.add('hidden');
    if (footerStatus) footerStatus.textContent = 'Chế độ lưu cục bộ • Hỗ trợ đồng bộ trực tuyến Google Sheets';
    if (badge) {
      badge.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-600';
      badge.textContent = 'Chưa kết nối Cloud (Đang lưu cục bộ)';
    }
    return;
  }

  if (btnRefresh) btnRefresh.classList.remove('hidden');
  if (spinner) {
    if (status === 'syncing') spinner.classList.add('animate-spin');
    else spinner.classList.remove('animate-spin');
  }

  if (status === 'stale') {
    setDot('bg-amber-400 animate-pulse', 'Đang làm mới...');
    if (statusText) statusText.textContent = 'Đang làm mới...';
    if (footerStatus) footerStatus.textContent = '🟡 Dữ liệu có thể cũ (vừa quay lại tab) — Đang đồng bộ bản mới nhất...';
  } else if (status === 'syncing') {
    setDot('bg-sky-500 animate-pulse', customMsg || 'Đang đồng bộ...');
    if (statusText) statusText.textContent = customMsg || 'Đang đồng bộ...';
    if (badge) {
      badge.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200';
      badge.textContent = '⏳ Đang đồng bộ với Google Sheets...';
    }
  } else if (status === 'error') {
    setDot('bg-rose-500', 'Mất kết nối tạm thời');
    if (statusText) statusText.textContent = 'Lỗi đồng bộ';
    if (footerStatus) footerStatus.textContent = '⚠️ Mất kết nối tạm thời với Google Sheets (Chế độ chỉ xem an toàn)';
    if (badge) {
      badge.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200';
      badge.textContent = '⚠️ Lỗi kết nối Google Sheets';
    }
  } else {
    const timeLabel = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setDot('bg-emerald-500', 'Đồng bộ lúc ' + timeLabel);
    if (statusText) statusText.textContent = 'Làm mới';
    if (footerStatus) footerStatus.textContent = `🟢 Đã kết nối trực tuyến Google Sheets • Đồng bộ lúc ${timeLabel}`;
    if (badge) {
      badge.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
      badge.textContent = `🟢 Đã kết nối trực tuyến (${timeLabel})`;
    }
  }
}

// Gửi từng thao tác cụ thể lên Server để áp vào dữ liệu mới nhất

// ==================== GLOBAL SAVING INDICATOR & BUTTON LOCK ====================
let activeSavingOpsCount = 0;
let lastClickedOpBtn = null;
let lastClickedOpBtnAt = 0;

function setGlobalSavingVisible(show, labelText) {
  let el = document.getElementById('globalSavingIndicator');
  if (!el) {
    el = document.createElement('div');
    el.id = 'globalSavingIndicator';
    el.setAttribute('data-app-layer', '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<span class="saving-spinner" aria-hidden="true"></span><span id="globalSavingText">Đang lưu...</span>';
    document.body.appendChild(el);
  }
  const txt = document.getElementById('globalSavingText');
  if (txt && labelText) txt.textContent = labelText;
  if (show) el.classList.add('saving-visible');
  else el.classList.remove('saving-visible');
}

function lockTriggerButtonForSave_() {
  const now = Date.now();
  let btn = (lastClickedOpBtn && (now - lastClickedOpBtnAt) < 1200 && document.body.contains(lastClickedOpBtn))
    ? lastClickedOpBtn
    : null;
  if (!btn && document.activeElement && document.activeElement.tagName === 'BUTTON') {
    btn = document.activeElement;
  }
  if (!btn || btn.disabled || btn.dataset.cydSavingLock === '1') return null;
  // Bỏ qua các nút đóng modal hoặc nút icon nhỏ chỉ có 1 ký tự
  const origHtml = btn.innerHTML;
  btn.dataset.cydSavingLock = '1';
  btn.disabled = true;
  btn.classList.add('opacity-70', 'cursor-wait');
  btn.innerHTML = '<span class="inline-flex items-center justify-center gap-1.5"><span class="saving-spinner" style="width:12px;height:12px;border-width:2px;"></span><span>Đang lưu...</span></span>';
  return function unlock() {
    if (!btn) return;
    delete btn.dataset.cydSavingLock;
    if (document.body.contains(btn)) {
      btn.disabled = false;
      btn.classList.remove('opacity-70', 'cursor-wait');
      btn.innerHTML = origHtml;
    }
  };
}

document.addEventListener('click', function(ev) {
  const b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
  if (b) {
    lastClickedOpBtn = b;
    lastClickedOpBtnAt = Date.now();
  }
}, true);

document.addEventListener('submit', function(ev) {
  const form = ev.target;
  if (form && form.querySelector) {
    const subBtn = form.querySelector('button[type="submit"]');
    if (subBtn) {
      lastClickedOpBtn = subBtn;
      lastClickedOpBtnAt = Date.now();
    }
  }
}, true);

async function applyServerOperation(opType, opPayload, allowDuplicate = false) {
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) return { ok: false };

  if (isDataStale) {
    await syncFromCloud(false);
  }

  isCloudSyncing = true;
  activeSavingOpsCount += 1;
  setGlobalSavingVisible(true, 'Đang lưu...');
  const unlockTriggerBtn = lockTriggerButtonForSave_();
  updateCloudSyncUI('syncing', 'Đang lưu...');
  try {
    const finalOpPayload = (allowDuplicate && opPayload && typeof opPayload === 'object')
      ? { ...opPayload, allowDuplicate: true }
      : opPayload;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'APPLY_OP',
        sessionToken: tok.token,
        opType: opType,
        opPayload: finalOpPayload,
        allowDuplicate: allowDuplicate
      })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      isCloudSyncing = false;
      if (json && json.sessionExpired) {
        updateCloudSyncUI('error');
        showToast((json && json.error) || 'Phiên đăng nhập đã hết hạn.', 'error');
        logoutUser(true);
        return { ok: false, sessionExpired: true };
      }
      if (json && json.mustChangePassword) {
        updateCloudSyncUI('ok');
        openChangePasswordModal(true);
        showToast((json && json.error) || 'Vui lòng đổi mật khẩu mặc định trước khi thao tác.', 'error');
        return { ok: false, mustChangePassword: true };
      }
      if (json && json.duplicateSession) {
        showToast(json.error || 'Buổi điểm danh bị trùng tên & ngày.', 'error');
        updateCloudSyncUI('ok');
        return { ok: false, duplicateSession: true };
      }
      showToast((json && json.error) || 'Máy chủ từ chối thao tác ghi.', 'error');
      updateCloudSyncUI('ok');
      await syncFromCloud(false);
      return { ok: false, error: (json && json.error) || 'Máy chủ từ chối thao tác ghi.' };
    }

    if (Array.isArray(json.logs)) appState.logs = json.logs;
    if (Array.isArray(json.members)) appState.members = json.members;
    if (Array.isArray(json.attendanceSessions)) appState.attendanceSessions = json.attendanceSessions;
    if (Array.isArray(json.fundTransactions)) appState.fundTransactions = json.fundTransactions;
    if (Array.isArray(json.events)) appState.events = json.events;
    if (json.fundConfig && typeof json.fundConfig === 'object') {
      appState.fundConfig = { ...getDefaultFundConfig(), ...json.fundConfig };
    }
    if (json.settings && typeof json.settings === 'object') {
      appState.settings = { ...appState.settings, ...json.settings };
    }
    if (Array.isArray(json.accounts) && json.accounts.length > 0) {
      appState.accounts = syncMemberAccounts(appState.members, json.accounts);
    }
    if (json.sessionToken) {
      const prevTok = getSessionTokenData();
      const nextMustChange = Boolean(json.mustChangePassword);
      saveSessionToken({
        token: json.sessionToken,
        expiresAt: json.expiresAt,
        username: (json.user && json.user.username) || (appState.currentUser && appState.currentUser.username) || tok.username,
        mustChangePassword: nextMustChange,
        trustOfficeDevice: Boolean(prevTok && prevTok.trustOfficeDevice)
      });
      if (nextMustChange) {
        openChangePasswordModal(true);
      } else if (forcedPasswordChangeActive) {
        forcedPasswordChangeActive = false;
        closeChangePasswordModal(true);
      }
    }
    if (json.user && appState.currentUser && json.user.id === appState.currentUser.id) {
      appState.currentUser = json.user;
    }
    if (json.updatedAt) lastKnownCloudTimestamp = String(json.updatedAt);
    if (json.partVersions) lastKnownPartVersions = json.partVersions;

    refreshBaselinePartHashes();
    saveState(true, false);
    updateCloudSyncUI('ok');
    return { ok: true, json };
  } catch (err) {
    console.error('APPLY_OP error:', err);
    updateCloudSyncUI('error');
    showToast('Mất kết nối mạng — thao tác CHƯA được lưu lên máy chủ. Vui lòng giữ trang và bấm Lưu lại khi có mạng.', 'error');
    return { ok: false };
  } finally {
    isCloudSyncing = false;
    activeSavingOpsCount = Math.max(0, activeSavingOpsCount - 1);
    if (activeSavingOpsCount === 0) setGlobalSavingVisible(false);
    if (typeof unlockTriggerBtn === 'function') unlockTriggerBtn();
  }
}

function queueCloudPush() {
  if (!appState.currentUser) return;
  detectChangedPartitions().forEach(p => dirtyPartitions.add(p));
  if (dirtyPartitions.size === 0) return;

  hasPendingLocalPush = true;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    pushDirtyPartitionsToCloud(false);
  }, 650);
}

async function pushDirtyPartitionsToCloud(manualNotify = false) {
  if (!appState.currentUser) return false;
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) return false;

  detectChangedPartitions().forEach(p => dirtyPartitions.add(p));
  if (dirtyPartitions.size === 0) {
    hasPendingLocalPush = false;
    return true;
  }
  if (isCloudSyncing) return false;

  isCloudSyncing = true;
  hasPendingLocalPush = false;
  const partsToSend = {};
  const sentList = Array.from(dirtyPartitions).filter(p => p !== 'accounts');
  sentList.forEach(p => { partsToSend[p] = appState[p]; });
  dirtyPartitions.clear();

  if (Object.keys(partsToSend).length === 0) {
    isCloudSyncing = false;
    return true;
  }

  updateCloudSyncUI('syncing', 'Kiểm tra phiên bản...');
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'PUSH_PARTITIONS',
        sessionToken: tok.token,
        clientBaseVersions: lastKnownPartVersions,
        parts: partsToSend,
        triggerBackup: Boolean(partsToSend.logs || partsToSend.members || partsToSend.attendanceSessions)
      })
    });
    const json = await res.json();
    if (json && json.sessionExpired) {
      logoutUser();
      return false;
    }
    if (json && json.conflict) {
      showToast(json.error || 'Dữ liệu máy chủ mới hơn. Đang tải bản mới nhất trước khi sửa...', 'error');
      isCloudSyncing = false;
      await syncFromCloud(true);
      return false;
    }
    if (!json || !json.ok) {
      throw new Error((json && json.error) || 'Lỗi từ chối ghi');
    }
    if (json.updatedAt) lastKnownCloudTimestamp = String(json.updatedAt);
    if (json.partVersions) lastKnownPartVersions = json.partVersions;
    sentList.forEach(p => { baselinePartHashes[p] = computePartHash(p); });
    saveState(true, false);
    updateCloudSyncUI('ok');
    if (manualNotify) showToast('Đã đồng bộ phân vùng lên Google Sheets!', 'success');
    return true;
  } catch (err) {
    console.error('Partition push error:', err);
    updateCloudSyncUI('error');
    if (manualNotify) showToast(String(err.message || 'Lỗi đồng bộ dữ liệu.'), 'error');
    return false;
  } finally {
    isCloudSyncing = false;
  }
}

async function pushAllToCloud(manualNotify = false) {
  if (!appState.currentUser || !isSuperAdmin()) {
    if (manualNotify) showToast('Chỉ tài khoản Super Admin mới có quyền đẩy toàn bộ dữ liệu.', 'error');
    return false;
  }
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) return false;
  if (isCloudSyncing) return false;

  isCloudSyncing = true;
  hasPendingLocalPush = false;
  dirtyPartitions.clear();
  updateCloudSyncUI('syncing', 'Đồng bộ toàn bộ...');
  try {
    const syncedSettings = { ...appState.settings, driveFolderUrl: getDriveFolderUrl() };
    appState.settings.driveFolderUrl = syncedSettings.driveFolderUrl;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'PUSH_STATE',
        sessionToken: tok.token,
        data: {
          members: appState.members,
          logs: appState.logs,
          attendanceSessions: appState.attendanceSessions,
          settings: syncedSettings
        }
      })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      throw new Error((json && json.error) || 'Lỗi đồng bộ toàn bộ');
    }
    if (json.updatedAt) lastKnownCloudTimestamp = String(json.updatedAt);
    if (json.partVersions) lastKnownPartVersions = json.partVersions;
    refreshBaselinePartHashes();
    saveState(true, false);
    updateCloudSyncUI('ok');
    if (manualNotify) showToast('Đã đồng bộ dữ liệu & sao lưu Drive thành công!', 'success');
    return true;
  } catch (err) {
    console.error('Cloud push error:', err);
    updateCloudSyncUI('error');
    if (manualNotify) showToast(String(err.message || 'Không thể đẩy dữ liệu.'), 'error');
    return false;
  } finally {
    isCloudSyncing = false;
  }
}

async function syncFromCloud(manualNotify = false) {
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) return;
  if (isCloudSyncing) return;

  isCloudSyncing = true;
  updateCloudSyncUI('syncing', 'Đang tải...');
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'FETCH_DELTA',
        sessionToken: tok.token,
        clientPartVersions: manualNotify ? {} : lastKnownPartVersions
      })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      if (json && json.sessionExpired) {
        logoutUser(true);
        return;
      }
      if (json && json.mustChangePassword) {
        openChangePasswordModal(true);
        return;
      }
      throw new Error((json && json.error) || 'Lỗi đọc dữ liệu');
    }

    if (json.expiresAt) {
      saveSessionToken({
        token: tok.token,
        expiresAt: json.expiresAt,
        username: tok.username,
        trustOfficeDevice: Boolean(localStorage.getItem(SESSION_TOKEN_KEY))
      });
    }

    if (json.updatedAt) lastKnownCloudTimestamp = String(json.updatedAt);
    if (json.partVersions) lastKnownPartVersions = json.partVersions;

    const changedParts = Array.isArray(json.changedParts) ? json.changedParts : Object.keys(json.data || {});
    if (changedParts.length > 0 && json.data) {
      const defSet = getDefaultSettings();
      const currentUrl = getCloudApiUrl();
      if (Array.isArray(json.data.members)) appState.members = json.data.members;
      if (Array.isArray(json.data.logs)) appState.logs = json.data.logs;
      if (Array.isArray(json.data.attendanceSessions)) appState.attendanceSessions = json.data.attendanceSessions;
      if (Array.isArray(json.data.fundTransactions)) appState.fundTransactions = json.data.fundTransactions;
      if (Array.isArray(json.data.events)) appState.events = json.data.events;
      if (json.data.fundConfig && typeof json.data.fundConfig === 'object') {
        appState.fundConfig = { ...getDefaultFundConfig(), ...json.data.fundConfig };
      }
      if (Array.isArray(json.data.accounts) && json.data.accounts.length > 0) {
        appState.accounts = syncMemberAccounts(appState.members, json.data.accounts);
      }
      if (json.data.settings && typeof json.data.settings === 'object') {
        const resolvedDriveUrl = (json.data.settings.driveFolderUrl && String(json.data.settings.driveFolderUrl).trim())
          ? String(json.data.settings.driveFolderUrl).trim()
          : getDriveFolderUrl();
        appState.settings = {
          ...defSet,
          ...json.data.settings,
          categories: json.data.settings.categories || defSet.categories,
          rules: Array.isArray(json.data.settings.rules) ? json.data.settings.rules : defSet.rules,
          uiLabels: { ...getDefaultUiLabels(), ...(json.data.settings.uiLabels || {}) },
          cloudApiUrl: currentUrl,
          driveFolderUrl: resolvedDriveUrl
        };
      }
      if (json.memberPrivacy && typeof json.memberPrivacy === 'object') memberPrivacyMap = json.memberPrivacy;
      if (json.personalFundSummary !== undefined) personalFundSummaryState = json.personalFundSummary;
      if (Array.isArray(json.publicFundLogs)) publicFundLogsState = json.publicFundLogs;
      if (json.user) {
        appState.currentUser = {
          ...json.user,
          mustChangePassword: Boolean(json.mustChangePassword)
        };
        const idx = appState.accounts.findIndex(a => a.id === json.user.id);
        if (idx >= 0) appState.accounts[idx] = { ...appState.accounts[idx], ...json.user };
      }
      refreshBaselinePartHashes();
      saveState(true, false);
      const activeEl = document.activeElement;
      const isTypingInForm = Boolean(
        !manualNotify &&
        activeEl &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) &&
        (activeEl.closest('#tab-members') || activeEl.closest('#tab-settings') || activeEl.closest('#tab-scoring') || activeEl.closest('#tab-fund'))
      );
      if (!isTypingInForm) {
        applyThemeAndBranding();
        populateLogMemberFilter();
        renderRanking();
        renderLogs();
        if (activeLogsSubtab === 'fund') renderPublicFundLogs();
        renderRulesTab();
        updateAuthUI();
      } else {
        populateLogMemberFilter();
        renderRanking();
        renderLogs();
        if (activeLogsSubtab === 'fund') renderPublicFundLogs();
        renderRulesTab();
      }
    }

    setStaleState(false);
    if (manualNotify) {
      showToast(changedParts.length > 0 ? 'Đã cập nhật dữ liệu mới nhất từ Google Sheets!' : 'Dữ liệu đã là bản mới nhất.', 'success');
    }
  } catch (err) {
    console.error('Cloud fetch error:', err);
    updateCloudSyncUI('error');
    if (manualNotify) showToast('Không thể tải dữ liệu từ Google Sheets.', 'error');
  } finally {
    isCloudSyncing = false;
  }
}

function updateDriveFolderBadgeUI() {
  const badge = document.getElementById('driveFolderStatusBadge');
  if (!badge) return;
  const folderUrl = getDriveFolderUrl();
  if (folderUrl) {
    badge.className = 'px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800';
    badge.textContent = '✓ Đã gắn thư mục Drive (Tự lưu 7 ngày)';
  } else {
    badge.className = 'px-2 py-0.5 rounded-md text-xs font-bold bg-slate-200/70 text-slate-600';
    badge.textContent = 'Chưa gắn thư mục Drive';
  }
}

function renderSettingsCloudSync() {
  const input = document.getElementById('cloudApiUrlInput');
  const driveInput = document.getElementById('driveFolderUrlInput');
  const alertInput = document.getElementById('alertEmailsInput');
  const codeBlock = document.getElementById('appsScriptCodeBlock');
  if (input) input.value = getCloudApiUrl();
  if (driveInput) driveInput.value = getDriveFolderUrl();
  if (alertInput) alertInput.value = (appState.settings && appState.settings.alertEmails) ? String(appState.settings.alertEmails) : '';
  if (codeBlock) {
    codeBlock.textContent = 'Đang tải mã nguồn từ file Code.gs...';
    loadAppsScriptSource().then(code => { codeBlock.textContent = code; });
  }
  updateDriveFolderBadgeUI();
  updateCloudSyncUI('ok');
}

async function saveAlertEmailsConfig() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền cấu hình email cảnh báo.', 'error'); return; }
  const alertInput = document.getElementById('alertEmailsInput');
  const emailsVal = alertInput ? alertInput.value.trim() : '';
  appState.settings.alertEmails = emailsVal;
  saveState(true, false);
  const res = await applyServerOperation('UPDATE_SETTINGS', { settings: { alertEmails: emailsVal } });
  if (res && res.ok) {
    showToast(emailsVal ? 'Đã lưu danh sách Email BCN nhận cảnh báo!' : 'Đã tắt nhận email cảnh báo.', 'success');
  }
}

async function loadDriveBackupsList() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền xem bản sao lưu Drive.', 'error'); return; }
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) { showToast('Chưa kết nối máy chủ Apps Script.', 'error'); return; }
  const btn = document.getElementById('btnLoadDriveBackups');
  const sel = document.getElementById('driveBackupSelect');
  const hint = document.getElementById('driveBackupStatusHint');
  if (btn) { btn.disabled = true; btn.textContent = 'Đang tải...'; }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'LIST_BACKUPS', sessionToken: tok.token })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      showToast((json && json.error) || 'Không thể tải danh sách bản sao lưu.', 'error');
      return;
    }
    const list = Array.isArray(json.backups) ? json.backups : [];
    if (sel) {
      if (list.length === 0) {
        sel.innerHTML = '<option value="">-- Chưa có file sao lưu .json nào trong thư mục Drive --</option>';
      } else {
        sel.innerHTML = '<option value="">-- Chọn 1 bản sao lưu theo mốc thời gian --</option>' +
          list.map(b => {
            const dt = b.updatedAt ? new Date(b.updatedAt).toLocaleString('vi-VN') : '';
            return `<option value="${escapeAttr(b.id)}">[${escapeHtml(b.folder)}] ${escapeHtml(b.name)} • Lưu lúc ${escapeHtml(dt)}</option>`;
          }).join('');
      }
    }
    if (hint) hint.textContent = `Đã tải ${list.length} bản sao lưu gần nhất từ Google Drive.`;
    showToast(`Đã tải ${list.length} bản sao lưu từ Drive!`, 'success');
  } catch (err) {
    showToast('Lỗi kết nối khi tải danh sách bản sao lưu Drive.', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '↻ Tải danh sách bản sao lưu'; }
  }
}

function restoreSelectedDriveBackup() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền khôi phục dữ liệu.', 'error'); return; }
  const sel = document.getElementById('driveBackupSelect');
  const fileId = sel ? sel.value : '';
  if (!fileId) {
    showToast('Vui lòng tải và chọn 1 bản sao lưu trước khi bấm Khôi phục.', 'error');
    return;
  }
  const label = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : fileId;
  openConfirmModal(
    'Khôi phục toàn bộ dữ liệu từ Google Drive?',
    `Hệ thống sẽ khôi phục toàn bộ thành viên, nhật ký điểm, điểm danh và cài đặt về bản: ${label}. Thao tác này sẽ được ghi vào AUDIT_LOG.`,
    async () => {
      const url = getCloudApiUrl();
      const tok = getSessionTokenData();
      if (!url || !tok) return;
      showToast('Đang khôi phục dữ liệu từ Google Drive...', 'info');
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'RESTORE_BACKUP', sessionToken: tok.token, fileId })
        });
        const json = await res.json();
        if (!json || !json.ok) {
          showToast((json && json.error) || 'Khôi phục thất bại.', 'error');
          return;
        }
        lastKnownPartVersions = {};
        await syncFromCloud(true);
        showToast('Đã khôi phục dữ liệu thành công về mốc đã chọn!', 'success');
      } catch (err) {
        showToast('Lỗi mạng khi khôi phục bản sao lưu Drive.', 'error');
      }
    }
  );
}

async function saveDriveFolderConfig() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền cấu hình thư mục Drive.', 'error'); return; }
  const driveInput = document.getElementById('driveFolderUrlInput');
  const folderVal = driveInput ? driveInput.value.trim() : '';
  appState.settings.driveFolderUrl = folderVal;
  updateDriveFolderBadgeUI();
  saveState(true, false);
  await applyServerOperation('UPDATE_SETTINGS', { settings: { driveFolderUrl: folderVal } });
  showToast(folderVal ? 'Đã lưu link thư mục Drive!' : 'Đã xóa cấu hình thư mục Drive.', 'success');
}

async function saveCloudSyncConfig(e) {
  if (e) e.preventDefault();
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền cấu hình đồng bộ Cloud.', 'error'); return; }
  const input = document.getElementById('cloudApiUrlInput');
  const driveInput = document.getElementById('driveFolderUrlInput');
  const url = input ? input.value.trim() : '';
  if (!url || !url.startsWith('https://script.google.com/')) {
    showToast('Đường dẫn phải bắt đầu bằng https://script.google.com/.../exec', 'error');
    return;
  }
  appState.settings.cloudApiUrl = url;
  if (driveInput) {
    appState.settings.driveFolderUrl = driveInput.value.trim();
    updateDriveFolderBadgeUI();
  }
  saveState(true, false);
  await syncFromCloud(true);
}

function disconnectCloudSync() {
  if (!isSuperAdmin()) { showToast('Chỉ tài khoản Super Admin mới có quyền ngắt kết nối Cloud.', 'error'); return; }
  openConfirmModal(
    'Ngắt kết nối đồng bộ Google Sheets?',
    'Hệ thống sẽ chuyển sang chế độ chỉ xem cục bộ trên trình duyệt.',
    () => {
      appState.settings.cloudApiUrl = '';
      lastKnownCloudTimestamp = '';
      lastKnownPartVersions = {};
      saveState(true, false);
      renderSettingsCloudSync();
      showToast('Đã ngắt kết nối Google Sheets.', 'info');
    }
  );
}

async function copyAppsScriptCode() {
  const code = await loadAppsScriptSource();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code)
      .then(() => showToast('Đã sao chép toàn bộ mã Code.gs vào bộ nhớ tạm!', 'success'))
      .catch(() => fallbackCopyText(code));
  } else {
    fallbackCopyText(code);
  }
}

function fallbackCopyText(text, silent) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  if (!silent) showToast('Đã sao chép mã Apps Script V6!', 'success');
}



// =========================================================================
// 14. MODAL XÁC NHẬN, TOAST (KÈM NÚT HOÀN TÁC) & HÀM TIỆN ÍCH
// =========================================================================
let confirmCallback = null;

function openConfirmModal(title, message, onConfirm) {
  document.getElementById('confirmTitle').textContent = title || 'Xác nhận thao tác';
  document.getElementById('confirmMessage').textContent = message || '';
  confirmCallback = onConfirm;
  const modal = document.getElementById('confirmModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeConfirmModal() {
  const modal = document.getElementById('confirmModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  confirmCallback = null;
}

function showToast(message, type = 'info', opts = {}) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const styles = {
    success: 'bg-emerald-600 text-white border-emerald-700',
    error: 'bg-rose-600 text-white border-rose-700',
    info: 'bg-slate-900 text-white border-slate-800'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto px-4 py-3 rounded-2xl shadow-lg border text-xs sm:text-sm font-semibold animate-fade-in flex items-center justify-between gap-3 ${styles[type] || styles.info}`;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  el.appendChild(textSpan);

  if (opts && opts.showUndo && mySessionOpUndoStack.length > 0) {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.textContent = 'Hoàn tác';
    undoBtn.className = 'px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold shrink-0 cursor-pointer transition';
    undoBtn.onclick = () => {
      el.remove();
      performGlobalUndo();
    };
    el.appendChild(undoBtn);
  }

  // U04: Chỉ hiển thị 1 thông báo tại một thời điểm, không chồng đè lên nội dung
  container.innerHTML = '';
  container.appendChild(el);
  const duration = (opts && opts.showUndo) ? 6000 : 3400;
  setTimeout(() => {
    if (!el.parentElement) return;
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/`/g, '&#96;');
}

function sanitizeSafeUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return '';
}

function sanitizeSafeColor(hex) {
  const s = String(hex || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#0f766e';
}

function getLocalDateString(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getLocalMonthString(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function formatDateVN(dateStr) {
  if (!dateStr) return '—';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatNum(num) {
  const n = Number(num) || 0;
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

// =========================================================================
// 15. KHỞI TẠO ỨNG DỤNG
// =========================================================================

const DARK_MODE_KEY = 'cyd_media_dark_mode_v1';

function applyDarkModeState(isDark) {
  const root = document.documentElement;
  if (isDark) root.classList.add('dark');
  else root.classList.remove('dark');

  const moon = document.getElementById('darkModeMoonIcon');
  const sun = document.getElementById('darkModeSunIcon');
  const lbl = document.getElementById('darkModeStatusLabel');
  if (moon) moon.classList.toggle('hidden', isDark);
  if (sun) sun.classList.toggle('hidden', !isDark);
  if (lbl) lbl.textContent = isDark ? 'Đang bật' : 'Đang tắt';
}

function toggleDarkMode() {
  const next = !document.documentElement.classList.contains('dark');
  try { localStorage.setItem(DARK_MODE_KEY, next ? '1' : '0'); } catch (e) {}
  applyDarkModeState(next);
}

function initDarkMode() {
  let saved = null;
  try { saved = localStorage.getItem(DARK_MODE_KEY); } catch (e) {}
  if (saved !== null) {
    applyDarkModeState(saved === '1');
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    applyDarkModeState(true);
  }
}

// Giữ biểu tượng bật/tắt Noel di chuyển linh động nhưng luôn né vùng thanh công cụ
function protectToolbarsFromNoelBadge() {
  const isNearToolbar = (el) => {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const vw = window.innerWidth || 1200;
    const inTopHeader = r.top < 84;
    const inBottomNav = (vh - r.bottom) < 92;
    const inDesktopSidebar = vw >= 1024 && r.left < 276;
    return inTopHeader || inBottomNav || inDesktopSidebar;
  };

  const adjustBadge = (el) => {
    if (!el || el.id === 'mobileBottomNav' || el.closest('#mobileBottomNav') || el.closest('header') || el.closest('aside')) return;
    // Chỉ xử lý biểu tượng do script ngoài (Noel) chèn vào. Mọi phần tử có id của ứng dụng
    // (modal, ngăn kéo, toast, thanh điều hướng...) tuyệt đối không được dời vị trí.
    if (el.id && !/noel|snow|effect|badge/i.test(el.id)) return;
    if (el.hasAttribute('data-app-layer')) return;
    const cs = window.getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.display === 'none') return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    if (rect.width > 160 || rect.height > 160) return;

    if (isNearToolbar(el)) {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const safeLeft = vw >= 1024 ? 284 : 16;
      const safeBottom = vw >= 1024 ? 24 : 96;
      el.style.top = 'auto';
      el.style.left = safeLeft + 'px';
      el.style.right = 'auto';
      el.style.bottom = safeBottom + 'px';
      el.style.zIndex = '25';
    }
  };

  const scan = () => {
    document.querySelectorAll('body > div, body > button, body > a, body > span').forEach(adjustBadge);
  };

  const observer = new MutationObserver(() => scan());
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  window.addEventListener('resize', scan);
  setInterval(scan, 1200);
}


// =========================================================================
// ĐỢT 2: ĐIỂM CỦA TÔI, TÌM KIẾM NHANH (CTRL+K), AUDIT LOG & CHUYỂN NĂM HỌC
// =========================================================================
function renderMyScoreCard(data) {
  const card = document.getElementById('myScoreCard');
  if (!card) return;
  const u = appState.currentUser;
  const linked = findLinkedMemberForUser(u);
  if (!linked || !data || !Array.isArray(data.ranked)) {
    card.classList.add('hidden');
    card.innerHTML = '';
    return;
  }
  const m = data.ranked.find(x => x.id === linked.id);
  if (!m) {
    card.classList.add('hidden');
    card.innerHTML = '';
    return;
  }
  card.classList.remove('hidden');
  card.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        ${sanitizeSafeUrl(u.avatarUrl)
          ? `<img src="${escapeAttr(sanitizeSafeUrl(u.avatarUrl))}" alt="Avatar" class="w-11 h-11 rounded-full object-cover border-2 border-white shadow-xs shrink-0" />`
          : `<div class="w-11 h-11 rounded-full theme-gradient text-white text-sm font-extrabold flex items-center justify-center shadow-xs shrink-0">${escapeHtml(getInitials(m.name))}</div>`}
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-theme">Điểm của tôi</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${escapeAttr(m.badgeClass)}">${m.rank ? 'Hạng #' + escapeHtml(m.rank) + ' • ' : ''}${escapeHtml(m.statusLabel)}</span>
          </div>
          <div class="text-sm sm:text-base font-extrabold text-slate-900 truncate mt-0.5">${escapeHtml(m.name)} <span class="text-xs font-normal text-slate-500">(${escapeHtml(m.mssv)})</span></div>
        </div>
      </div>

      <div class="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0">
        <div class="flex items-center gap-2.5 text-center">
          <div class="px-2.5 py-1.5 rounded-xl bg-white/90 border border-slate-200/80">
            <div class="text-[10px] text-slate-400">Tổng T</div>
            <div class="text-lg font-extrabold text-theme leading-tight">${escapeHtml(formatNum(m.T))}</div>
          </div>
          <div class="hidden sm:block text-xs text-slate-600 text-left leading-snug">
            <div>P: <strong class="text-emerald-700">+${escapeHtml(formatNum(m.P))}</strong> (×${escapeHtml(m.K.toFixed(2))})</div>
            <div>R: <strong class="text-sky-700">+${escapeHtml(formatNum(m.R))}</strong> • D: <strong class="text-rose-600">−${escapeHtml(formatNum(m.D))}</strong></div>
          </div>
        </div>
        <button type="button" data-act="member-detail" data-id="${escapeAttr(m.id)}" class="px-3.5 py-2 rounded-xl btn-theme text-xs font-bold shadow-xs cursor-pointer shrink-0">
          Chi tiết →
        </button>
      </div>
    </div>
  `;
}

// --- Tìm kiếm nhanh toàn cục (Ctrl+K) ---
function openQuickSearchModal() {
  if (!appState.currentUser) return;
  const modal = document.getElementById('quickSearchModal');
  const inp = document.getElementById('quickSearchInput');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (inp) {
    inp.value = '';
    setTimeout(() => inp.focus(), 40);
  }
  renderQuickSearchResults();
}

function closeQuickSearchModal() {
  const modal = document.getElementById('quickSearchModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function renderQuickSearchResults() {
  const container = document.getElementById('quickSearchResults');
  const inp = document.getElementById('quickSearchInput');
  if (!container) return;
  const q = (inp ? inp.value : '').trim().toLowerCase();

  // 1. Hành động / Điều hướng nhanh
  const navItems = [
    { label: 'Bảng xếp hạng', sub: 'Xem điểm & xếp hạng toàn CLB', icon: '📊', navKey: 'tab:ranking', show: true },
    { label: 'Nhật ký điểm', sub: 'Lịch sử cộng/trừ điểm & điểm danh', icon: '🕒', navKey: 'tab:logs', show: true },
    { label: 'Quy chế CLB', sub: 'Công thức T, hệ số K, bảng điểm P-R-D', icon: '📜', navKey: 'tab:rules', show: true },
    { label: 'Nhập điểm mới', sub: 'Ghi nhận điểm lẻ hoặc hàng loạt', icon: '✏️', navKey: 'tab:scoring', show: canAccessScoring() },
    { label: 'Điểm danh sinh hoạt', sub: 'Điểm danh buổi họp & xem lịch sử', icon: '✅', navKey: 'tab:attendance', show: hasPerm('attendance') },
    { label: 'Quản lý thành viên', sub: 'Thêm, sửa hồ sơ & trạng thái TV', icon: '👥', navKey: 'tab:members', show: hasPerm('manageMembers') },
    { label: 'Quỹ CLB', sub: 'Thu quỹ 20k/tháng ngày 10, sổ Thu–Chi & hóa đơn', icon: '💰', navKey: 'tab:fund', show: canViewFund() },
    { label: 'Sự kiện & Lịch hoạt động', sub: 'Deadline, tự đăng ký & điểm danh sự kiện', icon: '📅', navKey: 'tab:events', show: true },
    { label: 'Cài đặt hệ thống', sub: 'Tài khoản, giao diện, Cloud, năm học', icon: '⚙️', navKey: 'tab:settings', show: canAccessSettings() },
    { label: 'Thông tin tài khoản', sub: 'Đổi ảnh đại diện & xem hồ sơ cá nhân', icon: '👤', navKey: 'profile', show: true },
    { label: 'Bật / tắt Dark Mode', sub: 'Chuyển đổi giao diện sáng / tối', icon: '🌓', navKey: 'darkmode', show: true }
  ].filter(x => x.show && (!q || `${x.label} ${x.sub}`.toLowerCase().includes(q)));

  // 2. Thành viên khớp từ khóa
  const matchedMembers = q
    ? (appState.members || []).filter(m => `${m.name} ${m.mssv} ${m.major} ${m.role} ${getMemberClassLabel(m)}`.toLowerCase().includes(q)).slice(0, 8)
    : [];

  // 3. Nhật ký điểm khớp từ khóa
  const memberMap = Object.fromEntries((appState.members || []).map(m => [m.id, m]));
  const matchedLogs = q
    ? (appState.logs || []).filter(l => {
        const mm = memberMap[l.memberId];
        return `${l.note} ${l.approver} ${mm ? mm.name : ''}`.toLowerCase().includes(q);
      }).slice(0, 6)
    : [];

  let htmlParts = [];

  if (matchedMembers.length > 0) {
    htmlParts.push(`
      <div>
        <div class="px-2 mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Thành viên (${matchedMembers.length})</div>
        <div class="space-y-0.5">
          ${matchedMembers.map(m => `
            <button type="button" data-qs-type="member" data-qs-id="${escapeAttr(m.id)}" class="qs-item">
              <div class="min-w-0">
                <div class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(m.name)}</div>
                <div class="text-[11px] text-slate-500 truncate">${escapeHtml(m.mssv)} • ${escapeHtml(m.major)} N${escapeHtml(m.year)}</div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${MEMBER_TYPE_STYLES[m.memberType] || ''}">${escapeHtml(m.memberType || 'Chính thức')}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `);
  }

  if (matchedLogs.length > 0) {
    htmlParts.push(`
      <div>
        <div class="px-2 mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Nhật ký điểm (${matchedLogs.length})</div>
        <div class="space-y-0.5">
          ${matchedLogs.map(l => {
            const mm = memberMap[l.memberId];
            const isMinus = l.group === 'D';
            return `
              <button type="button" data-qs-type="log" data-qs-note="${escapeAttr(String(l.note || '').slice(0, 24))}" class="qs-item">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-slate-800 truncate">${mm ? escapeHtml(mm.name) : 'N/A'} — ${escapeHtml(l.note)}</div>
                  <div class="text-[11px] text-slate-400">${escapeHtml(formatDateVN(l.date))} • ${escapeHtml(l.approver)}</div>
                </div>
                <span class="text-xs font-extrabold shrink-0 ${isMinus ? 'text-rose-600' : 'text-emerald-600'}">${isMinus ? '−' : '+'}${escapeHtml(formatNum(l.points))}đ</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `);
  }

  if (navItems.length > 0) {
    htmlParts.push(`
      <div>
        <div class="px-2 mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Điều hướng & Tác vụ nhanh</div>
        <div class="space-y-0.5">
          ${navItems.map(item => `
            <button type="button" data-qs-type="nav" data-qs-nav="${escapeAttr(item.navKey)}" class="qs-item">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-base shrink-0">${item.icon}</span>
                <div class="min-w-0">
                  <div class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(item.label)}</div>
                  <div class="text-[11px] text-slate-500 truncate">${escapeHtml(item.sub)}</div>
                </div>
              </div>
              <span class="text-xs text-slate-400 shrink-0">→</span>
            </button>
          `).join('')}
        </div>
      </div>
    `);
  }

  if (htmlParts.length === 0) {
    container.innerHTML = '<div class="py-8 text-center text-xs text-slate-400">Không tìm thấy kết quả nào khớp từ khóa.</div>';
  } else {
    container.innerHTML = htmlParts.join('');
  }
}

// --- Nhật ký thao tác hệ thống (AUDIT_LOG) ---
let cachedAuditLogs = [];

async function loadAuditLogFromCloud() {
  if (!isSuperAdmin()) { showToast('Chỉ Super Admin mới có quyền xem nhật ký hệ thống.', 'error'); return; }
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) { showToast('Chưa kết nối máy chủ Apps Script.', 'error'); return; }
  const btn = document.getElementById('btnLoadAuditLog');
  if (btn) { btn.disabled = true; btn.textContent = 'Đang tải...'; }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'LIST_AUDIT_LOG', sessionToken: tok.token })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      showToast((json && json.error) || 'Không thể tải AUDIT_LOG (hãy đảm bảo đã cập nhật Code.gs mới).', 'error');
      return;
    }
    cachedAuditLogs = Array.isArray(json.logs) ? json.logs : [];
    toggleEl('auditLogToolbar', true);
    renderAuditLogList();
    showToast(`Đã tải ${cachedAuditLogs.length} dòng nhật ký hệ thống!`, 'success');
  } catch (err) {
    showToast('Lỗi kết nối khi tải AUDIT_LOG.', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '↻ Tải nhật ký hệ thống'; }
  }
}

function renderAuditLogList() {
  const box = document.getElementById('auditLogContainer');
  const qEl = document.getElementById('auditLogSearchInput');
  const badge = document.getElementById('auditLogCountBadge');
  if (!box) return;
  const q = (qEl ? qEl.value : '').trim().toLowerCase();
  const filtered = cachedAuditLogs.filter(item => {
    if (!q) return true;
    return `${item.time} ${item.actor} ${item.action} ${item.detail}`.toLowerCase().includes(q);
  });
  if (badge) badge.textContent = `${filtered.length} dòng`;
  if (filtered.length === 0) {
    box.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Không có dòng nhật ký hệ thống nào phù hợp.</p>';
    return;
  }
  box.innerHTML = `<div class="space-y-1.5">${filtered.map(item => `
    <div class="p-2.5 rounded-xl bg-white border border-slate-200/80 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="px-1.5 py-0.5 rounded bg-theme-soft text-theme font-mono text-[10px] font-bold">${escapeHtml(item.action)}</span>
          <span class="font-bold text-slate-800">${escapeHtml(item.actor)}</span>
        </div>
        <div class="text-slate-600 mt-0.5 break-words">${escapeHtml(item.detail)}</div>
      </div>
      <span class="text-[11px] font-mono text-slate-400 shrink-0">${escapeHtml(item.time)}</span>
    </div>
  `).join('')}</div>`;
}

// --- Chốt & Chuyển năm học mới ---
function openNewYearModal() {
  if (!isSuperAdmin()) { showToast('Chỉ Super Admin mới có quyền chuyển năm học mới.', 'error'); return; }
  const nextY = new Date().getFullYear() + 1;
  const labelInp = document.getElementById('nyYearLabel');
  const pwdInp = document.getElementById('nyVerifyPassword');
  if (labelInp && !labelInp.value) labelInp.value = `${nextY} - ${nextY + 1}`;
  if (pwdInp) pwdInp.value = '';
  const modal = document.getElementById('newYearModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeNewYearModal() {
  const modal = document.getElementById('newYearModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function handleNewYearSubmit(e) {
  e.preventDefault();
  if (!isSuperAdmin()) return;
  const url = getCloudApiUrl();
  const tok = getSessionTokenData();
  if (!url || !tok) { showToast('Chưa kết nối máy chủ Apps Script.', 'error'); return; }

  const newYearLabel = document.getElementById('nyYearLabel').value.trim();
  const incrementMemberYear = Boolean(document.getElementById('nyIncrementYear').checked);
  const password = document.getElementById('nyVerifyPassword').value.trim();
  if (!newYearLabel || !password) return;

  const btn = document.getElementById('btnSubmitNewYear');
  if (btn) { btn.disabled = true; btn.textContent = 'Đang sao lưu & chuyển năm...'; }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'ARCHIVE_AND_NEW_YEAR',
        sessionToken: tok.token,
        newYearLabel,
        incrementMemberYear,
        password
      })
    });
    const json = await res.json();
    if (!json || !json.ok) {
      showToast((json && json.error) || 'Không thể chuyển năm học mới.', 'error');
      if (json && json.sessionExpired) {
        closeNewYearModal();
        logoutUser(true);
      }
      return;
    }
    closeNewYearModal();
    lastKnownPartVersions = {};
    await syncFromCloud(true);
    showToast(`Đã chốt năm cũ & chuyển sang Năm học ${newYearLabel} thành công!`, 'success');
  } catch (err) {
    showToast('Lỗi kết nối khi chuyển năm học mới.', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Xác nhận chuyển năm'; }
  }
}



// =========================================================================
// TAB 8: QUỸ CLB (THỦ QUỸ / ADMIN / CTV BCN)
// Thu cố định 20k/tháng ngày 10, STK cố định, Sổ Thu–Chi & Hóa đơn Drive
// =========================================================================
let activeFundSubtab = 'dues';
let activeFundDuesFilter = 'ALL';
let selectedFundBatchMemberIds = new Set();
let fundLedgerPageSize = 50;
let fundLedgerCurrentPage = 1;
let fundReceiptDraft = null; // { name, mimeType, base64, previewUrl }
let fundReceiptRemoveFlag = false;

function formatVND(amount) {
  const n = Math.round(Number(amount) || 0);
  const absStr = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '−' : '') + absStr + 'đ';
}

function formatMonthVN(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '—';
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
}

function enumerateMonths(startYm, endYm) {
  if (!/^\d{4}-\d{2}$/.test(startYm) || !/^\d{4}-\d{2}$/.test(endYm)) return endYm ? [endYm] : [];
  if (startYm > endYm) return [endYm];
  const out = [];
  let [y, m] = startYm.split('-').map(Number);
  const [ey, em] = endYm.split('-').map(Number);
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 36) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    guard += 1;
  }
  return out;
}

function copyTextToClipboard(text, successMsg) {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(successMsg || 'Đã sao chép!', 'success'))
      .catch(() => {
        fallbackCopyText(text, true);
        showToast(successMsg || 'Đã sao chép!', 'success');
      });
  } else {
    fallbackCopyText(text, true);
    showToast(successMsg || 'Đã sao chép!', 'success');
  }
}

function getFundConfigSafe() {
  return { ...getDefaultFundConfig(), ...(appState.fundConfig || {}) };
}

function getActiveFundTxs() {
  return (appState.fundTransactions || []).filter(t => t && !t.deletedAt);
}

function getFundStats() {
  const active = getActiveFundTxs();
  let totalIn = 0, totalOut = 0, inCount = 0, outCount = 0;
  active.forEach(t => {
    const amt = Math.round(Number(t.amount) || 0);
    if (t.type === 'in') { totalIn += amt; inCount += 1; }
    else if (t.type === 'out') { totalOut += amt; outCount += 1; }
  });
  return { totalIn, totalOut, balance: totalIn - totalOut, inCount, outCount, totalCount: active.length };
}

function getDueMembersForFund() {
  return (appState.members || []).filter(m => !isMemberLockedStatus(m.memberType));
}

function isMemberExemptForMonth(member, monthStr, cfg) {
  const exMap = (cfg && cfg.exemptByMonth) || {};
  const list = Array.isArray(exMap[monthStr]) ? exMap[monthStr] : [];
  if (list.includes(member.id)) return true;
  return false;
}

function getMemberPaidTxForMonth(memberId, monthStr) {
  return getActiveFundTxs().find(t =>
    t.type === 'in' && t.category === 'Quỹ tháng' && t.memberId === memberId && t.month === monthStr
  ) || null;
}

function renderFundTab() {
  if (!canViewFund()) return;
  const canManage = canManageFund();
  toggleEl('fundQuickActions', canManage);
  toggleEl('fundReadonlyNotice', !canManage);
  toggleEl('fundActionColHeader', canManage);

  const monthInp = document.getElementById('fundDuesMonth');
  if (monthInp && !monthInp.value) monthInp.value = getLocalMonthString();

  populateFundLedgerCategoryFilter();
  renderFundKpis();
  switchFundSubtab(activeFundSubtab);
}

function renderFundKpis() {
  const stats = getFundStats();
  const cfg = getFundConfigSafe();
  const monthStr = (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || getLocalMonthString();
  const members = getDueMembersForFund();

  let paidCount = 0;
  let dueCount = 0;
  members.forEach(m => {
    const paidTx = getMemberPaidTxForMonth(m.id, monthStr);
    const exempt = isMemberExemptForMonth(m, monthStr, cfg);
    if (paidTx) { paidCount += 1; dueCount += 1; }
    else if (!exempt && m.memberType !== 'Tạm dừng') { dueCount += 1; }
  });
  const remainCount = Math.max(0, dueCount - paidCount);
  const remainAmt = remainCount * (Number(cfg.monthlyAmount) || 20000);

  const balEl = document.getElementById('fundKpiBalance');
  if (balEl) {
    balEl.textContent = formatVND(stats.balance);
    balEl.className = `mt-2 text-xl sm:text-2xl font-extrabold leading-tight ${stats.balance < 0 ? 'text-rose-600' : 'text-theme'}`;
  }
  const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  setTxt('fundKpiTxCount', `${stats.totalCount} giao dịch`);
  setTxt('fundKpiTotalIn', `+${formatVND(stats.totalIn)}`);
  setTxt('fundKpiInCount', `${stats.inCount} khoản thu`);
  setTxt('fundKpiTotalOut', `−${formatVND(stats.totalOut)}`);
  setTxt('fundKpiOutCount', `${stats.outCount} khoản chi`);
  setTxt('fundKpiDuesLabel', `Quỹ T${formatMonthVN(monthStr)}`);
  setTxt('fundKpiDuesRatio', `${paidCount} / ${dueCount} TV`);
  setTxt('fundKpiDuesRemain', remainCount === 0 && dueCount > 0 ? 'Đã thu đủ ✓' : `Còn thiếu ${formatVND(remainAmt)}`);
}

function switchFundSubtab(subId) {
  activeFundSubtab = subId;
  toggleEl('fund-panel-dues', subId === 'dues');
  toggleEl('fund-panel-ledger', subId === 'ledger');
  toggleEl('fund-panel-config', subId === 'config');
  document.querySelectorAll('.fund-subtab-btn').forEach(b => b.classList.remove('subtab-active-theme'));
  const btn = document.getElementById(`fund-subbtn-${subId}`);
  if (btn) btn.classList.add('subtab-active-theme');

  if (subId === 'dues') renderFundDues();
  if (subId === 'ledger') renderFundLedger();
  if (subId === 'config') renderFundConfigForm();
}

function setFundDuesFilter(f) {
  activeFundDuesFilter = f;
  document.querySelectorAll('.fund-dues-pill').forEach(b => b.classList.remove('pill-active-theme'));
  const p = document.getElementById(`fund-dfill-${f}`);
  if (p) p.classList.add('pill-active-theme');
  renderFundDues();
}

function buildDueStatusBadge(monthStr, dueDay, unpaidCount) {
  const [y, m] = monthStr.split('-').map(Number);
  const dueDate = new Date(y, m - 1, Math.min(28, Math.max(1, Number(dueDay) || 10)));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((dueDate - today) / 86400000);
  const dateLabel = `${String(dueDate.getDate()).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  if (unpaidCount === 0) {
    return `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã thu đủ (hạn ${escapeHtml(dateLabel)})</span>`;
  }
  if (diffDays > 0) {
    return `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">Còn ${diffDays} ngày đến hạn ${escapeHtml(dateLabel)}</span>`;
  }
  if (diffDays === 0) {
    return `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">Hôm nay là hạn đóng (${escapeHtml(dateLabel)})</span>`;
  }
  return `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Quá hạn ${Math.abs(diffDays)} ngày (hạn ${escapeHtml(dateLabel)})</span>`;
}


const VIETQR_BANK_DIRECTORY = [
  { bin: '970436', code: 'vcb',  name: 'Vietcombank', aliases: ['vietcombank', 'vcb', 'ngoai thuong'] },
  { bin: '970422', code: 'mb',   name: 'MB Bank',     aliases: ['mb', 'mbbank', 'mb bank', 'quan doi'] },
  { bin: '970407', code: 'tcb',  name: 'Techcombank', aliases: ['techcombank', 'tcb', 'ky thuong'] },
  { bin: '970418', code: 'bidv', name: 'BIDV',        aliases: ['bidv', 'dau tu'] },
  { bin: '970415', code: 'icb',  name: 'VietinBank',  aliases: ['vietinbank', 'vietin', 'icb', 'cong thuong'] },
  { bin: '970405', code: 'vba',  name: 'Agribank',    aliases: ['agribank', 'vba', 'nong nghiep'] },
  { bin: '970416', code: 'acb',  name: 'ACB',         aliases: ['acb', 'a chau'] },
  { bin: '970432', code: 'vpb',  name: 'VPBank',      aliases: ['vpbank', 'vpb', 'viet nam thinh vuong'] },
  { bin: '970423', code: 'tpb',  name: 'TPBank',      aliases: ['tpbank', 'tpb', 'tien phong'] },
  { bin: '970403', code: 'stb',  name: 'Sacombank',   aliases: ['sacombank', 'stb', 'sai gon thuong tin'] },
  { bin: '970441', code: 'vib',  name: 'VIB',         aliases: ['vib', 'quoc te'] },
  { bin: '970437', code: 'hdb',  name: 'HDBank',      aliases: ['hdbank', 'hdb'] },
  { bin: '970448', code: 'ocb',  name: 'OCB',         aliases: ['ocb', 'phuong dong'] },
  { bin: '970443', code: 'shb',  name: 'SHB',         aliases: ['shb', 'sai gon ha noi'] },
  { bin: '970426', code: 'msb',  name: 'MSB',         aliases: ['msb', 'hang hai'] },
  { bin: '970431', code: 'eib',  name: 'Eximbank',    aliases: ['eximbank', 'eib'] },
  { bin: '970440', code: 'seab', name: 'SeABank',     aliases: ['seabank', 'seab'] },
  { bin: '970449', code: 'lpb',  name: 'LPBank',      aliases: ['lpbank', 'lpb', 'lien viet'] },
  { bin: '963388', code: 'timo', name: 'Timo',        aliases: ['timo'] },
  { bin: '546034', code: 'cake', name: 'Cake',        aliases: ['cake'] }
];

let fundBankPayState = null;

function resolveVietQrBank(bankName) {
  const raw = String(bankName || '').trim().toLowerCase();
  if (!raw) return null;
  const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  return VIETQR_BANK_DIRECTORY.find(b =>
    b.bin === raw || b.code === clean || b.aliases.some(al => clean.includes(al))
  ) || null;
}

function buildVietQrImageUrl(info) {
  const bank = resolveVietQrBank(info.bankName);
  const stk = String(info.accountNumber || '').replace(/\s+/g, '');
  if (!bank || !stk) return '';
  const params = new URLSearchParams();
  if (Number(info.amount) > 0) params.set('amount', String(Math.round(Number(info.amount))));
  if (info.addInfo) params.set('addInfo', String(info.addInfo).trim());
  if (info.accountHolder) params.set('accountName', String(info.accountHolder).trim());
  return `https://img.vietqr.io/image/${bank.bin}-${encodeURIComponent(stk)}-compact2.png?${params.toString()}`;
}

// Bỏ dấu tiếng Việt; KHÔNG cắt chuỗi để không mất MSSV
function buildFundTransferNote(template, monthToken, mssv) {
  return String(template || 'CYD QUY T{THANG} {MSSV}')
    .replace(/\{THANG\}/gi, monthToken)
    .replace(/\{MSSV\}/gi, mssv)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ').trim();
}

function isIosDevice() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

// Tạo sẵn file PNG để nút lưu/chia sẻ chạy ngay trong thao tác chạm (yêu cầu của iOS)
let fundQrFile = null;
let fundQrFileUrl = '';

async function prepareFundQrFile(qrUrl) {
  if (qrUrl === fundQrFileUrl) return;
  fundQrFileUrl = qrUrl;
  fundQrFile = null;
  if (!qrUrl) return;
  let objUrl = '';
  try {
    const res = await fetch(qrUrl);
    if (!res.ok) throw new Error('QR ' + res.status);
    objUrl = URL.createObjectURL(await res.blob());
    const img = new Image();
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = objUrl; });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(img.naturalWidth || 0, 540);
    canvas.height = Math.round(canvas.width * ((img.naturalHeight || 640) / (img.naturalWidth || 540)));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
    if (png && fundQrFileUrl === qrUrl) fundQrFile = new File([png], 'VietQR_CYD_Media.png', { type: 'image/png' });
  } catch (e) {
    if (fundQrFileUrl === qrUrl) fundQrFileUrl = '';
  } finally {
    if (objUrl) URL.revokeObjectURL(objUrl);
  }
}

function saveFundQrImage(qrUrl) {
  if (!fundQrFile || fundQrFileUrl !== qrUrl) {
    window.open(qrUrl, '_blank', 'noopener');
    showToast('Nhấn giữ ảnh QR để lưu, hoặc chụp màn hình.', 'info');
    return;
  }
  if (isIosDevice() && navigator.canShare && navigator.canShare({ files: [fundQrFile] })) {
    navigator.share({ files: [fundQrFile] }).catch(() => {});
    return;
  }
  const href = URL.createObjectURL(fundQrFile);
  const a = document.createElement('a');
  a.href = href;
  a.download = fundQrFile.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
  showToast('Đã tải ảnh QR. Mở app ngân hàng → Quét QR → chọn ảnh.', 'success');
}

function openFundBankPayModal(opts = {}) {
  const cfg = getFundConfigSafe();
  const s = personalFundSummaryState;
  const linked = findLinkedMemberForUser(appState.currentUser);
  const monthStr = opts.month || (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || (s && s.currentMonth) || getLocalMonthString();
  const bankName = opts.bankName || (s && s.bankName) || cfg.bankName || '';
  const accountNumber = opts.accountNumber || (s && s.accountNumber) || cfg.accountNumber || '';
  const accountHolder = opts.accountHolder || (s && s.accountHolder) || cfg.accountHolder || '';
  const monthlyAmount = Math.round(Number(opts.monthlyAmount || (s && s.monthlyAmount) || cfg.monthlyAmount || 20000));
  const unpaidCount = Number(opts.unpaidCount !== undefined ? opts.unpaidCount : ((s && s.unpaidCount) || 1));
  const unpaidTotal = Math.round(Number(opts.unpaidTotal !== undefined ? opts.unpaidTotal : ((s && s.unpaidTotal) || monthlyAmount)));
  const template = opts.transferTemplate || (s && s.transferTemplate) || cfg.transferTemplate || 'CYD QUY T{THANG} {MSSV}';
  const mssv = (linked && linked.mssv) || (appState.currentUser && !appState.currentUser.isSuperAdmin ? appState.currentUser.username : 'MSSV');

  if (!accountNumber) {
    showToast('Chưa cài đặt số tài khoản nhận quỹ CLB.', 'error');
    return;
  }

  fundBankPayState = {
    bankName,
    accountNumber,
    accountHolder,
    monthStr,
    monthlyAmount,
    unpaidCount: Math.max(1, unpaidCount),
    unpaidTotal: Math.max(monthlyAmount, unpaidTotal),
    template,
    mssv,
    payMode: (opts.defaultAll && unpaidCount > 1) ? 'all' : 'single'
  };

  renderFundBankPayModalBody();
  const modal = document.getElementById('fundBankPayModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeFundBankPayModal() {
  const modal = document.getElementById('fundBankPayModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function setFundBankPayMode(mode) {
  if (!fundBankPayState) return;
  fundBankPayState.payMode = mode === 'all' ? 'all' : 'single';
  renderFundBankPayModalBody();
}

function renderFundBankPayModalBody() {
  const body = document.getElementById('fundBankPayBody');
  const sub = document.getElementById('fundBankPaySubtitle');
  if (!body || !fundBankPayState) return;

  const st = fundBankPayState;
  const isAll = st.payMode === 'all' && st.unpaidCount > 1;
  const amount = isAll ? st.unpaidTotal : st.monthlyAmount;
  const monthToken = isAll ? `${st.unpaidCount} KY` : formatMonthVN(st.monthStr);
  const addInfo = buildFundTransferNote(st.template, monthToken, st.mssv);
  if (sub) {
    sub.textContent = `${st.bankName || 'Ngân hàng'} • ${st.accountNumber} • ${formatVND(amount)}`;
  }

  const qrUrl = buildVietQrImageUrl({
    bankName: st.bankName,
    accountNumber: st.accountNumber,
    accountHolder: st.accountHolder,
    amount,
    addInfo
  });

  const modeSwitchHtml = st.unpaidCount > 1 ? `
    <div class="grid grid-cols-2 gap-2">
      <button type="button" data-act="fund-pay-mode" data-val="single" class="py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${!isAll ? 'pill-active-theme' : 'bg-white text-slate-700 border-slate-200'}">1 tháng (${formatVND(st.monthlyAmount)})</button>
      <button type="button" data-act="fund-pay-mode" data-val="all" class="py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${isAll ? 'pill-active-theme' : 'bg-white text-slate-700 border-slate-200'}">Cả ${st.unpaidCount} kỳ (${formatVND(st.unpaidTotal)})</button>
    </div>
  ` : '';

  const qrBlockHtml = qrUrl ? `
    <div class="space-y-2 text-center">
      <div class="vietqr-img-box shadow-sm">
        <img src="${escapeAttr(qrUrl)}" alt="Mã VietQR đóng quỹ" />
      </div>
      <button type="button" data-act="fund-save-qr" data-val="${escapeAttr(qrUrl)}" class="bank-qr-save">⬇ Lưu ảnh QR</button>
      <p class="bank-pay-hint">Lưu ảnh → mở app ngân hàng → Quét QR → chọn ảnh từ thư viện.</p>
    </div>
  ` : `
    <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
      Ngân hàng/ví <strong>${escapeHtml(st.bankName || 'chưa rõ')}</strong> chưa hỗ trợ VietQR tự động. Vui lòng dùng nút Copy STK và Nội dung bên dưới.
    </div>
  `;

  body.innerHTML = `
    ${modeSwitchHtml}
    ${qrBlockHtml}
    <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">Ngân hàng</span>
        <strong class="text-slate-900">${escapeHtml(st.bankName || '—')}</strong>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">Số tài khoản</span>
        <strong class="font-mono text-slate-900">${escapeHtml(st.accountNumber)}</strong>
      </div>
      ${st.accountHolder ? `
        <div class="flex items-center justify-between gap-2">
          <span class="text-slate-500">Chủ tài khoản</span>
          <strong class="text-slate-900">${escapeHtml(st.accountHolder)}</strong>
        </div>
      ` : ''}
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500">Số tiền</span>
        <strong class="text-emerald-700">${formatVND(amount)}</strong>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500 shrink-0">Nội dung CK</span>
        <strong class="font-mono text-slate-900 text-right truncate">${escapeHtml(addInfo)}</strong>
      </div>
      ${addInfo.length > 25 ? `<p class="bank-pay-hint">Nội dung dài hơn 25 ký tự, một số app có thể cắt bớt. Kiểm tra còn đủ MSSV trước khi xác nhận.</p>` : ''}
      <div class="flex items-center gap-2 pt-2">
        <button type="button" data-act="fund-copy-stk" data-val="${escapeAttr(st.accountNumber)}" class="flex-1 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer">📋 Copy STK</button>
        <button type="button" data-act="fund-copy-note" data-val="${escapeAttr(addInfo)}" class="flex-1 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer">Copy nội dung</button>
      </div>
    </div>
  `;
  prepareFundQrFile(qrUrl);
}

function renderFundBankCard(monthStr, unpaidCount) {
  const card = document.getElementById('fundBankInfoCard');
  if (!card) return;
  const cfg = getFundConfigSafe();
  const canManage = canManageFund();
  const linked = findLinkedMemberForUser(appState.currentUser);
  const sampleMssv = linked ? linked.mssv : 'MSSV';
  const transferNote = buildFundTransferNote(cfg.transferTemplate, formatMonthVN(monthStr), sampleMssv);
  const statusBadge = buildDueStatusBadge(monthStr, cfg.dueDay, unpaidCount);

  if (!cfg.accountNumber) {
    card.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-extrabold uppercase tracking-wider text-theme">Quỹ chung CLB</span>
            ${statusBadge}
          </div>
          <div class="text-sm sm:text-base font-extrabold text-slate-900 mt-1">Thu cố định ${formatVND(cfg.monthlyAmount)} / tháng • Ngày ${escapeHtml(cfg.dueDay)} hàng tháng</div>
          <p class="text-xs text-slate-500 mt-0.5">Chưa cài đặt số tài khoản nhận quỹ cố định.</p>
        </div>
        ${canManage ? `<button type="button" data-act="fund-goto-config" class="px-4 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer shrink-0">Cài đặt STK →</button>` : ''}
      </div>
    `;
    return;
  }

  card.innerHTML = `
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="space-y-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs font-extrabold uppercase tracking-wider text-theme">Thông tin đóng quỹ cố định</span>
          ${statusBadge}
        </div>
        <div class="text-sm sm:text-base font-extrabold text-slate-900">
          ${formatVND(cfg.monthlyAmount)} / tháng <span class="text-xs font-semibold text-slate-500">• Ngày ${escapeHtml(cfg.dueDay)} hàng tháng</span>
        </div>
        <div class="text-xs text-slate-700 flex items-center gap-2 flex-wrap">
          <span class="font-bold">${escapeHtml(cfg.bankName || 'Ngân hàng')}</span>
          <span>•</span>
          <span class="font-mono font-extrabold text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">${escapeHtml(cfg.accountNumber)}</span>
          ${cfg.accountHolder ? `<span>• <strong>${escapeHtml(cfg.accountHolder)}</strong></span>` : ''}
        </div>
        <div class="text-xs text-slate-500">Nội dung CK gợi ý: <span class="font-mono font-semibold text-slate-700">${escapeHtml(transferNote)}</span></div>
      </div>
      <div class="flex items-center gap-2 flex-wrap shrink-0">
        <button type="button" data-act="fund-open-pay-modal" class="px-3.5 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer whitespace-nowrap">📱 Mã QR chuyển khoản</button>
        <button type="button" data-act="fund-copy-stk" data-val="${escapeAttr(cfg.accountNumber)}" class="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap">📋 Copy STK</button>
        <button type="button" data-act="fund-copy-note" data-val="${escapeAttr(transferNote)}" class="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap">Copy nội dung</button>
        ${canManage ? `<button type="button" data-act="fund-goto-config" class="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold cursor-pointer">Sửa</button>` : ''}
      </div>
    </div>
  `;
}

function renderFundDues() {
  const monthInp = document.getElementById('fundDuesMonth');
  const monthStr = (monthInp && monthInp.value) ? monthInp.value : getLocalMonthString();
  const q = (document.getElementById('fundDuesSearch') ? document.getElementById('fundDuesSearch').value : '').trim().toLowerCase();
  const cfg = getFundConfigSafe();
  const canManage = canManageFund();

  document.querySelectorAll('.fund-dues-pill').forEach(b => b.classList.remove('pill-active-theme'));
  const activeP = document.getElementById(`fund-dfill-${activeFundDuesFilter}`);
  if (activeP) activeP.classList.add('pill-active-theme');

  const members = getDueMembersForFund();
  const rowsData = members.map(m => {
    const paidTx = getMemberPaidTxForMonth(m.id, monthStr);
    const exempt = !paidTx && (isMemberExemptForMonth(m, monthStr, cfg) || m.memberType === 'Tạm dừng');
    const status = paidTx ? 'PAID' : (exempt ? 'EXEMPT' : 'UNPAID');
    return { member: m, paidTx, exempt, status };
  });

  selectedFundBatchMemberIds.forEach(id => {
    const row = rowsData.find(r => r.member.id === id);
    if (!row || row.status !== 'UNPAID') selectedFundBatchMemberIds.delete(id);
  });

  const unpaidTotal = rowsData.filter(r => r.status === 'UNPAID').length;
  renderFundKpis();
  renderFundBankCard(monthStr, unpaidTotal);

  const titleEl = document.getElementById('fundDuesTitle');
  const subEl = document.getElementById('fundDuesSubtitle');
  if (titleEl) titleEl.textContent = `Danh sách đóng quỹ tháng ${formatMonthVN(monthStr)}`;
  if (subEl) subEl.textContent = `Mức đóng cố định ${formatVND(cfg.monthlyAmount)}/tháng • Hạn đóng ngày ${cfg.dueDay} hàng tháng.`;

  toggleEl('fundDuesBatchBar', canManage);
  updateFundBatchUI();

  const filtered = rowsData.filter(r => {
    if (activeFundDuesFilter !== 'ALL' && r.status !== activeFundDuesFilter) return false;
    if (q && !`${r.member.name} ${r.member.mssv} ${r.member.role} ${getMemberClassLabel(r.member)}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const countEl = document.getElementById('fundDuesCountInfo');
  if (countEl) countEl.textContent = `${filtered.length} / ${rowsData.length} TV`;

  const listEl = document.getElementById('fundDuesList');
  if (listEl) {
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="py-10 text-center text-sm text-slate-400">Không có thành viên nào phù hợp bộ lọc.</div>';
    } else {
      listEl.innerHTML = filtered.map(r => {
        const m = r.member;
        const checked = selectedFundBatchMemberIds.has(m.id);
        let stBadge = '';
        if (r.status === 'PAID') {
          stBadge = `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đóng (${escapeHtml(formatDateVN(r.paidTx.date))})</span>`;
        } else if (r.status === 'EXEMPT') {
          stBadge = `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-300">Miễn đóng${m.memberType === 'Tạm dừng' ? ' (Tạm dừng)' : ''}</span>`;
        } else {
          stBadge = `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Chưa đóng</span>`;
        }
        const hasReceipt = r.paidTx && (r.paidTx.receiptFileId || r.paidTx.receiptUrl);
        return `
          <div class="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 transition ${checked ? 'bg-theme-soft' : ''}">
            <div class="flex items-start sm:items-center gap-2.5 min-w-0">
              ${canManage && r.status === 'UNPAID' ? `<input type="checkbox" ${checked ? 'checked' : ''} data-change-act="toggle-fund-batch-member" data-id="${escapeAttr(m.id)}" aria-label="Chọn ${escapeAttr(m.name)}" class="mt-0.5 sm:mt-0 w-4 h-4 rounded border-slate-300 shrink-0" />` : ''}
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-sm text-slate-900 truncate">${escapeHtml(m.name)}</span>
                  <span class="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">${escapeHtml(m.mssv)}</span>
                  ${stBadge}
                </div>
                <div class="text-xs text-slate-500 mt-0.5 truncate">${escapeHtml(m.major)} N${escapeHtml(m.year)} • ${escapeHtml(m.role)}${r.paidTx ? ` • <strong class="text-emerald-700">+${formatVND(r.paidTx.amount)}</strong>` : ''}</div>
              </div>
            </div>
            <div class="fund-dues-row-actions flex items-center gap-1.5 flex-wrap shrink-0">
              ${hasReceipt ? `<button type="button" data-act="fund-view-receipt" data-id="${escapeAttr(r.paidTx.id)}" class="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold cursor-pointer">🧾 Bill</button>` : ''}
              ${canManage ? (
                r.status === 'PAID'
                  ? `<button type="button" data-act="fund-edit-tx" data-id="${escapeAttr(r.paidTx.id)}" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">Sửa</button>
                     <button type="button" data-act="fund-unmark-paid" data-id="${escapeAttr(r.paidTx.id)}" class="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer">Hoàn tác</button>`
                  : r.status === 'EXEMPT'
                    ? (m.memberType !== 'Tạm dừng' ? `<button type="button" data-act="fund-toggle-exempt" data-id="${escapeAttr(m.id)}" data-val="false" class="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer">Bỏ miễn</button>` : '') +
                      `<button type="button" data-act="fund-mark-paid" data-id="${escapeAttr(m.id)}" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">✓ Đã đóng</button>`
                    : `<button type="button" data-act="fund-toggle-exempt" data-id="${escapeAttr(m.id)}" data-val="true" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer">Miễn</button>
                       <button type="button" data-act="fund-mark-paid" data-id="${escapeAttr(m.id)}" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">✓ Đã đóng</button>`
              ) : ''}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  renderFundDebtSummary(monthStr, members, cfg);
}

function renderFundDebtSummary(targetMonthStr, members, cfg) {
  const startMonth = cfg.startMonth || targetMonthStr;
  const months = enumerateMonths(startMonth, targetMonthStr);
  const rangeEl = document.getElementById('fundDebtRangeLabel');
  const badgeEl = document.getElementById('fundDebtCountBadge');
  const listEl = document.getElementById('fundDebtList');
  if (!listEl) return;
  if (rangeEl) rangeEl.textContent = `Từ tháng ${formatMonthVN(startMonth)} đến tháng ${formatMonthVN(targetMonthStr)} (${months.length} kỳ • ${formatVND(cfg.monthlyAmount)}/tháng).`;

  const debtors = [];
  members.forEach(m => {
    if (m.memberType === 'Tạm dừng') return;
    const unpaidMonths = months.filter(ym => !getMemberPaidTxForMonth(m.id, ym) && !isMemberExemptForMonth(m, ym, cfg));
    if (unpaidMonths.length > 0) {
      debtors.push({ member: m, unpaidMonths, oweAmt: unpaidMonths.length * (Number(cfg.monthlyAmount) || 20000) });
    }
  });
  debtors.sort((a, b) => b.unpaidMonths.length - a.unpaidMonths.length || a.member.name.localeCompare(b.member.name, 'vi'));

  if (badgeEl) {
    badgeEl.textContent = debtors.length === 0 ? 'Không có nợ ✓' : `${debtors.length} TV nợ`;
    badgeEl.className = debtors.length === 0
      ? 'px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold shrink-0'
      : 'px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold shrink-0';
  }
  if (debtors.length === 0) {
    listEl.innerHTML = '<div class="py-3 text-center text-xs text-emerald-700 font-semibold">Tất cả thành viên đang hoạt động đều đã đóng đủ quỹ!</div>';
    return;
  }
  listEl.innerHTML = debtors.map(d => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
      <div class="min-w-0">
        <span class="font-bold text-slate-900">${escapeHtml(d.member.name)}</span>
        <span class="font-mono text-slate-500 ml-1">(${escapeHtml(d.member.mssv)})</span>
        <div class="text-slate-500 mt-0.5">Thiếu: ${d.unpaidMonths.map(formatMonthVN).join(', ')}</div>
      </div>
      <span class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-extrabold shrink-0">${d.unpaidMonths.length} tháng • ${formatVND(d.oweAmt)}</span>
    </div>
  `).join('');
}

function toggleFundBatchMember(memberId) {
  if (selectedFundBatchMemberIds.has(memberId)) selectedFundBatchMemberIds.delete(memberId);
  else selectedFundBatchMemberIds.add(memberId);
  renderFundDues();
}

function selectAllUnpaidFundMembers() {
  const monthStr = (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || getLocalMonthString();
  const cfg = getFundConfigSafe();
  getDueMembersForFund().forEach(m => {
    const paid = getMemberPaidTxForMonth(m.id, monthStr);
    const exempt = isMemberExemptForMonth(m, monthStr, cfg) || m.memberType === 'Tạm dừng';
    if (!paid && !exempt) selectedFundBatchMemberIds.add(m.id);
  });
  renderFundDues();
}

function clearFundBatchSelection() {
  selectedFundBatchMemberIds.clear();
  renderFundDues();
}

function updateFundBatchUI() {
  const cnt = selectedFundBatchMemberIds.size;
  const cfg = getFundConfigSafe();
  const badge = document.getElementById('fundBatchSelectedBadge');
  const btn = document.getElementById('btnFundMarkBatchPaid');
  if (badge) badge.textContent = `Đã chọn: ${cnt} TV`;
  if (btn) {
    btn.disabled = cnt === 0;
    btn.textContent = cnt > 0
      ? `✓ Đánh dấu đã đóng ${cnt} TV (+${formatVND(cnt * (Number(cfg.monthlyAmount) || 20000))})`
      : '✓ Đánh dấu đã đóng hàng loạt';
  }
}

async function markSingleFundMemberPaid(memberId) {
  if (!canManageFund()) return;
  const monthStr = (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || getLocalMonthString();
  const cfg = getFundConfigSafe();
  const m = appState.members.find(x => x.id === memberId);
  if (!m) return;
  const txObj = {
    id: 'ftx_dues_' + Date.now(),
    type: 'in',
    category: 'Quỹ tháng',
    amount: Math.round(Number(cfg.monthlyAmount) || 20000),
    date: getLocalDateString(),
    month: monthStr,
    memberId: m.id,
    note: `Đóng quỹ tháng ${formatMonthVN(monthStr)} - ${m.name} (${m.mssv})`,
    receiptUrl: '',
    fromDues: true
  };
  const res = await applyServerOperation('ADD_FUND_TX', { tx: txObj });
  if (!res || !res.ok) return;
  if (res.json && res.json.addedTxId) {
    pushUndoOp({ type: 'ADD_FUND_TX', txId: res.json.addedTxId });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
  }
  renderFundDues();
  renderFundLedger();
  showToast(`Đã ghi nhận ${m.name} đóng quỹ T${formatMonthVN(monthStr)} (+${formatVND(txObj.amount)})!`, 'success', { showUndo: true });
}

async function markSelectedFundMembersPaid() {
  if (!canManageFund() || selectedFundBatchMemberIds.size === 0) return;
  const monthStr = (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || getLocalMonthString();
  const cfg = getFundConfigSafe();
  const ids = Array.from(selectedFundBatchMemberIds);
  const res = await applyServerOperation('MARK_FUND_PAID_BATCH', {
    memberIds: ids,
    month: monthStr,
    date: getLocalDateString(),
    amount: Math.round(Number(cfg.monthlyAmount) || 20000)
  });
  if (!res || !res.ok) return;
  selectedFundBatchMemberIds.clear();
  if (res.json && Array.isArray(res.json.createdIds) && res.json.createdIds.length > 0) {
    pushUndoOp({ type: 'ADD_FUND_BATCH', txIds: res.json.createdIds });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
  }
  renderFundDues();
  renderFundLedger();
  showToast(`Đã đánh dấu đóng quỹ T${formatMonthVN(monthStr)} cho ${(res.json && res.json.addedCount) || ids.length} TV!`, 'success', { showUndo: true });
}

async function toggleFundMemberExempt(memberId, exempt) {
  if (!canManageFund()) return;
  const monthStr = (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || getLocalMonthString();
  const res = await applyServerOperation('SET_FUND_EXEMPT', { memberId, month: monthStr, exempt });
  if (!res || !res.ok) return;
  renderFundDues();
  showToast(exempt ? `Đã đánh dấu miễn đóng T${formatMonthVN(monthStr)}.` : `Đã bỏ miễn đóng T${formatMonthVN(monthStr)}.`, 'info');
}

function populateFundLedgerCategoryFilter() {
  const sel = document.getElementById('fundLedgerCategory');
  if (!sel) return;
  const cur = sel.value || 'ALL';
  const allCats = [...FUND_CATEGORIES_IN, ...FUND_CATEGORIES_OUT];
  sel.innerHTML = '<option value="ALL">Tất cả hạng mục</option>' +
    allCats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('');
  if (cur === 'ALL' || allCats.includes(cur)) sel.value = cur;
}

function resetFundLedgerPaginationAndRender() {
  fundLedgerCurrentPage = 1;
  renderFundLedger();
}

function resetFundLedgerFilters() {
  const s = document.getElementById('fundLedgerSearch');
  const t = document.getElementById('fundLedgerType');
  const c = document.getElementById('fundLedgerCategory');
  const m = document.getElementById('fundLedgerMonth');
  if (s) s.value = '';
  if (t) t.value = 'ALL';
  if (c) c.value = 'ALL';
  if (m) m.value = '';
  resetFundLedgerPaginationAndRender();
}

function changeFundLedgerPage(delta) {
  fundLedgerCurrentPage = Math.max(1, fundLedgerCurrentPage + delta);
  renderFundLedger();
}

function computeFundWithRunningBalance() {
  const asc = getActiveFundTxs().slice().sort((a, b) => {
    const cmp = String(a.date || '').localeCompare(String(b.date || ''));
    if (cmp !== 0) return cmp;
    return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
  });
  let running = 0;
  const withBal = asc.map(t => {
    const amt = Math.round(Number(t.amount) || 0);
    running += (t.type === 'in' ? amt : -amt);
    return { ...t, runningBalance: running };
  });
  return withBal.reverse();
}

function renderFundLedger() {
  const canManage = canManageFund();
  toggleEl('fundActionColHeader', canManage);
  const q = (document.getElementById('fundLedgerSearch') ? document.getElementById('fundLedgerSearch').value : '').trim().toLowerCase();
  const fType = document.getElementById('fundLedgerType') ? document.getElementById('fundLedgerType').value : 'ALL';
  const fCat = document.getElementById('fundLedgerCategory') ? document.getElementById('fundLedgerCategory').value : 'ALL';
  const fMonth = document.getElementById('fundLedgerMonth') ? document.getElementById('fundLedgerMonth').value : '';
  toggleEl('btnResetFundLedger', Boolean(q || fType !== 'ALL' || fCat !== 'ALL' || fMonth));

  const memberMap = Object.fromEntries((appState.members || []).map(m => [m.id, m]));
  const allRows = computeFundWithRunningBalance();
  const filtered = allRows.filter(t => {
    if (fType !== 'ALL' && t.type !== fType) return false;
    if (fCat !== 'ALL' && t.category !== fCat) return false;
    if (fMonth) {
      const mKey = t.month || String(t.date || '').slice(0, 7);
      if (mKey !== fMonth) return false;
    }
    if (q) {
      const mm = memberMap[t.memberId];
      const hay = `${t.note} ${t.category} ${t.createdBy} ${t.memberName || ''} ${mm ? mm.name + ' ' + mm.mssv : ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = document.getElementById('fundLedgerTableBody');
  const mobileList = document.getElementById('fundLedgerMobileList');
  const pagerEl = document.getElementById('fundLedgerPaginationBar');
  const countEl = document.getElementById('fundLedgerCountInfo');
  if (!tbody || !mobileList) return;

  if (filtered.length === 0) {
    if (countEl) countEl.textContent = '0 giao dịch';
    tbody.innerHTML = `<tr><td colspan="${canManage ? 7 : 6}" class="py-12 text-center text-slate-400">Chưa có giao dịch thu/chi nào phù hợp.</td></tr>`;
    mobileList.innerHTML = `<div class="py-10 text-center text-sm text-slate-400">Chưa có giao dịch thu/chi nào phù hợp.</div>`;
    if (pagerEl) pagerEl.classList.add('hidden');
    return;
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / fundLedgerPageSize));
  if (fundLedgerCurrentPage > totalPages) fundLedgerCurrentPage = totalPages;
  const startIdx = (fundLedgerCurrentPage - 1) * fundLedgerPageSize;
  const pageItems = filtered.slice(startIdx, startIdx + fundLedgerPageSize);
  if (countEl) countEl.textContent = `${filtered.length} giao dịch • Trang ${fundLedgerCurrentPage}/${totalPages}`;

  tbody.innerHTML = pageItems.map(t => {
    const isIn = t.type === 'in';
    const badge = isIn
      ? '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700">Thu</span>'
      : '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700">Chi</span>';
    const mem = t.memberId ? memberMap[t.memberId] : null;
    const memTxt = mem ? `${mem.name} (${mem.mssv})` : (t.memberName || '');
    const hasReceipt = Boolean(t.receiptFileId || t.receiptUrl);
    return `
      <tr class="hover:bg-slate-50/70 transition-colors">
        <td class="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-600">
          <div>${escapeHtml(formatDateVN(t.date))}</div>
          ${t.month ? `<div class="text-slate-400">Quỹ T${escapeHtml(formatMonthVN(t.month))}</div>` : ''}
        </td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-1.5 flex-wrap mb-1">${badge}</div>
          <div class="text-xs font-semibold text-slate-700">${escapeHtml(t.category)}</div>
        </td>
        <td class="py-3 px-4 text-xs text-slate-700 max-w-xs">
          <div>${escapeHtml(t.note)}</div>
          ${memTxt ? `<div class="text-slate-500 mt-0.5">TV: ${escapeHtml(memTxt)}</div>` : ''}
          ${hasReceipt ? `<button type="button" data-act="fund-view-receipt" data-id="${escapeAttr(t.id)}" class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold cursor-pointer">🧾 ${t.receiptFileId ? "Xem hóa đơn Drive" : "Xem hóa đơn"}</button>` : ''}
        </td>
        <td class="py-3 px-3 text-right whitespace-nowrap font-extrabold ${isIn ? 'text-emerald-600' : 'text-rose-600'}">${isIn ? '+' : '−'}${formatVND(t.amount)}</td>
        <td class="py-3 px-3 text-right whitespace-nowrap text-xs font-bold ${t.runningBalance < 0 ? 'text-rose-600' : 'text-slate-800'}">${formatVND(t.runningBalance)}</td>
        <td class="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">${escapeHtml(t.createdBy)}</td>
        ${canManage ? `
          <td class="py-3 px-3 text-center whitespace-nowrap">
            <button type="button" data-act="fund-edit-tx" data-id="${escapeAttr(t.id)}" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer mr-1">Sửa</button>
            <button type="button" data-act="fund-delete-tx" data-id="${escapeAttr(t.id)}" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer">Xóa</button>
          </td>
        ` : ''}
      </tr>
    `;
  }).join('');

  mobileList.innerHTML = pageItems.map(t => {
    const isIn = t.type === 'in';
    const mem = t.memberId ? memberMap[t.memberId] : null;
    const memTxt = mem ? mem.name : (t.memberName || '');
    const hasReceipt = Boolean(t.receiptFileId || t.receiptUrl);
    return `
      <div class="p-3.5 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded text-xs font-bold ${isIn ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${isIn ? 'Thu' : 'Chi'}</span>
              <span class="text-xs font-bold text-slate-800">${escapeHtml(t.category)}</span>
            </div>
            <div class="text-xs text-slate-400 mt-0.5">${escapeHtml(formatDateVN(t.date))}${t.month ? ` • T${escapeHtml(formatMonthVN(t.month))}` : ''} • ${escapeHtml(t.createdBy)}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-base font-extrabold ${isIn ? 'text-emerald-600' : 'text-rose-600'}">${isIn ? '+' : '−'}${formatVND(t.amount)}</div>
            <div class="text-xs text-slate-400">Tồn: ${formatVND(t.runningBalance)}</div>
          </div>
        </div>
        <p class="text-xs text-slate-600">${escapeHtml(t.note)}${memTxt ? ` <span class="text-slate-400">(${escapeHtml(memTxt)})</span>` : ''}</p>
        <div class="flex items-center gap-1.5 flex-wrap">
          ${hasReceipt ? `<button type="button" data-act="fund-view-receipt" data-id="${escapeAttr(t.id)}" class="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold cursor-pointer">🧾 Hóa đơn</button>` : ''}
          ${canManage ? `
            <button type="button" data-act="fund-edit-tx" data-id="${escapeAttr(t.id)}" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">Sửa</button>
            <button type="button" data-act="fund-delete-tx" data-id="${escapeAttr(t.id)}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer">Xóa</button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  if (pagerEl) {
    if (filtered.length <= fundLedgerPageSize) {
      pagerEl.classList.add('hidden');
      pagerEl.innerHTML = '';
    } else {
      pagerEl.classList.remove('hidden');
      pagerEl.innerHTML = `
        <span><strong>${startIdx + 1}–${Math.min(filtered.length, startIdx + fundLedgerPageSize)}</strong> / <strong>${filtered.length}</strong></span>
        <div class="flex items-center gap-1.5">
          <button type="button" data-act="fund-ledger-page" data-arg="-1" ${fundLedgerCurrentPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40 cursor-pointer">← Trước</button>
          <span class="px-2 font-bold text-slate-800">${fundLedgerCurrentPage}/${totalPages}</span>
          <button type="button" data-act="fund-ledger-page" data-arg="1" ${fundLedgerCurrentPage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40 cursor-pointer">Sau →</button>
        </div>
      `;
    }
  }
}

function exportFundCSV() {
  if (!canViewFund()) return;
  const memberMap = Object.fromEntries((appState.members || []).map(m => [m.id, m]));
  const rowsData = computeFundWithRunningBalance().slice().reverse();
  const headers = ['Ngày', 'Loại', 'Hạng mục', 'Số tiền (VNĐ)', 'Thành viên', 'Tháng quỹ', 'Tồn lũy kế (VNĐ)', 'Ghi chú / Minh chứng', 'Link Hóa đơn Drive', 'Người ghi nhận'];
  const escCsv = val => {
    let s = String(val ?? '');
    if (typeof val === 'string' && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = rowsData.map(t => {
    const mm = t.memberId ? memberMap[t.memberId] : null;
    return [
      t.date, t.type === 'in' ? 'Thu' : 'Chi', t.category,
      t.type === 'in' ? t.amount : -t.amount,
      mm ? `${mm.name} (${mm.mssv})` : (t.memberName || ''),
      t.month || '', t.runningBalance, t.note || '', t.receiptUrl || '', t.createdBy || ''
    ].map(escCsv).join(',');
  });
  const csvContent = '\uFEFF' + [headers.map(escCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `So_Quy_CYD_Media_${getLocalDateString()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Đã xuất sổ quỹ ra file .CSV!', 'success');
}

function setFundTxType(type, selectedCat = null) {
  const safeType = type === 'out' ? 'out' : 'in';
  document.getElementById('fundTxType').value = safeType;
  const btnIn = document.getElementById('fundTypeBtnIn');
  const btnOut = document.getElementById('fundTypeBtnOut');
  if (btnIn) btnIn.className = `fund-type-btn py-2.5 px-3 rounded-xl border-2 text-xs sm:text-sm font-bold cursor-pointer ${safeType === 'in' ? 'fund-type-in-active' : 'fund-type-inactive'}`;
  if (btnOut) btnOut.className = `fund-type-btn py-2.5 px-3 rounded-xl border-2 text-xs sm:text-sm font-bold cursor-pointer ${safeType === 'out' ? 'fund-type-out-active' : 'fund-type-inactive'}`;

  const catSel = document.getElementById('fundTxCategory');
  const cats = safeType === 'in' ? FUND_CATEGORIES_IN : FUND_CATEGORIES_OUT;
  if (catSel) {
    catSel.innerHTML = cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('');
    if (selectedCat && cats.includes(selectedCat)) catSel.value = selectedCat;
    else if (safeType === 'in') catSel.value = 'Quỹ tháng';
  }
  const isEdit = Boolean(document.getElementById('fundTxEditId').value);
  const titleEl = document.getElementById('fundTxModalTitle');
  const submitBtn = document.getElementById('btnSubmitFundTx');
  if (titleEl && !isEdit) titleEl.textContent = safeType === 'in' ? 'Ghi khoản Thu mới' : 'Ghi khoản Chi mới';
  if (submitBtn && !isEdit) submitBtn.textContent = safeType === 'in' ? 'Lưu khoản Thu' : 'Lưu khoản Chi';
  handleFundCategoryChange();
}

function handleFundCategoryChange() {
  const type = document.getElementById('fundTxType').value;
  const cat = document.getElementById('fundTxCategory').value;
  const cfg = getFundConfigSafe();
  const isEdit = Boolean(document.getElementById('fundTxEditId').value);
  const amtInp = document.getElementById('fundTxAmount');
  if (!isEdit && type === 'in' && cat === 'Quỹ tháng' && amtInp && !amtInp.value) {
    amtInp.value = Math.round(Number(cfg.monthlyAmount) || 20000);
  }
  toggleEl('fundTxMonthWrap', type === 'in' && cat === 'Quỹ tháng');
}

function openFundTxModal(defaultType = 'in', editTxId = null) {
  if (!canManageFund()) { showToast('Chỉ Admin hoặc Thủ quỹ mới được ghi/sửa khoản Thu – Chi.', 'error'); return; }
  const memSel = document.getElementById('fundTxMember');
  if (memSel) {
    memSel.innerHTML = '<option value="">-- Không gắn thành viên cụ thể --</option>' +
      (appState.members || []).map(m => `<option value="${escapeAttr(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.mssv)})</option>`).join('');
  }
  clearFundReceiptDraft(false);
  const fileInp = document.getElementById('fundTxReceiptFile');
  if (fileInp) fileInp.value = '';

  const editInp = document.getElementById('fundTxEditId');
  const dateInp = document.getElementById('fundTxDate');
  const monthInp = document.getElementById('fundTxMonth');
  const amtInp = document.getElementById('fundTxAmount');
  const noteInp = document.getElementById('fundTxNote');
  const urlInp = document.getElementById('fundTxReceiptUrl');
  const titleEl = document.getElementById('fundTxModalTitle');
  const submitBtn = document.getElementById('btnSubmitFundTx');

  if (editTxId) {
    const tx = getActiveFundTxs().find(t => t.id === editTxId);
    if (!tx) return;
    editInp.value = tx.id;
    titleEl.textContent = `Sửa phiếu ${tx.type === 'in' ? 'Thu' : 'Chi'}`;
    submitBtn.textContent = 'Lưu thay đổi';
    setFundTxType(tx.type, tx.category);
    dateInp.value = tx.date || getLocalDateString();
    monthInp.value = tx.month || getLocalMonthString();
    amtInp.value = Math.round(Number(tx.amount) || 0);
    memSel.value = tx.memberId || '';
    noteInp.value = tx.note || '';
    urlInp.value = tx.receiptFileId ? '' : (tx.receiptUrl || '');
    if (tx.receiptFileId || tx.receiptUrl) {
      toggleEl('btnFundRemoveReceipt', true);
      const box = document.getElementById('fundTxReceiptPreviewBox');
      const img = document.getElementById('fundTxReceiptPreviewImg');
      const info = document.getElementById('fundTxReceiptPreviewInfo');
      if (box) box.classList.remove('hidden');
      if (img) img.classList.add('hidden');
      if (info) info.textContent = tx.receiptName ? `Đã lưu trên Drive: ${tx.receiptName}` : `Đính kèm link: ${tx.receiptUrl}`;
    }
  } else {
    editInp.value = '';
    dateInp.value = getLocalDateString();
    monthInp.value = (document.getElementById('fundDuesMonth') && document.getElementById('fundDuesMonth').value) || getLocalMonthString();
    amtInp.value = defaultType === 'in' ? Math.round(Number(getFundConfigSafe().monthlyAmount) || 20000) : '';
    memSel.value = '';
    noteInp.value = '';
    urlInp.value = '';
    setFundTxType(defaultType);
  }

  const modal = document.getElementById('fundTxModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeFundTxModal() {
  const modal = document.getElementById('fundTxModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  clearFundReceiptDraft(false);
}

function clearFundReceiptDraft(markRemoveExisting) {
  fundReceiptDraft = null;
  fundReceiptRemoveFlag = Boolean(markRemoveExisting);
  const fileInp = document.getElementById('fundTxReceiptFile');
  const urlInp = document.getElementById('fundTxReceiptUrl');
  const box = document.getElementById('fundTxReceiptPreviewBox');
  const img = document.getElementById('fundTxReceiptPreviewImg');
  if (fileInp) fileInp.value = '';
  if (markRemoveExisting && urlInp) urlInp.value = '';
  if (box) box.classList.add('hidden');
  if (img) { img.src = ''; img.classList.remove('hidden'); }
  toggleEl('btnFundRemoveReceipt', false);
}

function handleFundReceiptFileChange(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (file.size > 6 * 1024 * 1024) {
    showToast('Ảnh hóa đơn vượt quá 6MB. Vui lòng chọn ảnh nhỏ hơn.', 'error');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1280;
        let w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        const b64 = dataUrl.split(',')[1] || '';
        fundReceiptDraft = { name: file.name, mimeType: 'image/jpeg', base64: b64, previewUrl: dataUrl };
        fundReceiptRemoveFlag = false;

        const box = document.getElementById('fundTxReceiptPreviewBox');
        const pImg = document.getElementById('fundTxReceiptPreviewImg');
        const info = document.getElementById('fundTxReceiptPreviewInfo');
        if (box) box.classList.remove('hidden');
        if (pImg) { pImg.src = dataUrl; pImg.classList.remove('hidden'); }
        const kb = Math.round((b64.length * 0.75) / 1024);
        if (info) info.textContent = `Sẵn sàng tải lên Drive: ${file.name} (~${kb} KB sau nén)`;
        toggleEl('btnFundRemoveReceipt', true);
      } catch (err) {
        showToast('Không thể nén ảnh hóa đơn này.', 'error');
      }
    };
    img.onerror = () => showToast('File ảnh không hợp lệ.', 'error');
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

async function submitFundTxForm(e) {
  e.preventDefault();
  if (!canManageFund()) return;
  const editId = document.getElementById('fundTxEditId').value;
  const type = document.getElementById('fundTxType').value;
  const category = document.getElementById('fundTxCategory').value;
  const date = document.getElementById('fundTxDate').value;
  const amount = Math.round(Number(document.getElementById('fundTxAmount').value) || 0);
  const memberId = document.getElementById('fundTxMember').value;
  const monthWrap = document.getElementById('fundTxMonthWrap');
  const month = (monthWrap && !monthWrap.classList.contains('hidden')) ? document.getElementById('fundTxMonth').value : '';
  const note = document.getElementById('fundTxNote').value.trim();
  const receiptUrl = document.getElementById('fundTxReceiptUrl').value.trim();

  if (amount <= 0) { showToast('Số tiền phải lớn hơn 0đ.', 'error'); return; }
  if (type === 'in' && category === 'Quỹ tháng' && !month) { showToast('Vui lòng chọn tháng áp dụng cho khoản Quỹ tháng.', 'error'); return; }
  if (!note && !fundReceiptDraft && !receiptUrl && (!editId || fundReceiptRemoveFlag)) {
    showToast('Vui lòng nhập ghi chú minh chứng hoặc đính kèm hóa đơn.', 'error');
    return;
  }

  const btn = document.getElementById('btnSubmitFundTx');
  if (btn) { btn.disabled = true; btn.textContent = fundReceiptDraft ? 'Đang tải hóa đơn lên Drive...' : 'Đang lưu...'; }

  const txPayload = { type, category, amount, date, month, memberId, note };
  if (receiptUrl) txPayload.receiptUrl = receiptUrl;
  const opPayload = { tx: txPayload };
  if (fundReceiptDraft) opPayload.receiptUpload = { name: fundReceiptDraft.name, mimeType: fundReceiptDraft.mimeType, base64: fundReceiptDraft.base64 };
  if (editId) {
    txPayload.id = editId;
    if (fundReceiptRemoveFlag) opPayload.removeReceipt = true;
  } else {
    txPayload.id = 'ftx_' + Date.now();
  }

  const res = await applyServerOperation(editId ? 'UPDATE_FUND_TX' : 'ADD_FUND_TX', opPayload);
  if (btn) { btn.disabled = false; btn.textContent = editId ? 'Lưu thay đổi' : (type === 'in' ? 'Lưu khoản Thu' : 'Lưu khoản Chi'); }
  if (!res || !res.ok) return;

  if (!editId && res.json && res.json.addedTxId) {
    pushUndoOp({ type: 'ADD_FUND_TX', txId: res.json.addedTxId });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
  }
  closeFundTxModal();
  renderFundDues();
  renderFundLedger();
  showToast(editId ? 'Đã cập nhật phiếu quỹ!' : `Đã ghi ${type === 'in' ? 'Thu +' : 'Chi −'}${formatVND(amount)} vào sổ quỹ!`, 'success', { showUndo: !editId });
}

function confirmDeleteFundTx(txId, isFromDues) {
  if (!canManageFund()) return;
  const tx = getActiveFundTxs().find(t => t.id === txId);
  if (!tx) return;
  openConfirmModal(
    isFromDues ? 'Hoàn tác đánh dấu đã đóng quỹ?' : 'Xóa phiếu thu/chi này?',
    `${tx.type === 'in' ? 'Thu +' : 'Chi −'}${formatVND(tx.amount)} • ${tx.category} ("${tx.note}"). Dữ liệu vẫn được giữ vết trong AUDIT_LOG.`,
    async () => {
      const res = await applyServerOperation('DELETE_FUND_TX', { txId });
      if (!res || !res.ok) return;
      pushUndoOp({ type: 'DELETE_FUND_TX', txId });
      if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
      updateGlobalUndoRedoUI();
      renderFundDues();
      renderFundLedger();
      showToast(isFromDues ? 'Đã chuyển về chưa đóng quỹ.' : 'Đã xóa phiếu quỹ và tính lại tồn quỹ.', 'info', { showUndo: true });
    }
  );
}

async function openFundReceiptModal(txId) {
  const tx = getActiveFundTxs().find(t => t.id === txId);
  if (!tx) return;
  const modal = document.getElementById('fundReceiptModal');
  const titleEl = document.getElementById('fundReceiptModalTitle');
  const subEl = document.getElementById('fundReceiptModalSubtitle');
  const bodyEl = document.getElementById('fundReceiptModalBody');
  const linkEl = document.getElementById('fundReceiptDriveLink');
  if (!modal || !bodyEl) return;

  titleEl.textContent = `${tx.type === 'in' ? 'Thu +' : 'Chi −'}${formatVND(tx.amount)} • ${tx.category}`;
  subEl.textContent = `${formatDateVN(tx.date)} • ${tx.note || ''}`;
  const canViewFundFlag = canViewFund();
  const safeUrl = canViewFundFlag ? sanitizeSafeUrl(tx.receiptUrl) : '';
  if (linkEl) {
    if (!tx.receiptFileId && canViewFundFlag && safeUrl && /^https?:\/\//i.test(safeUrl)) {
      linkEl.href = safeUrl;
      linkEl.classList.remove('hidden');
    } else {
      linkEl.href = '#';
      linkEl.classList.add('hidden');
    }
  }
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  if (!tx.receiptFileId) {
    if (safeUrl) {
      const isDirectImg = /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(safeUrl);
      bodyEl.innerHTML = isDirectImg
        ? `<img src="${escapeAttr(safeUrl)}" alt="Hóa đơn" class="fund-receipt-img shadow-sm border border-slate-200" />`
        : `<div class="py-8 text-center space-y-2"><p class="text-sm font-semibold text-slate-700">Chứng từ được lưu dưới dạng liên kết ngoài.</p><p class="text-xs text-slate-500">Bấm nút <strong>"Mở trên Google Drive ↗"</strong> bên dưới để xem chi tiết.</p></div>`;
    } else {
      bodyEl.innerHTML = '<p class="text-xs text-slate-400 py-8">Không có tệp hóa đơn đính kèm.</p>';
    }
    return;
  }

  bodyEl.innerHTML = '<p class="text-xs font-semibold text-slate-500 py-10">Đang tải ảnh hóa đơn từ Google Drive...</p>';
  try {
    const url = getCloudApiUrl();
    const tok = getSessionTokenData();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'GET_FUND_RECEIPT', sessionToken: tok.token, fileId: tx.receiptFileId })
    });
    const json = await res.json();
    if (!json || !json.ok || !json.dataUrl) {
      bodyEl.innerHTML = `<div class="py-8 text-center space-y-2"><p class="text-xs font-semibold text-rose-600">${escapeHtml((json && json.error) || 'Không tải được ảnh xem trước.')}</p><p class="text-xs text-slate-500">Nếu có quyền truy cập Drive, anh/chị có thể bấm nút "Mở trên Google Drive ↗" bên dưới.</p></div>`;
      return;
    }
    bodyEl.innerHTML = `<img src="${escapeAttr(json.dataUrl)}" alt="Hóa đơn" class="fund-receipt-img shadow-sm border border-slate-200" /><div class="text-xs text-slate-500 font-mono">${escapeHtml(json.name || '')}</div>`;
    if (linkEl && canViewFundFlag && json.viewUrl && /^https?:\/\//i.test(json.viewUrl)) {
      linkEl.href = json.viewUrl;
      linkEl.classList.remove('hidden');
    }
  } catch (err) {
    bodyEl.innerHTML = '<p class="text-xs font-semibold text-rose-600 py-8">Lỗi kết nối khi tải ảnh hóa đơn từ Google Drive.</p>';
  }
}

function closeFundReceiptModal() {
  const modal = document.getElementById('fundReceiptModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function renderFundConfigForm() {
  const cfg = getFundConfigSafe();
  const canManage = canManageFund();
  const setVal = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.disabled = !canManage; } };
  setVal('fundCfgAmount', Math.round(Number(cfg.monthlyAmount) || 20000));
  setVal('fundCfgDueDay', Number(cfg.dueDay) || 10);
  setVal('fundCfgStartMonth', cfg.startMonth || getLocalMonthString());
  setVal('fundCfgBankName', cfg.bankName || '');
  setVal('fundCfgAccountNumber', cfg.accountNumber || '');
  setVal('fundCfgAccountHolder', cfg.accountHolder || '');
  setVal('fundCfgTransferTemplate', cfg.transferTemplate || 'CYD QUY T{THANG} {MSSV}');
  toggleEl('btnSaveFundConfig', canManage);
}

async function saveFundConfigForm(e) {
  e.preventDefault();
  if (!canManageFund()) return;
  const config = {
    monthlyAmount: Math.round(Number(document.getElementById('fundCfgAmount').value) || 20000),
    dueDay: Number(document.getElementById('fundCfgDueDay').value) || 10,
    startMonth: document.getElementById('fundCfgStartMonth').value.trim(),
    bankName: document.getElementById('fundCfgBankName').value.trim(),
    accountNumber: document.getElementById('fundCfgAccountNumber').value.trim(),
    accountHolder: document.getElementById('fundCfgAccountHolder').value.trim(),
    transferTemplate: document.getElementById('fundCfgTransferTemplate').value.trim() || 'CYD QUY T{THANG} {MSSV}'
  };
  const res = await applyServerOperation('UPDATE_FUND_CONFIG', { config });
  if (!res || !res.ok) return;
  renderFundDues();
  renderFundKpis();
  showToast('Đã lưu cài đặt thu quỹ & số tài khoản!', 'success');
}


// Thẻ đóng quỹ cho Thành viên / CTV (không có số dư, không mở thêm quyền quản lý quỹ)
function buildMemberPayCardHtml() {
  if (!appState.currentUser || canViewFund()) return '';
  const s = personalFundSummaryState || {};
  const cfg = getFundConfigSafe();
  const accountNumber = s.accountNumber || cfg.accountNumber || '';
  const linked = findLinkedMemberForUser(appState.currentUser);
  const note = buildFundTransferNote(
    s.transferTemplate || cfg.transferTemplate,
    formatMonthVN(s.currentMonth || getLocalMonthString()),
    (linked && linked.mssv) || appState.currentUser.username || 'MSSV'
  );
  const status = s.unpaidCount > 0
    ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Còn ${escapeHtml(s.unpaidCount)} kỳ (${formatVND(s.unpaidTotal)})</span>`
    : '';
  const btn = 'px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer';
  return `
    <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="text-sm font-extrabold text-slate-900">Đóng quỹ</div>
        ${status}
      </div>
      ${accountNumber ? `
        <div class="text-slate-600">${formatVND(s.monthlyAmount || cfg.monthlyAmount)} / tháng • ${escapeHtml(s.bankName || cfg.bankName || 'Ngân hàng')} • <strong class="font-mono text-slate-900">${escapeHtml(accountNumber)}</strong></div>
        <div class="text-slate-500">Nội dung CK: <span class="font-mono font-semibold text-slate-700">${escapeHtml(note)}</span></div>
        <div class="flex gap-2 flex-wrap pt-1">
          <button type="button" data-act="fund-open-pay-modal-reminder" class="px-3 py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer">📱 Mã QR chuyển khoản</button>
          <button type="button" data-act="fund-copy-stk" data-val="${escapeAttr(accountNumber)}" class="${btn}">📋 Copy STK</button>
          <button type="button" data-act="fund-copy-note" data-val="${escapeAttr(note)}" class="${btn}">Copy nội dung</button>
        </div>
      ` : '<div class="text-slate-500">Chưa nhận được số tài khoản quỹ. Vui lòng liên hệ Thủ quỹ.</div>'}
    </div>
  `;
}

function buildProfilePrivacyAndFundHtml(u, linkedMem) {
  const allowPublic = u.allowPublicHistory !== false;
  const privacyHtml = `
    <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
      <div class="min-w-0">
        <div class="text-xs font-bold text-slate-800">Cho người khác xem lịch sử cá nhân</div>
        <div class="text-[11px] text-slate-500 mt-0.5">${allowPublic ? 'Đang bật — hiển thị ở Thông tin chung & Nhật ký' : 'Đang tắt — ẩn với thành viên khác • Admin vẫn xem được để đối soát'}</div>
      </div>
      <input type="checkbox" ${allowPublic ? 'checked' : ''} data-change-act="toggle-history-privacy" aria-label="Cho người khác xem lịch sử cá nhân" class="w-5 h-5 rounded shrink-0 cursor-pointer" />
    </div>
  `;

  let summary = personalFundSummaryState;
  if (!summary && linkedMem) {
    const cfg = getFundConfigSafe();
    const curYm = getLocalMonthString();
    const txs = getActiveFundTxs();
    const startYm = cfg.startMonth || curYm;
    const months = enumerateMonths(startYm, curYm);
    const history = months.slice().reverse().map(ym => {
      const paidTx = txs.find(t => t.type === 'in' && t.category === 'Quỹ tháng' && t.memberId === linkedMem.id && t.month === ym);
      const isExempt = !paidTx && (isMemberExemptForMonth(linkedMem, ym, cfg) || linkedMem.memberType === 'Tạm dừng');
      return {
        month: ym,
        status: paidTx ? 'PAID' : (isExempt ? 'EXEMPT' : 'UNPAID'),
        amount: paidTx ? Number(paidTx.amount) : Number(cfg.monthlyAmount || 20000),
        date: paidTx ? paidTx.date : '',
        hasReceipt: Boolean(paidTx && (paidTx.receiptFileId || paidTx.receiptUrl))
      };
    });
    const unpaidMonths = history.filter(h => h.status === 'UNPAID');
    summary = {
      memberId: linkedMem.id,
      monthlyAmount: Number(cfg.monthlyAmount || 20000),
      unpaidCount: unpaidMonths.length,
      unpaidTotal: unpaidMonths.length * Number(cfg.monthlyAmount || 20000),
      history
    };
  }
  if (!summary || !Array.isArray(summary.history) || summary.history.length === 0) {
    return buildMemberPayCardHtml() + privacyHtml;
  }

  const rowsHtml = summary.history.map(h => {
    const badge = h.status === 'PAID'
      ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đóng${h.date ? ' (' + escapeHtml(formatDateVN(h.date)) + ')' : ''}</span>`
      : h.status === 'EXEMPT'
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-300">Miễn đóng</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Chưa đóng</span>';
    return `
      <div class="px-3 py-2 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
        <div class="font-bold text-slate-800">Tháng ${escapeHtml(formatMonthVN(h.month))}</div>
        <div class="flex items-center gap-2">${badge}<span class="font-extrabold text-slate-700">${formatVND(h.amount)}</span></div>
      </div>
    `;
  }).join('');

  const fundHtml = `
    <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="text-xs font-bold uppercase text-slate-400">Lịch sử đóng quỹ cá nhân</div>
        <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${summary.unpaidCount > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
          ${summary.unpaidCount > 0 ? `Còn nợ ${summary.unpaidCount} kỳ (${formatVND(summary.unpaidTotal)})` : 'Đã đóng đủ ✓'}
        </span>
      </div>
      <div class="space-y-1.5 max-h-64 overflow-y-auto pr-1">${rowsHtml}</div>
      ${(canViewFund() && summary.unpaidCount > 0 && (summary.accountNumber || getFundConfigSafe().accountNumber)) ? `
        <button type="button" data-act="fund-open-pay-modal-reminder" class="w-full py-2 rounded-xl btn-theme text-xs font-bold cursor-pointer shadow-xs">📱 Đóng quỹ nhanh bằng mã QR</button>
      ` : ''}
    </div>
  `;
  return buildMemberPayCardHtml() + privacyHtml + fundHtml;
}

async function togglePersonalHistoryPrivacy(allowPublic) {
  const u = appState.currentUser;
  if (!u) return;
  const prev = u.allowPublicHistory !== false;
  u.allowPublicHistory = Boolean(allowPublic);
  if (u.memberId) memberPrivacyMap[u.memberId] = u.allowPublicHistory;
  renderProfileModalContent();
  const res = await applyServerOperation('UPDATE_PROFILE', { allowPublicHistory: u.allowPublicHistory });
  if (!res || !res.ok) {
    u.allowPublicHistory = prev;
    if (u.memberId) memberPrivacyMap[u.memberId] = prev;
    renderProfileModalContent();
    return;
  }
  renderRanking();
  renderLogs();
  showToast(u.allowPublicHistory ? 'Đã bật quyền cho người khác xem lịch sử cá nhân.' : 'Đã tắt quyền xem lịch sử cá nhân (Admin vẫn xem được).', 'info');
}

function maybeShowFundReminderModal() {
  if (forcedPasswordChangeActive) return;
  const s = personalFundSummaryState;
  if (!s || s.currentMonthStatus !== 'UNPAID') return;
  if (fundReminderDismissedMonth === s.currentMonth) return;

  const modal = document.getElementById('fundReminderModal');
  const body = document.getElementById('fundReminderBody');
  if (!modal || !body) return;

  const transferNote = String(s.transferTemplate || 'CYD QUY T{THANG} {MSSV}')
    .replace(/\{THANG\}/gi, formatMonthVN(s.currentMonth))
    .replace(/\{MSSV\}/gi, (appState.currentUser && appState.currentUser.username) || 'MSSV');

  body.innerHTML = `
    <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
      Bạn chưa ghi nhận đóng quỹ tháng <strong>${escapeHtml(formatMonthVN(s.currentMonth))}</strong> (mức cố định <strong>${formatVND(s.monthlyAmount)}</strong>, hạn đóng ngày <strong>${escapeHtml(s.dueDay)}</strong> hàng tháng).
      ${s.unpaidCount > 1 ? `<div class="mt-1">Tổng cộng đang còn <strong>${escapeHtml(s.unpaidCount)} kỳ</strong> chưa đóng (<strong>${formatVND(s.unpaidTotal)}</strong>).</div>` : ''}
    </div>
    ${s.accountNumber ? `
      <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
        <div class="font-bold text-slate-800">${escapeHtml(s.bankName || 'Ngân hàng')} • <span class="font-mono font-extrabold text-slate-900">${escapeHtml(s.accountNumber)}</span></div>
        ${s.accountHolder ? `<div class="text-slate-600">Chủ TK: <strong>${escapeHtml(s.accountHolder)}</strong></div>` : ''}
        <div class="text-slate-500">Nội dung CK: <span class="font-mono font-semibold text-slate-700">${escapeHtml(transferNote)}</span></div>
        <div class="flex items-center gap-2 flex-wrap pt-1">
          <button type="button" data-act="fund-open-pay-modal-reminder" class="px-3 py-1.5 rounded-xl btn-theme text-xs font-bold cursor-pointer">📱 Mã QR chuyển khoản</button>
          <button type="button" data-act="fund-copy-stk" data-val="${escapeAttr(s.accountNumber)}" class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer">📋 Copy STK</button>
          <button type="button" data-act="fund-copy-note" data-val="${escapeAttr(transferNote)}" class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer">Copy nội dung</button>
        </div>
      </div>
    ` : ''}
  `;
  const openFundBtn = document.getElementById('btnReminderOpenFund');
  if (openFundBtn) openFundBtn.classList.toggle('hidden', !canViewFund());
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeFundReminderModal() {
  const s = personalFundSummaryState;
  if (s && s.currentMonth) fundReminderDismissedMonth = s.currentMonth;
  const modal = document.getElementById('fundReminderModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}


// =========================================================================
// TAB 9: SỰ KIỆN & LỊCH HOẠT ĐỘNG (V13)
// =========================================================================
let activeEventFilter = 'all';
let activeEventId = '';

function formatEventTitleWithDate(dateStr, rawTitle) {
  const cleanTitle = String(rawTitle || '').trim();
  if (!cleanTitle) return '';
  if (/^\d{8}\s*-\s*/.test(cleanTitle)) return cleanTitle;
  const digits = String(dateStr || '').replace(/-/g, '').trim();
  if (digits.length === 8) return `${digits} - ${cleanTitle}`;
  return cleanTitle;
}

function resetEventFilters() {
  const s = document.getElementById('eventSearchInput');
  const m = document.getElementById('eventMonthFilter');
  const o = document.getElementById('eventSortOrder');
  if (s) s.value = '';
  if (m) m.value = '';
  if (o) o.value = 'asc';
  renderEventsTab();
}

function sortEventsList(list) {
  const sortOrder = (document.getElementById('eventSortOrder') && document.getElementById('eventSortOrder').value) || 'asc';
  const arr = [...list];
  if (sortOrder === 'desc') {
    arr.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')) || String(b.id || '').localeCompare(String(a.id || '')));
  } else if (sortOrder === 'name_asc') {
    arr.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'vi'));
  } else if (sortOrder === 'name_desc') {
    arr.sort((a, b) => String(b.title || '').localeCompare(String(a.title || ''), 'vi'));
  } else {
    // Default: Cũ → Mới (giữ đúng thứ tự thời gian, khi undo không bị nhảy lên đầu)
    arr.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')) || String(a.id || '').localeCompare(String(b.id || '')));
  }
  return arr;
}

function canManageEvents() {
  return hasPerm('manageEvents');
}

function getEventStatusMeta(status) {
  if (status === 'completed') return { label: 'Đã kết thúc', cls: 'bg-slate-100 text-slate-600' };
  if (status === 'cancelled') return { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700' };
  return { label: 'Đang mở', cls: 'bg-emerald-50 text-emerald-700' };
}

function renderEventsTab() {
  toggleEl('btnCreateEvent', canManageEvents());
  const all = (appState.events || []).filter(e => e && !e.deletedAt);
  const linked = findLinkedMemberForUser(appState.currentUser);

  // Deadline sắp tới
  const dlBox = document.getElementById('eventsUpcomingDeadlines');
  if (dlBox) {
    const items = [];
    all.forEach(ev => {
      (ev.milestones || []).forEach(ms => {
        if (!ms || ms.done) return;
        items.push({ date: ms.date || ev.endDate || ev.startDate || '', title: `${ev.title}: ${ms.title || 'Mốc'}`, id: ev.id });
      });
    });
    items.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    dlBox.innerHTML = items.slice(0, 5).map(it => `
      <button type="button" data-act="event-open" data-id="${escapeAttr(it.id)}" class="ev-row w-full text-left cursor-pointer hover:bg-slate-50">
        <span class="text-xs font-bold text-slate-800">${escapeHtml(it.title)}</span>
        <span class="text-xs font-mono text-theme">${escapeHtml(formatDateVN(it.date))}</span>
      </button>
    `).join('');
  }

  // Danh sách theo bộ lọc (trạng thái + tên + thời gian + sắp xếp)
  const qEv = (document.getElementById('eventSearchInput') ? document.getElementById('eventSearchInput').value : '').trim().toLowerCase();
  const fMonthEv = document.getElementById('eventMonthFilter') ? document.getElementById('eventMonthFilter').value : '';
  const fSortEv = (document.getElementById('eventSortOrder') && document.getElementById('eventSortOrder').value) || 'asc';
  toggleEl('btnResetEventFilters', Boolean(qEv || fMonthEv || fSortEv !== 'asc'));

  const filteredRaw = all.filter(ev => {
    if (activeEventFilter === 'short' && !(ev.type === 'short' && ev.status !== 'completed')) return false;
    if (activeEventFilter === 'long' && !(ev.type === 'long' && ev.status !== 'completed')) return false;
    if (activeEventFilter === 'done' && !(ev.status === 'completed' || ev.status === 'cancelled')) return false;
    if (qEv && !`${ev.title || ''} ${ev.location || ''} ${ev.description || ''}`.toLowerCase().includes(qEv)) return false;
    if (fMonthEv) {
      const mStart = String(ev.startDate || '').slice(0, 7);
      const mEnd = String(ev.endDate || ev.startDate || '').slice(0, 7);
      if (mStart !== fMonthEv && mEnd !== fMonthEv) return false;
    }
    return true;
  });
  const filtered = sortEventsList(filteredRaw);

  const listEl = document.getElementById('eventsList');
  if (listEl) {
    listEl.innerHTML = filtered.map(ev => {
      const parts = Array.isArray(ev.participants) ? ev.participants : [];
      const stMeta = getEventStatusMeta(ev.status);
      const joined = Boolean(linked && parts.some(p => p.memberId === linked.id));
      return `
        <button type="button" data-act="event-open" data-id="${escapeAttr(ev.id)}" class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs text-left space-y-1.5 cursor-pointer hover:border-theme">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-theme-soft text-theme">${ev.type === 'long' ? 'Dài hạn' : 'Ngắn hạn'}</span>
              ${joined ? '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã đăng ký</span>' : ''}
            </div>
            <span class="px-2 py-0.5 rounded-full text-xs font-bold ${stMeta.cls}">${escapeHtml(stMeta.label)}</span>
          </div>
          <div class="text-sm font-extrabold text-slate-900">${escapeHtml(ev.title)}</div>
          <div class="text-xs text-slate-500">${escapeHtml(formatDateVN(ev.startDate))} → ${escapeHtml(formatDateVN(ev.endDate))} • ${parts.length} người</div>
        </button>
      `;
    }).join('');
  }
}

function toggleEventCreateTypeFields() {
  const typeEl = document.getElementById('evCreateType');
  const endWrap = document.getElementById('evCreateEndDateWrap');
  const endInp = document.getElementById('evCreateEndDate');
  const startInp = document.getElementById('evCreateStartDate');
  const isLong = typeEl && typeEl.value === 'long';
  if (endWrap) endWrap.classList.toggle('hidden', !isLong);
  if (endInp) {
    endInp.required = Boolean(isLong);
    if (isLong && !endInp.value && startInp && startInp.value) endInp.value = startInp.value;
  }
}

function promptCreateEvent() {
  if (!canManageEvents()) { showToast('Bạn không có quyền tạo sự kiện.', 'error'); return; }
  const modal = document.getElementById('eventCreateModal');
  if (!modal) return;
  const today = getLocalDateString();
  document.getElementById('evCreateTitle').value = '';
  document.getElementById('evCreateType').value = 'short';
  document.getElementById('evCreateStartDate').value = today;
  document.getElementById('evCreateEndDate').value = today;
  document.getElementById('evCreateLocation').value = '';
  document.getElementById('evCreateDescription').value = '';
  if (document.getElementById('evCreateMediaUrl')) document.getElementById('evCreateMediaUrl').value = '';
  toggleEventCreateTypeFields();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => document.getElementById('evCreateTitle').focus(), 50);
}

function closeEventCreateModal() {
  const modal = document.getElementById('eventCreateModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function handleEventCreateSubmit(e) {
  e.preventDefault();
  if (!canManageEvents()) { showToast('Bạn không có quyền tạo sự kiện.', 'error'); return; }
  const rawTitle = document.getElementById('evCreateTitle').value.trim();
  const type = document.getElementById('evCreateType').value === 'long' ? 'long' : 'short';
  const startDate = document.getElementById('evCreateStartDate').value || getLocalDateString();
  const endDate = type === 'long' ? (document.getElementById('evCreateEndDate').value || startDate) : startDate;
  const location = document.getElementById('evCreateLocation').value.trim();
  const description = document.getElementById('evCreateDescription').value.trim();
  const mediaUrl = document.getElementById('evCreateMediaUrl') ? document.getElementById('evCreateMediaUrl').value.trim() : '';

  if (!rawTitle) return;
  if (type === 'long' && endDate < startDate) {
    showToast('Ngày kết thúc không được nhỏ hơn ngày bắt đầu.', 'error');
    return;
  }
  const title = formatEventTitleWithDate(startDate, rawTitle);

  const newEventObj = {
    id: 'ev_' + Date.now(),
    title,
    type,
    startDate,
    endDate,
    location,
    description,
    mediaUrl,
    status: 'open',
    milestones: [],
    rewardPoints: { enabled: true, group: 'P', code: 'E', points: 2 },
    participants: []
  };
  const res = await applyServerOperation('SAVE_EVENT', { event: newEventObj });
  if (res && res.ok) {
    pushUndoOp({ type: 'CREATE_EVENT', event: newEventObj });
    if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
    updateGlobalUndoRedoUI();
    closeEventCreateModal();
    renderEventsTab();
    showToast('Đã tạo sự kiện mới!', 'success', { showUndo: true });
  }
}


function toggleEventEditTypeFields() {
  const typeEl = document.getElementById('evEditType');
  const endWrap = document.getElementById('evEditEndDateWrap');
  const isLong = typeEl && typeEl.value === 'long';
  if (endWrap) endWrap.classList.toggle('hidden', !isLong);
}

function openEventEditModal() {
  if (!canManageEvents() || !activeEventId) {
    showToast('Bạn không có quyền chỉnh sửa sự kiện.', 'error');
    return;
  }
  const ev = (appState.events || []).find(x => x.id === activeEventId);
  if (!ev) return;
  document.getElementById('evEditId').value = ev.id;
  document.getElementById('evEditTitle').value = ev.title || '';
  document.getElementById('evEditType').value = ev.type === 'long' ? 'long' : 'short';
  document.getElementById('evEditStatus').value = ev.status || 'open';
  document.getElementById('evEditStartDate').value = ev.startDate || getLocalDateString();
  document.getElementById('evEditEndDate').value = ev.endDate || ev.startDate || getLocalDateString();
  document.getElementById('evEditLocation').value = ev.location || '';
  document.getElementById('evEditDescription').value = ev.description || '';
  const mediaWrap = document.getElementById('evEditMediaWrap');
  const mediaInp = document.getElementById('evEditMediaUrl');
  if (mediaWrap) mediaWrap.classList.toggle('hidden', !isSuperAdmin());
  if (mediaInp) mediaInp.value = ev.mediaUrl || '';
  toggleEventEditTypeFields();

  const modal = document.getElementById('eventEditModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeEventEditModal() {
  const modal = document.getElementById('eventEditModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function handleEventEditSubmit(e) {
  e.preventDefault();
  if (!canManageEvents()) { showToast('Bạn không có quyền chỉnh sửa sự kiện.', 'error'); return; }
  const id = document.getElementById('evEditId').value;
  const ev = (appState.events || []).find(x => x.id === id);
  if (!ev) return;

  const rawTitle = document.getElementById('evEditTitle').value.trim();
  const type = document.getElementById('evEditType').value === 'long' ? 'long' : 'short';
  const status = document.getElementById('evEditStatus').value || 'open';
  const startDate = document.getElementById('evEditStartDate').value || ev.startDate || getLocalDateString();
  const endDate = type === 'long' ? (document.getElementById('evEditEndDate').value || startDate) : startDate;
  const location = document.getElementById('evEditLocation').value.trim();
  const description = document.getElementById('evEditDescription').value.trim();
  if (!rawTitle) return;
  if (type === 'long' && endDate < startDate) {
    showToast('Ngày kết thúc không được nhỏ hơn ngày bắt đầu.', 'error');
    return;
  }

  const updatedEv = {
    ...ev,
    title: formatEventTitleWithDate(startDate, rawTitle),
    type,
    status,
    startDate,
    endDate,
    location,
    description
  };
  if (isSuperAdmin() && document.getElementById('evEditMediaUrl')) {
    const nextMedia = document.getElementById('evEditMediaUrl').value.trim();
    if (nextMedia && !/^https?:\/\//i.test(nextMedia)) {
      showToast('Link Kho phương tiện phải bắt đầu bằng http:// hoặc https://', 'error');
      return;
    }
    updatedEv.mediaUrl = nextMedia;
  }

  const res = await applyServerOperation('SAVE_EVENT', { event: updatedEv });
  if (res && res.ok) {
    const list = (appState.events || []).filter(x => x.id !== id && !x.deletedAt);
    list.push(updatedEv);
    appState.events = sortEventsList(list);
    saveState(true, false);
    closeEventEditModal();
    renderEventsTab();
    openEventDrawer(id);
    showToast('Đã cập nhật thông tin sự kiện!', 'success');
  }
}

function openEventDrawer(eventId) {
  const ev = (appState.events || []).find(x => x.id === eventId);
  if (!ev) return;
  activeEventId = ev.id;
  const stMeta = getEventStatusMeta(ev.status);

  document.getElementById('eventDrawerId').value = ev.id;
  document.getElementById('eventDrawerTitle').textContent = ev.title || 'Chi tiết sự kiện';
  document.getElementById('eventTypeBadge').textContent = ev.type === 'long' ? 'Dài hạn' : 'Ngắn hạn';
  const stBadge = document.getElementById('eventStatusBadge');
  if (stBadge) {
    stBadge.textContent = stMeta.label;
    stBadge.className = `px-2 py-0.5 rounded-full text-xs font-bold ${stMeta.cls}`;
  }
  document.getElementById('eventDescription').textContent = ev.description || '';

  const isLong = ev.type === 'long';
  toggleEl('eventShortInfo', !isLong);
  toggleEl('eventLongInfo', isLong);
  const parts = Array.isArray(ev.participants) ? ev.participants : [];

  if (!isLong) {
    document.getElementById('eventDate').textContent = formatDateVN(ev.startDate);
    document.getElementById('eventTime').textContent = (ev.startTime || ev.endTime) ? `${ev.startTime || ''} - ${ev.endTime || ''}` : '—';
    document.getElementById('eventLocation').textContent = ev.location || '—';
    document.getElementById('eventCapacity').textContent = `${parts.length} TV`;
  } else {
    document.getElementById('eventStartDate').textContent = formatDateVN(ev.startDate);
    document.getElementById('eventEndDate').textContent = formatDateVN(ev.endDate);
    document.getElementById('eventLead').textContent = ev.lead || 'BCN';
    document.getElementById('eventLongCount').textContent = `${parts.length} TV`;
    const ms = Array.isArray(ev.milestones) ? ev.milestones : [];
    const doneCnt = ms.filter(m => m.done).length;
    const prog = document.getElementById('eventProgress');
    if (prog) { prog.max = Math.max(1, ms.length); prog.value = doneCnt; }
  }

  // Mốc deadline
  const dlList = document.getElementById('eventDeadlineList');
  const today = getLocalDateString();
  dlList.innerHTML = (ev.milestones || []).map(m => {
    const overdue = !m.done && m.date && m.date < today;
    return `<li class="${overdue ? 'ev-overdue' : ''}">${escapeHtml(m.title || 'Mốc')} — <strong>${escapeHtml(formatDateVN(m.date))}</strong> ${m.done ? '✓' : ''}</li>`;
  }).join('');

  // Kho phương tiện (chỉ Super Admin / Admin được thêm & chỉnh sửa)
  const safeMediaUrl = sanitizeSafeUrl(ev.mediaUrl || '');
  const mediaLinkBtn = document.getElementById('eventMediaLinkBtn');
  const mediaEmptyText = document.getElementById('eventMediaEmptyText');
  if (mediaLinkBtn && mediaEmptyText) {
    if (safeMediaUrl && /^https?:\/\//i.test(safeMediaUrl)) {
      mediaLinkBtn.href = safeMediaUrl;
      mediaLinkBtn.classList.remove('hidden');
      mediaEmptyText.classList.add('hidden');
    } else {
      mediaLinkBtn.href = '#';
      mediaLinkBtn.classList.add('hidden');
      mediaEmptyText.classList.remove('hidden');
    }
  }
  const canEditMedia = isSuperAdmin();
  toggleEl('eventMediaEditBox', canEditMedia);
  const mediaInp = document.getElementById('eventMediaUrlInput');
  if (mediaInp) mediaInp.value = ev.mediaUrl || '';

  // Trạng thái đăng ký của tôi
  const linked = findLinkedMemberForUser(appState.currentUser);
  const joined = Boolean(linked && parts.some(p => p.memberId === linked.id));
  const todayLocal = getLocalDateString();
  const isEventStarted = Boolean(ev.startDate && todayLocal >= ev.startDate);
  const canSelfUnregister = joined && ev.status === 'open' && (!isEventStarted || isSuperAdmin());
  const statusTextEl = document.getElementById('eventMyStatus');
  if (statusTextEl) {
    if (joined && ev.status === 'open' && isEventStarted && !isSuperAdmin()) {
      statusTextEl.textContent = 'Sự kiện đã bắt đầu — liên hệ Admin nếu cần hủy đăng ký.';
    } else {
      statusTextEl.textContent = joined ? 'Bạn đã đăng ký sự kiện này.' : 'Bạn chưa đăng ký sự kiện này.';
    }
  }
  toggleEl('btnEventRegister', !joined && ev.status === 'open');
  toggleEl('btnEventUnregister', canSelfUnregister);

  // Khu vực quản lý BCN/Admin
  const canMgr = canManageEvents();
  toggleEl('btnEditEvent', canMgr);
  const isAdmin = isSuperAdmin();
  toggleEl('eventDangerSection', isAdmin);
  toggleEl('eventManageSection', canMgr);
  toggleEl('eventAttendanceSection', canMgr || hasPerm('attendance'));
  toggleEl('eventFinishSection', canMgr && ev.status !== 'completed');

  if (canMgr) {
    const sel = document.getElementById('eventAddMember');
    const joinedIds = new Set(parts.map(p => p.memberId));
    const availMembers = (appState.members || [])
      .filter(m => !isMemberLockedStatus(m.memberType) && !joinedIds.has(m.id));
    sel.innerHTML = availMembers.length
      ? availMembers.map(m => `<option value="${escapeAttr(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.mssv)})</option>`).join('')
      : '<option value="">-- Tất cả TV đã có trong sự kiện --</option>';
    const addBtn = document.getElementById('btnEventAddMember');
    if (addBtn) {
      addBtn.disabled = availMembers.length === 0;
      addBtn.classList.toggle('opacity-50', availMembers.length === 0);
      addBtn.classList.toggle('cursor-not-allowed', availMembers.length === 0);
    }
  }

  // Clone template danh sách tham gia
  const pList = document.getElementById('eventParticipantList');
  const pTpl = document.getElementById('tplEventParticipant');
  pList.innerHTML = '';
  parts.forEach(p => {
    const node = pTpl.content.firstElementChild.cloneNode(true);
    node.setAttribute('data-member-id', p.memberId);
    node.querySelector('[data-field="name"]').textContent = p.name || p.memberId;
    node.querySelector('[data-field="role"]').textContent = `${p.role || 'Thành viên'} • ${p.mssv || ''}`;
    const rmBtn = node.querySelector('[data-act="event-remove-member"]');
    if (rmBtn && canMgr && ev.status !== 'completed') rmBtn.classList.remove('hidden');
    pList.appendChild(node);
  });

  // Clone template điểm danh
  const aList = document.getElementById('eventAttendanceList');
  const aTpl = document.getElementById('tplEventAttendance');
  aList.innerHTML = '';
  parts.forEach(p => {
    const node = aTpl.content.firstElementChild.cloneNode(true);
    node.setAttribute('data-member-id', p.memberId);
    node.querySelector('[data-field="name"]').textContent = p.name || p.memberId;
    node.querySelector('[data-field="status"]').value = p.attendanceStatus || 'ontime';
    node.querySelector('[data-field="excused"]').value = p.excused ? 'yes' : 'no';
    aList.appendChild(node);
  });

  // Chặn bấm nhầm Lưu điểm danh / Kết thúc khi chưa có người tham gia
  const isEmptyParts = parts.length === 0;
  ['btnEventSaveAttendance', 'btnEventFinish'].forEach(btnId => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.disabled = isEmptyParts;
    btn.classList.toggle('opacity-50', isEmptyParts);
    btn.classList.toggle('cursor-not-allowed', isEmptyParts);
    btn.title = isEmptyParts ? 'Cần có ít nhất 1 thành viên tham gia trước khi thao tác' : '';
  });

  // Hạng mục điểm P
  const pSel = document.getElementById('eventPointCategory');
  const pCats = (appState.settings.categories && appState.settings.categories.P) || [];
  pSel.innerHTML = pCats.map(c => `<option value="${escapeAttr(c.code)}">${escapeHtml(c.label)}</option>`).join('');
  const rew = ev.rewardPoints || {};
  pSel.value = rew.code || 'E';
  document.getElementById('eventPointValue').value = rew.points !== undefined ? rew.points : 2;

  const modal = document.getElementById('eventDrawerModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeEventDrawer() {
  const modal = document.getElementById('eventDrawerModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function saveEventAttendanceFromDrawer() {
  if (!activeEventId) return;
  const rows = document.querySelectorAll('#eventAttendanceList [data-member-id]');
  const records = Array.from(rows).map(row => ({
    memberId: row.getAttribute('data-member-id'),
    status: row.querySelector('[data-field="status"]').value,
    excused: row.querySelector('[data-field="excused"]').value === 'yes'
  }));
  const res = await applyServerOperation('SAVE_EVENT_ATTENDANCE', { eventId: activeEventId, records });
  if (res && res.ok) {
    renderEventsTab();
    openEventDrawer(activeEventId);
    showToast('Đã lưu điểm danh sự kiện!', 'success');
  }
}

function confirmFinishEventFromDrawer() {
  if (!activeEventId) return;
  const ev = (appState.events || []).find(x => x.id === activeEventId);
  if (!ev) return;
  const pointCode = document.getElementById('eventPointCategory').value || 'E';
  const points = Number(document.getElementById('eventPointValue').value) || 0;
  const eligible = (ev.participants || []).filter(p => p && p.attendanceStatus !== 'absent').length;
  openConfirmModal(
    'Kết thúc sự kiện & cộng điểm?',
    `Sự kiện "${ev.title}" sẽ cộng +${points}đ (${pointCode}) cho ${eligible} thành viên không vắng. Ai không đăng ký trước vẫn có thể thêm bù ở tab Nhập điểm.`,
    async () => {
      const res = await applyServerOperation('COMPLETE_EVENT', { eventId: activeEventId, pointCode, points });
      if (res && res.ok) {
        renderEventsTab();
        renderRanking();
        renderLogs();
        openEventDrawer(activeEventId);
        showToast(`Đã kết thúc sự kiện & cộng điểm cho ${(res.json && res.json.awardedCount) || 0} TV!`, 'success');
      }
    }
  );
}

function confirmPurgeEventFromDrawer() {
  if (!isSuperAdmin() || !activeEventId) {
    showToast('Chỉ tài khoản Admin mới có quyền xóa vĩnh viễn sự kiện.', 'error');
    return;
  }
  const ev = (appState.events || []).find(x => x.id === activeEventId);
  if (!ev) return;
  const cnt = Array.isArray(ev.participants) ? ev.participants.length : 0;

  openConfirmModal(
    'Xóa vĩnh viễn sự kiện?',
    `Xóa "${ev.title}" (${cnt} người đăng ký). Thao tác này không thể hoàn tác.`,
    async () => {
      const eventSnapshot = JSON.parse(JSON.stringify(ev));
      const deletedEvent = { ...eventSnapshot, deletedAt: new Date().toISOString() };
      const res = await applyServerOperation('SAVE_EVENT', { event: deletedEvent });
      if (res && res.ok) {
        appState.events = (appState.events || []).filter(x => x.id !== ev.id && !x.deletedAt);
        saveState(true, false);
        pushUndoOp({ type: 'PURGE_EVENT', event: eventSnapshot });
        if (mySessionOpUndoStack.length > 20) mySessionOpUndoStack.shift();
        updateGlobalUndoRedoUI();
        activeEventId = '';
        closeEventDrawer();
        renderEventsTab();
        showToast('Đã xóa vĩnh viễn sự kiện!', 'success', { showUndo: true });
      }
    }
  );
}

let delegatedEventsBound = false;
function setupDelegatedAppEvents() {
  if (delegatedEventsBound) return;
  delegatedEventsBound = true;

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');
    const id = el.getAttribute('data-id') || '';

    switch (act) {
      case 'member-detail':
        if (id) openMemberDetail(id);
        break;
      case 'profile-member-detail':
        closeProfileModal();
        if (id) openMemberDetail(id);
        break;
      case 'remove-avatar':
        removeProfileAvatar();
        break;
      case 'profile-change-pwd':
        closeProfileModal();
        openChangePasswordModal();
        break;
      case 'close-profile':
        closeProfileModal();
        break;
      case 'toggle-user-menu':
        toggleUserMenuPopover(e);
        break;
      case 'menu-profile':
        closeUserMenuPopover();
        openProfileModal();
        break;
      case 'menu-change-pwd':
        closeUserMenuPopover();
        openChangePasswordModal();
        break;
      case 'menu-pwa':
        closeUserMenuPopover();
        openPwaInstallModal();
        break;
      case 'menu-logout':
        closeUserMenuPopover();
        logoutUser();
        break;
      case 'open-login':
        openLoginModal();
        break;
      case 'close-kpi':
        closeKpiPanel();
        break;
      case 'delete-log':
        if (id) confirmDeleteLogEntry(id);
        break;
      case 'logs-page':
        changeLogsPage(Number(el.getAttribute('data-arg')) || 0);
        break;
      case 'toggle-scoring-member':
        if (id) toggleScoringMember(id);
        break;
      case 'toggle-member-flag': {
        const flag = el.getAttribute('data-flag');
        if (id && flag) toggleMemberFlag(id, flag);
        break;
      }
      case 'edit-member':
        if (id) openMemberDrawer('edit', id);
        break;
      case 'purge-member':
        if (id) openPurgeMemberModal(id);
        break;
      case 'delete-member':
        if (id) confirmDeleteMember(id);
        break;
      case 'set-att-status': {
        const st = el.getAttribute('data-status');
        if (id && st) setAttStatus(id, st);
        break;
      }
      case 'att-excused':
        if (id) updateAttField(id, 'excused', el.getAttribute('data-val') === 'true');
        break;
      case 'edit-att-session':
        if (id) startEditAttendanceSession(id);
        break;
      case 'delete-att-session':
        if (id) confirmDeleteAttendanceSession(id);
        break;
      case 'edit-account':
        if (id) openAccountModal(id);
        break;
      case 'reset-acc-pwd':
        if (id) resetMemberPasswordToDefault(id);
        break;
      case 'toggle-acc-active':
        if (id) toggleAccountActive(id);
        break;
      case 'delete-account':
        if (id) confirmDeleteAccount(id);
        break;
      case 'apply-theme-color': {
        const col = el.getAttribute('data-color');
        if (col) applyCustomPrimaryColor(col);
        break;
      }
      case 'toggle-cat': {
        const grp = el.getAttribute('data-group');
        const code = el.getAttribute('data-code');
        if (grp && code) toggleCategoryEnabled(grp, code);
        break;
      }
      case 'edit-cat': {
        const grp = el.getAttribute('data-group');
        const code = el.getAttribute('data-code');
        if (grp && code) openEditCategoryModal(grp, code);
        break;
      }
      case 'delete-cat': {
        const grp = el.getAttribute('data-group');
        const code = el.getAttribute('data-code');
        if (grp && code) confirmDeleteCategory(grp, code);
        break;
      }
      case 'delete-rule':
        if (id) deleteRuleSection(id);
        break;
      case 'save-rule':
        if (id) saveRuleSection(id);
        break;
      case 'fund-copy-stk':
        copyTextToClipboard(el.getAttribute('data-val') || '', 'Đã sao chép số tài khoản!');
        break;
      case 'fund-copy-note':
        copyTextToClipboard(el.getAttribute('data-val') || '', 'Đã sao chép nội dung chuyển khoản!');
        break;
      case 'fund-open-pay-modal':
        openFundBankPayModal();
        break;
      case 'fund-open-pay-modal-reminder':
        openFundBankPayModal({ defaultAll: false });
        break;
      case 'fund-pay-mode':
        setFundBankPayMode(el.getAttribute('data-val') || 'single');
        break;
      case 'msheet-dues':
        closeMobileMoreSheet();
        openFundBankPayModal();
        break;
      case 'fund-save-qr':
        saveFundQrImage(el.getAttribute('data-val') || '');
        break;
      case 'member-tab':
        switchMemberTab(el.getAttribute('data-val') || 'points');
        break;
      case 'fund-goto-config':
        switchFundSubtab('config');
        break;
      case 'fund-mark-paid':
        if (id) markSingleFundMemberPaid(id);
        break;
      case 'fund-unmark-paid':
        if (id) confirmDeleteFundTx(id, true);
        break;
      case 'fund-toggle-exempt':
        if (id) toggleFundMemberExempt(id, el.getAttribute('data-val') === 'true');
        break;
      case 'fund-quick-amt': {
        const amtInp = document.getElementById('fundTxAmount');
        if (amtInp) amtInp.value = el.getAttribute('data-amt') || '20000';
        break;
      }
      case 'fund-edit-tx':
        if (id) openFundTxModal('in', id);
        break;
      case 'fund-delete-tx':
        if (id) confirmDeleteFundTx(id, false);
        break;
      case 'fund-view-receipt':
        if (id) openFundReceiptModal(id);
        break;
      case 'fund-ledger-page':
        changeFundLedgerPage(Number(el.getAttribute('data-arg')) || 0);
        break;
      case 'public-fund-log-page':
        changePublicFundLogPage(Number(el.getAttribute('data-arg')) || 0);
        break;
      case 'event-filter':
        activeEventFilter = el.getAttribute('data-filter') || 'all';
        document.querySelectorAll('#tab-events [data-act="event-filter"]').forEach(b => {
          b.classList.toggle('subtab-active-theme', (b.getAttribute('data-filter') || 'all') === activeEventFilter);
        });
        renderEventsTab();
        break;
      case 'event-open':
        if (id) openEventDrawer(id);
        break;
      case 'event-close':
        closeEventDrawer();
        break;
      case 'event-create':
        promptCreateEvent();
        break;
      case 'event-register':
        if (activeEventId) {
          applyServerOperation('JOIN_EVENT', { eventId: activeEventId }).then(r => {
            if (r && r.ok) { renderEventsTab(); openEventDrawer(activeEventId); showToast('Đã đăng ký tham gia sự kiện!', 'success'); }
          });
        }
        break;
      case 'event-unregister':
        if (activeEventId) {
          const evUnreg = (appState.events || []).find(x => x.id === activeEventId);
          const isStartedUnreg = Boolean(evUnreg && evUnreg.startDate && getLocalDateString() >= evUnreg.startDate);
          if (isStartedUnreg && !isSuperAdmin()) {
            showToast('Sự kiện đã bắt đầu (từ 00:00 ngày diễn ra). Chỉ Admin hoặc Super Admin mới có thể hủy.', 'error');
            break;
          }
          applyServerOperation('LEAVE_EVENT', { eventId: activeEventId }).then(r => {
            if (r && r.ok) { renderEventsTab(); openEventDrawer(activeEventId); showToast('Đã hủy đăng ký sự kiện.', 'info'); }
          });
        }
        break;
      case 'event-add-member': {
        const memSel = document.getElementById('eventAddMember');
        const roleInp = document.getElementById('eventAddRole');
        const mid = memSel ? memSel.value : '';
        if (activeEventId && mid) {
          applyServerOperation('ADMIN_UPDATE_EVENT_MEMBERS', {
            eventId: activeEventId,
            addMemberIds: [mid],
            role: (roleInp && roleInp.value.trim()) || 'Thành viên'
          }).then(r => {
            if (r && r.ok) {
              if (roleInp) roleInp.value = '';
              renderEventsTab();
              openEventDrawer(activeEventId);
              showToast('Đã thêm thành viên vào sự kiện!', 'success');
            }
          });
        }
        break;
      }
      case 'event-remove-member': {
        const row = el.closest('[data-member-id]');
        const mid = row ? row.getAttribute('data-member-id') : '';
        if (activeEventId && mid) {
          applyServerOperation('ADMIN_UPDATE_EVENT_MEMBERS', {
            eventId: activeEventId,
            removeMemberIds: [mid]
          }).then(r => {
            if (r && r.ok) { renderEventsTab(); openEventDrawer(activeEventId); showToast('Đã xóa thành viên khỏi sự kiện.', 'info'); }
          });
        }
        break;
      }
      case 'event-save-attendance':
        saveEventAttendanceFromDrawer();
        break;
      case 'event-finish':
        confirmFinishEventFromDrawer();
        break;
      case 'event-purge':
        confirmPurgeEventFromDrawer();
        break;
      case 'event-edit-open':
        openEventEditModal();
        break;
      case 'event-save-media':
        if (isSuperAdmin() && activeEventId) {
          const evM = (appState.events || []).find(x => x.id === activeEventId);
          const inpM = document.getElementById('eventMediaUrlInput');
          if (!evM || !inpM) break;
          const nextUrl = inpM.value.trim();
          if (nextUrl && !/^https?:\/\//i.test(nextUrl)) {
            showToast('Link Kho phương tiện phải bắt đầu bằng http:// hoặc https://', 'error');
            break;
          }
          const updatedEv = { ...evM, mediaUrl: nextUrl };
          applyServerOperation('SAVE_EVENT', { event: updatedEv }).then(r => {
            if (r && r.ok) {
              const idx = (appState.events || []).findIndex(x => x.id === activeEventId);
              if (idx >= 0) appState.events[idx] = updatedEv;
              saveState(true, false);
              openEventDrawer(activeEventId);
              showToast('Đã lưu link Kho phương tiện!', 'success');
            }
          });
        } else {
          showToast('Chỉ Admin hoặc Super Admin mới có quyền chỉnh sửa link Kho phương tiện.', 'error');
        }
        break;
      case 'mnav-tab': {
        const t = el.getAttribute('data-tab');
        if (t) switchTab(t);
        break;
      }
      case 'mnav-profile':
        openProfileModal();
        break;
      case 'mnav-more':
        openMobileMoreSheet();
        break;
      case 'msheet-tab': {
        const t = el.getAttribute('data-tab');
        closeMobileMoreSheet();
        if (t) switchTab(t);
        break;
      }
      case 'msheet-profile':
        closeMobileMoreSheet();
        openProfileModal();
        break;
      case 'msheet-pwa':
        closeMobileMoreSheet();
        openPwaInstallModal();
        break;
      case 'msheet-changepwd':
        closeMobileMoreSheet();
        openChangePasswordModal();
        break;
      case 'msheet-quicksearch':
        closeMobileMoreSheet();
        openQuickSearchModal();
        break;
      default:
        break;
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change-act]');
    if (!el) return;
    const act = el.getAttribute('data-change-act');
    if (act === 'upload-avatar') {
      handleAvatarUpload(e);
    } else if (act === 'toggle-scoring-member') {
      const id = el.getAttribute('data-id');
      if (id) toggleScoringMember(id);
    } else if (act === 'toggle-fund-batch-member') {
      const id = el.getAttribute('data-id');
      if (id) toggleFundBatchMember(id);
    } else if (act === 'toggle-history-privacy') {
      togglePersonalHistoryPrivacy(el.checked);
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input-act]');
    if (!el) return;
    const act = el.getAttribute('data-input-act');
    if (act === 'att-field') {
      const id = el.getAttribute('data-id');
      const field = el.getAttribute('data-field');
      if (id && field) updateAttField(id, field, el.value);
    }
  });
}

function initApp() {
  initDarkMode();
  protectToolbarsFromNoelBadge();
  loadState();
  refreshBaselinePartHashes();
  applyThemeAndBranding();
  populateLogMemberFilter();
  updateAuthUI();
  renderRanking();
  renderLogs();
  renderRulesTab();
  switchTab('ranking');


  setupDelegatedAppEvents();

  const qsBox = document.getElementById('quickSearchResults');
  if (qsBox) {
    qsBox.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-qs-type]');
      if (!btn) return;
      const t = btn.getAttribute('data-qs-type');
      closeQuickSearchModal();
      if (t === 'member') {
        const mid = btn.getAttribute('data-qs-id');
        if (mid) openMemberDetail(mid);
      } else if (t === 'log') {
        const noteQ = btn.getAttribute('data-qs-note') || '';
        switchTab('logs');
        const inp = document.getElementById('logFilterSearch');
        if (inp) inp.value = noteQ;
        resetLogsPaginationAndRender();
      } else if (t === 'nav') {
        const key = btn.getAttribute('data-qs-nav') || '';
        if (key.startsWith('tab:')) switchTab(key.slice(4));
        else if (key === 'profile') openProfileModal();
        else if (key === 'darkmode') toggleDarkMode();
      }
    });
  }

  const confirmOkBtn = document.getElementById('confirmOkBtn');
  if (confirmOkBtn) {
    confirmOkBtn.addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });
  }

  // Close popover on outside click
  document.addEventListener('click', (e) => {
    const authArea = document.getElementById('headerAuthArea');
    if (authArea && !authArea.contains(e.target)) {
      closeUserMenuPopover();
      closeToolsMenuPopover();
    }
    const toolsWrap = document.getElementById('toolsMenuWrapper');
    if (toolsWrap && !toolsWrap.contains(e.target)) {
      closeToolsMenuPopover();
    }
  });

  const modalCloseMap = {
    changePasswordModal: closeChangePasswordModal,
    memberModal: closeMemberModal,
    editCategoryModal: closeEditCategoryModal,
    confirmModal: closeConfirmModal,
    pwaInstallModal: closePwaInstallModal,
    purgeMemberModal: closePurgeMemberModal,
    memberDrawerModal: closeMemberDrawer,
    accountFormModal: closeAccountModal,
    mobileMoreSheet: closeMobileMoreSheet,
    profileModal: closeProfileModal,
    quickSearchModal: closeQuickSearchModal,
    newYearModal: closeNewYearModal,
    fundTxModal: closeFundTxModal,
    fundReceiptModal: closeFundReceiptModal,
    fundReminderModal: closeFundReminderModal,
    fundBankPayModal: closeFundBankPayModal,
    eventDrawerModal: closeEventDrawer
  };

  Object.keys(modalCloseMap).forEach(id => {
    const modal = document.getElementById(id);
    if (modal) {
      modal.addEventListener('click', e => {
        if (e.target === modal) modalCloseMap[id]();
      });
    }
  });

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
      e.preventDefault();
      openQuickSearchModal();
      return;
    }
    if (e.key === 'Escape') {
      Object.entries(modalCloseMap).forEach(([id, fn]) => {
        if (id === 'changePasswordModal' && forcedPasswordChangeActive) return;
        fn();
      });
      closeUserMenuPopover();
      closeToolsMenuPopover();
    }
  });

  updateCloudSyncUI('ok');
  const existingTok = getSessionTokenData();
  if (!existingTok) {
    openLoginModal();
    fetchPublicBrandingForGate();
  } else if (existingTok.mustChangePassword) {
    appState.currentUser = appState.currentUser || { username: existingTok.username, displayName: existingTok.username };
    openChangePasswordModal(true);
  } else if (getCloudApiUrl()) {
    loadNoelEffectAfterAuth();
    syncFromCloud(false);
  }

  const handleResumeSync = () => {
    if (appState.currentUser && !forcedPasswordChangeActive && getCloudApiUrl() && !isCloudSyncing) {
      setStaleState(true);
      syncFromCloud(false);
    }
  };

  document.addEventListener('visibilitychange', () => { if (!document.hidden) handleResumeSync(); });
  window.addEventListener('focus', handleResumeSync);
  window.addEventListener('online', handleResumeSync);

  setInterval(() => {
    if (appState.currentUser && getCloudApiUrl() && !document.hidden && !isCloudSyncing) {
      syncFromCloud(false);
    }
  }, 90000);
}

if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.protocol === 'http:')) {
  window.addEventListener('load', () => {
    const swUrl = new URL('./service-worker.js', window.location.href).href;
    navigator.serviceWorker.register(swUrl).catch((err) => {
      console.warn('Service worker registration skipped:', err);
    });
  });
}

document.addEventListener('DOMContentLoaded', initApp);
