# BÁO CÁO NGHIỆM THU: ERD HỆ THỐNG & ĐÁNH GIÁ DỊCH VỤ AZURE AI SPEECH – GOOGLE GEMINI LIVE API

- **Dự án:** LinguaMate – AI Language Learning Companion
- **Cơ sở dữ liệu:** PostgreSQL 16 + Prisma ORM (`20 bảng`, `12 enum` – nguồn chuẩn tại [`prisma/schema.prisma`](../prisma/schema.prisma) và SQL xuất chuẩn tại [`docs/erd/linguamate_schema.sql`](./erd/linguamate_schema.sql))
- **Mã chạy thử độc lập:**
  - Azure AI Speech: [`scripts/smoke-azure-speech.mjs`](../scripts/smoke-azure-speech.mjs)
  - Google Gemini Live API: [`scripts/smoke-gemini-live.mjs`](../scripts/smoke-gemini-live.mjs)
  - Tệp âm thanh giọng đọc mẫu `en-US` đi kèm: [`scripts/sample-en-us.wav`](../scripts/sample-en-us.wav)
- **Cam kết bảo mật:** **Không có bất kỳ khóa API nào nằm trong repo.** Toàn bộ bí mật (`AZURE_SPEECH_KEY`, `GEMINI_API_KEY`) chỉ được nạp từ `.env` (đã nằm trong `.gitignore`); repo chỉ cung cấp mẫu trống tại [`.env.example`](../.env.example).

---

## PHẦN 1. SƠ ĐỒ ERD CƠ SỞ DỮ LIỆU (1 ERD TỔNG QUAN + 5 ERD TÁCH RIÊNG)

### 1.0. ERD Tổng quan toàn hệ thống (20 bảng – 5 nhóm nghiệp vụ)

![ERD Tổng quan hệ thống LinguaMate](./erd/images/00_erd_tong_quan.jpg)

---

### 1.1. ERD Nhóm 1 – Người dùng & Tài khoản (`users`, `refresh_sessions`, `daily_usage_quotas`)

![ERD Nhóm Người dùng và Tài khoản](./erd/images/01_tai_khoan.jpg)

---

### 1.2. ERD Nhóm 2 – Nội dung học (`sample_sentences`, `vocabulary_*`, `grammar_*` – 7 bảng)

![ERD Nhóm Nội dung học](./erd/images/02_noi_dung_hoc.jpg)

---

### 1.3. ERD Nhóm 3 – Lượt luyện tập (`pronunciation_attempts`, `vocabulary_quiz_attempts`, `grammar_exercise_attempts`)

![ERD Nhóm Lượt luyện tập](./erd/images/03_luot_luyen.jpg)

---

### 1.4. ERD Nhóm 4 – Hội thoại giọng nói AI & Gia sư AI (`voice_conversation_*`, `ai_tutor_*`)

![ERD Nhóm Hội thoại AI](./erd/images/04_hoi_thoai.jpg)

---

### 1.5. ERD Nhóm 5 – Tiến độ học tập (`learning_activities`, `user_word_progresses`, `user_grammar_progresses`)

![ERD Nhóm Tiến độ học tập](./erd/images/05_tien_do.jpg)

---

## PHẦN 2. HƯỚNG DẪN MENTOR KIỂM THỬ & KẾT QUẢ GỌI THỬ THỰC TẾ 2 DỊCH VỤ

Mentor có thể kiểm thử 2 dịch vụ (**Azure AI Speech** và **Google Gemini Live API**) theo **1 trong 2 cách** dưới đây sau khi sao chép `.env.example` thành `.env` và điền API key vào `apps/api/.env`:

```env
AZURE_SPEECH_KEY="<điền_key_azure_của_bạn>"
AZURE_SPEECH_REGION="southeastasia"
GEMINI_API_KEY="<điền_key_gemini_của_bạn>"
GEMINI_LIVE_MODEL="models/gemini-3.8-live"
```

---

### Cách 1: Kiểm thử nhanh bằng dòng lệnh (dùng tệp giọng đọc mẫu có sẵn)

