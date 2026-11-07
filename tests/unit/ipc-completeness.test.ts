import { describe, it, expect } from 'vitest';
import { TAURI_COMMANDS, DESKTOP_EVENTS } from '../../src/shared/constants.js';
import type { Character, Axiom, OutlineNode } from '@shared/types/index.js';

describe('IPC 通道与数据接口完备性验证 (IPC Channel & Interface Completeness)', () => {
  it('桌面入口使用具名 Tauri 命令，流式通知使用独立事件', () => {
    expect(TAURI_COMMANDS).toMatchObject({
      SERIES_LIST: 'series_list',
      SERIES_CREATE: 'series_create',
      SERIES_DELETE: 'series_delete',
      PROJECT_SET_SERIES: 'project_set_series',
      VAULT_SYNC: 'vault_sync',
      PROJECT_CREATE: 'project_create',
      PROJECT_CLEAR_TRASH: 'project_clear_trash',
      IMPORT_TXT_ANALYZE: 'import_txt_analyze',
      IMPORT_TXT_EXECUTE: 'import_txt_execute',
      OUTLINE_LOAD: 'outline_load',
      OUTLINE_CREATE_NODE: 'outline_create_node',
      OUTLINE_UPDATE_NODE: 'outline_update_node',
      OUTLINE_DELETE_NODE: 'outline_delete_node',
      OUTLINE_TRASH_NODE: 'outline_trash_node',
      OUTLINE_TRASH_LIST: 'outline_trash_list',
      OUTLINE_RESTORE_NODE: 'outline_restore_node',
      OUTLINE_DESTROY_NODE: 'outline_destroy_node',
      OUTLINE_CLEAR_TRASH: 'outline_clear_trash',
      OUTLINE_MOVE_NODE: 'outline_move_node',
      CHARACTER_LIST: 'character_list',
      CHARACTER_CREATE: 'character_create',
      CHARACTER_UPDATE: 'character_update',
      CHARACTER_DELETE: 'character_delete',
      CHARACTER_SEARCH: 'character_search',
      CHARACTER_TOGGLE_SCOPE: 'character_toggle_scope',
      AXIOM_LIST: 'axiom_list',
      AXIOM_CREATE: 'axiom_create',
      AXIOM_UPDATE: 'axiom_update',
      AXIOM_DELETE: 'axiom_delete',
      AXIOM_TOGGLE_SCOPE: 'axiom_toggle_scope',
      AGENT_CHAPTER_TITLES: 'agent_chapter_titles',
      AGENT_BRANDING: 'agent_branding',
      CHAT_SESSION_LIST: 'chat_session_list',
      CHAT_SESSION_CREATE: 'chat_session_create',
      CHAT_SESSION_GET: 'chat_session_get',
      CHAT_SESSION_UPDATE: 'chat_session_update',
      CHAT_SESSION_DELETE: 'chat_session_delete',
      CHAT_ACTIVE_PATH: 'chat_active_path',
      CHAT_ALL_MESSAGES: 'chat_all_messages',
      CHAT_SWITCH_BRANCH: 'chat_switch_branch',
      CHAT_PRUNE_TOOLS: 'chat_prune_tools',
      CHAT_STREAM: 'chat_stream',
      CHAT_ABORT: 'chat_abort',
      CHAT_RESUME: 'chat_resume',
      CHAT_ACCEPT_CHARACTER: 'chat_accept_character',
      CHAT_ACCEPT_FORESHADOWING: 'chat_accept_foreshadowing',
      CHAT_ACCEPT_OUTLINE_DELETION: 'chat_accept_outline_deletion',
      CHAT_METABOLIZE: 'chat_metabolize',
      DIALOG_OPEN_FILE: 'dialog_open_file',
      APP_EXIT: 'app_exit',
    });
    expect(DESKTOP_EVENTS.CHAT_STREAM).toBe('chat:stream');
    expect(DESKTOP_EVENTS.BEFORE_EXIT).toBe('app:before-exit');
    expect(new Set(Object.values(TAURI_COMMANDS)).size).toBe(Object.values(TAURI_COMMANDS).length);
  });

  it('角色数据模型更新与搜索映射逻辑测试', () => {
    const originalChar: Character = {
      id: 'char-1',
      projectId: 'p1',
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

  it('规则启用切换与共享范围调整测试', () => {
    const originalAxiom: Axiom = {
      id: 'ax-1',
      projectId: 'p1',
      scope: 'project',
      title: '灵气守恒定律',
      content: '灵气不可凭空产生',
      category: 'magic_system',
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    // 系列里的书改为共享
    const toggledScopeAxiom: Axiom = {
      ...originalAxiom,
      scope: originalAxiom.scope === 'series' ? 'project' : 'series',
    };
    expect(toggledScopeAxiom.scope).toBe('series');

    // 禁用公理
    const disabledAxiom: Axiom = {
      ...toggledScopeAxiom,
      enabled: false,
    };
    expect(disabledAxiom.enabled).toBe(false);
  });
});
