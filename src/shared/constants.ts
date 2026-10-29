// ============================================================================
// Archilore — 共享：IPC 通道定义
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
  PROJECT_TRASH: 'project:trash',
  PROJECT_TRASH_LIST: 'project:trash-list',
  PROJECT_RESTORE: 'project:restore',
  PROJECT_DESTROY: 'project:destroy',
  PROJECT_CLEAR_TRASH: 'project:clear-trash',
  PROJECT_EXPORT: 'project:export',
  PROJECT_IMPORT_TXT_ANALYZE: 'project:import-txt-analyze',
  PROJECT_IMPORT_TXT_EXECUTE: 'project:import-txt-execute',

  // ---- 大纲树 ----
  OUTLINE_LOAD: 'outline:load',
  OUTLINE_CREATE_NODE: 'outline:create-node',
  OUTLINE_UPDATE_NODE: 'outline:update-node',
  OUTLINE_DELETE_NODE: 'outline:delete-node',
  OUTLINE_TRASH_NODE: 'outline:trash-node',
  OUTLINE_TRASH_LIST: 'outline:trash-list',
  OUTLINE_RESTORE_NODE: 'outline:restore-node',
  OUTLINE_DESTROY_NODE: 'outline:destroy-node',
  OUTLINE_CLEAR_TRASH: 'outline:clear-trash',
  OUTLINE_MOVE_NODE: 'outline:move-node',

  // ---- 角色卡片 ----
  CHARACTER_LIST: 'character:list',
  CHARACTER_CREATE: 'character:create',
  CHARACTER_UPDATE: 'character:update',
  CHARACTER_DELETE: 'character:delete',
  CHARACTER_SEARCH: 'character:search',
  CHARACTER_TOGGLE_SCOPE: 'character:toggle-scope',
  RELATIONSHIP_LIST: 'relationship:list',

  // ---- 场景与地点 (Locations) ----
  LOCATION_LIST: 'location:list',
  LOCATION_CREATE: 'location:create',
  LOCATION_UPDATE: 'location:update',
  LOCATION_DELETE: 'location:delete',
  LOCATION_TOGGLE_SCOPE: 'location:toggle-scope',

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
  AGENT_GENERATE_BRANDING: 'agent:generate-branding',
  AGENT_GENERATE_TITLES: 'agent:generate-titles',
  AGENT_GENERATE_CHARACTER: 'agent:generate-character',
  AGENT_GENERATE_LOCATION: 'agent:generate-location',
  AGENT_GENERATE_AXIOM: 'agent:generate-axiom',
  AGENT_EXTRACT_ENTITIES: 'agent:extract-entities',
  AGENT_GENERATE_NAMES: 'agent:generate-names',
  AGENT_CANCEL: 'agent:cancel',

  // ---- AI 会话与 DAG 历史治理 ----
  CHAT_SESSION_LIST: 'chat:session-list',
  CHAT_SESSION_CREATE: 'chat:session-create',
  CHAT_SESSION_GET: 'chat:session-get',
  CHAT_SESSION_UPDATE: 'chat:session-update',
  CHAT_SESSION_DELETE: 'chat:session-delete',
  CHAT_ACTIVE_PATH: 'chat:active-path',
  CHAT_ALL_MESSAGES: 'chat:all-messages',
  CHAT_SWITCH_BRANCH: 'chat:switch-branch',
  CHAT_PRUNE_TOOLS: 'chat:prune-tools',
  CHAT_STREAM: 'chat:stream',
  CHAT_ABORT: 'chat:abort',
  CHAT_RESUME: 'chat:resume',
  CHAT_ACCEPT_CHARACTER_PROPOSAL: 'chat:accept-character-proposal',
  CHAT_ACCEPT_LOCATION_PROPOSAL: 'chat:accept-location-proposal',
  CHAT_ACCEPT_FORESHADOWING: 'chat:accept-foreshadowing',
  CHAT_ACCEPT_OUTLINE_DELETION: 'chat:accept-outline-deletion',
  CHAT_METABOLIZE_SESSION: 'chat:metabolize-session',


  // ---- 记忆系统 ----
  MEMORY_ASSEMBLE: 'memory:assemble',
  MEMORY_L1_QUERY: 'memory:l1-query',
  MEMORY_L2_GENERATE: 'memory:l2-generate',

  // ---- 伏笔暗线与埋坑填坑 (Plot Hooks) ----
  HOOK_LIST: 'hook:list',
  HOOK_CREATE: 'hook:create',
  HOOK_UPDATE: 'hook:update',
  HOOK_DELETE: 'hook:delete',
  HOOK_ADD_BREADCRUMB: 'hook:add-breadcrumb',
  HOOK_RESOLVE: 'hook:resolve',

  // ---- 章内待确认称呼 ----
  MENTION_LIST: 'mention:list',
  MENTION_DISMISS: 'mention:dismiss',
  MENTION_NOTE: 'mention:note',

  // ---- 爽点心流与节奏评估 (Pacing Curve) ----
  PACING_ANALYZE_PROJECT: 'pacing:analyze-project',
  PACING_EVALUATE_CHAPTER: 'pacing:evaluate-chapter',

  // ---- 内置网文工具箱：去 AI 味道 (De-AI Cleaner) ----
  DE_AI_LINT: 'deai:lint',
  DE_AI_REWRITE: 'deai:rewrite',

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

  // ---- 全局应用设置 ----
  APP_SETTINGS_GET: 'app-settings:get',
  APP_SETTINGS_SET: 'app-settings:set',

  // ---- 系统 ----
  APP_GET_VERSION: 'app:get-version',
  APP_GET_LOCALE: 'app:get-locale',
  DIALOG_OPEN_FILE: 'dialog:open-file',
  DIALOG_SAVE_FILE: 'dialog:save-file',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
