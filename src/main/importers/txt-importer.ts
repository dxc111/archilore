// ============================================================================
// Archilore — TXT 作品落库持久化引擎 (TXT Novel Importer)
// 使用 Drizzle ORM 链式 API 完成项目实体、分卷大纲与章节正文的原子化创建
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { sql, eq } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';
import { saveBlocks } from '../storage/block-store.js';
import type { ImportTxtOptions } from '@shared/types/import.js';
import type { Project, ContentBlock } from '@shared/types/index.js';

export async function importTxtProject(options: ImportTxtOptions): Promise<Project> {
  const drizzleDb = getDrizzleDb();
  const projectId = uuidv4();
  const nowStr = new Date().toISOString();

  // 1. 创建 Project 记录
  drizzleDb
    .insert(schema.projects)
    .values({
      id: projectId,
      workspaceId: options.workspaceId || 'default',
      name: options.projectName.trim() || '未命名作品',
      description: options.description?.trim() || '',
      template: options.template || 'novel',
      settings: JSON.stringify({}),
      deletedAt: null,
      createdAt: sql`(datetime('now'))`,
      updatedAt: sql`(datetime('now'))`,
    })
    .run();

  let globalOrder = 0;

  // 2. 遍历卷与章节，创建大纲树节点并写入正文 Block
  for (let vIndex = 0; vIndex < options.volumes.length; vIndex++) {
    const vol = options.volumes[vIndex];
    const volumeId = uuidv4();
    globalOrder += 1;

    // 创建卷节点
    drizzleDb
      .insert(schema.outlineNodes)
      .values({
        id: volumeId,
        projectId,
        parentId: null,
        title: vol.title,
        level: 'volume',
        sortOrder: globalOrder,
        status: 'draft',
        synopsis: '',
        wordCount: vol.wordCount,
        tags: '[]',
        notes: '',
        deletedAt: null,
        createdAt: sql`(datetime('now'))`,
        updatedAt: sql`(datetime('now'))`,
      })
      .run();

    // 遍历创建卷下的章节节点
    for (let cIndex = 0; cIndex < vol.chapters.length; cIndex++) {
      const chap = vol.chapters[cIndex];
      const chapterId = uuidv4();
      globalOrder += 1;

      drizzleDb
        .insert(schema.outlineNodes)
        .values({
          id: chapterId,
          projectId,
          parentId: volumeId,
          title: chap.title,
          level: 'chapter',
          sortOrder: globalOrder,
          status: 'draft',
          synopsis: '',
          wordCount: chap.wordCount,
          tags: '[]',
          notes: '',
          deletedAt: null,
          createdAt: sql`(datetime('now'))`,
          updatedAt: sql`(datetime('now'))`,
        })
        .run();

      // 正文 Block 持久化
      const block: ContentBlock = {
        id: `blk_${chapterId}`,
        nodeId: chapterId,
        type: 'paragraph',
        content: chap.content,
        order: 0,
        wordCount: chap.wordCount,
        hash: '',
        mentionedCharacterIds: [],
        updatedAt: nowStr,
      };

      saveBlocks(projectId, chapterId, [block]);
    }
  }

  const workspaceId = options.workspaceId || 'default';
  for (const person of options.characters || []) {
    const name = person.name?.trim();
    if (!name) continue;
    drizzleDb
      .insert(schema.characters)
      .values({
        id: uuidv4(),
        projectId,
        workspaceId,
        name,
        role: 'supporting',
        summary: person.summary?.trim() || '从书稿中确认',
        appearance: '',
        visualAnchorPrompt: '',
      })
      .run();
  }

  for (const place of options.locations || []) {
    const name = place.name?.trim();
    if (!name) continue;
    drizzleDb
      .insert(schema.locations)
      .values({
        id: uuidv4(),
        projectId,
        workspaceId,
        name,
        type: 'landmark',
        summary: place.summary?.trim() || '从书稿中确认',
        description: '',
      })
      .run();
  }

  for (const hook of options.hooks || []) {
    const title = hook.title?.trim();
    if (!title) continue;
    drizzleDb
      .insert(schema.plotHooks)
      .values({
        id: uuidv4(),
        projectId,
        title,
        content: hook.content?.trim() || '',
        status: 'planted',
      })
      .run();
  }

  // 3. 读取并返回新创建的项目
  const row = (await drizzleDb.query.projects.findFirst({
    where: eq(schema.projects.id, projectId),
  })) as any;

  if (!row) {
    throw new Error(`Failed to retrieve imported project ${projectId}`);
  }

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    description: row.description,
    template: row.template,
    settings: JSON.parse(row.settings || '{}'),
    axioms: [],
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
