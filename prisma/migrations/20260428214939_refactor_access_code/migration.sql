/*
  Warnings:

  - You are about to drop the column `used` on the `access_codes` table. All the data in the column will be lost.
  - You are about to drop the column `usedByEmail` on the `access_codes` table. All the data in the column will be lost.
  - Changed the type of `role` on the `access_codes` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "AccessCodeRole" AS ENUM ('DEPARTMENT_HEAD', 'TECHNICIAN');

-- AlterTable
ALTER TABLE "access_codes" DROP COLUMN "used",
DROP COLUMN "usedByEmail",
ADD COLUMN     "currentUses" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "maxUses" INTEGER NOT NULL DEFAULT 1,
DROP COLUMN "role",
ADD COLUMN     "role" "AccessCodeRole" NOT NULL;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "accessCodeId" TEXT;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_accessCodeId_fkey" FOREIGN KEY ("accessCodeId") REFERENCES "access_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
