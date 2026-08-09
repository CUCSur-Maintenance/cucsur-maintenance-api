/*
  Warnings:

  - The `faultType` column on the `reports` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `serviceType` column on the `reports` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `specialty` column on the `users` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `sede` on the `reports` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "reports" DROP COLUMN "faultType",
ADD COLUMN     "faultType" TEXT,
DROP COLUMN "serviceType",
ADD COLUMN     "serviceType" TEXT,
DROP COLUMN "sede",
ADD COLUMN     "sede" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "users" DROP COLUMN "specialty",
ADD COLUMN     "specialty" TEXT;

-- DropEnum
DROP TYPE "Campus";

-- DropEnum
DROP TYPE "FaultType";

-- DropEnum
DROP TYPE "ServiceType";

-- DropEnum
DROP TYPE "TechnicianSpecialty";
