// ============================================================================
// Archilore — 物理磁盘 Vault 存储同步服务 (Local-First Physical Vault)
// 将 IP 宇宙母体与作品群映射为纯净透明的磁盘文件夹结构（类似 Obsidian Vault）
// 兼容 Git 版本控制与 iCloud / 坚果云 / WebDAV 同步
// ============================================================================

import { app, shell, dialog } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { eq, and, ne, asc, sql, isNull } from 'drizzle-orm';
import { getDrizzleDb, schema } from './database.js';
import { loadBlocks } from './block-store.js';

function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || '未命名';
}

/**
 * 获取指定 IP 宇宙的物理 Vault 磁盘目录路径。
 * 若尚未指定，则默认存放在 `<userData>/vaults/{workspaceId}`。
 */
export function getVaultPath(workspaceId: string): string {
  const drizzleDb = getDrizzleDb();
  const row = drizzleDb.query.workspaces.findFirst({
    where: eq(schema.workspaces.id, workspaceId),
    columns: { vaultPath: true },
  }).sync();

  if (row?.vaultPath && row.vaultPath.trim().length > 0) {
    return row.vaultPath.trim();
  }

  const defaultDir = join(app.getPath('userData'), 'vaults', workspaceId);
  if (!existsSync(defaultDir)) {
    mkdirSync(defaultDir, { recursive: true });
  }
  return defaultDir;
}

/**
 * 设置指定 IP 宇宙的物理 Vault 目录路径。
 */
export function setVaultPath(workspaceId: string, customPath: string): void {
  const drizzleDb = getDrizzleDb();
  const normalized = customPath.trim();
  if (!existsSync(normalized)) {
    mkdirSync(normalized, { recursive: true });
  }
  drizzleDb
    .update(schema.workspaces)
    .set({ vaultPath: normalized, updatedAt: sql`(datetime('now'))` })
    .where(eq(schema.workspaces.id, workspaceId))
    .run();
}

/**
 * 弹出系统原生文件夹选择器，供用户自定义选择 Vault 目录。
 */
export async function pickVaultFolder(): Promise<string | null> {
  const res = await dialog.showOpenDialog({
    title: '选择 IP 宇宙本地物理存储文件夹 (Vault)',
    properties: ['openDirectory', 'createDirectory'],
  });

  if (res.canceled || res.filePaths.length === 0) {
    return null;
  }
  return res.filePaths[0];
}

/**
 * 在操作系统资源管理器中高亮打开当前宇宙的 Vault 目录。
 */
export async function revealVault(workspaceId: string): Promise<string> {
  const targetDir = getVaultPath(workspaceId);
  if (!existsSync(targetDir)) {
    mkdirSync(targetDir, { recursive: true });
  }
  await shell.openPath(targetDir);
  return targetDir;
}

/**
 * 将整个 IP 宇宙及其所包含的所有作品一键镜像同步到磁盘物理 Vault 中。
 * 格式包括:
 * - universe.json (宇宙配置、全局公理与共享角色)
 * - {ProjectName}/project.json (作品元数据)
 * - {ProjectName}/axioms.md (作品专有公理)
 * - {ProjectName}/characters.json (作品角色池)
 * - {ProjectName}/Volumes/{VolumeName}/{ChapterName}.md (纯净 Markdown 章节正文)
 */
