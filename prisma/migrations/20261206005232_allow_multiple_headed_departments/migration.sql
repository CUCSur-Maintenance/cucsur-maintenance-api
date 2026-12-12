-- DropIndex
DROP INDEX "departments_headUserId_key";

-- CreateIndex
CREATE INDEX "departments_headUserId_idx" ON "departments"("headUserId");