- **Cách hoạt động:** 2 tệp script [`scripts/smoke-azure-speech.mjs`](../scripts/smoke-azure-speech.mjs) và [`scripts/smoke-gemini-live.mjs`](../scripts/smoke-gemini-live.mjs) chạy độc lập bằng **Node.js ≥ 22** (không cần bật Database hay NestJS). Thay vì mở micro, script tự động lấy **tệp giọng đọc tiếng Anh Mỹ có sẵn** [`scripts/sample-en-us.wav`](../scripts/sample-en-us.wav) (*"Nice to meet you this morning."*) và gửi trực tiếp lên máy chủ thật của Microsoft Azure & Google Gemini Live API để kiểm chứng kết nối, độ trễ và dữ liệu trả về.
- **Lệnh chạy thử mặc định:**
  ```bash
  # 1. Gọi thử Azure AI Speech Pronunciation Assessment (en-US, IPA + Prosody)
  node scripts/smoke-azure-speech.mjs

  # 2. Gọi thử Google Gemini Live API (WebSocket BidiGenerateContent, Audio 2 chiều)
  node scripts/smoke-gemini-live.mjs
  ```
- **Kiểm chứng chấm thật (tùy chọn):** Mentor có thể truyền tệp `.wav` (16 kHz Mono) bất kỳ hoặc truyền một câu `ReferenceText` khác hẳn nội dung file mẫu để xác nhận Azure chấm điểm thật (điểm sẽ tụt mạnh và báo lỗi không khớp):
  ```bash
  node scripts/smoke-azure-speech.mjs scripts/sample-en-us.wav "I love drinking coffee every afternoon."
  ```

---

### Cách 2: Kiểm thử trực tiếp trên giao diện Web bằng Microphone như người dùng bình thường

1. Đảm bảo PostgreSQL đang chạy, đã điền đủ API key vào `apps/api/.env`, sau đó khởi động **Backend** (`npm run start:dev` tại `linguamate_be`) và **Frontend** (`npm run dev` tại `linguamate_fe`).
2. Mở trình duyệt tại `http://localhost:3000`, đăng ký hoặc đăng nhập tài khoản học viên.
3. **Kiểm thử Azure AI Speech (Luyện phát âm):**
   - Vào menu **Luyện phát âm** (`/pronunciation`) → chọn 1 câu mẫu → bấm **Bắt đầu ghi âm** và đọc trực tiếp bằng micro → bấm **Dừng** → bấm **Gửi chấm phát âm**.
   - Kết quả hiển thị đủ 4 điểm Azure (Accuracy, Fluency, Completeness, Pronunciation), điểm chi tiết từng từ & từng âm vị IPA, kèm phần giải thích lỗi tiếng Việt từ Gemini.
4. **Kiểm thử Google Gemini Live API (Hội thoại giọng nói 2 chiều):**
   - Vào menu **Hội thoại giọng nói** (`/conversation`) → chọn 1 trong 6 tình huống đóng vai → bấm **Bắt đầu hội thoại**.
   - Bấm **Bắt đầu nói** → nói tiếng Anh trực tiếp bằng micro → bấm **Dừng & Gửi** để nghe AI đáp lại bằng giọng nói 24 kHz kèm transcript 2 chiều và nút **Gợi ý diễn đạt tự nhiên hơn**.

*(Mã nguồn tích hợp production nằm tại [`src/modules/pronunciation/providers/azure-speech.provider.ts`](../src/modules/pronunciation/providers/azure-speech.provider.ts) và [`src/modules/voice-conversation/providers/gemini-live.provider.ts`](../src/modules/voice-conversation/providers/gemini-live.provider.ts).)*

---

### 2.2. Kết quả gọi thử thực tế (đo ngày 2026-12-30)

#### A. Azure AI Speech Pronunciation Assessment (`southeastasia` – gói Free F0)
- **Đầu vào:** `sample-en-us.wav` (`80.686 bytes`, WAV PCM 16-bit, 16 kHz, Mono) – câu *"Nice to meet you this morning."*
- **Kết quả:** `HTTP 200 OK` · **Thời gian phản hồi: `1.268 – 1.325 ms` (~1,3 giây)** *(đạt mục tiêu ≤ 10 giây)*.
```json
{
  "recognitionStatus": "Success",
  "recognizedText": "Nice to meet you this morning.",
  "latencyMs": 1325,
  "scores": {
    "accuracyScore": 96,
    "fluencyScore": 100,
    "completenessScore": 100,
    "pronunciationScore": 95.6
  }
}
```
*(Trả đầy đủ điểm chi tiết từng từ và từng âm vị IPA như `/n/ 100`, `/aɪ/ 100`, `/s/ 81`, `/ð/ 97`, `/ŋ/ 78`.)*

