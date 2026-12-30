# BÁO CÁO NGHIỆM THU: ERD HỆ THỐNG & ĐÁNH GIÁ DỊCH VỤ AZURE AI SPEECH – GOOGLE GEMINI LIVE API

- **Dự án:** LinguaMate – AI Language Learning Companion
- **Cơ sở dữ liệu:** PostgreSQL 16 + Prisma ORM (`20 bảng`, `12 enum` – nguồn chuẩn tại [`prisma/schema.prisma`](../../prisma/schema.prisma) và SQL xuất chuẩn tại [`docs/erd/linguamate_schema.sql`](./erd/linguamate_schema.sql))
- **Mã chạy thử độc lập:**
  - Azure AI Speech: [`scripts/smoke-azure-speech.mjs`](../../scripts/smoke-azure-speech.mjs)
  - Google Gemini Live API: [`scripts/smoke-gemini-live.mjs`](../../scripts/smoke-gemini-live.mjs)
  - Âm thanh mẫu `en-US` đi kèm: [`scripts/sample-en-us.wav`](../../scripts/sample-en-us.wav)
- **Cam kết bảo mật:** **Không có bất kỳ khóa API nào nằm trong repo.** Toàn bộ bí mật (`AZURE_SPEECH_KEY`, `GEMINI_API_KEY`) chỉ được nạp từ `.env` (đã nằm trong `.gitignore`); repo chỉ cung cấp mẫu trống tại [`.env.example`](../../.env.example).

---

## PHẦN 1. SƠ ĐỒ ERD CƠ SỞ DỮ LIỆU (1 ERD TỔNG + 5 ERD TÁCH RIÊNG)

### 1.0. ERD Tổng thể toàn hệ thống (20 bảng – 5 nhóm nghiệp vụ)

```mermaid
erDiagram
    %% NHÓM 1: TÀI KHOẢN
    users ||--o{ refresh_sessions : "has"
    users ||--o{ daily_usage_quotas : "tracks_daily"

    %% NHÓM 2: NỘI DUNG HỌC
    vocabulary_categories ||--o{ vocabulary_topics : "contains"
    vocabulary_topics ||--o{ vocabulary_words : "contains"
    grammar_groups ||--o{ grammar_lessons : "contains"
    grammar_lessons ||--o{ grammar_exercises : "contains"

    %% NHÓM 3: LƯỢT LUYỆN
    users ||--o{ pronunciation_attempts : "practices"
    sample_sentences ||--o{ pronunciation_attempts : "assessed_in"
    users ||--o{ vocabulary_quiz_attempts : "takes"
    vocabulary_topics |o--o{ vocabulary_quiz_attempts : "scoped_to"
    users ||--o{ grammar_exercise_attempts : "submits"
    grammar_lessons ||--o{ grammar_exercise_attempts : "tested_in"

    %% NHÓM 4: HỘI THOẠI & GIA SƯ AI
    users ||--o{ voice_conversation_sessions : "starts"
    voice_conversation_sessions ||--o{ voice_conversation_messages : "contains"
    users ||--o{ ai_tutor_threads : "opens"
    ai_tutor_threads ||--o{ ai_tutor_messages : "contains"

    %% NHÓM 5: TIẾN ĐỘ
    users ||--o{ learning_activities : "logs"
    users ||--o{ user_word_progresses : "tracks_srs"
    vocabulary_words ||--o{ user_word_progresses : "progress_of"
    users ||--o{ user_grammar_progresses : "tracks_mastery"
    grammar_lessons ||--o{ user_grammar_progresses : "progress_of"
```

---

### 1.1. ERD Nhóm 1 – Tài khoản & Hạn mức (`users`, `refresh_sessions`, `daily_usage_quotas`)

```mermaid
erDiagram
    users ||--o{ refresh_sessions : "has"
    users ||--o{ daily_usage_quotas : "tracks_daily"

    users {
        string id PK
        string email UK
        string password_hash
        string full_name
        enum role
        enum english_level
        string learning_goal
        datetime created_at
        datetime updated_at
    }

    refresh_sessions {
        string id PK
        string user_id FK
        string token_hash UK
        string user_agent
        string ip_address
        datetime expires_at
        datetime revoked_at
        datetime created_at
    }

    daily_usage_quotas {
        string id PK
        string user_id FK
        string usage_date
        int pronunciation_count
        int gemini_explanation_count
        datetime created_at
        datetime updated_at
    }
```

