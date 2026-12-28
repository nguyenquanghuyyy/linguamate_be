-- CreateEnum
CREATE TYPE "AiExplanationStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "pronunciation_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "sentence_id" TEXT NOT NULL,
    "recognized_text" TEXT NOT NULL,
    "accuracy_score" DOUBLE PRECISION NOT NULL,
    "fluency_score" DOUBLE PRECISION NOT NULL,
    "completeness_score" DOUBLE PRECISION NOT NULL,
    "pronunciation_score" DOUBLE PRECISION NOT NULL,
    "duration_seconds" DOUBLE PRECISION NOT NULL,
    "word_assessments" JSONB NOT NULL,
    "raw_azure_summary" JSONB NOT NULL,
    "ai_explanation_status" "AiExplanationStatus" NOT NULL DEFAULT 'PENDING',
    "ai_explanation_vi" TEXT,
    "ai_explained_at" TIMESTAMP(3),
    "ai_error_message" TEXT,
    "processing_time_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pronunciation_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_usage_quotas" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "usage_date" TEXT NOT NULL,
    "pronunciation_count" INTEGER NOT NULL DEFAULT 0,
    "gemini_explanation_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_usage_quotas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pronunciation_attempts_user_id_created_at_idx" ON "pronunciation_attempts"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "pronunciation_attempts_user_id_sentence_id_idx" ON "pronunciation_attempts"("user_id", "sentence_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_usage_quotas_user_id_usage_date_key" ON "daily_usage_quotas"("user_id", "usage_date");

-- CreateIndex
CREATE INDEX "daily_usage_quotas_usage_date_idx" ON "daily_usage_quotas"("usage_date");

-- AddForeignKey
ALTER TABLE "pronunciation_attempts" ADD CONSTRAINT "pronunciation_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pronunciation_attempts" ADD CONSTRAINT "pronunciation_attempts_sentence_id_fkey" FOREIGN KEY ("sentence_id") REFERENCES "sample_sentences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_usage_quotas" ADD CONSTRAINT "daily_usage_quotas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
