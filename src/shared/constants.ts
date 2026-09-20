// ============================================================================
// ArchiLore — 共享：IPC 通道定义
// ============================================================================

/**
 * IPC 通道名称常量。
 * 主进程和渲染进程之间的通信接口。
 */
export const IPC_CHANNELS = {
  // ---- 工作区 / IP 宇宙 (Workspace) ----
  WORKSPACE_LIST: 'workspace:list',
  WORKSPACE_CREATE: 'workspace:create',
  WORKSPACE_UPDATE: 'workspace:update',
  WORKSPACE_DELETE: 'workspace:delete',
  WORKSPACE_GET_VAULT_PATH: 'workspace:get-vault-path',
  WORKSPACE_SET_VAULT_PATH: 'workspace:set-vault-path',
  WORKSPACE_REVEAL_VAULT: 'workspace:reveal-vault',
  WORKSPACE_SYNC_VAULT: 'workspace:sync-vault',

  // ---- 项目管理 ----
  PROJECT_CREATE: 'project:create',
  PROJECT_OPEN: 'project:open',
  PROJECT_LIST: 'project:list',
  PROJECT_SAVE: 'project:save',
  PROJECT_DELETE: 'project:delete',
  PROJECT_EXPORT: 'project:export',

  // ---- 大纲树 ----
  OUTLINE_LOAD: 'outline:load',
  OUTLINE_CREATE_NODE: 'outline:create-node',
  OUTLINE_UPDATE_NODE: 'outline:update-node',
  OUTLINE_DELETE_NODE: 'outline:delete-node',
  OUTLINE_MOVE_NODE: 'outline:move-node',

  // ---- 角色卡片 ----
  CHARACTER_LIST: 'character:list',
  CHARACTER_CREATE: 'character:create',
  CHARACTER_UPDATE: 'character:update',
  CHARACTER_DELETE: 'character:delete',
  CHARACTER_SEARCH: 'character:search',
  CHARACTER_TOGGLE_SCOPE: 'character:toggle-scope',

  // ---- 公理管理 ----
  AXIOM_LIST: 'axiom:list',
  AXIOM_CREATE: 'axiom:create',
  AXIOM_UPDATE: 'axiom:update',
  AXIOM_DELETE: 'axiom:delete',
  AXIOM_TOGGLE_SCOPE: 'axiom:toggle-scope',

  // ---- 内容编辑 ----
  CONTENT_LOAD_BLOCKS: 'content:load-blocks',
  CONTENT_SAVE_BLOCKS: 'content:save-blocks',

  // ---- Pi Agent ----
  AGENT_GENERATE: 'agent:generate',
  AGENT_STREAM: 'agent:stream',
  AGENT_AUDIT: 'agent:audit',
  AGENT_WIZARD: 'agent:wizard',
  AGENT_CANCEL: 'agent:cancel',

  // ---- 记忆系统 ----
  MEMORY_ASSEMBLE: 'memory:assemble',
  MEMORY_L1_QUERY: 'memory:l1-query',
  MEMORY_L2_GENERATE: 'memory:l2-generate',

  // ---- 安全与模型配置 ----
  BYOK_SAVE_KEY: 'byok:save-key',
  BYOK_GET_PROVIDERS: 'byok:get-providers',
  BYOK_GET_MODELS: 'byok:get-models',
  BYOK_FETCH_REMOTE_MODELS: 'byok:fetch-remote-models',
  BYOK_SAVE_DEFAULT_MODEL: 'byok:save-default-model',
  BYOK_GET_DEFAULT_MODEL: 'byok:get-default-model',
  BYOK_SAVE_BASE_URL: 'byok:save-base-url',
  BYOK_TEST_CONNECTION: 'byok:test-connection',
  SYNC_CONFIGURE: 'sync:configure',
  SYNC_START: 'sync:start',
  SYNC_STATUS: 'sync:status',

  // ---- 导出 ----
  EXPORT_START: 'export:start',
  EXPORT_PROGRESS: 'export:progress',
  EXPORT_COMPLETE: 'export:complete',

  // ---- 系统 ----
  APP_GET_VERSION: 'app:get-version',
  APP_GET_LOCALE: 'app:get-locale',
  DIALOG_OPEN_FILE: 'dialog:open-file',
  DIALOG_SAVE_FILE: 'dialog:save-file',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