---

### 1.2. ERD Nhóm 2 – Nội dung học (Câu mẫu, Từ vựng, Ngữ pháp – 7 bảng)

```mermaid
erDiagram
    vocabulary_categories ||--o{ vocabulary_topics : "contains"
    vocabulary_topics ||--o{ vocabulary_words : "contains"
    grammar_groups ||--o{ grammar_lessons : "contains"
    grammar_lessons ||--o{ grammar_exercises : "contains"

    sample_sentences {
        string id PK
        string code UK
        string content
        string phonetic_ipa
        string vietnamese_meaning
        string pronunciation_tip
        string focus_sounds
        enum topic
        enum level
        string audio_url
        int sort_order
        boolean is_active
    }

    vocabulary_categories {
        string id PK
        string code UK
        string name_en
        string name_vi
        string description_vi
        int sort_order
        boolean is_active
    }

    vocabulary_topics {
        string id PK
        string category_id FK
        string code UK
        string name_en
        string name_vi
        string description_vi
        enum level
        int sort_order
        boolean is_active
    }

    vocabulary_words {
        string id PK
        string topic_id FK
        string code UK
        string word
        string phonetic_ipa
        string part_of_speech
        string meaning_vi
        string explanation_vi
        string example_en
        string example_vi
        string audio_url
        int sort_order
        boolean is_active
    }

    grammar_groups {
        string id PK
        string code UK
        string name_en
        string name_vi
        string description_vi
        int sort_order
        boolean is_active
    }

    grammar_lessons {
        string id PK
        string group_id FK
        string code UK
        string title_en
        string title_vi
        enum level
        string summary_vi
        json formulas
        json usages
        json common_mistakes
        int sort_order
        boolean is_active
    }

    grammar_exercises {
        string id PK
        string lesson_id FK
        string code UK
        enum question_type
        string prompt_vi
        string sentence_en
        json options
        string correct_answer
        json accepted_answers
        string explanation_vi
        string related_rule_vi
        string extra_example_en
        string extra_example_vi
        int sort_order
        boolean is_active
    }
```

---

### 1.3. ERD Nhóm 3 – Lượt luyện tập (Phát âm, Quiz Từ vựng, Bài tập Ngữ pháp)

```mermaid
erDiagram
    users ||--o{ pronunciation_attempts : "practices"
    sample_sentences ||--o{ pronunciation_attempts : "assessed_in"
    users ||--o{ vocabulary_quiz_attempts : "takes"
    vocabulary_topics |o--o{ vocabulary_quiz_attempts : "scoped_to"
    users ||--o{ grammar_exercise_attempts : "submits"
    grammar_lessons ||--o{ grammar_exercise_attempts : "tested_in"

    users {
        string id PK
        string email UK
        string full_name
    }

    sample_sentences {
        string id PK
        string code UK
        string content
    }

    vocabulary_topics {
        string id PK
        string code UK
        string name_vi
    }

    grammar_lessons {
        string id PK
        string code UK
        string title_vi
    }

    pronunciation_attempts {
        string id PK
        string user_id FK
        string sentence_id FK
        string recognized_text
        float accuracy_score
        float fluency_score
        float completeness_score
        float pronunciation_score
        float duration_seconds
        json word_assessments
        json raw_azure_summary
        enum ai_explanation_status
        string ai_explanation_vi
        datetime ai_explained_at
        string ai_error_message
        int processing_time_ms
        datetime created_at
    }

    vocabulary_quiz_attempts {
        string id PK
        string user_id FK
        string topic_id FK
        string source_mode
        int total_questions
        int correct_answers
        float score_percent
        json details
        datetime created_at
    }

    grammar_exercise_attempts {
        string id PK
        string user_id FK
        string lesson_id FK
        int total_questions
        int correct_answers
        float score_percent
        json details
        datetime created_at
    }
```

---

### 1.4. ERD Nhóm 4 – Hội thoại giọng nói AI & Gia sư AI