#### B. Google Gemini Live API (`models/gemini-3.8-live` – WebSocket `BidiGenerateContent`)
- **Đầu vào:** `80.642 bytes` PCM 16 kHz Mono trích từ `sample-en-us.wav`.
- **Kết quả:** Kết nối WebSocket hai chiều thành công · **Thời gian phản hồi: `6.239 ms` (6,24 giây)**.
```json
{
  "model": "models/gemini-3.8-live",
  "latencyMs": 6239,
  "inputTranscription": "Nice to meet you this morning.",
  "outputTranscription": "It's a pleasure to meet you too! I hope your morning is off to a great start.",
  "outputAudioMime": "audio/pcm;rate=24000",
  "outputAudioBytes": 203520
}
```
*(Nhận đủ âm thanh giọng nói AI `203.520 bytes` chuẩn PCM 24 kHz ~4,24 giây kèm transcript song chiều chính xác.)*

---

## PHẦN 3. BẢNG GIÁ & GIỚI HẠN CHÍNH THỨC CỦA 2 DỊCH VỤ

### 3.1. Azure AI Speech – Pronunciation Assessment
*Tính phí dựa trên Speech-to-Text thời gian thực (tính theo từng giây audio xử lý).*

| Hạng mục | Free Tier (`F0`) | Standard Tier (`S0` – Pay-as-you-go) |
| :--- | :--- | :--- |
| **Đơn giá cơ bản** | **\$0 / tháng** | **\$1.00 / giờ audio** *(tính lẻ từng giây)* |
| **Phụ phí Prosody Assessment** | Bao gồm trong hạn mức F0 | **+\$0.30 / giờ audio** *(Tổng **\$1.30 / giờ** khi bật Prosody)* |
| **Hạn mức miễn phí / tháng** | **5 giờ audio / tháng** | Không có miễn phí theo tháng |
| **Số request đồng thời (Concurrency)** | **1 concurrent request** *(không tăng được)* | Mặc định **100 concurrent requests** *(mở rộng được)* |
| **Giới hạn thời lượng REST ngắn** | Tối đa 30–60 giây/request *(LinguaMate siết cứng ≤ 30 giây)* | Tối đa 30–60 giây/request *(LinguaMate siết cứng ≤ 30 giây)* |
| **Định dạng audio yêu cầu** | WAV PCM hoặc OGG Opus, 16 kHz, Mono | WAV PCM hoặc OGG Opus, 16 kHz, Mono |
| **Phù hợp cho** | Phát triển, demo, thử nghiệm tải rất nhỏ | Môi trường vận hành thật có nhiều người dùng đồng thời |

### 3.2. Google Gemini Live API (`BidiGenerateContent` WebSocket – Native Audio)
*Tính phí theo token trên Paid Tier; quy đổi âm thanh chuẩn **25 tokens / giây** (cả audio vào và audio ra).*

| Hạng mục | Free Tier (Google AI Studio) | Paid Tier (Pay-as-you-go) |
| :--- | :--- | :--- |
| **Audio Input** *(25 tokens/giây)* | **\$0** | **\$3.00 / 1 triệu tokens** *(~ \$0.0045 / phút)* |
| **Audio Output** *(25 tokens/giây)* | **\$0** | **\$12.00 / 1 triệu tokens** *(~ \$0.018 / phút)* |
| **Text Input** *(System prompt + lịch sử ngữ cảnh)* | **\$0** | **\$0.75 / 1 triệu tokens** |
| **Text Output** *(Transcript)* | **\$0** | **\$4.50 / 1 triệu tokens** |
| **Giới hạn (Rate Limits)** | Siết chặt theo dự án (RPM, TPM, RPD và số phiên đồng thời thấp; kiểm tra trực tiếp trên AI Studio) | Hạn mức cao theo Tier thanh toán (Tier 1/2/3) |
| **Chính sách dữ liệu** | Google có thể dùng dữ liệu để cải thiện sản phẩm | Không dùng dữ liệu người dùng để huấn luyện model |
| **Lưu ý chi phí theo ngữ cảnh** | Miễn phí trong quota | Lịch sử hội thoại gửi lại mỗi lượt làm tăng text/context tokens → LinguaMate giới hạn giữ tối đa **20 tin nhắn gần nhất** & đóng socket khi idle 10 phút |

---

## PHẦN 4. ƯỚC TÍNH CHI PHÍ CHO 30 NGƯỜI DÙNG / NGÀY TRONG 1 THÁNG (30 NGÀY)

