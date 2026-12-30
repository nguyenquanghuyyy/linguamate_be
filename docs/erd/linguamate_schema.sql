-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('LEARNER', 'ADMIN');

-- CreateEnum
CREATE TYPE "EnglishLevel" AS ENUM ('BEGINNER', 'ELEMENTARY', 'INTERMEDIATE', 'UPPER_INTERMEDIATE');

-- CreateEnum
CREATE TYPE "SentenceTopic" AS ENUM ('DAILY_LIFE', 'WORK_OFFICE', 'TRAVEL_TRANSPORT', 'FOOD_SHOPPING', 'TECHNOLOGY_STUDY');

-- CreateEnum
CREATE TYPE "AiExplanationStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "LearningModuleType" AS ENUM ('PRONUNCIATION', 'VOICE_CONVERSATION', 'VOCABULARY', 'GRAMMAR');

-- CreateEnum
CREATE TYPE "VocabularyMemoryStatus" AS ENUM ('NEW', 'LEARNING', 'MASTERED');

-- CreateEnum
CREATE TYPE "GrammarMasteryStatus" AS ENUM ('NOT_STARTED', 'NEEDS_REVIEW', 'IN_PROGRESS', 'MASTERED');

-- CreateEnum
CREATE TYPE "GrammarExerciseType" AS ENUM ('MULTIPLE_CHOICE', 'FILL_BLANK', 'ERROR_CORRECTION');

-- CreateEnum
CREATE TYPE "AiTutorCategory" AS ENUM ('VOCABULARY', 'GRAMMAR', 'EXPRESSION', 'GENERAL');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "ConversationTopic" AS ENUM ('DAILY_LIFE', 'TRAVEL', 'WORK_OFFICE', 'FOOD_RESTAURANT', 'SHOPPING', 'JOB_INTERVIEW');

-- CreateEnum
CREATE TYPE "ConversationSessionStatus" AS ENUM ('ACTIVE', 'ENDED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'LEARNER',
    "english_level" "EnglishLevel" NOT NULL DEFAULT 'BEGINNER',
    "learning_goal" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id")
);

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

-- CreateTable
CREATE TABLE "learning_activities" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "module_type" "LearningModuleType" NOT NULL,
    "reference_id" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "duration_seconds" DOUBLE PRECISION,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_activities_pkey" PRIMARY KEY ("id")
);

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
    "srs_level" INTEGER NOT NULL DEFAULT 0,
    "next_review_at" TIMESTAMP(3),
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

