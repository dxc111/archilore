// ============================================================================
// Archilore — IPC Handlers 统一注册
// ============================================================================

import { ipcMain, dialog, BrowserWindow, app, type IpcMainInvokeEvent } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import { getDrizzleDb, schema } from '../storage/database.js';
import { eq, desc, asc, and, or, sql, isNull, isNotNull, inArray } from 'drizzle-orm';
import { loadBlocks, saveBlocks, deleteNodeBlocks, deleteProjectBlocks } from '../storage/block-store.js';
import { getProjectAssetDir } from '../storage/asset-cache.js';
import { exportToTxt } from '../export/txt.js';
import { exportToEpub } from '../export/epub.js';
import { analyzeTxtFile } from '../importers/txt-parser.js';
import { importTxtProject } from '../importers/txt-importer.js';
import { commitConfirmedDraft } from '../agent/wizard-commit.js';
import {
  dismissPendingMention,
  listPendingMentions,
  notePendingMention,
  syncPendingMentions,
} from '../manuscript/mentions.js';
import {
  describeHookRecovery,
  type WizardDraftShape,
  type WizardSelection,
} from '../../shared/manuscript-rules.js';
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
  createAuditTool,
  executeAuditSetting,
  acceptForeshadowingProposal,
} from '../agent/pi-agent.js';
import {
  streamCowrite,
  streamChatSession,
  streamResumeChatSession,
  abortChatSession,
} from '../agent/turn-runner.js';
import { acceptOutlineDeletion } from '../agent/tools/outline-tools.js';
import {
  createChatSession,
  getChatSession,
  updateChatSession,
  listChatSessions,
  deleteChatSession,
  getActivePathMessages,
  getAllSessionMessages,
  switchActiveBranch,
  pruneToolResults,
} from '../agent/chat-session.js';
import { acceptCharacterProposal, acceptLocationProposal } from '../agent/tools/proposal-tool.js';
import {
  executeGenerateCharacter,
  executeGenerateLocation,
  executeGenerateAxiom,
  executeExtractEntities,
} from '../agent/tools/entity-generator.js';
import { executeGenerateNames } from '../agent/tools/naming-engine.js';
import { metabolizeChatSession } from '../agent/memory/metabolism.js';
import {
  getVaultPath,
  setVaultPath,
  revealVault,
  syncWorkspaceToVault,
  pickVaultFolder,
} from '../storage/vault.js';
import { analyzeProjectPacing, evaluateChapterText } from '../agent/pacing-evaluator.js';
import { deAiLint, deAiRewrite } from '../agent/de-ai-cleaner.js';
import { executeGenerateBranding, executeGenerateChapterTitles } from '../agent/branding-generator.js';
import { IPC_CHANNELS } from '@shared/constants.js';
import type {
  Workspace,
  Project,
  Axiom,
  Character,
  Location,
  LocationProposalPayload,
  OutlineNode,
  ContentBlock,
  CreateHookInput,
  UpdateHookInput,
  GenerateBrandingInput,
  GenerateChapterTitlesInput,
  CharacterProposalPayload,
  ImportTxtOptions,
  NamingRequestPayload,
} from '@shared/types/index.js';

