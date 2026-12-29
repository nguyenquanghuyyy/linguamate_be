-- CreateEnum
CREATE TYPE "LearningModuleType" AS ENUM ('PRONUNCIATION', 'VOICE_CONVERSATION', 'VOCABULARY', 'GRAMMAR');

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

-- CreateIndex
CREATE INDEX "learning_activities_user_id_created_at_idx" ON "learning_activities"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "learning_activities_user_id_module_type_created_at_idx" ON "learning_activities"("user_id", "module_type", "created_at");

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