-- CreateTable
CREATE TABLE "grammar_groups" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_vi" TEXT NOT NULL,
    "description_vi" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grammar_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grammar_lessons" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_vi" TEXT NOT NULL,
    "level" "EnglishLevel" NOT NULL,
    "summary_vi" TEXT NOT NULL,
    "formulas" JSONB NOT NULL,
    "usages" JSONB NOT NULL,
    "common_mistakes" JSONB NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grammar_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grammar_exercises" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "question_type" "GrammarExerciseType" NOT NULL,
    "prompt_vi" TEXT NOT NULL,
    "sentence_en" TEXT NOT NULL,
    "options" JSONB,
    "correct_answer" TEXT NOT NULL,
    "accepted_answers" JSONB NOT NULL,
    "explanation_vi" TEXT NOT NULL,
    "related_rule_vi" TEXT NOT NULL,
    "extra_example_en" TEXT NOT NULL,
    "extra_example_vi" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grammar_exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_grammar_progresses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "mastery_status" "GrammarMasteryStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "best_score_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "latest_score_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "attempts_count" INTEGER NOT NULL DEFAULT 0,
    "last_practiced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_grammar_progresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grammar_exercise_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "total_questions" INTEGER NOT NULL,
    "correct_answers" INTEGER NOT NULL,
    "score_percent" DOUBLE PRECISION NOT NULL,
    "details" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grammar_exercise_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_tutor_threads" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "AiTutorCategory" NOT NULL DEFAULT 'GENERAL',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_tutor_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_tutor_messages" (
    "id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_tutor_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voice_conversation_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "topic" "ConversationTopic" NOT NULL,
    "scenario_code" TEXT NOT NULL,
    "scenario_title_vi" TEXT NOT NULL,
    "ai_role_vi" TEXT NOT NULL,
    "level" "EnglishLevel" NOT NULL,
    "status" "ConversationSessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "turn_count" INTEGER NOT NULL DEFAULT 0,
    "total_duration_seconds" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "summary_vi" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "voice_conversation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voice_conversation_messages" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "role" "MessageRole" NOT NULL,
    "transcript" TEXT NOT NULL,
    "duration_seconds" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "suggestion_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voice_conversation_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_sessions_token_hash_key" ON "refresh_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_sessions_user_id_idx" ON "refresh_sessions"("user_id");

-- CreateIndex
CREATE INDEX "refresh_sessions_expires_at_idx" ON "refresh_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "sample_sentences_code_key" ON "sample_sentences"("code");

-- CreateIndex
CREATE INDEX "sample_sentences_topic_level_idx" ON "sample_sentences"("topic", "level");

-- CreateIndex
CREATE INDEX "sample_sentences_level_sort_order_idx" ON "sample_sentences"("level", "sort_order");

-- CreateIndex
CREATE INDEX "sample_sentences_is_active_sort_order_idx" ON "sample_sentences"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "pronunciation_attempts_user_id_created_at_idx" ON "pronunciation_attempts"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "pronunciation_attempts_user_id_sentence_id_idx" ON "pronunciation_attempts"("user_id", "sentence_id");

-- CreateIndex
CREATE INDEX "daily_usage_quotas_usage_date_idx" ON "daily_usage_quotas"("usage_date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_usage_quotas_user_id_usage_date_key" ON "daily_usage_quotas"("user_id", "usage_date");

-- CreateIndex
CREATE INDEX "learning_activities_user_id_created_at_idx" ON "learning_activities"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "learning_activities_user_id_module_type_created_at_idx" ON "learning_activities"("user_id", "module_type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "vocabulary_categories_code_key" ON "vocabulary_categories"("code");

-- CreateIndex
CREATE INDEX "vocabulary_categories_is_active_sort_order_idx" ON "vocabulary_categories"("is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "vocabulary_topics_code_key" ON "vocabulary_topics"("code");

-- CreateIndex
CREATE INDEX "vocabulary_topics_category_id_sort_order_idx" ON "vocabulary_topics"("category_id", "sort_order");

-- CreateIndex
CREATE INDEX "vocabulary_topics_is_active_level_idx" ON "vocabulary_topics"("is_active", "level");

-- CreateIndex
CREATE UNIQUE INDEX "vocabulary_words_code_key" ON "vocabulary_words"("code");

-- CreateIndex
CREATE INDEX "vocabulary_words_topic_id_sort_order_idx" ON "vocabulary_words"("topic_id", "sort_order");

-- CreateIndex
CREATE INDEX "vocabulary_words_is_active_word_idx" ON "vocabulary_words"("is_active", "word");

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_is_favorite_idx" ON "user_word_progresses"("user_id", "is_favorite");

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_needs_review_idx" ON "user_word_progresses"("user_id", "needs_review");

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_memory_status_idx" ON "user_word_progresses"("user_id", "memory_status");

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_srs_level_idx" ON "user_word_progresses"("user_id", "srs_level");

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_next_review_at_idx" ON "user_word_progresses"("user_id", "next_review_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_word_progresses_user_id_word_id_key" ON "user_word_progresses"("user_id", "word_id");

-- CreateIndex
CREATE INDEX "vocabulary_quiz_attempts_user_id_created_at_idx" ON "vocabulary_quiz_attempts"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "grammar_groups_code_key" ON "grammar_groups"("code");

-- CreateIndex
CREATE INDEX "grammar_groups_is_active_sort_order_idx" ON "grammar_groups"("is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "grammar_lessons_code_key" ON "grammar_lessons"("code");

-- CreateIndex
CREATE INDEX "grammar_lessons_group_id_sort_order_idx" ON "grammar_lessons"("group_id", "sort_order");

-- CreateIndex
CREATE INDEX "grammar_lessons_is_active_level_idx" ON "grammar_lessons"("is_active", "level");

-- CreateIndex
CREATE UNIQUE INDEX "grammar_exercises_code_key" ON "grammar_exercises"("code");

-- CreateIndex
CREATE INDEX "grammar_exercises_lesson_id_sort_order_idx" ON "grammar_exercises"("lesson_id", "sort_order");

-- CreateIndex
CREATE INDEX "user_grammar_progresses_user_id_mastery_status_idx" ON "user_grammar_progresses"("user_id", "mastery_status");

-- CreateIndex
CREATE UNIQUE INDEX "user_grammar_progresses_user_id_lesson_id_key" ON "user_grammar_progresses"("user_id", "lesson_id");

-- CreateIndex
CREATE INDEX "grammar_exercise_attempts_user_id_created_at_idx" ON "grammar_exercise_attempts"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "grammar_exercise_attempts_user_id_lesson_id_created_at_idx" ON "grammar_exercise_attempts"("user_id", "lesson_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_tutor_threads_user_id_updated_at_idx" ON "ai_tutor_threads"("user_id", "updated_at");

-- CreateIndex
CREATE INDEX "ai_tutor_messages_thread_id_created_at_idx" ON "ai_tutor_messages"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "voice_conversation_sessions_user_id_started_at_idx" ON "voice_conversation_sessions"("user_id", "started_at");

-- CreateIndex
CREATE INDEX "voice_conversation_sessions_user_id_status_idx" ON "voice_conversation_sessions"("user_id", "status");

-- CreateIndex
CREATE INDEX "voice_conversation_messages_session_id_created_at_idx" ON "voice_conversation_messages"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pronunciation_attempts" ADD CONSTRAINT "pronunciation_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pronunciation_attempts" ADD CONSTRAINT "pronunciation_attempts_sentence_id_fkey" FOREIGN KEY ("sentence_id") REFERENCES "sample_sentences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_usage_quotas" ADD CONSTRAINT "daily_usage_quotas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vocabulary_topics" ADD CONSTRAINT "vocabulary_topics_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "vocabulary_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vocabulary_words" ADD CONSTRAINT "vocabulary_words_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "vocabulary_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_word_progresses" ADD CONSTRAINT "user_word_progresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_word_progresses" ADD CONSTRAINT "user_word_progresses_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "vocabulary_words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vocabulary_quiz_attempts" ADD CONSTRAINT "vocabulary_quiz_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vocabulary_quiz_attempts" ADD CONSTRAINT "vocabulary_quiz_attempts_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "vocabulary_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_lessons" ADD CONSTRAINT "grammar_lessons_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "grammar_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_exercises" ADD CONSTRAINT "grammar_exercises_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "grammar_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_grammar_progresses" ADD CONSTRAINT "user_grammar_progresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_grammar_progresses" ADD CONSTRAINT "user_grammar_progresses_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "grammar_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_exercise_attempts" ADD CONSTRAINT "grammar_exercise_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grammar_exercise_attempts" ADD CONSTRAINT "grammar_exercise_attempts_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "grammar_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_tutor_threads" ADD CONSTRAINT "ai_tutor_threads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_tutor_messages" ADD CONSTRAINT "ai_tutor_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "ai_tutor_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_conversation_sessions" ADD CONSTRAINT "voice_conversation_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_conversation_messages" ADD CONSTRAINT "voice_conversation_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voice_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

