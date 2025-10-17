-- Ensure pg_trgm extension for fast ILIKE searches on large JSON payloads
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keyset pagination: index to support WHERE tableId = ? ORDER BY tableId, id
CREATE INDEX IF NOT EXISTS "Row_tableId_id_idx" ON "Row"("tableId", "id");

-- GIN index for JSONB operations (exact/containment queries)
CREATE INDEX IF NOT EXISTS "Row_data_gin_idx" ON "Row" USING GIN ("data");

-- Trigram GIN index to accelerate `data::text ILIKE '%...%'` searches
CREATE INDEX IF NOT EXISTS "Row_data_trgm_idx" ON "Row" USING GIN ((data::text) gin_trgm_ops);

-- Support common list queries ordered by creation timestamps
CREATE INDEX IF NOT EXISTS "Column_tableId_createdAt_idx" ON "Column"("tableId", "createdAt");
CREATE INDEX IF NOT EXISTS "Table_baseId_createdAt_idx" ON "Table"("baseId", "createdAt");
CREATE INDEX IF NOT EXISTS "Base_userId_createdAt_idx" ON "Base"("userId", "createdAt" DESC);
