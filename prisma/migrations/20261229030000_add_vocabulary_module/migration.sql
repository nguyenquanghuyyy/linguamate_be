-- CreateEnum
CREATE TYPE "VocabularyMemoryStatus" AS ENUM ('NEW', 'LEARNING', 'MASTERED');

-- CreateTable
CREATE TABLE "vocabulary_categories" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_vi" TEXT NOT NULL,
    "description_vi" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vocabulary_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vocabulary_topics" (
    "id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_vi" TEXT NOT NULL,
    "description_vi" TEXT NOT NULL,
    "level" "EnglishLevel" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vocabulary_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vocabulary_words" (
    "id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "word" TEXT NOT NULL,
    "phonetic_ipa" TEXT NOT NULL,
    "part_of_speech" TEXT NOT NULL,
    "meaning_vi" TEXT NOT NULL,
    "explanation_vi" TEXT NOT NULL,
    "example_en" TEXT NOT NULL,
    "example_vi" TEXT NOT NULL,
    "audio_url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vocabulary_words_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_word_progresses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "word_id" TEXT NOT NULL,
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "memory_status" "VocabularyMemoryStatus" NOT NULL DEFAULT 'NEW',
    "needs_review" BOOLEAN NOT NULL DEFAULT false,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "incorrect_count" INTEGER NOT NULL DEFAULT 0,
    "last_reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_word_progresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vocabulary_quiz_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "topic_id" TEXT,
    "source_mode" TEXT NOT NULL,
    "total_questions" INTEGER NOT NULL,
    "correct_answers" INTEGER NOT NULL,
    "score_percent" DOUBLE PRECISION NOT NULL,
    "details" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vocabulary_quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vocabulary_categories_code_key" ON "vocabulary_categories"("code");
CREATE INDEX "vocabulary_categories_is_active_sort_order_idx" ON "vocabulary_categories"("is_active", "sort_order");

CREATE UNIQUE INDEX "vocabulary_topics_code_key" ON "vocabulary_topics"("code");
CREATE INDEX "vocabulary_topics_category_id_sort_order_idx" ON "vocabulary_topics"("category_id", "sort_order");
CREATE INDEX "vocabulary_topics_is_active_level_idx" ON "vocabulary_topics"("is_active", "level");

CREATE UNIQUE INDEX "vocabulary_words_code_key" ON "vocabulary_words"("code");
CREATE INDEX "vocabulary_words_topic_id_sort_order_idx" ON "vocabulary_words"("topic_id", "sort_order");
CREATE INDEX "vocabulary_words_is_active_word_idx" ON "vocabulary_words"("is_active", "word");

CREATE UNIQUE INDEX "user_word_progresses_user_id_word_id_key" ON "user_word_progresses"("user_id", "word_id");
CREATE INDEX "user_word_progresses_user_id_is_favorite_idx" ON "user_word_progresses"("user_id", "is_favorite");
CREATE INDEX "user_word_progresses_user_id_needs_review_idx" ON "user_word_progresses"("user_id", "needs_review");
CREATE INDEX "user_word_progresses_user_id_memory_status_idx" ON "user_word_progresses"("user_id", "memory_status");

CREATE INDEX "vocabulary_quiz_attempts_user_id_created_at_idx" ON "vocabulary_quiz_attempts"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "vocabulary_topics" ADD CONSTRAINT "vocabulary_topics_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "vocabulary_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vocabulary_words" ADD CONSTRAINT "vocabulary_words_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "vocabulary_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_word_progresses" ADD CONSTRAINT "user_word_progresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_word_progresses" ADD CONSTRAINT "user_word_progresses_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "vocabulary_words"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vocabulary_quiz_attempts" ADD CONSTRAINT "vocabulary_quiz_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vocabulary_quiz_attempts" ADD CONSTRAINT "vocabulary_quiz_attempts_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "vocabulary_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
