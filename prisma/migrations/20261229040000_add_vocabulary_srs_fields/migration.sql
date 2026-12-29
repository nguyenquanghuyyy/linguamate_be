-- AlterTable
ALTER TABLE "user_word_progresses"
ADD COLUMN "srs_level" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "next_review_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_srs_level_idx" ON "user_word_progresses"("user_id", "srs_level");

-- CreateIndex
CREATE INDEX "user_word_progresses_user_id_next_review_at_idx" ON "user_word_progresses"("user_id", "next_review_at");
