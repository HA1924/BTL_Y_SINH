# Pulse Oximeter Monitor — web

@AGENTS.md

Bài tập lớn môn Y Sinh (sản phẩm học tập, không phải thiết bị y tế). Thiết bị đo SpO₂ và nhịp mạch (PR) dùng ESP32 + MAX30102, chạy pin. Thư mục này là phần web. Chỉ có một người dùng và một thiết bị. Máy dev chạy Windows (PowerShell).

## Stack (đã chốt)
Next.js 16 (App Router, TypeScript) · Tailwind v4 · Recharts · exceljs · tsx.
- Next 16 dùng `proxy.ts` thay cho `middleware.ts`. Đọc `node_modules/next/dist/docs/` trước khi dùng API Next.
- Chỉ dùng các dependency trên và `@tailwindcss/postcss`. Cần thêm gói nào khác thì **hỏi trước**.

## Cấu trúc
- `lib/store.ts`: interface `Store`. Bản local ghi nối tiếp vào `data/readings.ndjson` và giữ chỉ mục trong RAM. `computeAlerts()` cũng nằm ở đây.
- `lib/auth.ts`: interface `Auth`. Một tài khoản lấy từ env; phiên lưu trong cookie httpOnly ký HMAC (Web Crypto), hết hạn sau 7 ngày.
- `lib/format.ts`: helper dùng được ở client: giờ VN, nhãn cảnh báo.
- `proxy.ts`: chặn mọi trang và API khi chưa đăng nhập, trừ `/login`, `/api/auth/login`, `/api/ingest`, file tĩnh.
- `app/(app)/`: các trang `/` (Theo dõi), `/alerts`, `/export`, `/report` (phiếu kết quả, in ra PDF bằng lệnh in của trình duyệt). Trang `app/login/` nằm riêng.
- `app/api/`: `ingest`, `auth/login`, `auth/logout`, `latest`, `readings?range=1h|24h`, `alerts`, `export?from&to`, `report?from&to` (ISO8601, tối đa 24 giờ).
- Sóng mạch PPG trực tiếp: firmware POST `/api/wave` mỗi giây (`X-Device-Key`, `{fs:25, s:[...]}`, trả 204); `lib/wave.ts` chỉ giữ ~20 giây trong RAM, không ghi file; `components/PpgWave.tsx` vẽ canvas, phát lại trễ 1,5 giây. Proxy cho POST `/api/wave` đi qua không cần đăng nhập, GET thì cần.
- `/calibration` + `app/api/calibration` (GET, `?format=csv`, POST, DELETE `?id=`): thu điểm hiệu chuẩn, lưu ở `data/calibration.ndjson`. Chỉ cho lưu khi `lib/calibration.ts` `summarizeWindow()` báo sẵn sàng (trực tuyến, có ngón tay, ≥ 2 bản ghi có `r`, chất lượng ≥ 0,5, R dao động ≤ 10% trong 15 giây).
- `/model` + `app/api/model` + `lib/model.ts` `analyze()`: kết quả hiệu chuẩn tính lại từ `data/calibration.ndjson` (so sánh công thức cũ, hiệu chỉnh hệ số chặn, hồi quy 2 hệ số, đoán bằng trung bình; kiểm tra bỏ từng người; theo từng người; sai số PR). `FW_A`, `FW_B` trong `lib/model.ts` phải khớp `SPO2_A`, `SPO2_B` trong firmware.
- Phiếu kết quả: chỉ logo trường, không có mục kết luận y khoa, thông tin người đo không lưu; ghi "Sinh viên thực hiện: Dương Hoàng Anh, Phạm Đức Hảo". Kế hoạch tiếp theo xem `PLAN_2.0.md`.
- `scripts/mock-device.ts` (`npm run mock`, `--backfill=7`), `scripts/selftest.ts` (`npm run selftest`).

