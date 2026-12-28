-- CreateEnum
CREATE TYPE "SentenceTopic" AS ENUM ('DAILY_LIFE', 'WORK_OFFICE', 'TRAVEL_TRANSPORT', 'FOOD_SHOPPING', 'TECHNOLOGY_STUDY');

-- CreateTable
CREATE TABLE "sample_sentences" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "phonetic_ipa" TEXT NOT NULL,
    "vietnamese_meaning" TEXT NOT NULL,
    "pronunciation_tip" TEXT NOT NULL,
    "focus_sounds" TEXT NOT NULL,
    "topic" "SentenceTopic" NOT NULL,
    "level" "EnglishLevel" NOT NULL,
    "audio_url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sample_sentences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sample_sentences_code_key" ON "sample_sentences"("code");

-- CreateIndex
CREATE INDEX "sample_sentences_topic_level_idx" ON "sample_sentences"("topic", "level");

-- CreateIndex
CREATE INDEX "sample_sentences_level_sort_order_idx" ON "sample_sentences"("level", "sort_order");

-- CreateIndex
CREATE INDEX "sample_sentences_is_active_sort_order_idx" ON "sample_sentences"("is_active", "sort_order");
