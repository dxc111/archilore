import { v4 as uuidv4 } from 'uuid';
import { and, eq } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';
import { extractSpeakerNames } from '../../shared/manuscript-rules.js';

export interface PendingMentionRow {
  id: string;
  projectId: string;
  nodeId: string | null;
  name: string;
  note: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

function knownNames(projectId: string): Set<string> {
  const drizzleDb = getDrizzleDb();
  const rows = drizzleDb.query.characters.findMany({
    where: eq(schema.characters.projectId, projectId),
    columns: { name: true, aliases: true },
  }).sync();

  const names = new Set<string>();
  for (const row of rows) {
    if (row.name) names.add(row.name);
    try {
      const aliases = JSON.parse(row.aliases || '[]') as string[];
      for (const alias of aliases) {
        if (alias) names.add(alias);
      }
    } catch {
      // ignore malformed aliases
    }
  }
  return names;
}

export function listPendingMentions(projectId: string): PendingMentionRow[] {
  const drizzleDb = getDrizzleDb();
  return drizzleDb.query.pendingMentions.findMany({
    where: and(
      eq(schema.pendingMentions.projectId, projectId),
      eq(schema.pendingMentions.status, 'pending')
    ),
  }).sync() as PendingMentionRow[];
}

export function notePendingMention(projectId: string, nodeId: string | null, name: string, note = ''): PendingMentionRow | null {
  const cleaned = name.trim();
  if (cleaned.length < 2 || cleaned.length > 12) return null;
  if (knownNames(projectId).has(cleaned)) return null;

  const drizzleDb = getDrizzleDb();
  const existing = drizzleDb.query.pendingMentions.findMany({
    where: and(
      eq(schema.pendingMentions.projectId, projectId),
      eq(schema.pendingMentions.name, cleaned)
    ),
  }).sync();

  if (existing.length > 0) {
    const row = existing[0] as PendingMentionRow;
    if (row.status === 'dismissed' || row.status === 'promoted') return null;
    return row;
  }

  const now = new Date().toISOString();
  const created: PendingMentionRow = {
    id: `men_${uuidv4().slice(0, 8)}`,
    projectId,
    nodeId,
    name: cleaned,
    note,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  drizzleDb.insert(schema.pendingMentions).values(created).run();
  return created;
}

export function dismissPendingMention(id: string): void {
  const drizzleDb = getDrizzleDb();
  drizzleDb
    .update(schema.pendingMentions)
    .set({ status: 'dismissed', updatedAt: new Date().toISOString() })
    .where(eq(schema.pendingMentions.id, id))
    .run();
}

export function syncPendingMentions(projectId: string, nodeId: string, plainText: string): void {
  const names = extractSpeakerNames(plainText);
  for (const name of names) {
    notePendingMention(projectId, nodeId, name, '这一章里顺手写出的称呼');
  }
}
