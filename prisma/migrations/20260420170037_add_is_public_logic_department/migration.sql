/*
  Warnings:

  - A unique constraint covering the columns `[enrollmentCode]` on the table `departments` will be added. If there are existing duplicate values, this will fail.
  - Changed the type of `role` on the `access_codes` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "access_codes" ADD COLUMN     "departmentId" TEXT,
DROP COLUMN "role",
ADD COLUMN     "role" "Role" NOT NULL;

-- AlterTable
ALTER TABLE "departments" ADD COLUMN     "enrollmentCode" TEXT,
ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT true;

-- DropEnum
DROP TYPE "AccessCodeRole";

-- CreateIndex
CREATE UNIQUE INDEX "departments_enrollmentCode_key" ON "departments"("enrollmentCode");

-- AddForeignKey
ALTER TABLE "access_codes" ADD CONSTRAINT "access_codes_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
