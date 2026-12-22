// Cấu hình biên dịch CSS tĩnh (thay cho Tailwind CDN).
module.exports = {
  content: ['./index.html', './app.js'],
  theme: { extend: { fontFamily: { sans: ['"Be Vietnam Pro"', 'Inter', 'system-ui', 'sans-serif'] } } }
};
