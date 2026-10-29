import React from 'react';
import { createRoot } from 'react-dom/client';
import { installTauriApi } from '../../src/renderer/platform/tauri-api';
import { TAURI_COMMANDS as C } from '../../src/shared/constants';
import type { ContentBlock, OutlineNode, Project } from '../../src/shared/types';
import { useProjectStore } from '../../src/renderer/stores/project.store';
import { useOutlineStore } from '../../src/renderer/stores/outline.store';
import { useEditorStore } from '../../src/renderer/stores/editor.store';
import { TipTapEditor } from '../../src/renderer/components/editor/TipTapEditor';
import '../../src/renderer/index.css';

const date = '2026-10-29T00:00:00Z';
const project: Project = {
  id: 'book', name: '编辑器验收', description: '', template: 'novel', axioms: [],
  createdAt: date, updatedAt: date,
  settings: { language: 'zh', autoSaveInterval: 800, exportDefaults: { format: 'epub', paperSize: 'a5', bleed: false } },
};
const chapters: OutlineNode[] = ['甲', '乙'].map((title, order) => ({
  id: title, title, order, projectId: project.id, parentId: null, level: 'chapter', status: 'draft',
  childIds: [], synopsis: '', contentBlockIds: [], wordCount: 10, characterIds: [], foreshadowing: [],
  tags: [], notes: '', createdAt: date, updatedAt: date,
}));
const blocks = new Map<string, ContentBlock[]>(chapters.map(({ id }) => [id, [
  { id: 'body-' + id, nodeId: id, type: 'paragraph', content: '<p>' + id + '章原稿，保留中文😀。</p><p>第二段。</p>', order: 0, wordCount: 10, hash: '', mentionedCharacterIds: [], updatedAt: date },
  { id: 'note-' + id, nodeId: id, type: 'note', content: '备注不进入正文', order: 1, wordCount: 0, hash: '', mentionedCharacterIds: [], updatedAt: date },
]]));
const saves: unknown[] = [];
let failedLoad = '';
Object.assign(window, { __TAURI_INTERNALS__: { invoke: async (command: string, args?: Record<string, unknown>) => {
  switch (command) {
    case C.CONTENT_LOAD_BLOCKS:
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (args?.nodeId === failedLoad) {
        failedLoad = '';
        throw new Error('验收：暂时无法读取章节');
      }
      return blocks.get(String(args?.nodeId));
    case C.CONTENT_SAVE_BLOCKS:
      saves.push(args);
      return { success: true, totalWordCount: 15 };
    case C.MENTION_LIST:
    case C.LOCATION_LIST:
      return [];
    case C.DEAI_LINT:
      return { totalIssues: 0, aiTasteScore: 0, issues: [], summary: '验收稿件' };
    case C.DEAI_REWRITE:
      return { originalText: '验收原稿', polishedText: '修订第一段😀 & <灯>\n\n修订第二段。', style: 'show_dont_tell', changesSummary: ['验收修订'] };
    default: throw new Error('Unexpected editor command: ' + command);
  }
} } });
installTauriApi();
useProjectStore.setState({ currentProject: project });
useOutlineStore.setState({ roots: chapters, activeNodeId: chapters[0].id, activeNode: chapters[0] });
Object.assign(window, { editorAcceptance: {
  saves,
  failNextLoad: (id: string) => { failedLoad = id; },
  insert: (text: string) => useEditorStore.getState().insertTextToEditor(text),
  wordCount: () => useOutlineStore.getState().activeNode?.wordCount,
  switchChapter: (id: string) => useOutlineStore.getState().setActiveNodeId(id),
  flush: () => useEditorStore.getState().flushEditor?.(),
} });
createRoot(document.getElementById('root')!).render(<React.StrictMode><TipTapEditor /></React.StrictMode>);
