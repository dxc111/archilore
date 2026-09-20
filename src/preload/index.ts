// ============================================================================
// ArchiLore — Electron Preload 脚本
// ============================================================================

import { contextBridge, ipcRenderer } from 'electron';

/**
 * 通过 contextBridge 安全地向渲染进程暴露 IPC API。
 * 渲染进程通过 window.api 调用。
 */
contextBridge.exposeInMainWorld('api', {
  // ---- 工作区 / IP 宇宙 (Workspace) ----
  workspace: {
    list: () => ipcRenderer.invoke('workspace:list'),
    create: (data: unknown) => ipcRenderer.invoke('workspace:create', data),
    update: (data: unknown) => ipcRenderer.invoke('workspace:update', data),
    delete: (id: string) => ipcRenderer.invoke('workspace:delete', id),
    getVaultPath: (workspaceId: string) =>
      ipcRenderer.invoke('workspace:get-vault-path', workspaceId),
    setVaultPath: (workspaceId: string, customPath?: string) =>
      ipcRenderer.invoke('workspace:set-vault-path', { workspaceId, customPath }),
    revealVault: (workspaceId: string) =>
      ipcRenderer.invoke('workspace:reveal-vault', workspaceId),
    syncVault: (workspaceId: string) =>
      ipcRenderer.invoke('workspace:sync-vault', workspaceId),
  },

  // ---- 项目管理 ----
  project: {
    create: (data: unknown) => ipcRenderer.invoke('project:create', data),
    open: (id: string) => ipcRenderer.invoke('project:open', id),
    list: (workspaceId?: string) => ipcRenderer.invoke('project:list', workspaceId),
    save: (data: unknown) => ipcRenderer.invoke('project:save', data),
    delete: (id: string) => ipcRenderer.invoke('project:delete', id),
  },

  // ---- 大纲树 ----
  outline: {
    load: (projectId: string) => ipcRenderer.invoke('outline:load', projectId),
    createNode: (data: unknown) => ipcRenderer.invoke('outline:create-node', data),
    updateNode: (data: unknown) => ipcRenderer.invoke('outline:update-node', data),
    deleteNode: (nodeId: string) => ipcRenderer.invoke('outline:delete-node', nodeId),
    moveNode: (data: unknown) => ipcRenderer.invoke('outline:move-node', data),
  },

  // ---- 角色卡片 ----
  character: {
    list: (projectId: string) => ipcRenderer.invoke('character:list', projectId),
    create: (data: unknown) => ipcRenderer.invoke('character:create', data),
    update: (data: unknown) => ipcRenderer.invoke('character:update', data),
    delete: (id: string) => ipcRenderer.invoke('character:delete', id),
    search: (query: string) => ipcRenderer.invoke('character:search', query),
    toggleScope: (id: string) => ipcRenderer.invoke('character:toggle-scope', id),
  },

  // ---- 公理 ----
  axiom: {
    list: (projectId: string) => ipcRenderer.invoke('axiom:list', projectId),
    create: (data: unknown) => ipcRenderer.invoke('axiom:create', data),
    update: (data: unknown) => ipcRenderer.invoke('axiom:update', data),
    delete: (id: string) => ipcRenderer.invoke('axiom:delete', id),
    toggleScope: (id: string) => ipcRenderer.invoke('axiom:toggle-scope', id),
  },

  // ---- 内容 ----
  content: {
    loadBlocks: (projectId: string, nodeId: string) =>
      ipcRenderer.invoke('content:load-blocks', { projectId, nodeId }),
    saveBlocks: (projectId: string, nodeId: string, blocks: unknown[]) =>
      ipcRenderer.invoke('content:save-blocks', { projectId, nodeId, blocks }),
  },

  // ---- Pi Agent ----
  agent: {
    generate: (data: {
      projectId: string;
      activeNodeId?: string;
      prompt: string;
      provider?: string;
      modelId?: string;
    }) => ipcRenderer.invoke('agent:generate', data),
    audit: (data: { projectId: string; text: string }) =>
      ipcRenderer.invoke('agent:audit', data),
    wizard: (data: {
      prompt: string;
      provider?: string;
      modelId?: string;
      workspaceId?: string;
    }) => ipcRenderer.invoke('agent:wizard', data),
    cancel: () => ipcRenderer.invoke('agent:cancel'),
    onStream: (callback: (chunk: string) => void) => {
      const listener = (_event: unknown, chunk: string) => callback(chunk);
      ipcRenderer.on('agent:stream', listener);
      return () => ipcRenderer.removeListener('agent:stream', listener);
    },
  },

  // ---- 安全与模型配置 ----
  byok: {
    saveKey: (provider: string, key: string) =>
      ipcRenderer.invoke('byok:save-key', { provider, key }),
    getProviders: () => ipcRenderer.invoke('byok:get-providers'),
    getModels: (provider?: string) =>
      ipcRenderer.invoke('byok:get-models', provider),
    fetchRemoteModels: (provider: string) =>
      ipcRenderer.invoke('byok:fetch-remote-models', provider),
    saveDefaultModel: (provider: string, modelId: string) =>
      ipcRenderer.invoke('byok:save-default-model', { provider, modelId }),
    getDefaultModel: (provider: string) =>
      ipcRenderer.invoke('byok:get-default-model', provider),
    saveBaseUrl: (provider: string, baseUrl: string) =>
      ipcRenderer.invoke('byok:save-base-url', { provider, baseUrl }),
    testConnection: (params: {
      provider: string;
      apiKey?: string;
      modelId?: string;
      baseUrl?: string;
    }) => ipcRenderer.invoke('byok:test-connection', params),
  },

  // ---- 同步 ----
  sync: {
    configure: (config: unknown) => ipcRenderer.invoke('sync:configure', config),
    start: () => ipcRenderer.invoke('sync:start'),
    status: () => ipcRenderer.invoke('sync:status'),
  },

  // ---- 导出 ----
  export: {
    start: (config: unknown) => ipcRenderer.invoke('export:start', config),
    onProgress: (callback: (progress: unknown) => void) => {
      const listener = (_event: unknown, progress: unknown) => callback(progress);
      ipcRenderer.on('export:progress', listener);
      return () => ipcRenderer.removeListener('export:progress', listener);
    },
  },

  // ---- 系统 ----
  app: {
    getVersion: () => ipcRenderer.invoke('app:get-version'),
    getLocale: () => ipcRenderer.invoke('app:get-locale'),
  },
  dialog: {
    openFile: (options: unknown) => ipcRenderer.invoke('dialog:open-file', options),
    saveFile: (options: unknown) => ipcRenderer.invoke('dialog:save-file', options),
  },
});
