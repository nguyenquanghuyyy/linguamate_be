# LinguaMate Backend (`linguamate_be`)

Backend API cho **LinguaMate – AI Language Learning Companion**, xây dựng theo kiến trúc **Modular Monolith** bằng **NestJS + TypeScript + PostgreSQL + Prisma ORM**.

---

## 1. Công nghệ sử dụng

- **Runtime & Framework:** Node.js (≥ 20), NestJS 11, TypeScript
- **Database & ORM:** PostgreSQL 16, Prisma ORM v6
- **Xác thực & Bảo mật:** JWT (HttpOnly Cookie + Bearer), Argon2id, Helmet, Rate Limiting (`@nestjs/throttler`), RBAC (`LEARNER` / `ADMIN`)
- **Xử lý âm thanh & AI:**
  - `ffmpeg-static` (local) / `ffmpeg` (Docker Alpine): chuẩn hóa audio ghi âm trình duyệt sang **WAV PCM 16-bit, 16 kHz, Mono, ≤ 30 giây**
  - **Azure AI Speech Pronunciation Assessment (`en-US`):** đánh giá phát âm (nguồn điểm số duy nhất)
  - **Google Gemini API:** giải thích lỗi phát âm bằng tiếng Việt dựa trên kết quả Azure

---

## 2. Yêu cầu môi trường

- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- **PostgreSQL 16** (cài trực tiếp hoặc chạy qua **Docker Desktop**)
- **Git**

---

## 3. Hướng dẫn cài đặt từng bước (Local)

### Bước 1: Clone mã nguồn và cài đặt thư viện
```powershell
git clone https://github.com/nguyenquanghuyyy/linguamate_be.git
cd linguamate_be
npm install
```

### Bước 2: Khởi động PostgreSQL 16
Nếu dùng Docker, bạn có thể tạo nhanh một container PostgreSQL 16:
```powershell
docker run --name linguamate-postgres `
  -e POSTGRES_USER=postgres `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=linguamate `
  -p 5432:5432 -d postgres:16-alpine
