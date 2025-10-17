-- DropIndex
DROP INDEX "public"."Base_userId_createdAt_idx";

-- DropIndex
DROP INDEX "public"."Column_tableId_createdAt_idx";

-- DropIndex
DROP INDEX "public"."Table_baseId_createdAt_idx";

-- RenameIndex
ALTER INDEX "Row_data_gin_idx" RENAME TO "Row_data_idx";
