-- CreateEnum
CREATE TYPE "GrammarMasteryStatus" AS ENUM ('NOT_STARTED', 'NEEDS_REVIEW', 'IN_PROGRESS', 'MASTERED');

-- CreateEnum
CREATE TYPE "GrammarExerciseType" AS ENUM ('MULTIPLE_CHOICE', 'FILL_BLANK', 'ERROR_CORRECTION');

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

-- CreateIndex
CREATE UNIQUE INDEX "grammar_groups_code_key" ON "grammar_groups"("code");
CREATE INDEX "grammar_groups_is_active_sort_order_idx" ON "grammar_groups"("is_active", "sort_order");

CREATE UNIQUE INDEX "grammar_lessons_code_key" ON "grammar_lessons"("code");
CREATE INDEX "grammar_lessons_group_id_sort_order_idx" ON "grammar_lessons"("group_id", "sort_order");
CREATE INDEX "grammar_lessons_is_active_level_idx" ON "grammar_lessons"("is_active", "level");

CREATE UNIQUE INDEX "grammar_exercises_code_key" ON "grammar_exercises"("code");
CREATE INDEX "grammar_exercises_lesson_id_sort_order_idx" ON "grammar_exercises"("lesson_id", "sort_order");

CREATE UNIQUE INDEX "user_grammar_progresses_user_id_lesson_id_key" ON "user_grammar_progresses"("user_id", "lesson_id");
CREATE INDEX "user_grammar_progresses_user_id_mastery_status_idx" ON "user_grammar_progresses"("user_id", "mastery_status");

CREATE INDEX "grammar_exercise_attempts_user_id_created_at_idx" ON "grammar_exercise_attempts"("user_id", "created_at");
CREATE INDEX "grammar_exercise_attempts_user_id_lesson_id_created_at_idx" ON "grammar_exercise_attempts"("user_id", "lesson_id", "created_at");

-- AddForeignKey
ALTER TABLE "grammar_lessons" ADD CONSTRAINT "grammar_lessons_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "grammar_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grammar_exercises" ADD CONSTRAINT "grammar_exercises_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "grammar_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_grammar_progresses" ADD CONSTRAINT "user_grammar_progresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_grammar_progresses" ADD CONSTRAINT "user_grammar_progresses_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "grammar_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grammar_exercise_attempts" ADD CONSTRAINT "grammar_exercise_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grammar_exercise_attempts" ADD CONSTRAINT "grammar_exercise_attempts_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "grammar_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
