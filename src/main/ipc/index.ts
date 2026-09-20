// ============================================================================
// ArchiLore — IPC Handlers 统一注册
// ============================================================================

import { ipcMain, dialog, BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase, getDrizzleDb, schema } from '../storage/database.js';
import { eq, desc, asc, and, or, sql } from 'drizzle-orm';
import { loadBlocks, saveBlocks } from '../storage/block-store.js';
import { getProjectAssetDir } from '../storage/asset-cache.js';
import { exportToTxt } from '../export/txt.js';
import { exportToEpub } from '../export/epub.js';
import {
  saveApiKey,
  getApiKey,
  getConfiguredProviders,
  saveDefaultModel,
  getDefaultModel,
  saveBaseUrl,
  getBaseUrl,
  testConnection,
} from '../agent/llm-client.js';
import {
  fetchRemoteModelsForProvider,
  getMergedModelsForProvider,
} from '../agent/remote-models.js';
import {
  PROVIDER_MODELS,
} from '../../shared/models.js';
import {
  executeStoryWizard,
  streamCowrite,
  createAuditTool,
} from '../agent/pi-agent.js';
import {
  getVaultPath,
  setVaultPath,
  revealVault,
  syncWorkspaceToVault,
  pickVaultFolder,
} from '../storage/vault.js';
import { IPC_CHANNELS } from '@shared/constants.js';
import type {
  Workspace,
  Project,
  Axiom,
  Character,
  OutlineNode,
  ContentBlock,
} from '@shared/types/index.js';

