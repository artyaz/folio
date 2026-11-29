import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const folders = sqliteTable('folders', {
  id: text('id').primaryKey(),
  parentId: text('parent_id'),
  name: text('name').notNull(),
  relateToNeighbours: integer('relate_to_neighbours', { mode: 'boolean' }).notNull().default(true),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
});

export const artifacts = sqliteTable('artifacts', {
  id: text('id').primaryKey(),
  folderId: text('folder_id').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  code: text('code').notNull().default(''),
  manifestJson: text('manifest_json').notNull().default('{}'),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  lastOpenedAt: text('last_opened_at'),
});

export const artifactVersions = sqliteTable('artifact_versions', {
  id: text('id').primaryKey(),
  artifactId: text('artifact_id').notNull(),
  version: integer('version').notNull(),
  code: text('code').notNull(),
  summary: text('summary').notNull(),
  createdAt: text('created_at').notNull(),
});

export const vaultDocs = sqliteTable('vault_docs', {
  id: text('id').primaryKey(),
  folderId: text('folder_id').notNull(),
  path: text('path').notNull(),
  content: text('content').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sources = sqliteTable('sources', {
  id: text('id').primaryKey(),
  folderId: text('folder_id').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  configJson: text('config_json').notNull().default('{}'),
  cursorIndex: integer('cursor_index').notNull().default(0),
});

export const sourceChunks = sqliteTable('source_chunks', {
  id: text('id').primaryKey(),
  sourceId: text('source_id').notNull(),
  index: integer('chunk_index').notNull(),
  text: text('text').notNull(),
  metaJson: text('meta_json').notNull().default('{}'),
});

export const kvStore = sqliteTable('kv_store', {
  scope: text('scope').notNull(),
  key: text('key').notNull(),
  valueJson: text('value_json').notNull(),
}, (table) => [primaryKey({ columns: [table.scope, table.key] })]);

export const collections = sqliteTable('collections', {
  id: text('id').primaryKey(),
  scope: text('scope').notNull(),
  collectionName: text('collection_name').notNull(),
  docJson: text('doc_json').notNull(),
  createdAt: text('created_at').notNull(),
});

export const srsItems = sqliteTable('srs_items', {
  id: text('id').primaryKey(),
  folderId: text('folder_id').notNull(),
  artifactId: text('artifact_id'),
  conceptId: text('concept_id').notNull(),
  payloadJson: text('payload_json').notNull(),
  stability: real('stability').notNull().default(1),
  difficulty: real('difficulty').notNull().default(5),
  reps: integer('reps').notNull().default(0),
  lapses: integer('lapses').notNull().default(0),
  dueAt: text('due_at').notNull(),
});

export const knowledgeNodes = sqliteTable('knowledge_nodes', {
  folderId: text('folder_id').notNull(),
  conceptId: text('concept_id').notNull(),
  unitPath: text('unit_path').notNull(),
  status: text('status').notNull().default('unread'),
  learnedAt: text('learned_at'),
  scoreAvg: real('score_avg').notNull().default(0),
});