## Quy tắc nghiệp vụ
- ESP32 gửi `POST /api/ingest` mỗi 5 giây, header `X-Device-Key`. Payload: `device_id, ts (ISO8601), pr, spo2, battery_v, battery_pct, signal_quality (0–1), finger`.
  - Sai khóa trả 401, dữ liệu sai trả 400.
  - Kiểm tra pr 30–220 và spo2 70–100 chỉ khi `finger=true`.
  - Trường tùy chọn `r` (0–5, tỉ số R thô) và `pi` (0–100, %) dùng cho hiệu chuẩn SpO₂ bằng hồi quy tuyến tính (PLAN_2.0.md, phương án A).
- Trực tuyến nghĩa là có bản ghi trong 15 giây gần nhất.
- Các loại cảnh báo:
  - SpO₂ < 92% hoặc PR ngoài 50–120, kéo dài trên 10 giây.
  - Pin < 20%.
  - Mất kết nối: không có bản ghi quá 15 giây.
- Múi giờ hiển thị và xuất file: Asia/Ho_Chi_Minh.
- File Excel có 2 sheet "Du lieu" và "Canh bao"; khoảng tối đa 31 ngày.
- ML (hồi quy tuyến tính) đã xong: 80 điểm / 5 người, SpO₂ tham chiếu 96–100%. Firmware dùng `SpO₂ = 108,9 − 25·R` (chỉ hiệu chỉnh hệ số chặn; hệ số góc giữ theo tài liệu vì dữ liệu không đủ rộng). MAE 1,47% → 0,99%; PR sai 1,95 bpm. Không tạo dữ liệu giả cho hiệu chuẩn; dữ liệu mô phỏng (nếu có) phải tách file và ghi nhãn rõ.
- Chưa làm: nhiệt độ.
- Phần cứng (firmware `firmware/pulse_oximeter/`): MAX30102 I2C 21/22, LCD ILI9341 song song 8 bit, pin 2S 18650 qua cầu chia 100k/33k vào GPIO34 (6,6–8,4 V, % làm mượt EMA), còi chủ động qua S8050 ở GPIO25, LED cảnh báo GPIO33. Chưa có nút tắt còi.

## Giao diện
- Bám template trong `design/` (anh1 = dashboard, anh2 = xuất dữ liệu, anh3 = cảnh báo). Không tự đổi bố cục, màu hay font.
  - Màu: header và sidebar navy `#0b1224`, nút xanh `#2f6bff`, nền trang `#f1f5fb`.
  - Thẻ trắng bo góc 20px, font Plus Jakarta Sans.
- Logo: dùng nguyên file `public/logo.png` (chép từ `design/UTC logo.png`) (không sửa, không cắt), đặt trong khung trắng bo góc, hiển thị bằng `next/image`.
  - Cao 40px trên header, 80px trên trang login. Ở 375px ẩn tên trường.
- Toàn bộ chữ trên giao diện bằng tiếng Việt.
- Dòng chú thích cố định "Thiết bị phục vụ học tập, không dùng để chẩn đoán y tế."
- Chữ "chẩn đoán" không được xuất hiện ở bất kỳ chỗ nào khác.
- Biểu đồ: hai biểu đồ riêng cho PR và SpO₂, **không dùng hai trục Y**.
- Phải hiển thị tốt ở 375px và 1440px.

## Ràng buộc
- Giai đoạn này chỉ chạy localhost, **chưa dùng Supabase**. Sau này chuyển sang Vercel + Supabase bằng cách viết bản cài đặt mới cho `Store` và `Auth`; giao diện không phải sửa.
- Không thêm tính năng ngoài yêu cầu: đăng ký, quên mật khẩu, dark mode, đa thiết bị.
- Không ghi secret thật vào code, tài liệu hay log. Secret chỉ để trong `.env.local` (đã gitignore).
- Chỉ sửa trong `web/`. Không đụng `ml/`, `hardware/`, `docs/`. Firmware nằm trong `web/firmware/`: sửa được khi người dùng yêu cầu; không biên dịch được ở máy này nếu thiếu `secrets.h`.
- Hỏi trước khi xóa file hoặc thêm dependency.

## Kiểm tra trước khi báo xong
`npm run build` và `npm run selftest` phải pass. Thử API bằng `curl.exe` (không dùng alias `curl` của PowerShell).

Hướng dẫn chạy xem `RUN.md`, đưa lên GitHub xem `GIT.md`.
