-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Campus" ADD VALUE 'CASA_UNIVERSITARIA_AUTLAN';
ALTER TYPE "Campus" ADD VALUE 'CAMPO_TORTUGUERO';
ALTER TYPE "Campus" ADD VALUE 'LAS_URRACAS';
ALTER TYPE "Campus" ADD VALUE 'CUCSUR_ZONAS_COSTERAS';
