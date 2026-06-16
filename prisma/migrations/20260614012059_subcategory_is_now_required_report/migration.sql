/*
  Warnings:

  - Made the column `subcategory` on table `reports` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "reports" ALTER COLUMN "subcategory" SET NOT NULL;
