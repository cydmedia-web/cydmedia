#!/usr/bin/env bash
# Chạy lại mỗi khi sửa index.html hoặc app.js có thêm class Tailwind mới.
# Cần Node.js:  npm i -D tailwindcss@3.4.17   (chỉ lần đầu)
echo '@tailwind base;@tailwind components;@tailwind utilities;' > .tw-in.css
npx tailwindcss -c tailwind.config.js -i .tw-in.css -o tw.css --minify && rm -f .tw-in.css