```mermaid
erDiagram
    users ||--o{ voice_conversation_sessions : "starts"
    voice_conversation_sessions ||--o{ voice_conversation_messages : "contains"
    users ||--o{ ai_tutor_threads : "opens"
    ai_tutor_threads ||--o{ ai_tutor_messages : "contains"

    users {
        string id PK
        string email UK
        string full_name
    }

    voice_conversation_sessions {
        string id PK
        string user_id FK
        enum topic
        string scenario_code
        string scenario_title_vi
        string ai_role_vi
        enum level
        enum status
        int turn_count
        float total_duration_seconds
        string summary_vi
        datetime started_at
        datetime ended_at
    }

    voice_conversation_messages {
        string id PK
        string session_id FK
        enum role
        string transcript
        float duration_seconds
        json suggestion_json
        datetime created_at
    }

    ai_tutor_threads {
        string id PK
        string user_id FK
        string title
        enum category
        datetime created_at
        datetime updated_at
    }

    ai_tutor_messages {
        string id PK
        string thread_id FK
        enum role
        string content
        datetime created_at
    }
```

---

### 1.5. ERD Nhóm 5 – Tiến độ học tập (Hoạt động tổng hợp, SRS Từ vựng, Ngữ pháp)

```mermaid
erDiagram
    users ||--o{ learning_activities : "logs"
    users ||--o{ user_word_progresses : "tracks_srs"
    vocabulary_words ||--o{ user_word_progresses : "progress_of"
    users ||--o{ user_grammar_progresses : "tracks_mastery"
    grammar_lessons ||--o{ user_grammar_progresses : "progress_of"

    users {
        string id PK
        string email UK
        string full_name
    }

    vocabulary_words {
        string id PK
        string code UK
        string word
    }

    grammar_lessons {
        string id PK
        string code UK
        string title_vi
    }

    learning_activities {
        string id PK
        string user_id FK
        enum module_type
        string reference_id
        float score
        float duration_seconds
        json metadata
        datetime created_at
    }

    user_word_progresses {
        string id PK
        string user_id FK
        string word_id FK
        boolean is_favorite
        enum memory_status
        int srs_level
        datetime next_review_at
        boolean needs_review
        int correct_count
        int incorrect_count
        datetime last_reviewed_at
    }

    user_grammar_progresses {
        string id PK
        string user_id FK
        string lesson_id FK
        enum mastery_status
        float best_score_percent
        float latest_score_percent
        int attempts_count
        datetime last_practiced_at
    }
```

---

## PHẦN 2. MÃ CHẠY THỬ & KẾT QUẢ GỌI THỬ THỰC TẾ 2 DỊCH VỤ

### 2.1. Hướng dẫn Mentor tự chạy kiểm thử (Node.js ≥ 22, không cần bật toàn bộ server)

1. Sao chép `.env.example` thành `.env` (nếu chưa có) và điền khóa API của bạn (hoặc khóa được gửi riêng):
   ```env
   AZURE_SPEECH_KEY="<điền_key_azure_của_bạn>"
   AZURE_SPEECH_REGION="southeastasia"
   GEMINI_API_KEY="<điền_key_gemini_của_bạn>"
   GEMINI_LIVE_MODEL="models/gemini-3.8-live"
   ```
2. Chạy lần lượt 2 mã kiểm thử độc lập:
   ```bash
   # 1. Chạy thử Azure AI Speech Pronunciation Assessment (en-US, IPA + Prosody)
   node scripts/smoke-azure-speech.mjs

   # 2. Chạy thử Google Gemini Live API (WebSocket BidiGenerateContent, Audio 2 chiều)
   node scripts/smoke-gemini-live.mjs
   ```

*(Ngoài 2 script độc lập trên, mã tích hợp production nằm tại [`src/modules/pronunciation/providers/azure-speech.provider.ts`](../../src/modules/pronunciation/providers/azure-speech.provider.ts) và [`src/modules/voice-conversation/providers/gemini-live.provider.ts`](../../src/modules/voice-conversation/providers/gemini-live.provider.ts).)*

---

### 2.2. Kết quả gọi thử thực tế (đo ngày 2026-12-30)

#### A. Azure AI Speech Pronunciation Assessment (`southeastasia` – gói Free F0)
- **Đầu vào:** `sample-en-us.wav` (`80.686 bytes`, WAV PCM 16-bit, 16 kHz, Mono) – câu *"Nice to meet you this morning."*
- **Kết quả:** `HTTP 200 OK` · **Thời gian phản hồi: `1.325 ms` (1,33 giây)** *(đạt mục tiêu ≤ 10 giây)*.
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
