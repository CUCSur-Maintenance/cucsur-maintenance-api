-- AlterTable: rename subcategory to subject and merge faultType/serviceType into category
ALTER TABLE "reports" RENAME COLUMN "subcategory" TO "subject";

ALTER TABLE "reports" ADD COLUMN "category" TEXT;

UPDATE "reports"
SET "category" = COALESCE("faultType", "serviceType", 'OTHER');

ALTER TABLE "reports" ALTER COLUMN "category" SET NOT NULL;

ALTER TABLE "reports" DROP COLUMN "faultType",
DROP COLUMN "serviceType";

-- CreateIndex
CREATE INDEX "reports_type_category_idx" ON "reports"("type", "category");