export function registerIpcHandlers(): void {
  const db = getDatabase();
  const drizzleDb = getDrizzleDb();

  // ==========================================================================
  // 工作区 / IP 宇宙 (Workspace)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_LIST, async () => {
    const list = await drizzleDb.query.workspaces.findMany({
      orderBy: [desc(schema.workspaces.isDefault), asc(schema.workspaces.createdAt)],
    });
    return list.map((w) => ({
      ...w,
      isDefault: Boolean(w.isDefault),
    }));
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_CREATE, async (_, data: Partial<Workspace>) => {
    const id = data.id || uuidv4();
    const name = data.name || '全新 IP 宇宙';
    const description = data.description || '';
    const color = data.color || '#0ea5e9';
    const icon = data.icon || 'Sparkles';
    const now = new Date().toISOString();

    await drizzleDb.insert(schema.workspaces).values({
      id,
      name,
      description,
      color,
      icon,
      isDefault: 0,
      vaultPath: '',
      createdAt: now,
      updatedAt: now,
    });

    const item = await drizzleDb.query.workspaces.findFirst({
      where: eq(schema.workspaces.id, id),
    });
    return item ? { ...item, isDefault: Boolean(item.isDefault) } : null;
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_UPDATE, async (_, data: Partial<Workspace> & { id: string }) => {
    const now = new Date().toISOString();
    await drizzleDb
      .update(schema.workspaces)
      .set({
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.color !== undefined ? { color: data.color } : {}),
        ...(data.icon !== undefined ? { icon: data.icon } : {}),
        ...(data.vaultPath !== undefined ? { vaultPath: data.vaultPath } : {}),
        updatedAt: now,
      })
      .where(eq(schema.workspaces.id, data.id));

    const item = await drizzleDb.query.workspaces.findFirst({
      where: eq(schema.workspaces.id, data.id),
    });
    return item ? { ...item, isDefault: Boolean(item.isDefault) } : null;
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_DELETE, async (_, id: string) => {
    if (id === 'default') {
      throw new Error('默认主创世宇宙不可删除');
    }
    // 将其下项目平滑迁移至默认宇宙
    await drizzleDb
      .update(schema.projects)
      .set({ workspaceId: 'default' })
      .where(eq(schema.projects.workspaceId, id));
    await drizzleDb.delete(schema.workspaces).where(eq(schema.workspaces.id, id));
    return { success: true };
  });

  // ---- 物理目录 Vault 存储同步 ----
  ipcMain.handle(IPC_CHANNELS.WORKSPACE_GET_VAULT_PATH, async (_, workspaceId: string) => {
    return getVaultPath(workspaceId);
  });

  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE_SET_VAULT_PATH,
    async (_, { workspaceId, customPath }: { workspaceId: string; customPath?: string }) => {
      let targetPath = customPath;
      if (!targetPath) {
        const picked = await pickVaultFolder();
        if (!picked) return null;
        targetPath = picked;
      }
      setVaultPath(workspaceId, targetPath);
      return targetPath;
    }
  );

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_REVEAL_VAULT, async (_, workspaceId: string) => {
    return revealVault(workspaceId);
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_SYNC_VAULT, async (_, workspaceId: string) => {
    return syncWorkspaceToVault(workspaceId);
  });

  // ==========================================================================
  // 项目管理 (Project)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.PROJECT_LIST, async (_, workspaceId?: string) => {
    const rows = await drizzleDb.query.projects.findMany({
      where:
        workspaceId && workspaceId !== '__all__'
          ? eq(schema.projects.workspaceId, workspaceId)
          : undefined,
      orderBy: [desc(schema.projects.updatedAt)],
    });
    return rows.map((p) => ({
      ...p,
      settings: typeof p.settings === 'string' ? JSON.parse(p.settings || '{}') : p.settings,
    }));
  });

  ipcMain.handle(IPC_CHANNELS.PROJECT_CREATE, async (_, data: Partial<Project> & { workspaceId?: string }) => {
    const id = data.id || uuidv4();
    const workspaceId = data.workspaceId || 'default';
    const name = data.name || '未命名作品';
    const description = data.description || '';
    const template = data.template || 'novel';
    const now = new Date().toISOString();

    await drizzleDb.insert(schema.projects).values({
      id,
      workspaceId,
      name,
      description,
      template,
      createdAt: now,
      updatedAt: now,
    });

    const item = await drizzleDb.query.projects.findFirst({
      where: eq(schema.projects.id, id),
    });
    return item
      ? {
          ...item,
          settings: typeof item.settings === 'string' ? JSON.parse(item.settings || '{}') : item.settings,
        }
      : null;
  });

  ipcMain.handle(IPC_CHANNELS.PROJECT_OPEN, async (_, projectId: string) => {
    const project = await drizzleDb.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
    });
    if (!project) return null;

    const wsId = project.workspaceId || 'default';
    const axioms = await drizzleDb
      .select({
        id: schema.axioms.id,
        projectId: schema.axioms.projectId,
        workspaceId: schema.axioms.workspaceId,
        scope: schema.axioms.scope,
        title: schema.axioms.title,
        content: schema.axioms.content,
        category: schema.axioms.category,
        enabled: schema.axioms.enabled,
        sortOrder: schema.axioms.sortOrder,
        createdAt: schema.axioms.createdAt,
      })
      .from(schema.axioms)
      .where(
        or(
          eq(schema.axioms.projectId, projectId),
          and(eq(schema.axioms.workspaceId, wsId), eq(schema.axioms.scope, 'universe'))
        )
      )
      .orderBy(
        sql`CASE WHEN ${schema.axioms.scope} = 'universe' THEN 0 ELSE 1 END`,
        asc(schema.axioms.sortOrder)
      );

    return {
      ...project,
      settings: typeof project.settings === 'string' ? JSON.parse(project.settings || '{}') : project.settings,
      axioms: axioms.map((a) => ({ ...a, enabled: Boolean(a.enabled) })),
    };
  });

  ipcMain.handle(IPC_CHANNELS.PROJECT_DELETE, async (_, projectId: string) => {
    await drizzleDb.delete(schema.projects).where(eq(schema.projects.id, projectId));
    return { success: true };
  });

  // ==========================================================================
  // 大纲树 (Outline)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.OUTLINE_LOAD, async (_, projectId: string) => {
    const nodes = db
      .prepare('SELECT * FROM outline_nodes WHERE project_id = ? ORDER BY sort_order ASC')
      .all(projectId) as OutlineNode[];

    // 构建父子树结构
    const nodeMap = new Map<string, OutlineNode>();
    nodes.forEach((n) => {
      nodeMap.set(n.id, { ...n, childIds: [], children: [] });
    });

    const roots: OutlineNode[] = [];
    nodes.forEach((n) => {
      const node = nodeMap.get(n.id)!;
      if (n.parentId && nodeMap.has(n.parentId)) {
        const parent = nodeMap.get(n.parentId)!;
        parent.childIds.push(n.id);
        if (!parent.children) parent.children = [];
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    });

    return { roots, projectId };
  });

  ipcMain.handle(IPC_CHANNELS.OUTLINE_CREATE_NODE, async (_, data: Partial<OutlineNode>) => {
    const id = data.id || uuidv4();
    const projectId = data.projectId!;
    const parentId = data.parentId || null;
    const title = data.title || '新章节';
    const level = data.level || 'chapter';
    const order = data.order || 0;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO outline_nodes (id, project_id, parent_id, title, level, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, projectId, parentId, title, level, order, now, now);

    return db.prepare('SELECT * FROM outline_nodes WHERE id = ?').get(id);
  });

  ipcMain.handle(IPC_CHANNELS.OUTLINE_UPDATE_NODE, async (_, data: Partial<OutlineNode> & { id: string }) => {
    const { id, title, synopsis, status, location } = data;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE outline_nodes
      SET title = COALESCE(?, title),
          synopsis = COALESCE(?, synopsis),
          status = COALESCE(?, status),
          location = COALESCE(?, location),
          updated_at = ?
      WHERE id = ?
    `).run(title, synopsis, status, location, now, id);

    return db.prepare('SELECT * FROM outline_nodes WHERE id = ?').get(id);
  });

  ipcMain.handle(IPC_CHANNELS.OUTLINE_DELETE_NODE, async (_, nodeId: string) => {
    db.prepare('DELETE FROM outline_nodes WHERE id = ?').run(nodeId);
    return { success: true };
  });

  // ==========================================================================
  // 角色卡片 (Character)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.CHARACTER_LIST, async (_, projectId: string) => {
    const proj = await drizzleDb.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
    });
    const wsId = proj?.workspaceId || 'default';

    const rows = await drizzleDb
      .select()
      .from(schema.characters)
      .where(
        or(
          eq(schema.characters.projectId, projectId),
          and(eq(schema.characters.workspaceId, wsId), eq(schema.characters.scope, 'universe'))
        )
      )
      .orderBy(
        sql`CASE WHEN ${schema.characters.scope} = 'universe' THEN 0 ELSE 1 END`,
        asc(schema.characters.createdAt)
      );

    return rows.map((r) => ({
      ...r,
      aliases: JSON.parse(r.aliases || '[]'),
      personality: JSON.parse(r.personality || '[]'),
      weaknesses: JSON.parse(r.weaknesses || '[]'),
      abilities: JSON.parse(r.abilities || '[]'),
      constraints: JSON.parse(r.constraints || '[]'),
    }));
  });

  ipcMain.handle(
    IPC_CHANNELS.CHARACTER_CREATE,
    async (_, data: Partial<Character> & { workspaceId?: string; scope?: string }) => {
      const id = data.id || uuidv4();
      const projectId = data.projectId || null;
      let workspaceId = data.workspaceId;
      if (!workspaceId && projectId) {
        const p = await drizzleDb.query.projects.findFirst({
          where: eq(schema.projects.id, projectId),
        });
        workspaceId = p?.workspaceId || 'default';
      }
      const scope = data.scope || (projectId ? 'project' : 'universe');
      const name = data.name || '新角色';
      const role = data.role || 'supporting';
      const summary = data.summary || '';
      const appearance = data.appearance || '';
      const visualAnchorPrompt = data.visualAnchorPrompt || '';
      const now = new Date().toISOString();

      await drizzleDb.insert(schema.characters).values({
        id,
        projectId,
        workspaceId: workspaceId || 'default',
        scope,
        name,
        aliases: JSON.stringify(data.aliases || []),
        role,
        summary,
        appearance,
        visualAnchorPrompt,
        personality: JSON.stringify(data.personality || []),
        backstory: data.backstory || '',
        motivation: data.motivation || '',
        abilities: JSON.stringify(data.abilities || []),
        constraints: JSON.stringify(data.constraints || []),
        createdAt: now,
        updatedAt: now,
      });

      // 同步到 L1 知识图谱实体表
      if (projectId) {
        await drizzleDb
          .insert(schema.knowledgeEntities)
          .values({
            id,
            projectId,
            type: 'character',
            name,
            summary,
          })
          .onConflictDoUpdate({
            target: schema.knowledgeEntities.id,
            set: { name, summary },
          });
      }

      const row = await drizzleDb.query.characters.findFirst({
        where: eq(schema.characters.id, id),
      });
      return row
        ? {
            ...row,
            aliases: JSON.parse(row.aliases || '[]'),
            personality: JSON.parse(row.personality || '[]'),
            weaknesses: JSON.parse(row.weaknesses || '[]'),
            abilities: JSON.parse(row.abilities || '[]'),
            constraints: JSON.parse(row.constraints || '[]'),
          }
        : null;
    }
  );

  ipcMain.handle(IPC_CHANNELS.CHARACTER_TOGGLE_SCOPE, async (_, id: string) => {
    const item = await drizzleDb.query.characters.findFirst({
      where: eq(schema.characters.id, id),
    });
    if (!item) throw new Error('角色未找到');
    const newScope = item.scope === 'universe' ? 'project' : 'universe';
    await drizzleDb
      .update(schema.characters)
      .set({ scope: newScope, updatedAt: new Date().toISOString() })
      .where(eq(schema.characters.id, id));

    const row = await drizzleDb.query.characters.findFirst({
      where: eq(schema.characters.id, id),
    });
    return row
      ? {
          ...row,
          aliases: JSON.parse(row.aliases || '[]'),
          personality: JSON.parse(row.personality || '[]'),
          weaknesses: JSON.parse(row.weaknesses || '[]'),
          abilities: JSON.parse(row.abilities || '[]'),
          constraints: JSON.parse(row.constraints || '[]'),
        }
      : null;
  });

  // ==========================================================================
  // 公理管理 (Axioms)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.AXIOM_LIST, async (_, projectId: string) => {
    const proj = await drizzleDb.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
    });
    const wsId = proj?.workspaceId || 'default';

    const rows = await drizzleDb
      .select({
        id: schema.axioms.id,
        projectId: schema.axioms.projectId,
        workspaceId: schema.axioms.workspaceId,
        scope: schema.axioms.scope,
        title: schema.axioms.title,
        content: schema.axioms.content,
        category: schema.axioms.category,
        enabled: schema.axioms.enabled,
        sortOrder: schema.axioms.sortOrder,
        createdAt: schema.axioms.createdAt,
      })
      .from(schema.axioms)
      .where(
        or(
          eq(schema.axioms.projectId, projectId),
          and(eq(schema.axioms.workspaceId, wsId), eq(schema.axioms.scope, 'universe'))
        )
      )
      .orderBy(
        sql`CASE WHEN ${schema.axioms.scope} = 'universe' THEN 0 ELSE 1 END`,
        asc(schema.axioms.sortOrder)
      );

    return rows.map((a) => ({ ...a, enabled: Boolean(a.enabled) }));
  });

  ipcMain.handle(
    IPC_CHANNELS.AXIOM_CREATE,
    async (_, data: Partial<Axiom> & { projectId?: string; workspaceId?: string; scope?: string }) => {
      const id = data.id || uuidv4();
      const projectId = data.projectId || null;
      let workspaceId = data.workspaceId;
      if (!workspaceId && projectId) {
        const p = await drizzleDb.query.projects.findFirst({
          where: eq(schema.projects.id, projectId),
        });
        workspaceId = p?.workspaceId || 'default';
      }
      const scope = data.scope || (projectId ? 'project' : 'universe');
      const title = data.title || '新公理';
      const content = data.content || '';
      const category = data.category || 'custom';
      const now = new Date().toISOString();

      await drizzleDb.insert(schema.axioms).values({
        id,
        projectId,
        workspaceId: workspaceId || 'default',
        scope,
        title,
        content,
        category,
        enabled: 1,
        createdAt: now,
      });

      const row = await drizzleDb.query.axioms.findFirst({
        where: eq(schema.axioms.id, id),
      });
      return row ? { ...row, enabled: Boolean(row.enabled) } : null;
    }
  );

  ipcMain.handle(IPC_CHANNELS.AXIOM_TOGGLE_SCOPE, async (_, id: string) => {
    const item = await drizzleDb.query.axioms.findFirst({
      where: eq(schema.axioms.id, id),
    });
    if (!item) throw new Error('公理未找到');
    const newScope = item.scope === 'universe' ? 'project' : 'universe';
    await drizzleDb
      .update(schema.axioms)
      .set({ scope: newScope })
      .where(eq(schema.axioms.id, id));

    const row = await drizzleDb.query.axioms.findFirst({
      where: eq(schema.axioms.id, id),
    });
    return row ? { ...row, enabled: Boolean(row.enabled) } : null;
  });

  // ==========================================================================
  // 内容分块存储 (Content Blocks)
  // ==========================================================================

  ipcMain.handle(
    IPC_CHANNELS.CONTENT_LOAD_BLOCKS,
    async (_, { projectId, nodeId }: { projectId: string; nodeId: string }) => {
      return loadBlocks(projectId, nodeId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CONTENT_SAVE_BLOCKS,
    async (
      _,
      {
        projectId,
        nodeId,
        blocks,
      }: { projectId: string; nodeId: string; blocks: ContentBlock[] }
    ) => {
      const res = saveBlocks(projectId, nodeId, blocks);
      if (res.success) {
        db.prepare('UPDATE outline_nodes SET word_count = ?, updated_at = ? WHERE id = ?').run(
          res.totalWordCount,
          new Date().toISOString(),
          nodeId
        );
      }
      return res;
    }
  );

  // ==========================================================================
  // Pi Agent (Microkernel)
  // ==========================================================================

  /**
   * 创作向导：一句话脑洞 → 自动拆解并入库项目、公理、角色、大纲树
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_WIZARD,
    async (
      _,
      {
        prompt,
        provider,
        modelId,
        workspaceId,
      }: { prompt: string; provider?: string; modelId?: string; workspaceId?: string }
    ) => {
      const targetProvider = provider || 'zai-coding-cn';
      const wizardData = await executeStoryWizard(prompt, targetProvider, modelId);
      const projectId = uuidv4();
      const targetWorkspaceId = workspaceId || 'default';
      const now = new Date().toISOString();

      // 1. 创建项目（持久化绑定的默认服务商与模型）
      const settings = JSON.stringify({
        llmProvider: targetProvider,
        llmModel: modelId || '',
      });

      db.prepare(`
        INSERT INTO projects (id, workspace_id, name, description, template, settings, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'novel', ?, ?, ?)
      `).run(projectId, targetWorkspaceId, wizardData.projectName, prompt, settings, now, now);

      // 2. 插入世界观公理
      wizardData.axioms.forEach((ax, idx) => {
        const axId = uuidv4();
        db.prepare(`
          INSERT INTO axioms (id, project_id, title, content, category, enabled, sort_order, created_at)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?)
        `).run(axId, projectId, ax.title, ax.content, ax.category, idx, now);
      });

      // 3. 插入主角卡片
      const charId = uuidv4();
      const p = wizardData.protagonist;
      db.prepare(`
        INSERT INTO characters (
          id, project_id, name, aliases, role, summary, appearance,
          visual_anchor_prompt, personality, backstory, motivation,
          abilities, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, 'protagonist', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        charId,
        projectId,
        p.name,
        JSON.stringify(p.aliases || []),
        p.summary || '',
        p.appearance || '',
        p.visualAnchorPrompt || '',
        JSON.stringify(p.personality || []),
        p.backstory || '',
        p.motivation || '',
        JSON.stringify(p.abilities || []),
        now,
        now
      );

      // 4. 插入知识图谱实体
      db.prepare(`
        INSERT INTO knowledge_entities (id, project_id, type, name, summary)
        VALUES (?, ?, 'character', ?, ?)
      `).run(charId, projectId, p.name, p.summary || '');

      // 5. 插入卷与前三章
      const volumeId = uuidv4();
      db.prepare(`
        INSERT INTO outline_nodes (id, project_id, parent_id, title, level, sort_order, created_at, updated_at)
        VALUES (?, ?, NULL, ?, 'volume', 0, ?, ?)
      `).run(volumeId, projectId, wizardData.outline.volumeTitle, now, now);

      wizardData.outline.chapters.forEach((chap, idx) => {
        const chapterId = uuidv4();
        db.prepare(`
          INSERT INTO outline_nodes (id, project_id, parent_id, title, level, sort_order, synopsis, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'chapter', ?, ?, ?, ?)
        `).run(chapterId, projectId, volumeId, chap.title, idx, chap.synopsis, now, now);

        // 默认关联主角到各章
        db.prepare(`
          INSERT INTO node_characters (node_id, character_id) VALUES (?, ?)
        `).run(chapterId, charId);

        // 初始化正文 Block
        const initialBlocks: ContentBlock[] = [
          {
            id: uuidv4(),
            nodeId: chapterId,
            type: 'heading',
            content: chap.title,
            order: 0,
            wordCount: chap.title.length,
            hash: '',
            mentionedCharacterIds: [charId],
            updatedAt: now,
          },
          {
            id: uuidv4(),
            nodeId: chapterId,
            type: 'paragraph',
            content: `【本章大纲】${chap.synopsis}`,
            order: 1,
            wordCount: chap.synopsis.length,
            hash: '',
            mentionedCharacterIds: [],
            updatedAt: now,
          },
        ];
        saveBlocks(projectId, chapterId, initialBlocks);
      });

      return {
        projectId,
        projectName: wizardData.projectName,
        protagonistName: p.name,
      };
    }
  );

  /**
   * 伴写续写：支持打字机式实时流式推送到渲染进程
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE,
    async (
      event: IpcMainInvokeEvent,
      {
        projectId,
        activeNodeId,
        prompt,
        provider,
        modelId,
      }: {
        projectId: string;
        activeNodeId?: string;
        prompt: string;
        provider?: string;
        modelId?: string;
      }
    ) => {
      return streamCowrite(
        { projectId, activeNodeId, provider, modelId },
        prompt,
        (chunk) => {
          // 将流式数据通过 webContents 发给渲染进程
          event.sender.send(IPC_CHANNELS.AGENT_STREAM, chunk);
        }
      );
    }
  );

  /**
   * 设定审计
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_AUDIT,
    async (_, { projectId, text }: { projectId: string; text: string }) => {
      const tool = createAuditTool(projectId);
      const res = await tool.execute('call_manual_audit', { text });
      return res.details;
    }
  );

  // ==========================================================================
  // 安全、BYOK 与模型配置 (safeStorage)
  // ==========================================================================

  ipcMain.handle(
    IPC_CHANNELS.BYOK_SAVE_KEY,
    async (_, { provider, key }: { provider: string; key: string }) => {
      saveApiKey(provider, key);
      return { success: true };
    }
  );

  ipcMain.handle(IPC_CHANNELS.BYOK_GET_PROVIDERS, async () => {
    return getConfiguredProviders();
  });

  ipcMain.handle(IPC_CHANNELS.BYOK_GET_MODELS, async (_, provider?: string) => {
    return provider ? getMergedModelsForProvider(provider) : PROVIDER_MODELS;
  });

  ipcMain.handle(
    IPC_CHANNELS.BYOK_FETCH_REMOTE_MODELS,
    async (_, provider: string) => {
      const apiKey = getApiKey(provider) || '';
      return fetchRemoteModelsForProvider(provider, apiKey);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BYOK_SAVE_DEFAULT_MODEL,
    async (_, { provider, modelId }: { provider: string; modelId: string }) => {
      saveDefaultModel(provider, modelId);
      return { success: true };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BYOK_GET_DEFAULT_MODEL,
    async (_, provider: string) => {
      return getDefaultModel(provider);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BYOK_SAVE_BASE_URL,
    async (_, { provider, baseUrl }: { provider: string; baseUrl: string }) => {
      saveBaseUrl(provider, baseUrl);
      return { success: true };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BYOK_TEST_CONNECTION,
    async (
      _,
      params: { provider: string; apiKey?: string; modelId?: string; baseUrl?: string }
    ) => {
      return testConnection(params);
    }
  );

  // ==========================================================================
  // 导出引擎 (Export)
  // ==========================================================================

  ipcMain.handle(
    IPC_CHANNELS.EXPORT_START,
    async (
      _,
      {
        projectId,
        format,
        outputPath,
        author,
      }: {
        projectId: string;
        format: 'txt' | 'epub';
        outputPath?: string;
        author?: string;
      }
    ) => {
      const project = db.prepare('SELECT name FROM projects WHERE id = ?').get(projectId) as
        | { name: string }
        | undefined;
      const projName = project?.name || 'novel';

      const targetPath =
        outputPath ||
        `${getProjectAssetDir(projectId, 'exports')}/${projName}.${format}`;

      if (format === 'txt') {
        const res = exportToTxt({ projectId, outputPath: targetPath });
        return { success: res.success, outputPath: targetPath, totalWords: res.totalWords };
      } else if (format === 'epub') {
        const res = await exportToEpub({ projectId, outputPath: targetPath, author });
        return { success: res.success, outputPath: targetPath, totalWords: res.totalWords };
      }

      throw new Error(`Unsupported export format: ${format}`);
    }
  );

  // ==========================================================================
  // 原生系统对话框 (Dialog & System)
  // ==========================================================================

  ipcMain.handle(
    IPC_CHANNELS.DIALOG_SAVE_FILE,
    async (
      _,
      options: {
        title?: string;
        defaultPath?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
      }
    ) => {
      const win = BrowserWindow.getFocusedWindow();
      if (!win) return null;
      const res = await dialog.showSaveDialog(win, options);
      return res.filePath || null;
    }
  );

  ipcMain.handle(IPC_CHANNELS.APP_GET_VERSION, async () => {
    return '0.1.0';
  });
}

