-- CreateEnum
CREATE TYPE "AiTutorCategory" AS ENUM ('VOCABULARY', 'GRAMMAR', 'EXPRESSION', 'GENERAL');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "ConversationTopic" AS ENUM ('DAILY_LIFE', 'TRAVEL', 'WORK_OFFICE', 'FOOD_RESTAURANT', 'SHOPPING', 'JOB_INTERVIEW');

-- CreateEnum
CREATE TYPE "ConversationSessionStatus" AS ENUM ('ACTIVE', 'ENDED');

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
CREATE INDEX "ai_tutor_threads_user_id_updated_at_idx" ON "ai_tutor_threads"("user_id", "updated_at");
CREATE INDEX "ai_tutor_messages_thread_id_created_at_idx" ON "ai_tutor_messages"("thread_id", "created_at");
CREATE INDEX "voice_conversation_sessions_user_id_started_at_idx" ON "voice_conversation_sessions"("user_id", "started_at");
CREATE INDEX "voice_conversation_sessions_user_id_status_idx" ON "voice_conversation_sessions"("user_id", "status");
CREATE INDEX "voice_conversation_messages_session_id_created_at_idx" ON "voice_conversation_messages"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "ai_tutor_threads" ADD CONSTRAINT "ai_tutor_threads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_tutor_messages" ADD CONSTRAINT "ai_tutor_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "ai_tutor_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voice_conversation_sessions" ADD CONSTRAINT "voice_conversation_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voice_conversation_messages" ADD CONSTRAINT "voice_conversation_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voice_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
