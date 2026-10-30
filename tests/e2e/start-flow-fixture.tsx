import React from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { createTauriApi } from '../../src/renderer/platform/tauri-api';
import type { WindowApi } from '../../src/renderer/types/desktop';
import type { OutlineNode, Project, WizardOutput } from '../../src/shared/types';
import { useProjectStore } from '../../src/renderer/stores/project.store';
import { useWorkspaceStore } from '../../src/renderer/stores/workspace.store';
import { WelcomeHub } from '../../src/renderer/components/welcome/WelcomeHub';
import { NewProjectModal } from '../../src/renderer/components/project/NewProjectModal';
import { ImportTxtModal } from '../../src/renderer/components/project/ImportTxtModal';
import { StoryWizardModal } from '../../src/renderer/components/wizard/StoryWizardModal';
import { SettingsModal } from '../../src/renderer/components/settings/SettingsModal';
import '../../src/renderer/index.css';

type WizardRequest = Parameters<WindowApi['agent']['wizard']>[0];
const requests: WizardRequest[] = [];
const chapters: OutlineNode[] = [];
const projects: Project[] = [];
const date = '2026-10-30T00:00:00Z';
const configured = new Set(['openai']);
const providerIds = ['openai', 'zai-coding-cn', 'ollama', 'custom'];
let finishGeneration: ((value: Awaited<ReturnType<WindowApi['agent']['wizard']>>) => void) | undefined;
let rejectGeneration: ((reason: Error) => void) | undefined;
const draft: WizardOutput = {
  projectName: '模型建议书名',
  axioms: [{ title: '潮汐法则', content: '月落之后，海水会带走当天的记忆。', category: 'custom' }],
  protagonist: {
    name: '林舟', aliases: ['守灯人'], summary: '守护海边灯塔的青年。', appearance: '灰衣',
    visualAnchorPrompt: '灯塔前提灯的青年', personality: ['谨慎'], backstory: '在灯塔长大',
    motivation: '寻找失去的记忆', abilities: [{ name: '听潮', description: '从潮声里辨认往事' }],
  },
  outline: { volumeTitle: '潮声', chapters: [{ title: '灯塔来信', synopsis: '陌生人送来一封旧信。' }, { title: '退潮之后', synopsis: '主角走入海滩。' }] },
};
const api = createTauriApi();
const createProject: WindowApi['project']['create'] = async (input) => {
  const project: Project = {
    id: `book-${projects.length}`, name: input.name || '未命名作品', description: '', template: input.template || 'novel',
    workspaceId: input.workspaceId, axioms: [], createdAt: date, updatedAt: date,
    settings: { language: 'zh', autoSaveInterval: 800, exportDefaults: { format: 'epub', paperSize: 'a5', bleed: false } },
  };
  projects.push(project);
  return project;
};
window.api = {
  ...api,
  project: { ...api.project, create: createProject, list: async () => projects, open: async (id) => projects.find((item) => item.id === id) || null },
  outline: {
    ...api.outline,
    createNode: async (input) => {
      const chapter: OutlineNode = {
        id: `chapter-${chapters.length}`, projectId: input.projectId || '', title: input.title || '', parentId: input.parentId || null,
        level: input.level || 'chapter', order: chapters.length, status: 'draft', childIds: [], synopsis: '', contentBlockIds: [],
        wordCount: 0, characterIds: [], foreshadowing: [], tags: [], notes: '', createdAt: date, updatedAt: date,
      };
      chapters.push(chapter);
      return chapter;
    },
    load: async (projectId) => ({ projectId, roots: chapters }),
  },
  character: { ...api.character, list: async () => [] },
  location: { ...api.location, list: async () => [] },
  agent: {
    ...api.agent,
    wizard: async (request) => {
      requests.push(structuredClone(request));
      if (request.draft) {
        const project = await createProject({ name: request.draft.projectName, template: request.template === 'short-story' ? 'short-story' : 'novel', workspaceId: request.workspaceId });
        return { projectId: project.id, projectName: project.name };
      }
      return new Promise((resolve, reject) => { finishGeneration = resolve; rejectGeneration = reject; });
    },
  },
  byok: {
    ...api.byok,
    getProviders: async () => providerIds.map((provider) => ({ provider, hasKey: configured.has(provider), enabled: true, defaultModel: `${provider}-fixture`, baseUrl: '' })),
    getModels: async (provider = 'openai') => [{ id: `${provider}-fixture`, provider, name: `${provider} 测试模型`, isDefault: true }],
    saveKey: async (provider) => { configured.add(provider); return { success: true }; },
    saveBaseUrl: async () => ({ success: true }),
    saveDefaultModel: async () => ({ success: true }),
    testConnection: async () => ({ success: true, latencyMs: 1, message: '验收连接成功', modelUsed: 'fixture' }),
  },
  dialog: { ...api.dialog, openFile: async () => null },
};
useWorkspaceStore.setState({ activeWorkspaceId: 'default', workspaces: [
  { id: 'default', name: '独立故事', description: '', isDefault: true, createdAt: date, updatedAt: date },
  { id: 'series-b', name: '海边故事', description: '', createdAt: date, updatedAt: date },
] });
Object.assign(window, { startAcceptance: {
  requests, chapters, projects,
  finish: () => finishGeneration?.({ draft }),
  finishDuplicates: () => finishGeneration?.({ draft: {
    ...draft,
    axioms: [...draft.axioms, { title: '潮汐法则', content: '清晨，记忆重现。', category: 'custom' }],
    outline: { ...draft.outline, chapters: draft.outline.chapters.map((chapter) => ({ ...chapter, title: '灯塔来信' })) },
  } }),
  fail: () => rejectGeneration?.(new Error('验收：网络暂时不可用')),
} });
function Fixture() {
  const project = useProjectStore((state) => state.currentProject);
  return <div className="flex h-screen flex-col bg-[var(--sidebar)]">
    {project ? <><main aria-label="已打开作品">{project.name}</main><button onClick={() => useProjectStore.getState().setIsNewProjectModalOpen(true)}>开始新作品</button></> : <WelcomeHub />}
    <NewProjectModal /><StoryWizardModal /><SettingsModal /><ImportTxtModal /><Toaster />
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Fixture /></React.StrictMode>);
