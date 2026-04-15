/*
  Warnings:

  - You are about to drop the column `buildingId` on the `reports` table. All the data in the column will be lost.
  - You are about to drop the `buildings` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `sede` to the `reports` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ImpactLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "Campus" AS ENUM ('CUCSUR_AUTLAN', 'CUCSUR_ANONAS', 'CUCSUR_EL_GRULLO', 'CUCSUR_POSGRADOS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Priority" ADD VALUE 'HIGH';
ALTER TYPE "Priority" ADD VALUE 'URGENT';

-- DropForeignKey
ALTER TABLE "reports" DROP CONSTRAINT "reports_buildingId_fkey";

-- AlterTable
ALTER TABLE "reports" DROP COLUMN "buildingId",
ADD COLUMN     "impact" "ImpactLevel" NOT NULL DEFAULT 'LOW',
ADD COLUMN     "sede" "Campus" NOT NULL,
ADD COLUMN     "subcategory" TEXT;

-- DropTable
DROP TABLE "buildings";
