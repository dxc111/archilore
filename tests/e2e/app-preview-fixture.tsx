// 完整 App 的浏览器预览夹具：用合成数据回应桌面命令，便于目视检查界面。
// 打开方式：pnpm dev:web 后访问 /@fs/<仓库路径>/tests/e2e/app-preview.html
// 查询参数：?book=1 直接进入写作工作台；?empty=1 模拟首次使用（没有作品）。
import React from 'react';
import { createRoot } from 'react-dom/client';
import { installTauriApi } from '../../src/renderer/platform/tauri-api';
import { TAURI_COMMANDS as C } from '../../src/shared/constants';
import type { Character, ContentBlock, Location, OutlineNode, Project } from '../../src/shared/types';
import App from '../../src/renderer/App';
import { useProjectStore } from '../../src/renderer/stores/project.store';
import { useOutlineStore } from '../../src/renderer/stores/outline.store';
import '../../src/renderer/index.css';

const params = new URLSearchParams(location.search);
const date = '2026-11-07T09:30:00Z';
const settings = { language: 'zh' as const, autoSaveInterval: 800, exportDefaults: { format: 'epub' as const, paperSize: 'a5' as const, bleed: false } };
const projects: Project[] = params.has('empty') ? [] : [
  { id: 'tide', name: '潮汐守灯人', description: '海边灯塔与被潮水带走的记忆。', template: 'novel', seriesId: null, axioms: [], createdAt: date, updatedAt: date, settings },
  { id: 'star', name: '星图拾遗', description: '', template: 'short-story', seriesId: null, axioms: [], createdAt: date, updatedAt: '2026-11-02T12:00:00Z', settings },
  { id: 'city', name: '雾港旧事', description: '', template: 'novel', seriesId: null, axioms: [], createdAt: date, updatedAt: '2026-10-21T08:00:00Z', settings },
];
const node = (id: string, title: string, order: number, parentId: string | null, level: OutlineNode['level'], wordCount: number, childIds: string[] = []): OutlineNode => ({
  id, projectId: 'tide', title, parentId, level, order, status: wordCount > 0 ? 'draft' : 'planned', childIds,
  synopsis: '', contentBlockIds: [], wordCount, characterIds: [], foreshadowing: [], tags: [], notes: '', createdAt: date, updatedAt: date,
} as OutlineNode);
const chapters = [
  node('c1', '灯塔来信', 0, 'v1', 'chapter', 3260),
  node('c2', '退潮之后', 1, 'v1', 'chapter', 2840),
  node('c3', '盐与旧信', 2, 'v1', 'chapter', 0),
];
const roots: OutlineNode[] = [{ ...node('v1', '第一卷 潮声', 0, null, 'volume', 6100, chapters.map((c) => c.id)), children: chapters } as OutlineNode];
const paragraphs = [
  '雾从海面上漫过来的时候，林舟正在擦拭灯塔顶层的玻璃。潮水退得很远，礁石露出黑色的脊背，像一群伏在沙滩上睡着的兽。',
  '信是在黄昏送到的。送信的人穿一件灰色的雨衣，帽檐压得很低，只说了一句“给守灯人的”，便转身走进了雾里。林舟低头看信封，上面的字迹他认得——那是他自己的笔迹。',
  '他把信放在桌上，没有立刻拆开。窗外，潮声一阵紧似一阵，仿佛有人在很远的地方反复念着同一个名字。',
];
const blocks: ContentBlock[] = [{ id: 'b1', nodeId: 'c1', type: 'paragraph', content: paragraphs.map((p) => `<p>${p}</p>`).join(''), order: 0, wordCount: 3260, hash: '', mentionedCharacterIds: [], updatedAt: date } as ContentBlock];
const characters = [{ id: 'p1', name: '林舟', role: 'protagonist', summary: '守护海边灯塔的青年。', aliases: ['守灯人'], scope: 'project', createdAt: date, updatedAt: date } as unknown as Character];
const locations = [{ id: 'l1', name: '北岬灯塔', type: 'landmark', summary: '潮水退去才露出的灯塔。', scope: 'project', createdAt: date, updatedAt: date } as unknown as Location];

const handlers: Record<string, (args: Record<string, unknown>) => unknown> = {
  [C.PROJECT_LIST]: () => projects,
  [C.PROJECT_OPEN]: (a) => projects.find((p) => p.id === a.id) ?? null,
  [C.OUTLINE_LOAD]: (a) => ({ projectId: a.projectId, roots }),
  [C.CONTENT_LOAD_BLOCKS]: (a) => (a.nodeId === 'c1' ? blocks : []),
  [C.CONTENT_SAVE_BLOCKS]: () => ({ success: true, totalWordCount: 3260, hash: '' }),
  [C.CHARACTER_LIST]: () => characters,
  [C.LOCATION_LIST]: () => locations,
  [C.BYOK_GET_PROVIDERS]: () => [{ provider: 'deepseek', hasKey: true, enabled: true, defaultModel: 'deepseek-chat' }],
  [C.BYOK_GET_DEFAULT_MODEL]: () => 'deepseek-chat',
  [C.BYOK_GET_MODELS]: () => [{ id: 'deepseek-chat', name: 'DeepSeek Chat', provider: 'deepseek', contextWindow: 64000 }],
  [C.CHAT_SESSION_LIST]: () => [],
  [C.DEAI_LINT]: () => ({ totalIssues: 0, aiTasteScore: 0, issues: [], summary: '' }),
  'plugin:os|locale': () => 'zh-CN',
};
const unknown = new Set<string>();
Object.assign(window, { __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined }, __TAURI_INTERNALS__: {
  transformCallback: () => Math.floor(Math.random() * 1e9),
  invoke: async (command: string, args: Record<string, unknown> = {}) => {
    const handler = handlers[command];
    if (handler) return handler(args);
    if (command.startsWith('plugin:event')) return 0;
    if (!unknown.has(command)) { unknown.add(command); console.info('[preview] 未模拟的命令', command); }
    return command.endsWith('_list') || command.endsWith('list') ? [] : null;
  },
} });
installTauriApi();
if (params.has('book')) void useProjectStore.getState().openProject('tide').then(() => useOutlineStore.getState().loadOutline('tide'));
createRoot(document.getElementById('root')!).render(<App />);