export function registerIpcHandlers(): void {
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
      settings: typeof (w as any).settings === 'string' ? JSON.parse((w as any).settings || '{}') : (w as any).settings,
      isDefault: Boolean(w.isDefault),
    }));
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_CREATE, async (_, data: Partial<Workspace>) => {
    const id = data.id || uuidv4();
    const name = data.name || '全新 IP 宇宙';
    const description = data.description || '';
    const color = data.color || '#0ea5e9';
    const icon = data.icon || 'Sparkles';
    const settings = typeof data.settings === 'string' ? data.settings : JSON.stringify(data.settings || {});
    const now = new Date().toISOString();

    await drizzleDb.insert(schema.workspaces).values({
      id,
      name,
      description,
      color,
      icon,
      isDefault: 0,
      vaultPath: '',
      settings,
      createdAt: now,
      updatedAt: now,
    });

    const item = await drizzleDb.query.workspaces.findFirst({
      where: eq(schema.workspaces.id, id),
    });
    return item
      ? {
          ...item,
          settings: typeof (item as any).settings === 'string' ? JSON.parse((item as any).settings || '{}') : (item as any).settings,
          isDefault: Boolean(item.isDefault),
        }
      : null;
  });

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_UPDATE, async (_, data: Partial<Workspace> & { id: string }) => {
    const now = new Date().toISOString();
    const updateValues: Record<string, any> = { updatedAt: now };
    if (data.name !== undefined) updateValues.name = data.name;
    if (data.description !== undefined) updateValues.description = data.description;
    if (data.color !== undefined) updateValues.color = data.color;
    if (data.icon !== undefined) updateValues.icon = data.icon;
    if (data.vaultPath !== undefined) updateValues.vaultPath = data.vaultPath;
    if (data.settings !== undefined) {
      updateValues.settings =
        typeof data.settings === 'string' ? data.settings : JSON.stringify(data.settings);
    }

    await drizzleDb
      .update(schema.workspaces)
      .set(updateValues)
      .where(eq(schema.workspaces.id, data.id));

    const item = await drizzleDb.query.workspaces.findFirst({
      where: eq(schema.workspaces.id, data.id),
    });
    return item
      ? {
          ...item,
          settings: typeof (item as any).settings === 'string' ? JSON.parse((item as any).settings || '{}') : (item as any).settings,
          isDefault: Boolean(item.isDefault),
        }
      : null;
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
    const conditions = [isNull(schema.projects.deletedAt)];
    if (workspaceId && workspaceId !== '__all__') {
      conditions.push(eq(schema.projects.workspaceId, workspaceId));
    }
    const rows = await drizzleDb.query.projects.findMany({
      where: and(...conditions),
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
      where: and(eq(schema.projects.id, projectId), isNull(schema.projects.deletedAt)),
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

  // 作品软删除（移入回收站）
  ipcMain.handle(IPC_CHANNELS.PROJECT_TRASH, async (_, projectId: string) => {
    const now = new Date().toISOString();
    await drizzleDb
      .update(schema.projects)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(schema.projects.id, projectId));
    return { success: true };
  });

  // 兼容调用：PROJECT_DELETE 执行安全软删除
  ipcMain.handle(IPC_CHANNELS.PROJECT_DELETE, async (_, projectId: string) => {
    const now = new Date().toISOString();
    await drizzleDb
      .update(schema.projects)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(schema.projects.id, projectId));
    return { success: true };
  });

  // 获取回收站中的作品列表
  ipcMain.handle(IPC_CHANNELS.PROJECT_TRASH_LIST, async () => {
    const rows = await drizzleDb.query.projects.findMany({
      where: isNotNull(schema.projects.deletedAt),
      orderBy: [desc(schema.projects.deletedAt)],
    });
    return rows.map((p) => ({
      ...p,
      settings: typeof p.settings === 'string' ? JSON.parse(p.settings || '{}') : p.settings,
    }));
  });

  // 从回收站恢复作品
  ipcMain.handle(IPC_CHANNELS.PROJECT_RESTORE, async (_, projectId: string) => {
    const now = new Date().toISOString();
    await drizzleDb
      .update(schema.projects)
      .set({ deletedAt: null, updatedAt: now })
      .where(eq(schema.projects.id, projectId));
    return { success: true };
  });

  // 彻底删除作品（永久物理清除，级联删除大纲和角色等）
  ipcMain.handle(IPC_CHANNELS.PROJECT_DESTROY, async (_, projectId: string) => {
    await drizzleDb.delete(schema.projects).where(eq(schema.projects.id, projectId));
    deleteProjectBlocks(projectId);
    return { success: true };
  });

  // 一键清空作品回收站（彻底清除所有软删除作品及物理存储）
  ipcMain.handle(IPC_CHANNELS.PROJECT_CLEAR_TRASH, async () => {
    const trashed = await drizzleDb.query.projects.findMany({
      where: isNotNull(schema.projects.deletedAt),
      columns: { id: true },
    });
    for (const p of trashed) {
      deleteProjectBlocks(p.id);
    }
    const trashedIds = trashed.map((p) => p.id);
    if (trashedIds.length > 0) {
      await drizzleDb.delete(schema.projects).where(inArray(schema.projects.id, trashedIds));
    }
    return { success: true, count: trashedIds.length };
  });

  ipcMain.handle(
    IPC_CHANNELS.PROJECT_SAVE,
    async (_, data: Partial<Project> & { id: string }) => {
      const { id, name, description, template, settings } = data;
      const now = new Date().toISOString();

      const updateValues: Record<string, any> = { updatedAt: now };
      if (name !== undefined) updateValues.name = name;
      if (description !== undefined) updateValues.description = description;
      if (template !== undefined) updateValues.template = template;
      if (settings !== undefined) {
        updateValues.settings =
          typeof settings === 'string' ? settings : JSON.stringify(settings);
      }

      await drizzleDb
        .update(schema.projects)
        .set(updateValues)
        .where(eq(schema.projects.id, id));

      const updated = await drizzleDb.query.projects.findFirst({
        where: eq(schema.projects.id, id),
      });

      return updated
        ? {
            ...updated,
            settings:
              typeof updated.settings === 'string'
                ? JSON.parse(updated.settings || '{}')
                : updated.settings,
          }
        : null;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PROJECT_IMPORT_TXT_ANALYZE,
    async (_, filePath: string) => {
      try {
        return analyzeTxtFile(filePath);
      } catch (err) {
        console.error('Failed to analyze TXT file:', err);
        throw err;
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PROJECT_IMPORT_TXT_EXECUTE,
    async (_, options: ImportTxtOptions) => {
      try {
        return await importTxtProject(options);
      } catch (err) {
        console.error('Failed to import TXT project:', err);
        throw err;
      }
    }
  );

  // ==========================================================================
  // 大纲树 (Outline)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.OUTLINE_LOAD, async (_, projectId: string) => {
    const rawNodes = await drizzleDb.query.outlineNodes.findMany({
      where: and(
        eq(schema.outlineNodes.projectId, projectId),
        isNull(schema.outlineNodes.deletedAt)
      ),
      orderBy: [asc(schema.outlineNodes.sortOrder)],
    });

    // 格式化为前端驼峰规范 (OutlineNode)
    const nodes: OutlineNode[] = rawNodes.map((n) => ({
      id: n.id,
      projectId: n.projectId,
      parentId: n.parentId ?? null,
      title: n.title,
      level: (n.level as any) || 'chapter',
      order: n.sortOrder ?? 0,
      status: (n.status as any) || 'idea',
      synopsis: n.synopsis || '',
      contentBlockIds: [],
      wordCount: n.wordCount ?? 0,
      aiSummary: n.aiSummary || undefined,
      summaryUpdatedAt: n.summaryUpdatedAt || undefined,
      characterIds: [],
      location: n.location || '',
      timeline: n.timeline || '',
      foreshadowing: [],
      tags: typeof n.tags === 'string' ? JSON.parse(n.tags || '[]') : n.tags || [],
      notes: n.notes || '',
      deletedAt: n.deletedAt,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      childIds: [],
      children: [],
    }));

    // 构建父子树结构
    const nodeMap = new Map<string, OutlineNode>();
    nodes.forEach((n) => {
      nodeMap.set(n.id, n);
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
    const level = data.level || (parentId ? 'chapter' : 'volume');
    let order = data.order;
    if (order === undefined || order === null) {
      const maxRows = drizzleDb
        .select({ maxOrder: sql<number | null>`MAX(${schema.outlineNodes.sortOrder})` })
        .from(schema.outlineNodes)
        .where(
          parentId
            ? and(
                eq(schema.outlineNodes.projectId, projectId),
                eq(schema.outlineNodes.parentId, parentId),
                isNull(schema.outlineNodes.deletedAt)
              )
            : and(
                eq(schema.outlineNodes.projectId, projectId),
                isNull(schema.outlineNodes.parentId),
                isNull(schema.outlineNodes.deletedAt)
              )
        )
        .all();
      order = (maxRows[0]?.maxOrder ?? -1) + 1;
    }
    const now = new Date().toISOString();

    drizzleDb
      .insert(schema.outlineNodes)
      .values({
        id,
        projectId,
        parentId,
        title,
        level,
        sortOrder: order,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const raw = await drizzleDb.query.outlineNodes.findFirst({
      where: eq(schema.outlineNodes.id, id),
    });
    if (!raw) return null;
    return {
      ...raw,
      order: raw.sortOrder,
    };
  });

  ipcMain.handle(IPC_CHANNELS.OUTLINE_UPDATE_NODE, async (_, data: Partial<OutlineNode> & { id: string }) => {
    const { id, title, synopsis, status, location, level, parentId, order } = data;
    const now = new Date().toISOString();

    const updateValues: Record<string, any> = {
      updatedAt: now,
    };
    if (title !== undefined) updateValues.title = title;
    if (synopsis !== undefined) updateValues.synopsis = synopsis;
    if (status !== undefined) updateValues.status = status;
    if (location !== undefined) updateValues.location = location;
    if (level !== undefined) updateValues.level = level;
    if (parentId !== undefined) updateValues.parentId = parentId;
    if (order !== undefined) updateValues.sortOrder = order;

    drizzleDb
      .update(schema.outlineNodes)
      .set(updateValues)
      .where(eq(schema.outlineNodes.id, id))
      .run();

    const raw = await drizzleDb.query.outlineNodes.findFirst({
      where: eq(schema.outlineNodes.id, id),
    });
    if (!raw) return null;
    return {
      ...raw,
      order: raw.sortOrder,
    };
  });

  // 大纲节点软删除（默认移入回收站，完整保留正文 blocks 磁盘物理文件）
  const handleOutlineTrashNode = async (nodeId: string) => {
    // 1. 获取该节点信息
    const targetNode = await drizzleDb.query.outlineNodes.findFirst({
      where: eq(schema.outlineNodes.id, nodeId),
      columns: { id: true, projectId: true },
    });

    if (!targetNode) {
      return { success: true };
    }

    const projectId = targetNode.projectId;

    // 2. 递归查找当前节点及所有子孙节点 ID
    const allProjectNodes = await drizzleDb.query.outlineNodes.findMany({
      where: eq(schema.outlineNodes.projectId, projectId),
      columns: { id: true, parentId: true },
    });

    const allNodeIds: string[] = [];
    const collectDescendants = (pid: string) => {
      allNodeIds.push(pid);
      for (const n of allProjectNodes) {
        if (n.parentId === pid) {
          collectDescendants(n.id);
        }
      }
    };
    collectDescendants(nodeId);

    // 3. 软删除标记：统一打上 deletedAt 时间戳，坚决不删磁盘正文文件
    const now = new Date().toISOString();
    drizzleDb
      .update(schema.outlineNodes)
      .set({ deletedAt: now, updatedAt: now })
      .where(inArray(schema.outlineNodes.id, allNodeIds))
      .run();

    return { success: true, deletedCount: allNodeIds.length };
  };

  ipcMain.handle(IPC_CHANNELS.OUTLINE_DELETE_NODE, async (_, nodeId: string) => {
    return handleOutlineTrashNode(nodeId);
  });

  ipcMain.handle(IPC_CHANNELS.OUTLINE_TRASH_NODE, async (_, nodeId: string) => {
    return handleOutlineTrashNode(nodeId);
  });

  // 获取回收站中的大纲分卷与章节列表
  ipcMain.handle(IPC_CHANNELS.OUTLINE_TRASH_LIST, async (_, projectId?: string) => {
    const conditions = [isNotNull(schema.outlineNodes.deletedAt)];
    if (projectId) {
      conditions.push(eq(schema.outlineNodes.projectId, projectId));
    }

    const rawNodes = await drizzleDb.query.outlineNodes.findMany({
      where: and(...conditions),
      orderBy: [desc(schema.outlineNodes.deletedAt)],
    });

    // 查询关联作品名称
    const allProjects = await drizzleDb.query.projects.findMany({
      columns: { id: true, name: true },
    });
    const projectMap = new Map(allProjects.map((p) => [p.id, p.name]));

    // 查询父级分卷名称
    const parentIds = rawNodes.map((n) => n.parentId).filter(Boolean) as string[];
    let parentMap = new Map<string, string>();
    if (parentIds.length > 0) {
      const parents = await drizzleDb.query.outlineNodes.findMany({
        where: inArray(schema.outlineNodes.id, parentIds),
        columns: { id: true, title: true },
      });
      parentMap = new Map(parents.map((p) => [p.id, p.title]));
    }

    return rawNodes.map((n) => ({
      id: n.id,
      projectId: n.projectId,
      projectName: projectMap.get(n.projectId) || '未知作品',
      parentId: n.parentId,
      parentTitle: n.parentId ? parentMap.get(n.parentId) : undefined,
      title: n.title,
      level: n.level,
      order: n.sortOrder,
      wordCount: n.wordCount ?? 0,
      status: n.status,
      synopsis: n.synopsis || '',
      deletedAt: n.deletedAt,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    }));
  });

  // 从回收站恢复大纲节点（恢复节点及其子孙，若母卷已被移入回收站一并恢复，防止孤儿节点）
  ipcMain.handle(IPC_CHANNELS.OUTLINE_RESTORE_NODE, async (_, nodeId: string) => {
    const targetNode = await drizzleDb.query.outlineNodes.findFirst({
      where: eq(schema.outlineNodes.id, nodeId),
    });
    if (!targetNode) return { success: false, error: 'Node not found' };

    const now = new Date().toISOString();
    const restoreIds = [nodeId];

    // 查找其子孙节点
    const allProjectNodes = await drizzleDb.query.outlineNodes.findMany({
      where: eq(schema.outlineNodes.projectId, targetNode.projectId),
      columns: { id: true, parentId: true },
    });
    const collectDescendants = (pid: string) => {
      for (const n of allProjectNodes) {
        if (n.parentId === pid) {
          restoreIds.push(n.id);
          collectDescendants(n.id);
        }
      }
    };
    collectDescendants(nodeId);

    // 检查其母卷是否已被删除，若在回收站则一并恢复
    if (targetNode.parentId) {
      const parent = await drizzleDb.query.outlineNodes.findFirst({
        where: eq(schema.outlineNodes.id, targetNode.parentId),
        columns: { id: true, deletedAt: true },
      });
      if (parent && parent.deletedAt) {
        restoreIds.push(parent.id);
      }
    }

    drizzleDb
      .update(schema.outlineNodes)
      .set({ deletedAt: null, updatedAt: now })
      .where(inArray(schema.outlineNodes.id, restoreIds))
      .run();

    return { success: true, restoredCount: restoreIds.length };
  });

  // 彻底删除大纲节点（回收站终审：永久物理清除数据库记录并抹除磁盘 blocks 文件）
  ipcMain.handle(IPC_CHANNELS.OUTLINE_DESTROY_NODE, async (_, nodeId: string) => {
    const targetNode = await drizzleDb.query.outlineNodes.findFirst({
      where: eq(schema.outlineNodes.id, nodeId),
      columns: { id: true, projectId: true },
    });
    if (!targetNode) return { success: true };

    const projectId = targetNode.projectId;
    const allProjectNodes = await drizzleDb.query.outlineNodes.findMany({
      where: eq(schema.outlineNodes.projectId, projectId),
      columns: { id: true, parentId: true },
    });

    const allNodeIds: string[] = [];
    const collectDescendants = (pid: string) => {
      allNodeIds.push(pid);
      for (const n of allProjectNodes) {
        if (n.parentId === pid) {
          collectDescendants(n.id);
        }
      }
    };
    collectDescendants(nodeId);

    // 1. 物理清理磁盘上的正文 blocks 文件
    for (const id of allNodeIds) {
      deleteNodeBlocks(projectId, id);
    }

    // 2. 清理数据库：统一使用 Drizzle inArray 物理删除
    drizzleDb
      .delete(schema.outlineNodes)
      .where(inArray(schema.outlineNodes.id, allNodeIds))
      .run();

    return { success: true, destroyedCount: allNodeIds.length };
  });

  // 一键清空章节与分卷回收站
  ipcMain.handle(IPC_CHANNELS.OUTLINE_CLEAR_TRASH, async (_, projectId?: string) => {
    const conditions = [isNotNull(schema.outlineNodes.deletedAt)];
    if (projectId) {
      conditions.push(eq(schema.outlineNodes.projectId, projectId));
    }

    const trashedNodes = await drizzleDb.query.outlineNodes.findMany({
      where: and(...conditions),
      columns: { id: true, projectId: true },
    });

    for (const n of trashedNodes) {
      deleteNodeBlocks(n.projectId, n.id);
    }

    const ids = trashedNodes.map((n) => n.id);
    if (ids.length > 0) {
      drizzleDb
        .delete(schema.outlineNodes)
        .where(inArray(schema.outlineNodes.id, ids))
        .run();
    }

    return { success: true, count: ids.length };
  });

  ipcMain.handle(
    IPC_CHANNELS.OUTLINE_MOVE_NODE,
    async (_, data: { id: string; order?: number; parentId?: string | null }) => {
      const { id, order, parentId } = data;
      const now = new Date().toISOString();
      const updateValues: Record<string, any> = { updatedAt: now };
      if (order !== undefined) updateValues.sortOrder = order;
      if (parentId !== undefined) updateValues.parentId = parentId;

      drizzleDb
        .update(schema.outlineNodes)
        .set(updateValues)
        .where(eq(schema.outlineNodes.id, id))
        .run();
      return { success: true };
    }
  );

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

  ipcMain.handle(
    IPC_CHANNELS.CHARACTER_UPDATE,
    async (_, data: Partial<Character> & { id: string }) => {
      const { id, ...fields } = data;
      const now = new Date().toISOString();
      const updateValues: Record<string, any> = { updatedAt: now };

      if (fields.name !== undefined) updateValues.name = fields.name;
      if (fields.role !== undefined) updateValues.role = fields.role;
      if (fields.summary !== undefined) updateValues.summary = fields.summary;
      if (fields.appearance !== undefined) updateValues.appearance = fields.appearance;
      if (fields.visualAnchorPrompt !== undefined)
        updateValues.visualAnchorPrompt = fields.visualAnchorPrompt;
      if (fields.backstory !== undefined) updateValues.backstory = fields.backstory;
      if (fields.motivation !== undefined) updateValues.motivation = fields.motivation;
      if (fields.aliases !== undefined) updateValues.aliases = JSON.stringify(fields.aliases);
      if (fields.personality !== undefined)
        updateValues.personality = JSON.stringify(fields.personality);
      if (fields.weaknesses !== undefined)
        updateValues.weaknesses = JSON.stringify(fields.weaknesses);
      if (fields.abilities !== undefined)
        updateValues.abilities = JSON.stringify(fields.abilities);
      if (fields.constraints !== undefined)
        updateValues.constraints = JSON.stringify(fields.constraints);
      if (fields.scope !== undefined) updateValues.scope = fields.scope;

      await drizzleDb
        .update(schema.characters)
        .set(updateValues)
        .where(eq(schema.characters.id, id));

      if (fields.name !== undefined || fields.summary !== undefined) {
        await drizzleDb
          .update(schema.knowledgeEntities)
          .set({
            ...(fields.name !== undefined ? { name: fields.name } : {}),
            ...(fields.summary !== undefined ? { summary: fields.summary } : {}),
          })
          .where(eq(schema.knowledgeEntities.id, id));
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

  ipcMain.handle(IPC_CHANNELS.CHARACTER_DELETE, async (_, id: string) => {
    await drizzleDb.delete(schema.characters).where(eq(schema.characters.id, id));
    await drizzleDb.delete(schema.knowledgeEntities).where(eq(schema.knowledgeEntities.id, id));
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.CHARACTER_SEARCH, async (_, query: string) => {
    const q = `%${query.trim()}%`;
    const rows = await drizzleDb
      .select()
      .from(schema.characters)
      .where(
        or(
          sql`${schema.characters.name} LIKE ${q}`,
          sql`${schema.characters.summary} LIKE ${q}`,
          sql`${schema.characters.aliases} LIKE ${q}`
        )
      )
      .orderBy(asc(schema.characters.name));

    return rows.map((r) => ({
      ...r,
      aliases: JSON.parse(r.aliases || '[]'),
      personality: JSON.parse(r.personality || '[]'),
      weaknesses: JSON.parse(r.weaknesses || '[]'),
      abilities: JSON.parse(r.abilities || '[]'),
      constraints: JSON.parse(r.constraints || '[]'),
    }));
  });

  // ==========================================================================
  // 场景与地理空间 (Locations)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.LOCATION_LIST, async (_, projectId: string) => {
    const project = await drizzleDb.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
      columns: { workspaceId: true },
    });
    const wsId = project?.workspaceId || 'default';

    const rows = await drizzleDb
      .select()
      .from(schema.locations)
      .where(
        or(
          eq(schema.locations.projectId, projectId),
          and(eq(schema.locations.workspaceId, wsId), eq(schema.locations.scope, 'universe'))
        )
      )
      .orderBy(
        sql`CASE WHEN ${schema.locations.scope} = 'universe' THEN 0 ELSE 1 END`,
        asc(schema.locations.createdAt)
      );

    return rows.map((r) => ({
      ...r,
      factions: JSON.parse(r.factions || '[]'),
      rules: JSON.parse(r.rules || '[]'),
    }));
  });

  ipcMain.handle(
    IPC_CHANNELS.LOCATION_CREATE,
    async (_, data: Partial<Location> & { workspaceId?: string; scope?: string }) => {
      const id = data.id || `loc_${uuidv4()}`;
      const projectId = data.projectId || null;
      let workspaceId = data.workspaceId;
      if (!workspaceId && projectId) {
        const p = await drizzleDb.query.projects.findFirst({
          where: eq(schema.projects.id, projectId),
        });
        workspaceId = p?.workspaceId || 'default';
      }
      const scope = data.scope || (projectId ? 'project' : 'universe');
      const name = data.name || '新场景地点';
      const type = data.type || 'location';
      const summary = data.summary || '';
      const description = data.description || '';
      const visualAnchorPrompt = data.visualAnchorPrompt || '';
      const factions = JSON.stringify(data.factions || []);
      const rules = JSON.stringify(data.rules || []);
      const now = new Date().toISOString();

      await drizzleDb.insert(schema.locations).values({
        id,
        projectId,
        workspaceId: workspaceId || 'default',
        scope,
        name,
        type,
        summary,
        description,
        visualAnchorPrompt,
        factions,
        rules,
        firstAppearanceNodeId: data.firstAppearanceNodeId || null,
        createdAt: now,
        updatedAt: now,
      });

      // 同步到 L1 知识图谱实体表
      if (projectId) {
        await drizzleDb
          .insert(schema.knowledgeEntities)
          .values({
            id: `ke_${id}`,
            projectId,
            type: 'location',
            name,
            summary,
            firstAppearanceNodeId: data.firstAppearanceNodeId || null,
          })
          .onConflictDoUpdate({
            target: schema.knowledgeEntities.id,
            set: { name, summary },
          });
      }

      const row = await drizzleDb.query.locations.findFirst({
        where: eq(schema.locations.id, id),
      });

      return row
        ? {
            ...row,
            factions: JSON.parse(row.factions || '[]'),
            rules: JSON.parse(row.rules || '[]'),
          }
        : null;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.LOCATION_UPDATE,
    async (_, data: Partial<Location> & { id: string }) => {
      const { id, ...fields } = data;
      const now = new Date().toISOString();
      const updateValues: Record<string, any> = { updatedAt: now };

      if (fields.name !== undefined) updateValues.name = fields.name;
      if (fields.type !== undefined) updateValues.type = fields.type;
      if (fields.summary !== undefined) updateValues.summary = fields.summary;
      if (fields.description !== undefined) updateValues.description = fields.description;
      if (fields.visualAnchorPrompt !== undefined)
        updateValues.visualAnchorPrompt = fields.visualAnchorPrompt;
      if (fields.factions !== undefined) updateValues.factions = JSON.stringify(fields.factions);
      if (fields.rules !== undefined) updateValues.rules = JSON.stringify(fields.rules);
      if (fields.scope !== undefined) updateValues.scope = fields.scope;
      if (fields.firstAppearanceNodeId !== undefined)
        updateValues.firstAppearanceNodeId = fields.firstAppearanceNodeId;

      await drizzleDb
        .update(schema.locations)
        .set(updateValues)
        .where(eq(schema.locations.id, id));

      if (fields.name !== undefined || fields.summary !== undefined) {
        await drizzleDb
          .update(schema.knowledgeEntities)
          .set({
            ...(fields.name !== undefined ? { name: fields.name } : {}),
            ...(fields.summary !== undefined ? { summary: fields.summary } : {}),
          })
          .where(eq(schema.knowledgeEntities.id, `ke_${id}`));
      }

      const row = await drizzleDb.query.locations.findFirst({
        where: eq(schema.locations.id, id),
      });

      return row
        ? {
            ...row,
            factions: JSON.parse(row.factions || '[]'),
            rules: JSON.parse(row.rules || '[]'),
          }
        : null;
    }
  );

  ipcMain.handle(IPC_CHANNELS.LOCATION_DELETE, async (_, id: string) => {
    await drizzleDb.delete(schema.locations).where(eq(schema.locations.id, id));
    await drizzleDb.delete(schema.knowledgeEntities).where(eq(schema.knowledgeEntities.id, `ke_${id}`));
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.LOCATION_TOGGLE_SCOPE, async (_, id: string) => {
    const item = await drizzleDb.query.locations.findFirst({
      where: eq(schema.locations.id, id),
    });
    if (!item) throw new Error('场景地点未找到');
    const newScope = item.scope === 'universe' ? 'project' : 'universe';
    await drizzleDb
      .update(schema.locations)
      .set({ scope: newScope, updatedAt: new Date().toISOString() })
      .where(eq(schema.locations.id, id));

    const row = await drizzleDb.query.locations.findFirst({
      where: eq(schema.locations.id, id),
    });

    return row
      ? {
          ...row,
          factions: JSON.parse(row.factions || '[]'),
          rules: JSON.parse(row.rules || '[]'),
        }
      : null;
  });

  // ---- 角色关系与知识图谱关系查询 ----
  ipcMain.handle(IPC_CHANNELS.RELATIONSHIP_LIST, async (_, projectId: string) => {
    // 1. 查询角色关系表 (relationships)
    const charRels = await drizzleDb.query.relationships.findMany({
      where: eq(schema.relationships.projectId, projectId),
    });

    // 2. 查询 L1 知识图谱关系表 (knowledge_relations)
    const knowRels = await drizzleDb.query.knowledgeRelations.findMany({
      where: eq(schema.knowledgeRelations.projectId, projectId),
    });

    const seen = new Set<string>();
    const results: Array<{
      id: string;
      sourceId: string;
      targetId: string;
      type: string;
      description?: string;
      affinity?: number;
      strength?: number;
    }> = [];

    for (const r of charRels) {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        results.push(r);
      }
    }
    for (const r of knowRels) {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        results.push(r);
      }
    }

    return results;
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

  ipcMain.handle(
    IPC_CHANNELS.AXIOM_UPDATE,
    async (_, data: Partial<Axiom> & { id: string }) => {
      const { id, ...fields } = data;
      const updateValues: Record<string, any> = {};
      if (fields.title !== undefined) updateValues.title = fields.title;
      if (fields.content !== undefined) updateValues.content = fields.content;
      if (fields.category !== undefined) updateValues.category = fields.category;
      if (fields.enabled !== undefined) updateValues.enabled = fields.enabled ? 1 : 0;
      if (fields.scope !== undefined) updateValues.scope = fields.scope;

      await drizzleDb
        .update(schema.axioms)
        .set(updateValues)
        .where(eq(schema.axioms.id, id));

      const row = await drizzleDb.query.axioms.findFirst({
        where: eq(schema.axioms.id, id),
      });
      return row ? { ...row, enabled: Boolean(row.enabled) } : null;
    }
  );

  ipcMain.handle(IPC_CHANNELS.AXIOM_DELETE, async (_, id: string) => {
    await drizzleDb.delete(schema.axioms).where(eq(schema.axioms.id, id));
    return { success: true };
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
        const plain = blocks
          .map((block) =>
            typeof block.content === 'string' ? block.content.replace(/<[^>]+>/g, ' ') : ''
          )
          .join('\n');
        try {
          syncPendingMentions(projectId, nodeId, plain);
        } catch (err) {
          console.error('Failed to note pending mentions:', err);
        }
        drizzleDb
          .update(schema.outlineNodes)
          .set({
            wordCount: res.totalWordCount,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.outlineNodes.id, nodeId))
          .run();
      }
      return res;
    }
  );

  // ==========================================================================
  // Pi Agent (Microkernel)
  // ==========================================================================

  /**
   * 一句话起草只返回待确认草稿。作者勾选后才写入作品。
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_WIZARD,
    async (
      _,
      payload: {
        prompt?: string;
        provider?: string;
        modelId?: string;
        workspaceId?: string;
        template?: string;
        draft?: WizardDraftShape;
        selection?: WizardSelection;
      }
    ) => {
      if (payload.draft && payload.selection) {
        return commitConfirmedDraft({
          draft: payload.draft,
          selection: payload.selection,
          workspaceId: payload.workspaceId,
          template: payload.template,
        });
      }

      const prompt = payload.prompt?.trim();
      if (!prompt) throw new Error('请先写下要起草的那句话');
      const draft = await executeStoryWizard(prompt, payload.provider || 'zai-coding-cn', payload.modelId);
      return { draft };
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
    async (
      _,
      {
        projectId,
        text,
        provider,
        modelId,
      }: { projectId: string; text: string; provider?: string; modelId?: string }
    ) => {
      return executeAuditSetting(projectId, text, provider, modelId);
    }
  );

  /**
   * 智能生成书名与宣传文案简介
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE_BRANDING,
    async (_, input: GenerateBrandingInput) => {
      return executeGenerateBranding(input);
    }
  );

  /**
   * 智能生成章节标题
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE_TITLES,
    async (_, input: GenerateChapterTitlesInput) => {
      return executeGenerateChapterTitles(input);
    }
  );
  // 兼容别名注册
  ipcMain.handle(
    'agent:generate-chapter-titles',
    async (_, input: GenerateChapterTitlesInput) => {
      return executeGenerateChapterTitles(input);
    }
  );

  /**
   * 智能构想全新人物
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE_CHARACTER,
    async (_, input: { projectId: string; prompt?: string; provider?: string; modelId?: string }) => {
      return executeGenerateCharacter(input);
    }
  );

  /**
   * 智能构想全新场景与空间
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE_LOCATION,
    async (_, input: { projectId: string; prompt?: string; provider?: string; modelId?: string }) => {
      return executeGenerateLocation(input);
    }
  );

  /**
   * 智能构想世界设定与公理法则
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE_AXIOM,
    async (
      _,
      input: {
        projectId: string;
        prompt?: string;
        category?: any;
        scope?: any;
        provider?: string;
        modelId?: string;
      }
    ) => {
      return executeGenerateAxiom(input);
    }
  );

  /**
   * 从正文深度提取人物与场景实体
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_EXTRACT_ENTITIES,
    async (_, input: { projectId: string; text: string; provider?: string; modelId?: string }) => {
      return executeExtractEntities(input);
    }
  );

  /**
   * 宇宙万物灵感起名工坊
   */
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GENERATE_NAMES,
    async (_, payload: NamingRequestPayload) => {
      return executeGenerateNames(payload);
    }
  );

  /**
   * 中断 Agent 生成 / 取消当前推演
   */
  ipcMain.handle(IPC_CHANNELS.AGENT_CANCEL, async (_, sessionId?: string) => {
    const success = abortChatSession(sessionId);
    return { success };
  });

  // ==========================================================================
  // AI 会话与 DAG 历史治理 (Chat Sessions & DAG History)
  // ==========================================================================

  ipcMain.handle(
    IPC_CHANNELS.CHAT_SESSION_LIST,
    async (_, { projectId, nodeId }: { projectId: string; nodeId?: string }) => {
      return listChatSessions(projectId, nodeId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_SESSION_CREATE,
    async (
      _,
      options: { projectId: string; nodeId?: string | null; title?: string; sessionType?: any }
    ) => {
      return createChatSession(options);
    }
  );

  ipcMain.handle(IPC_CHANNELS.CHAT_SESSION_GET, async (_, sessionId: string) => {
    return getChatSession(sessionId);
  });

  ipcMain.handle(
    IPC_CHANNELS.CHAT_SESSION_UPDATE,
    async (
      _,
      {
        sessionId,
        data,
      }: { sessionId: string; data: { title?: string; contextSummary?: string; nodeId?: string | null } }
    ) => {
      return updateChatSession(sessionId, data);
    }
  );

  ipcMain.handle(IPC_CHANNELS.CHAT_SESSION_DELETE, async (_, sessionId: string) => {
    return deleteChatSession(sessionId);
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_ACTIVE_PATH, async (_, sessionId: string) => {
    return getActivePathMessages(sessionId);
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_ALL_MESSAGES, async (_, sessionId: string) => {
    return getAllSessionMessages(sessionId);
  });

  ipcMain.handle(
    IPC_CHANNELS.CHAT_SWITCH_BRANCH,
    async (_, { sessionId, messageId }: { sessionId: string; messageId: string }) => {
      return switchActiveBranch(sessionId, messageId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_PRUNE_TOOLS,
    async (_, { sessionId, keepRecentTurns }: { sessionId: string; keepRecentTurns?: number }) => {
      return pruneToolResults(sessionId, keepRecentTurns);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_STREAM,
    async (
      event: IpcMainInvokeEvent,
      {
        sessionId,
        projectId,
        activeNodeId,
        prompt,
        provider,
        modelId,
      }: {
        sessionId: string;
        projectId: string;
        activeNodeId?: string;
        prompt: string;
        provider?: string;
        modelId?: string;
      }
    ) => {
      return streamChatSession(
        { sessionId, projectId, activeNodeId, provider, modelId },
        prompt,
        (streamEvent) => {
          event.sender.send(IPC_CHANNELS.CHAT_STREAM, streamEvent);
        }
      );
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_ABORT,
    async (_, sessionId?: string) => {
      const success = abortChatSession(sessionId);
      return { success };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_RESUME,
    async (
      event: IpcMainInvokeEvent,
      {
        sessionId,
        messageId,
        projectId,
        activeNodeId,
        provider,
        modelId,
      }: {
        sessionId: string;
        messageId: string;
        projectId: string;
        activeNodeId?: string;
        provider?: string;
        modelId?: string;
      }
    ) => {
      return streamResumeChatSession(
        { sessionId, messageId, projectId, activeNodeId, provider, modelId },
        (streamEvent) => {
          event.sender.send(IPC_CHANNELS.CHAT_STREAM, streamEvent);
        }
      );
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_ACCEPT_CHARACTER_PROPOSAL,
    async (
      _,
      {
        projectId,
        proposal,
        workspaceId,
      }: {
        projectId: string;
        proposal: CharacterProposalPayload;
        workspaceId?: string;
      }
    ) => {
      return acceptCharacterProposal(projectId, proposal, workspaceId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_ACCEPT_LOCATION_PROPOSAL,
    async (
      _,
      {
        projectId,
        proposal,
        workspaceId,
      }: {
        projectId: string;
        proposal: LocationProposalPayload;
        workspaceId?: string;
      }
    ) => {
      return acceptLocationProposal(projectId, proposal, workspaceId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_ACCEPT_FORESHADOWING,
    async (
      _,
      {
        projectId,
        proposal,
      }: {
        projectId: string;
        proposal: { nodeId: string; action: 'plant' | 'payoff'; description: string; linkedForeshadowId?: string };
      }
    ) => {
      return acceptForeshadowingProposal(projectId, proposal);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_ACCEPT_OUTLINE_DELETION,
    async (_, { projectId, nodeId }: { projectId: string; nodeId: string }) => {
      return acceptOutlineDeletion(projectId, nodeId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_METABOLIZE_SESSION,
    async (
      _,
      {
        sessionId,
        provider,
        modelId,
      }: {
        sessionId: string;
        provider?: string;
        modelId?: string;
      }
    ) => {
      return metabolizeChatSession(sessionId, provider, modelId);
    }
  );

  // ==========================================================================
  // 伏笔暗线与埋坑填坑全生命周期管理 (Plot Hooks)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.HOOK_LIST, async (_, projectId: string) => {
    const hooks = await drizzleDb
      .select({
        id: schema.plotHooks.id,
        projectId: schema.plotHooks.projectId,
        title: schema.plotHooks.title,
        content: schema.plotHooks.content,
        category: schema.plotHooks.category,
        importance: schema.plotHooks.importance,
        status: schema.plotHooks.status,
        plantedNodeId: schema.plotHooks.plantedNodeId,
        expectedNodeId: schema.plotHooks.expectedNodeId,
        resolvedNodeId: schema.plotHooks.resolvedNodeId,
        breadcrumbs: schema.plotHooks.breadcrumbs,
        resolutionNotes: schema.plotHooks.resolutionNotes,
        createdAt: schema.plotHooks.createdAt,
        updatedAt: schema.plotHooks.updatedAt,
      })
      .from(schema.plotHooks)
      .where(eq(schema.plotHooks.projectId, projectId))
      .orderBy(desc(schema.plotHooks.createdAt));

    const nodes = await drizzleDb
      .select({
        id: schema.outlineNodes.id,
        title: schema.outlineNodes.title,
        order: schema.outlineNodes.sortOrder,
      })
      .from(schema.outlineNodes)
      .where(
        and(
          eq(schema.outlineNodes.projectId, projectId),
          isNull(schema.outlineNodes.deletedAt)
        )
      );

    const nodeTitleMap = new Map<string, string>();
    const nodeOrderMap = new Map<string, number>();
    for (const n of nodes) {
      nodeTitleMap.set(n.id, n.title);
      nodeOrderMap.set(n.id, n.order);
    }

    let maxOrder = 0;
    for (const n of nodes) {
      if (n.order > maxOrder) maxOrder = n.order;
    }

    return hooks.map((h) => {
      let parsedBreadcrumbs: any[] = [];
      try {
        parsedBreadcrumbs = JSON.parse(h.breadcrumbs || '[]');
      } catch {}

      parsedBreadcrumbs = parsedBreadcrumbs.map((b) => ({
        ...b,
        nodeTitle: b.nodeTitle || (b.nodeId ? nodeTitleMap.get(b.nodeId) : undefined),
      }));

      let lastMentionedOrder = h.plantedNodeId ? nodeOrderMap.get(h.plantedNodeId) || 0 : 0;
      for (const b of parsedBreadcrumbs) {
        if (b.nodeId && nodeOrderMap.has(b.nodeId)) {
          const o = nodeOrderMap.get(b.nodeId)!;
          if (o > lastMentionedOrder) lastMentionedOrder = o;
        }
      }

      const dormantChaptersCount = maxOrder > lastMentionedOrder ? maxOrder - lastMentionedOrder : 0;

      const recovery = describeHookRecovery({
        status: h.status,
        expectedNodeId: h.expectedNodeId,
      });

      return {
        ...h,
        category: h.category as any,
        importance: h.importance as any,
        status: recovery.status as any,
        recoveryLabel: recovery.label,
        plantedNodeTitle: h.plantedNodeId ? nodeTitleMap.get(h.plantedNodeId) || null : null,
        expectedNodeTitle: h.expectedNodeId ? nodeTitleMap.get(h.expectedNodeId) || null : null,
        resolvedNodeTitle: h.resolvedNodeId ? nodeTitleMap.get(h.resolvedNodeId) || null : null,
        breadcrumbs: parsedBreadcrumbs,
        dormantChaptersCount,
      };
    });
  });

  ipcMain.handle(IPC_CHANNELS.HOOK_CREATE, async (_, input: CreateHookInput) => {
    const id = `hook_${Date.now()}_${uuidv4().slice(0, 6)}`;
    await drizzleDb.insert(schema.plotHooks).values({
      id,
      projectId: input.projectId,
      title: input.title.trim(),
      content: input.content?.trim() || '',
      category: input.category || 'main_mystery',
      importance: input.importance || 'major',
      status: 'planted',
      plantedNodeId: input.plantedNodeId || null,
      expectedNodeId: input.expectedNodeId || null,
      breadcrumbs: '[]',
      resolutionNotes: '',
    });
    return { success: true, id };
  });

  ipcMain.handle(IPC_CHANNELS.HOOK_UPDATE, async (_, input: UpdateHookInput) => {
    const updateData: Record<string, any> = {
      updatedAt: sql`(datetime('now'))`,
    };
    if (input.title !== undefined) updateData.title = input.title.trim();
    if (input.content !== undefined) updateData.content = input.content.trim();
    if (input.category !== undefined) updateData.category = input.category;
    if (input.importance !== undefined) updateData.importance = input.importance;
    if (input.status !== undefined) updateData.status = input.status;
    if (input.plantedNodeId !== undefined) updateData.plantedNodeId = input.plantedNodeId;
    if (input.expectedNodeId !== undefined) updateData.expectedNodeId = input.expectedNodeId;
    if (input.resolvedNodeId !== undefined) updateData.resolvedNodeId = input.resolvedNodeId;
    if (input.resolutionNotes !== undefined) updateData.resolutionNotes = input.resolutionNotes.trim();

    await drizzleDb
      .update(schema.plotHooks)
      .set(updateData)
      .where(eq(schema.plotHooks.id, input.id));

    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.HOOK_DELETE, async (_, id: string) => {
    await drizzleDb.delete(schema.plotHooks).where(eq(schema.plotHooks.id, id));
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.MENTION_LIST, async (_, projectId: string) => {
    return listPendingMentions(projectId);
  });

  ipcMain.handle(IPC_CHANNELS.MENTION_DISMISS, async (_, id: string) => {
    dismissPendingMention(id);
    return { success: true };
  });

  ipcMain.handle(
    IPC_CHANNELS.MENTION_NOTE,
    async (
      _,
      { projectId, nodeId, name }: { projectId: string; nodeId?: string | null; name: string }
    ) => {
      const row = notePendingMention(projectId, nodeId || null, name, '作者记下的一行称呼');
      return { success: Boolean(row), mention: row };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.HOOK_ADD_BREADCRUMB,
    async (
      _,
      { id, nodeId, note }: { id: string; nodeId: string; note: string }
    ) => {
      const hook = await drizzleDb.query.plotHooks.findFirst({
        where: eq(schema.plotHooks.id, id),
      });
      if (!hook) throw new Error('伏笔未找到');

      let crumbs: any[] = [];
      try {
        crumbs = JSON.parse(hook.breadcrumbs || '[]');
      } catch {}

      crumbs.push({
        nodeId,
        note: note.trim(),
        createdAt: new Date().toISOString(),
      });

      const nextStatus = hook.status === 'planted' ? 'hinted' : hook.status;

      await drizzleDb
        .update(schema.plotHooks)
        .set({
          breadcrumbs: JSON.stringify(crumbs),
          status: nextStatus,
          updatedAt: sql`(datetime('now'))`,
        })
        .where(eq(schema.plotHooks.id, id));

      return { success: true, breadcrumbs: crumbs };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.HOOK_RESOLVE,
    async (
      _,
      {
        id,
        resolvedNodeId,
        notes,
      }: { id: string; resolvedNodeId: string; notes?: string }
    ) => {
      await drizzleDb
        .update(schema.plotHooks)
        .set({
          status: 'resolved',
          resolvedNodeId,
          resolutionNotes: notes?.trim() || '',
          updatedAt: sql`(datetime('now'))`,
        })
        .where(eq(schema.plotHooks.id, id));

      return { success: true };
    }
  );

  // ==========================================================================
  // 爽点心流与节奏评估 (Pacing Curve Evaluator)
  // ==========================================================================

  ipcMain.handle(
    IPC_CHANNELS.PACING_ANALYZE_PROJECT,
    async (_, projectId: string) => {
      return analyzeProjectPacing(projectId);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PACING_EVALUATE_CHAPTER,
    async (
      _,
      {
        chapterId,
        chapterTitle,
        order,
        text,
      }: { chapterId: string; chapterTitle: string; order: number; text: string }
    ) => {
      return evaluateChapterText(chapterId, chapterTitle, order, text);
    }
  );

  // ==========================================================================
  // 内置网文专属工具箱：去 AI 味道 (De-AI Cleaner)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.DE_AI_LINT, async (_, text: string) => {
    return deAiLint(text);
  });

  ipcMain.handle(
    IPC_CHANNELS.DE_AI_REWRITE,
    async (
      _,
      options: {
        projectId: string;
        text: string;
        style: 'show_dont_tell' | 'pacing_speedup' | 'pure_de_ai';
        customInstruction?: string;
        provider?: string;
        modelId?: string;
      }
    ) => {
      return deAiRewrite(options);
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
      const project = await drizzleDb.query.projects.findFirst({
        where: eq(schema.projects.id, projectId),
        columns: { name: true },
      });
      const projName = project?.name || 'novel';

      const targetPath =
        outputPath ||
        `${getProjectAssetDir(projectId, 'exports')}/${projName}.${format}`;

      if (format === 'txt') {
        const res = await exportToTxt({ projectId, outputPath: targetPath });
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

  ipcMain.handle(
    IPC_CHANNELS.DIALOG_OPEN_FILE,
    async (
      _,
      options: {
        title?: string;
        defaultPath?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
        properties?: Array<'openFile' | 'openDirectory' | 'multiSelections'>;
      }
    ) => {
      const win = BrowserWindow.getFocusedWindow();
      if (!win) return null;
      const res = await dialog.showOpenDialog(win, options || {});
      return res.filePaths || [];
    }
  );

  ipcMain.handle(IPC_CHANNELS.APP_GET_VERSION, async () => {
    return '0.1.0';
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_LOCALE, async () => {
    return app.getLocale();
  });

  // ==========================================================================
  // 云端同步配置 (Sync)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.SYNC_CONFIGURE, async (_, config: any) => {
    drizzleDb
      .insert(schema.syncConfig)
      .values({
        id: 'default',
        type: config?.type || 'none',
        endpoint: config?.endpoint || null,
        bucket: config?.bucket || null,
        config: JSON.stringify(config || {}),
      })
      .onConflictDoUpdate({
        target: schema.syncConfig.id,
        set: {
          type: config?.type || 'none',
          endpoint: config?.endpoint || null,
          bucket: config?.bucket || null,
          config: JSON.stringify(config || {}),
        },
      })
      .run();
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.SYNC_STATUS, async () => {
    const row = (await drizzleDb.query.syncConfig.findFirst({
      where: eq(schema.syncConfig.id, 'default'),
    })) as any;
    return row
      ? {
          type: row.type,
          endpoint: row.endpoint,
          bucket: row.bucket,
          lastSyncAt: row.lastSyncAt,
          config: JSON.parse(row.config || '{}'),
        }
      : { type: 'none', config: {} };
  });

  ipcMain.handle(IPC_CHANNELS.SYNC_START, async () => {
    const now = new Date().toISOString();
    drizzleDb
      .update(schema.syncConfig)
      .set({ lastSyncAt: now })
      .where(eq(schema.syncConfig.id, 'default'))
      .run();
    return { success: true, lastSyncAt: now };
  });

  // ==========================================================================
  // 全局应用设置 (App Settings)
  // ==========================================================================

  ipcMain.handle(IPC_CHANNELS.APP_SETTINGS_GET, async (_, key: string) => {
    try {
      const row = (await drizzleDb.query.appSettings.findFirst({
        where: eq(schema.appSettings.key, key),
        columns: { value: true },
      })) as any;
      if (!row) return null;
      try {
        return JSON.parse(row.value);
      } catch {
        return row.value;
      }
    } catch (err) {
      console.error(`Failed to get app setting ${key}:`, err);
      return null;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.APP_SETTINGS_SET,
    async (_, { key, value }: { key: string; value: any }) => {
      try {
        const valStr = typeof value === 'string' ? value : JSON.stringify(value);
        drizzleDb
          .insert(schema.appSettings)
          .values({
            key,
            value: valStr,
            updatedAt: sql`(datetime('now'))`,
          })
          .onConflictDoUpdate({
            target: schema.appSettings.key,
            set: {
              value: valStr,
              updatedAt: sql`(datetime('now'))`,
            },
          })
          .run();
        return { success: true };
      } catch (err) {
        console.error(`Failed to set app setting ${key}:`, err);
        throw err;
      }
    }
  );
}

