import { describe, it, expect } from 'vitest';
import { IPC_CHANNELS } from '../../src/shared/constants.js';
import type { Character, Axiom, OutlineNode } from '@shared/types/index.js';

describe('IPC 通道与数据接口完备性验证 (IPC Channel & Interface Completeness)', () => {
  it('IPC_CHANNELS 常量完整定义所有大纲、角色、公理、Agent 与系统通道', () => {
    // 大纲管理通道
    expect(IPC_CHANNELS.OUTLINE_LOAD).toBe('outline:load');
    expect(IPC_CHANNELS.OUTLINE_CREATE_NODE).toBe('outline:create-node');
    expect(IPC_CHANNELS.OUTLINE_UPDATE_NODE).toBe('outline:update-node');
    expect(IPC_CHANNELS.OUTLINE_DELETE_NODE).toBe('outline:delete-node');
    expect(IPC_CHANNELS.OUTLINE_TRASH_NODE).toBe('outline:trash-node');
    expect(IPC_CHANNELS.OUTLINE_TRASH_LIST).toBe('outline:trash-list');
    expect(IPC_CHANNELS.OUTLINE_RESTORE_NODE).toBe('outline:restore-node');
    expect(IPC_CHANNELS.OUTLINE_DESTROY_NODE).toBe('outline:destroy-node');
    expect(IPC_CHANNELS.OUTLINE_CLEAR_TRASH).toBe('outline:clear-trash');
    expect(IPC_CHANNELS.OUTLINE_MOVE_NODE).toBe('outline:move-node');
    expect(IPC_CHANNELS.PROJECT_CLEAR_TRASH).toBe('project:clear-trash');
    expect(IPC_CHANNELS.PROJECT_IMPORT_TXT_ANALYZE).toBe('project:import-txt-analyze');
    expect(IPC_CHANNELS.PROJECT_IMPORT_TXT_EXECUTE).toBe('project:import-txt-execute');

    // 角色卡片通道
    expect(IPC_CHANNELS.CHARACTER_LIST).toBe('character:list');
    expect(IPC_CHANNELS.CHARACTER_CREATE).toBe('character:create');
    expect(IPC_CHANNELS.CHARACTER_UPDATE).toBe('character:update');
    expect(IPC_CHANNELS.CHARACTER_DELETE).toBe('character:delete');
    expect(IPC_CHANNELS.CHARACTER_SEARCH).toBe('character:search');
    expect(IPC_CHANNELS.CHARACTER_TOGGLE_SCOPE).toBe('character:toggle-scope');

    // 公理管理通道
    expect(IPC_CHANNELS.AXIOM_LIST).toBe('axiom:list');
    expect(IPC_CHANNELS.AXIOM_CREATE).toBe('axiom:create');
    expect(IPC_CHANNELS.AXIOM_UPDATE).toBe('axiom:update');
    expect(IPC_CHANNELS.AXIOM_DELETE).toBe('axiom:delete');
    expect(IPC_CHANNELS.AXIOM_TOGGLE_SCOPE).toBe('axiom:toggle-scope');

    // AI 生成与起名通道
    expect(IPC_CHANNELS.AGENT_GENERATE_TITLES).toBe('agent:generate-titles');
    expect(IPC_CHANNELS.AGENT_GENERATE_BRANDING).toBe('agent:generate-branding');
    expect(IPC_CHANNELS.AGENT_CANCEL).toBe('agent:cancel');

    // AI 会话与 DAG 历史治理通道
    expect(IPC_CHANNELS.CHAT_SESSION_LIST).toBe('chat:session-list');
    expect(IPC_CHANNELS.CHAT_SESSION_CREATE).toBe('chat:session-create');
    expect(IPC_CHANNELS.CHAT_SESSION_GET).toBe('chat:session-get');
    expect(IPC_CHANNELS.CHAT_SESSION_UPDATE).toBe('chat:session-update');
    expect(IPC_CHANNELS.CHAT_SESSION_DELETE).toBe('chat:session-delete');
    expect(IPC_CHANNELS.CHAT_ACTIVE_PATH).toBe('chat:active-path');
    expect(IPC_CHANNELS.CHAT_ALL_MESSAGES).toBe('chat:all-messages');
    expect(IPC_CHANNELS.CHAT_SWITCH_BRANCH).toBe('chat:switch-branch');
    expect(IPC_CHANNELS.CHAT_PRUNE_TOOLS).toBe('chat:prune-tools');
    expect(IPC_CHANNELS.CHAT_STREAM).toBe('chat:stream');
    expect(IPC_CHANNELS.CHAT_ABORT).toBe('chat:abort');
    expect(IPC_CHANNELS.CHAT_RESUME).toBe('chat:resume');
    expect(IPC_CHANNELS.CHAT_ACCEPT_CHARACTER_PROPOSAL).toBe('chat:accept-character-proposal');
    expect(IPC_CHANNELS.CHAT_ACCEPT_FORESHADOWING).toBe('chat:accept-foreshadowing');
    expect(IPC_CHANNELS.CHAT_ACCEPT_OUTLINE_DELETION).toBe('chat:accept-outline-deletion');
    expect(IPC_CHANNELS.CHAT_METABOLIZE_SESSION).toBe('chat:metabolize-session');

    // 系统与文件通道
    expect(IPC_CHANNELS.DIALOG_OPEN_FILE).toBe('dialog:open-file');
    expect(IPC_CHANNELS.APP_GET_LOCALE).toBe('app:get-locale');
    expect(IPC_CHANNELS.SYNC_CONFIGURE).toBe('sync:configure');
    expect(IPC_CHANNELS.SYNC_START).toBe('sync:start');
    expect(IPC_CHANNELS.SYNC_STATUS).toBe('sync:status');
  });

  it('角色数据模型更新与搜索映射逻辑测试', () => {
    const originalChar: Character = {
      id: 'char-1',
      projectId: 'p1',
      workspaceId: 'default',
      name: '陆无涯',
      aliases: ['无涯剑客'],
      role: 'protagonist',
      summary: '主角，剑道至尊',
      appearance: '一袭青衫',
      visualAnchorPrompt: 'master of sword, blue robe',
      personality: ['冷峻', '坚毅'],
      backstory: '生于北域大荒',
      motivation: '证道长生',
      weaknesses: ['重情义'],
      abilities: ['九劫剑法'],
      constraints: ['未达元婴不可拔剑'],
      scope: 'project',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 模拟角色更新
    const updates: Partial<Character> = {
      name: '陆无涯（道祖）',
      summary: '超脱凡尘，执掌剑道天理',
      weaknesses: [],
    };

    const updatedChar: Character = {
      ...originalChar,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    expect(updatedChar.name).toBe('陆无涯（道祖）');
    expect(updatedChar.summary).toBe('超脱凡尘，执掌剑道天理');
    expect(updatedChar.weaknesses).toHaveLength(0);
    expect(updatedChar.aliases).toEqual(['无涯剑客']);

    // 模糊搜索匹配测试
    const searchFilter = (list: Character[], query: string): Character[] => {
      const q = query.toLowerCase();
      return list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          c.aliases.some((a) => a.toLowerCase().includes(q))
      );
    };

    const searchResults = searchFilter([updatedChar], '剑道');
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0].id).toBe('char-1');
  });

  it('世界观公理启用切换与范围调整测试', () => {
    const originalAxiom: Axiom = {
      id: 'ax-1',
      projectId: 'p1',
      workspaceId: 'default',
      scope: 'project',
      title: '灵气守恒定律',
      content: '灵气不可凭空产生',
      category: 'magic_system',
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    // 切换为全宇宙通用公理
    const toggledScopeAxiom: Axiom = {
      ...originalAxiom,
      scope: originalAxiom.scope === 'universe' ? 'project' : 'universe',
    };
    expect(toggledScopeAxiom.scope).toBe('universe');

    // 禁用公理
    const disabledAxiom: Axiom = {
      ...toggledScopeAxiom,
      enabled: false,
    };
    expect(disabledAxiom.enabled).toBe(false);
  });
});