```
*(Nếu bạn đã có PostgreSQL 16 chạy sẵn trên máy, chỉ cần tạo database tên `linguamate` và cập nhật `DATABASE_URL` ở Bước 3.)*

### Bước 3: Cấu hình biến môi trường (`.env`)
Sao chép file mẫu `.env.example` thành `.env`:
```powershell
Copy-Item .env.example .env
```
Mở `.env` và kiểm tra/điền các biến chính:

| Biến môi trường | Bắt buộc | Mô tả |
|---|---|---|
| `NODE_ENV` | Có | `development` (local) hoặc `production` |
| `PORT` | Có | Cổng chạy API (mặc định `4000`) |
| `CORS_ORIGIN` | Có | URL Frontend được phép gọi API (local: `http://localhost:3000`) |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL (`postgresql://postgres:postgres@localhost:5432/linguamate?schema=public`) |
| `JWT_ACCESS_SECRET` | Có | Chuỗi bí mật ký Access Token (≥ 16 ký tự ở local, ≥ 32 ký tự ở production) |
| `JWT_REFRESH_SECRET` | Có | Chuỗi bí mật ký Refresh Token (khác `JWT_ACCESS_SECRET`) |
| `COOKIE_SECURE` | Có | `false` trên `http://localhost`, `true` trên HTTPS production |
| `AZURE_SPEECH_KEY` | Khi chấm phát âm live | API Key từ Azure AI Speech (để trống nếu chỉ chạy local test các phân hệ khác) |
| `AZURE_SPEECH_REGION` | Khi chấm phát âm live | Region của Azure Speech (ví dụ `southeastasia`, `eastus`) |
| `GEMINI_API_KEY` | Khi dùng AI giải thích live | API Key từ Google AI Studio |
| `DAILY_PRONUNCIATION_LIMIT` | Tùy chọn | Giới hạn lượt chấm phát âm/tài khoản/ngày (mặc định `20`) |
| `DAILY_GEMINI_EXPLANATION_LIMIT` | Tùy chọn | Giới hạn lượt giải thích Gemini/tài khoản/ngày (mặc định `30`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Tùy chọn | Nếu điền, `npm run prisma:seed` tự tạo tài khoản `ADMIN` |

> **Bảo mật:** Không bao giờ commit file `.env` lên GitHub.

### Bước 4: Tạo Prisma Client, chạy Migration và Seed dữ liệu
```powershell
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
```
Lệnh `npm run prisma:seed` chạy an toàn nhiều lần (idempotent) và nạp sẵn:
- **60 câu mẫu luyện phát âm** tiếng Anh Mỹ (`en-US`)
- **4 chủ điểm → 8 chủ đề → 64 từ vựng** tiếng Anh Mỹ (`en-US`)
- **4 nhóm → 12 bài học ngữ pháp + 48 bài tập** (Trắc nghiệm, Điền từ, Sửa lỗi)

---

## 4. Cách chạy ứng dụng

### Chế độ phát triển (Development – tự reload khi sửa code)
```powershell
npm run start:dev
```
API chạy tại: `http://localhost:4000`

Kiểm tra nhanh tình trạng máy chủ và kết nối PostgreSQL:
- Mở trình duyệt tới `http://localhost:4000/api/health`
- Kết quả mong đợi:
  ```json
  { "status": "ok", "service": "linguamate-api", "database": "up" }
  ```

### Chế độ Production (Local / Docker)
```powershell
npm run build
npm run start:prod
```
Hoặc chạy bằng `Dockerfile` có sẵn (đã tích hợp sẵn `ffmpeg` cho xử lý audio):
```powershell
docker build -t linguamate-api .
docker run -p 4000:4000 --env-file .env linguamate-api
```

---

## 5. Kích hoạt tài khoản Quản trị viên (`ADMIN`)

Không hardcode mật khẩu Admin trong mã nguồn. Bạn có 2 cách kích hoạt:

1. **Cách 1 (Khuyên dùng – Nâng quyền tài khoản đã đăng ký trên web):**
   ```powershell
   npm run admin:promote -- email-cua-ban@example.com
   ```
   Sau đó **Đăng xuất** và **Đăng nhập lại** trên Frontend để nhận token mang vai trò `ADMIN`.
2. **Cách 2 (Qua `.env`):** Điền `ADMIN_EMAIL` và `ADMIN_PASSWORD` (≥ 8 ký tự) vào `.env`, rồi chạy `npm run prisma:seed`.

---

## 6. Kiểm thử & Chất lượng mã nguồn

```powershell
# Kiểm tra kiểu TypeScript
npm run typecheck

# Kiểm tra quy chuẩn ESLint
npm run lint

# Build production
npm run build

# Chạy toàn bộ Unit Test
npm test -- --runInBand

# Chạy toàn bộ Integration / E2E Test (cần PostgreSQL đang chạy)
npm run test:e2e -- --runInBand
```

---

## 7. Các nhóm API chính

- `/api/health` — Kiểm tra tình trạng API & Database
- `/api/auth/*`, `/api/users/*` — Đăng ký, đăng nhập, refresh token, đăng xuất, hồ sơ, đổi mật khẩu
- `/api/sample-sentences/*` — Danh sách & chi tiết 60 câu mẫu phát âm
- `/api/pronunciation/*` — Ghi âm chấm điểm Azure AI Speech & gọi giải thích Gemini tiếng Việt + retry độc lập
- `/api/learning-history/*`, `/api/dashboard/*` — Lịch sử luyện tập & thống kê tiến bộ ngày/tuần/tháng
- `/api/vocabulary/*` — Cây chủ đề, chi tiết từ, yêu thích, Flashcards, Quiz & **Spaced Repetition 8 bậc** (`/srs/summary`, `/srs/session`)
- `/api/grammar/*` — Cây nhóm/bài học ngữ pháp, lý thuyết, bài tập 3 dạng & chấm điểm kèm giải thích
- `/api/admin/*` — Quản trị nội dung (bắt buộc vai trò `ADMIN`)

---

## 8. Triển khai Production (Render + Neon PostgreSQL)

1. Tạo database trên **Neon PostgreSQL** và lấy `DATABASE_URL` (có `?sslmode=require`).
2. Tạo Web Service trên **Render** kết nối repo `linguamate_be`, chọn Runtime **Docker** (dùng sẵn `Dockerfile`).
3. Khai báo toàn bộ biến môi trường (với `NODE_ENV=production`, `COOKIE_SECURE=true`, `CORS_ORIGIN=https://<domain-vercel>`, JWT secrets ngẫu nhiên ≥ 32 ký tự).
4. Container khi khởi động sẽ tự chạy `prisma migrate deploy` và `seed` idempotent trước khi mở cổng.