export async function syncWorkspaceToVault(
  workspaceId: string
): Promise<{ success: boolean; path: string; filesCount: number }> {
  const drizzleDb = getDrizzleDb();
  const vaultDir = getVaultPath(workspaceId);

  if (!existsSync(vaultDir)) {
    mkdirSync(vaultDir, { recursive: true });
  }

  let filesWritten = 0;

  // 1. 查询宇宙信息及宇宙级公理和角色
  const workspace = await drizzleDb.query.workspaces.findFirst({
    where: eq(schema.workspaces.id, workspaceId),
  });
  if (!workspace) {
    throw new Error(`找不到 ID 为 ${workspaceId} 的 IP 宇宙`);
  }

  const universeAxioms = await drizzleDb.query.axioms.findMany({
    where: and(
      eq(schema.axioms.workspaceId, workspaceId),
      eq(schema.axioms.scope, 'universe')
    ),
    columns: {
      id: true,
      title: true,
      content: true,
      category: true,
      enabled: true,
      sortOrder: true,
      createdAt: true,
    },
  });

  const rawUniverseCharacters = await drizzleDb.query.characters.findMany({
    where: and(
      eq(schema.characters.workspaceId, workspaceId),
      eq(schema.characters.scope, 'universe')
    ),
  });
  const universeCharacters = rawUniverseCharacters.map((c) => ({
    ...c,
    aliases: JSON.parse(c.aliases || '[]'),
    personality: JSON.parse(c.personality || '[]'),
    weaknesses: JSON.parse(c.weaknesses || '[]'),
    abilities: JSON.parse(c.abilities || '[]'),
    constraints: JSON.parse(c.constraints || '[]'),
  }));

  const universeMeta = {
    id: workspace.id,
    name: workspace.name,
    description: workspace.description,
    color: workspace.color,
    icon: workspace.icon,
    syncedAt: new Date().toISOString(),
    axioms: universeAxioms,
    characters: universeCharacters,
  };

  writeFileSync(
    join(vaultDir, 'universe.json'),
    JSON.stringify(universeMeta, null, 2),
    'utf-8'
  );
  filesWritten++;

  // 2. 导出宇宙下所有项目
  const projects = await drizzleDb.query.projects.findMany({
    where: and(
      eq(schema.projects.workspaceId, workspaceId),
      isNull(schema.projects.deletedAt)
    ),
  });

  for (const proj of projects) {
    const projDirName = sanitizeFilename(proj.name);
    const projPath = join(vaultDir, projDirName);
    if (!existsSync(projPath)) {
      mkdirSync(projPath, { recursive: true });
    }

    // 写入 project.json
    const projMeta = {
      id: proj.id,
      name: proj.name,
      description: proj.description,
      template: proj.template,
      settings: JSON.parse(proj.settings || '{}'),
      createdAt: proj.createdAt,
      updatedAt: proj.updatedAt,
    };
    writeFileSync(
      join(projPath, 'project.json'),
      JSON.stringify(projMeta, null, 2),
      'utf-8'
    );
    filesWritten++;

    // 写入作品专有公理 axioms.md
    const projectAxioms = await drizzleDb.query.axioms.findMany({
      where: and(
        eq(schema.axioms.projectId, proj.id),
        ne(schema.axioms.scope, 'universe')
      ),
      orderBy: [asc(schema.axioms.sortOrder)],
      columns: {
        title: true,
        content: true,
        category: true,
      },
    });
    const axiomLines = [
      `# 《${proj.name}》世界观公理`,
      '',
      `> 导出时间: ${new Date().toLocaleString()}`,
      '',
    ];
    for (const ax of projectAxioms) {
      axiomLines.push(`### [${ax.category}] ${ax.title}`);
      axiomLines.push('');
      axiomLines.push(ax.content);
      axiomLines.push('');
    }
    writeFileSync(join(projPath, 'axioms.md'), axiomLines.join('\n'), 'utf-8');
    filesWritten++;

    // 写入作品专有角色 characters.json
    const rawProjectCharacters = await drizzleDb.query.characters.findMany({
      where: and(
        eq(schema.characters.projectId, proj.id),
        ne(schema.characters.scope, 'universe')
      ),
    });
    const projectCharacters = rawProjectCharacters.map((c) => ({
      ...c,
      aliases: JSON.parse(c.aliases || '[]'),
      personality: JSON.parse(c.personality || '[]'),
      weaknesses: JSON.parse(c.weaknesses || '[]'),
      abilities: JSON.parse(c.abilities || '[]'),
      constraints: JSON.parse(c.constraints || '[]'),
    }));
    writeFileSync(
      join(projPath, 'characters.json'),
      JSON.stringify(projectCharacters, null, 2),
      'utf-8'
    );
    filesWritten++;

    // 写入分卷与章节 Markdown 文件
    const nodes = await drizzleDb.query.outlineNodes.findMany({
      where: and(
        eq(schema.outlineNodes.projectId, proj.id),
        isNull(schema.outlineNodes.deletedAt)
      ),
      orderBy: [asc(schema.outlineNodes.sortOrder)],
    });

    const volumesDir = join(projPath, 'Volumes');
    if (!existsSync(volumesDir)) {
      mkdirSync(volumesDir, { recursive: true });
    }

    const volumes = nodes.filter((n) => n.level === 'volume');
    const standaloneChapters = nodes.filter(
      (n) => n.level !== 'volume' && (!n.parentId || !volumes.some((v) => v.id === n.parentId))
    );

    // 导出卷
    for (const vol of volumes) {
      const volDir = join(volumesDir, sanitizeFilename(vol.title));
      if (!existsSync(volDir)) {
        mkdirSync(volDir, { recursive: true });
      }

      const chapters = nodes.filter((n) => n.parentId === vol.id);
      for (const chap of chapters) {
        const blocks = loadBlocks(proj.id, chap.id);
        const chapLines = [
          `# ${chap.title}`,
          '',
          `> 所属分卷: ${vol.title}`,
          '',
        ];
        for (const block of blocks) {
          const raw =
            typeof block.content === 'string'
              ? block.content
              : JSON.stringify(block.content);
          const cleanText = raw
            .replace(/<[^>]+>/g, '')
            .replace(/&nbsp;/g, ' ')
            .trim();
          if (cleanText) {
            chapLines.push(`  ${cleanText}\n`);
          }
        }
        writeFileSync(
          join(volDir, `${sanitizeFilename(chap.title)}.md`),
          chapLines.join('\n'),
          'utf-8'
        );
        filesWritten++;
      }
    }

    // 导出无归属独立章节
    for (const chap of standaloneChapters) {
      const blocks = loadBlocks(proj.id, chap.id);
      const chapLines = [`# ${chap.title}`, ''];
      for (const block of blocks) {
        const raw =
          typeof block.content === 'string'
            ? block.content
            : JSON.stringify(block.content);
        const cleanText = raw
          .replace(/<[^>]+>/g, '')
          .replace(/&nbsp;/g, ' ')
          .trim();
        if (cleanText) {
          chapLines.push(`  ${cleanText}\n`);
        }
      }
      writeFileSync(
        join(volumesDir, `${sanitizeFilename(chap.title)}.md`),
        chapLines.join('\n'),
        'utf-8'
      );
      filesWritten++;
    }
  }

  return {
    success: true,
    path: vaultDir,
    filesCount: filesWritten,
  };
}
