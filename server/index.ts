import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { desc } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import * as schema from './schema';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../data');
if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL) {
  throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for persistent Vercel storage.');
}
if (!process.env.VERCEL) await mkdir(dataDir, { recursive: true });

const databaseUrl = process.env.TURSO_DATABASE_URL ?? `file:${path.join(dataDir, 'studio.db')}`;
const client = createClient({
  url: databaseUrl,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
const db = drizzle(client, { schema });

await client.batch([
  `CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, parent_id TEXT, name TEXT NOT NULL, relate_to_neighbours INTEGER NOT NULL DEFAULT 1, pinned INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS artifacts (id TEXT PRIMARY KEY, folder_id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, code TEXT NOT NULL DEFAULT '', manifest_json TEXT NOT NULL DEFAULT '{}', pinned INTEGER NOT NULL DEFAULT 0, last_opened_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS artifact_versions (id TEXT PRIMARY KEY, artifact_id TEXT NOT NULL, version INTEGER NOT NULL, code TEXT NOT NULL, summary TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS vault_docs (id TEXT PRIMARY KEY, folder_id TEXT NOT NULL, path TEXT NOT NULL, content TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, folder_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, config_json TEXT NOT NULL DEFAULT '{}', cursor_index INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS source_chunks (id TEXT PRIMARY KEY, source_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, text TEXT NOT NULL, meta_json TEXT NOT NULL DEFAULT '{}')`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS source_chunks_fts USING fts5(text, content='source_chunks', content_rowid='rowid')`,
  `CREATE TRIGGER IF NOT EXISTS source_chunks_ai AFTER INSERT ON source_chunks BEGIN INSERT INTO source_chunks_fts(rowid, text) VALUES (new.rowid, new.text); END`,
  `CREATE TRIGGER IF NOT EXISTS source_chunks_ad AFTER DELETE ON source_chunks BEGIN INSERT INTO source_chunks_fts(source_chunks_fts, rowid, text) VALUES ('delete', old.rowid, old.text); END`,
  `CREATE TRIGGER IF NOT EXISTS source_chunks_au AFTER UPDATE ON source_chunks BEGIN INSERT INTO source_chunks_fts(source_chunks_fts, rowid, text) VALUES ('delete', old.rowid, old.text); INSERT INTO source_chunks_fts(rowid, text) VALUES (new.rowid, new.text); END`,
  `CREATE TABLE IF NOT EXISTS kv_store (scope TEXT NOT NULL, key TEXT NOT NULL, value_json TEXT NOT NULL, PRIMARY KEY (scope, key))`,
  `CREATE TABLE IF NOT EXISTS collections (id TEXT PRIMARY KEY, scope TEXT NOT NULL, collection_name TEXT NOT NULL, doc_json TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS srs_items (id TEXT PRIMARY KEY, folder_id TEXT NOT NULL, artifact_id TEXT, concept_id TEXT NOT NULL, payload_json TEXT NOT NULL, stability REAL NOT NULL DEFAULT 1, difficulty REAL NOT NULL DEFAULT 5, reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, due_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS knowledge_nodes (folder_id TEXT NOT NULL, concept_id TEXT NOT NULL, unit_path TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'unread', learned_at TEXT, score_avg REAL NOT NULL DEFAULT 0, PRIMARY KEY (folder_id, concept_id))`,
], 'write');

const count = await client.execute('SELECT COUNT(*) AS count FROM folders');
if (Number(count.rows[0]?.count ?? 0) === 0) {
  const now = new Date().toISOString();
  await client.batch([
    { sql: 'INSERT INTO folders (id, name, relate_to_neighbours, pinned, created_at) VALUES (?, ?, ?, ?, ?)', args: ['rhetoric', 'Rhetoric & Style', 1, 1, now] },
    { sql: 'INSERT INTO folders (id, name, relate_to_neighbours, pinned, created_at) VALUES (?, ?, ?, ?, ?)', args: ['literature', 'Close Reading', 0, 0, now] },
    { sql: 'INSERT INTO artifacts (id, folder_id, name, kind, code, manifest_json, pinned, last_opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['zeugma-trainer', 'rhetoric', 'Zeugma Trainer', 'jsx', '', JSON.stringify({ role: 'Practice identifying and writing zeugma', collection: 'zeugma-progress' }), 1, now] },
    { sql: 'INSERT INTO artifacts (id, folder_id, name, kind, code, manifest_json, pinned, last_opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['clause-builder', 'rhetoric', 'Clause Builder', 'lesson_runner', '', JSON.stringify({ role: 'Build clauses with concrete and abstract nouns' }), 0, now] },
    { sql: 'INSERT INTO artifacts (id, folder_id, name, kind, code, manifest_json, pinned, last_opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['passage-notes', 'literature', 'Passage Notes', 'jsx', '', JSON.stringify({ role: 'Practice close reading with a source passage' }), 0, now] },
    { sql: 'INSERT INTO sources (id, folder_id, name, type, config_json, cursor_index) VALUES (?, ?, ?, ?, ?, ?)', args: ['pride-and-prejudice', 'rhetoric', 'Pride and Prejudice', 'sample', '{}', 0] },
    { sql: 'INSERT INTO source_chunks (id, source_id, chunk_index, text, meta_json) VALUES (?, ?, ?, ?, ?)', args: ['pp-1', 'pride-and-prejudice', 0, 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.', JSON.stringify({ chapter: 1 })] },
    { sql: 'INSERT INTO source_chunks (id, source_id, chunk_index, text, meta_json) VALUES (?, ?, ?, ?, ?)', args: ['pp-2', 'pride-and-prejudice', 1, 'She was a woman of mean understanding, little information, and uncertain temper.', JSON.stringify({ chapter: 1 })] },
    { sql: 'INSERT INTO source_chunks (id, source_id, chunk_index, text, meta_json) VALUES (?, ?, ?, ?, ?)', args: ['pp-3', 'pride-and-prejudice', 2, 'Vanity and pride are different things, though the words are often used synonymously.', JSON.stringify({ chapter: 5 })] },
    { sql: 'INSERT INTO source_chunks (id, source_id, chunk_index, text, meta_json) VALUES (?, ?, ?, ?, ?)', args: ['pp-4', 'pride-and-prejudice', 3, 'I could easily forgive his pride, if he had not mortified mine.', JSON.stringify({ chapter: 5 })] },
    { sql: 'INSERT INTO source_chunks (id, source_id, chunk_index, text, meta_json) VALUES (?, ?, ?, ?, ?)', args: ['pp-5', 'pride-and-prejudice', 4, 'There is, I believe, in every disposition a tendency to some particular evil, a natural defect, which not even the best education can overcome.', JSON.stringify({ chapter: 11 })] },
    { sql: 'INSERT INTO vault_docs (id, folder_id, path, content, updated_at) VALUES (?, ?, ?, ?, ?)', args: ['rhetoric-guide', 'rhetoric', 'study-guide.md', '# Rhetoric & Style\n\nPractice figures of speech by noticing how a single word can govern two unlike ideas. Start with the concrete meaning, then listen for the emotional turn.\n\n## Current focus\n- Zeugma: one governing word, two distinct objects\n- Prefer a crisp ending over an explanation', now] },
    { sql: 'INSERT INTO srs_items (id, folder_id, artifact_id, concept_id, payload_json, due_at) VALUES (?, ?, ?, ?, ?, ?)', args: ['srs-zeugma', 'rhetoric', 'zeugma-trainer', 'zeugma', JSON.stringify({ prompt: 'What makes a zeugma memorable?', answer: 'One governing word connects two unlike ideas.' }), now] },
    { sql: 'INSERT INTO knowledge_nodes (folder_id, concept_id, unit_path, status, score_avg) VALUES (?, ?, ?, ?, ?)', args: ['rhetoric', 'zeugma', 'modules/01-zeugma.md', 'in_progress', 0.72] },
    { sql: 'INSERT INTO knowledge_nodes (folder_id, concept_id, unit_path, status, score_avg) VALUES (?, ?, ?, ?, ?)', args: ['rhetoric', 'metaphor', 'modules/02-metaphor.md', 'unread', 0] },
  ], 'write');
}

export const app = new Hono();
app.use('/api/*', cors({ origin: process.env.APP_ORIGIN ?? '*' }));
app.get('/api/health', (c) => c.json({ ok: true, storage: databaseUrl.startsWith('libsql:') || databaseUrl.startsWith('https:') ? 'turso' : 'local-sqlite' }));

app.get('/api/workspace', async (c) => {
  const [folderRows, artifactRows, sourceRows, dueRows, knowledgeRows] = await Promise.all([
    db.select().from(schema.folders).orderBy(desc(schema.folders.pinned), schema.folders.name),
    client.execute('SELECT * FROM artifacts ORDER BY pinned DESC, name'),
    client.execute('SELECT s.*, (SELECT COUNT(*) FROM source_chunks sc WHERE sc.source_id = s.id) AS item_count FROM sources s'),
    client.execute('SELECT * FROM srs_items WHERE due_at <= ? ORDER BY due_at', [new Date().toISOString()]),
    client.execute('SELECT * FROM knowledge_nodes'),
  ]);
  return c.json({ folders: folderRows, artifacts: artifactRows.rows, sources: sourceRows.rows, due: dueRows.rows, knowledge: knowledgeRows.rows });
});

app.patch('/api/folders/:id', async (c) => {
  const body = await c.req.json<{ relateToNeighbours?: boolean }>();
  if (typeof body.relateToNeighbours !== 'boolean') return c.json({ error: 'Set relateToNeighbours to a boolean.' }, 400);
  const result = await client.execute('UPDATE folders SET relate_to_neighbours = ? WHERE id = ?', [body.relateToNeighbours ? 1 : 0, c.req.param('id')]);
  if (result.rowsAffected === 0) return c.json({ error: 'Folder not found.' }, 404);
  return c.json({ ok: true });
});

app.get('/api/sources/:id/sample', async (c) => {
  const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 3), 1), 20);
  const rows = await client.execute('SELECT id, source_id AS sourceId, chunk_index AS sortIndex, text, meta_json AS metaJson FROM source_chunks WHERE source_id = ? ORDER BY chunk_index LIMIT ?', [c.req.param('id'), limit]);
  return c.json({ items: rows.rows.map((row) => ({ ...row, meta: JSON.parse(String(row.metaJson)) })) });
});

app.get('/api/sources/:id/next', async (c) => {
  const sourceId = c.req.param('id');
  const source = await client.execute('SELECT cursor_index FROM sources WHERE id = ?', [sourceId]);
  if (!source.rows.length) return c.json({ error: 'Source not found.' }, 404);
  const cursor = Number(source.rows[0].cursor_index);
  const row = await client.execute('SELECT id, source_id AS sourceId, chunk_index AS sortIndex, text, meta_json AS metaJson FROM source_chunks WHERE source_id = ? ORDER BY (chunk_index < ?), chunk_index LIMIT 1', [sourceId, cursor]);
  if (!row.rows.length) return c.json({ error: 'This source has no items yet.' }, 404);
  const item = row.rows[0];
  await client.execute('UPDATE sources SET cursor_index = ? WHERE id = ?', [Number(item.sortIndex) + 1, sourceId]);
  return c.json({ item: { ...item, meta: JSON.parse(String(item.metaJson)) } });
});

app.get('/api/sources/:id/search', async (c) => {
  const terms = (c.req.query('q') ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 8);
  if (!terms.length) return c.json({ items: [] });
  const expression = terms.map((term) => `"${term.replaceAll('"', '""')}"`).join(' AND ');
  try {
    const rows = await client.execute('SELECT sc.id, sc.source_id AS sourceId, sc.chunk_index AS sortIndex, sc.text, sc.meta_json AS metaJson FROM source_chunks_fts JOIN source_chunks sc ON source_chunks_fts.rowid = sc.rowid WHERE source_chunks_fts MATCH ? AND sc.source_id = ? LIMIT 20', [expression, c.req.param('id')]);
    return c.json({ items: rows.rows.map((row) => ({ ...row, meta: JSON.parse(String(row.metaJson)) })) });
  } catch {
    return c.json({ items: [] });
  }
});

app.get('/api/settings/endpoint', async (c) => {
  const rows = await client.execute('SELECT key, value_json FROM kv_store WHERE scope = ? AND key IN (?, ?)', ['global', 'endpoint.baseURL', 'endpoint.apiKey']);
  const values = Object.fromEntries(rows.rows.map((row) => [String(row.key), JSON.parse(String(row.value_json)) as string]));
  return c.json({ baseURL: values['endpoint.baseURL'] ?? '', configured: Boolean(values['endpoint.apiKey']) });
});

app.put('/api/settings/endpoint', async (c) => {
  const body = await c.req.json<{ baseURL?: string; apiKey?: string }>();
  const baseURL = body.baseURL?.trim().replace(/\/$/, '');
  if (!baseURL || !/^https?:\/\//.test(baseURL)) return c.json({ error: 'Enter a valid http(s) base URL.' }, 400);
  const statements = [{ sql: 'INSERT INTO kv_store (scope, key, value_json) VALUES (?, ?, ?) ON CONFLICT(scope, key) DO UPDATE SET value_json = excluded.value_json', args: ['global', 'endpoint.baseURL', JSON.stringify(baseURL)] }];
  if (body.apiKey?.trim()) statements.push({ sql: 'INSERT INTO kv_store (scope, key, value_json) VALUES (?, ?, ?) ON CONFLICT(scope, key) DO UPDATE SET value_json = excluded.value_json', args: ['global', 'endpoint.apiKey', JSON.stringify(body.apiKey.trim())] });
  await client.batch(statements, 'write');
  return c.json({ ok: true });
});

async function endpointConfig() {
  const rows = await client.execute('SELECT key, value_json FROM kv_store WHERE scope = ? AND key IN (?, ?)', ['global', 'endpoint.baseURL', 'endpoint.apiKey']);
  const values = Object.fromEntries(rows.rows.map((row) => [String(row.key), JSON.parse(String(row.value_json)) as string]));
  return { baseURL: values['endpoint.baseURL'], apiKey: values['endpoint.apiKey'] };
}

app.get('/api/ai/models', async (c) => {
  const endpoint = await endpointConfig();
  if (!endpoint.baseURL) return c.json({ error: 'Configure an endpoint first.' }, 400);
  try {
    const response = await fetch(`${endpoint.baseURL}/models`, { headers: endpoint.apiKey ? { Authorization: `Bearer ${endpoint.apiKey}` } : {} });
    const body = await response.json() as { data?: unknown[]; error?: { message?: string } };
    if (!response.ok) return c.json({ error: body.error?.message ?? `Model discovery failed (${response.status}).` }, response.status as 400);
    return c.json({ data: body.data ?? [] });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Could not reach the endpoint.' }, 502);
  }
});

app.post('/api/ai/chat', async (c) => {
  const endpoint = await endpointConfig();
  if (!endpoint.baseURL) return c.json({ error: 'Configure an endpoint first.' }, 400);
  const payload = await c.req.json<Record<string, unknown>>();
  try {
    const response = await fetch(`${endpoint.baseURL}/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(endpoint.apiKey ? { Authorization: `Bearer ${endpoint.apiKey}` } : {}) }, body: JSON.stringify(payload),
    });
    return new Response(response.body, { status: response.status, headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'application/json' } });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Could not reach the endpoint.' }, 502);
  }
});

app.post('/api/srs/:conceptId/review', async (c) => {
  const { conceptId } = c.req.param();
  const { rating } = await c.req.json<{ rating: 'again' | 'hard' | 'good' | 'easy' }>();
  const days = { again: 0.007, hard: 1, good: 4, easy: 9 }[rating];
  if (days === undefined) return c.json({ error: 'Choose a valid rating.' }, 400);
  const dueAt = new Date(Date.now() + days * 86_400_000).toISOString();
  await client.execute('UPDATE srs_items SET due_at = ?, reps = reps + 1, lapses = lapses + ? WHERE concept_id = ?', [dueAt, rating === 'again' ? 1 : 0, conceptId]);
  return c.json({ dueAt });
});

export default app;
