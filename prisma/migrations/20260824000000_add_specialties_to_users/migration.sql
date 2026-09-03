-- Add the plural `specialties` array column to match the schema
ALTER TABLE "users" ADD COLUMN "specialties" TEXT[];

-- Migrate existing singular `specialty` values into the new array
UPDATE "users" SET "specialties" = ARRAY["specialty"] WHERE "specialty" IS NOT NULL;

-- Drop the old singular column
ALTER TABLE "users" DROP COLUMN "specialty";

-- Ensure the default matches the schema (@default([]))
ALTER TABLE "users" ALTER COLUMN "specialties" SET DEFAULT '{}';
