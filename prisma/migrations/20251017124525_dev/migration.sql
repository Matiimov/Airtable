-- DropIndex (tolerate missing indexes on fresh databases)
DROP INDEX IF EXISTS "public"."Base_userId_createdAt_idx";

-- DropIndex
DROP INDEX IF EXISTS "public"."Column_tableId_createdAt_idx";

-- DropIndex
DROP INDEX IF EXISTS "public"."Table_baseId_createdAt_idx";

-- RenameIndex (only if the source index exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'i'
      AND c.relname = 'Row_data_gin_idx'
      AND n.nspname = 'public'
  ) THEN
    ALTER INDEX "public"."Row_data_gin_idx" RENAME TO "Row_data_idx";
  END IF;
END
$$;