- **Quy mô tính toán:** `30 người dùng/ngày × 30 ngày = 900 người-ngày (user-days) / tháng`.
- **Cơ chế kiểm soát chi phí đã cài sẵn ở Backend (`DailyQuotaService`):**
  - `DAILY_PRONUNCIATION_LIMIT = 20` lượt chấm Azure / người / ngày.
  - `DAILY_GEMINI_EXPLANATION_LIMIT = 30` lượt AI Gemini / người / ngày.
  - `MAX_AUDIO_DURATION_SECONDS = 30` giây / bản ghi.

### 4.1. Kịch bản 1 – Vận hành thực tế mức trung bình *(Khuyên dùng để dự trù ngân sách)*

**Giả định hành vi thực tế mỗi người dùng / ngày:**
- **Luyện phát âm (Azure Speech + Prosody):** Đọc **10 câu/ngày**, mỗi câu trung bình **6 giây** → `60 giây (1 phút) / người / ngày`.
- **Hội thoại giọng nói (Gemini Live API):** Thực hiện **1 phiên/ngày gồm 6 lượt trao đổi** (mỗi lượt người nói `8s`, AI đáp `10s` → `48s` audio vào + `60s` audio ra / người / ngày; cộng ~`2.500` text input tokens tích lũy và ~`250` text output tokens).

| Dịch vụ | Công thức tính trong 30 ngày (900 user-days) | Khối lượng / tháng | Đơn giá (Paid Tier) | Chi phí ước tính / tháng |
| :--- | :--- | :--- | :--- | :---: |
| **Azure AI Speech (S0 + Prosody)** | `900 × 1 phút = 900 phút = 15 giờ audio` | **15 giờ audio** | \$1.30 / giờ | **\$19.50** |
| **Gemini Live – Audio Input** | `900 × 48s × 25 tokens/s` | **1,08 triệu tokens** | \$3.00 / 1M | **\$3.24** |
| **Gemini Live – Audio Output** | `900 × 60s × 25 tokens/s` | **1,35 triệu tokens** | \$12.00 / 1M | **\$16.20** |
| **Gemini Live – Text Input** *(ngữ cảnh)* | `900 × 2.500 tokens` | **2,25 triệu tokens** | \$0.75 / 1M | **\$1.69** |
| **Gemini Live – Text Output** *(transcript)* | `900 × 250 tokens` | **0,225 triệu tokens** | \$4.50 / 1M | **\$1.01** |
| **TỔNG CỘNG (2 DỊCH VỤ)** | `\$19.50 (Azure) + \$22.14 (Gemini Live)` | — | — | **\$41.64 / tháng** *(~1,06 triệu VNĐ · ~\$1.39/user/tháng)* |

*(Ghi chú: Nếu tính thêm bộ đệm 20% cho phần giải thích tiếng Việt qua `gemini-3.5-flash-lite` và biến động độ dài câu nói, ngân sách an toàn đề xuất là **~\$50 / tháng**.)*

---

### 4.2. So sánh 3 kịch bản chi phí (30 người dùng / ngày × 30 ngày)

| Kịch bản | Mức sử dụng mỗi người / ngày | Azure Speech | Gemini Live API | Tổng / tháng | Nhận xét |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **1. Thử nghiệm nhỏ (Free Tier)** | 3 câu phát âm (~18s) + 2 lượt hội thoại ngắn | **\$0** *(4,5 giờ ≤ 5 giờ F0)* | **\$0** *(Free Tier)* | **\$0** | Chỉ dùng demo/dev; Azure F0 nghẽn khi có > 1 người chấm cùng lúc |
| **2. Thực tế trung bình (Paid)** | 10 câu phát âm (60s) + 6 lượt hội thoại (48s vào / 60s ra) | **\$19.50** *(15 giờ S0+Prosody)* | **\$22.14** | **\$41.64** | Mức vận hành chuẩn cho 30 học viên hoạt động đều đặn mỗi ngày |
| **3. Trần tối đa theo hạn mức cứng** | Chạm trần 20 câu × 8s (160s) + 15 lượt hội thoại (120s vào / 150s ra) | **\$52.00** *(40 giờ S0+Prosody)* | **\$55.35** | **\$107.35** | Nhờ `DailyQuotaService` chặn ở Backend, chi phí **không bao giờ vượt trần** dù bị spam |
