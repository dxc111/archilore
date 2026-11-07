import React from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { createTauriApi } from '../../src/renderer/platform/tauri-api';
import type { WindowApi } from '../../src/renderer/types/desktop';
import type { Character, Location, OutlineNode, Project, WizardOutput } from '../../src/shared/types';
import { useProjectStore } from '../../src/renderer/stores/project.store';
import { useAgentStore } from '../../src/renderer/stores/agent.store';
import { useSeriesStore } from '../../src/renderer/stores/series.store';
import { WelcomeHub } from '../../src/renderer/components/welcome/WelcomeHub';
import { NewProjectModal } from '../../src/renderer/components/project/NewProjectModal';
import { ImportTxtModal } from '../../src/renderer/components/project/ImportTxtModal';
import { StoryWizardModal } from '../../src/renderer/components/wizard/StoryWizardModal';
import { SettingsModal } from '../../src/renderer/components/settings/SettingsModal';
import { CharacterModal } from '../../src/renderer/components/character/CharacterModal';
import { LocationModal } from '../../src/renderer/components/location/LocationModal';
import { useLocationStore } from '../../src/renderer/stores/location.store';
import '../../src/renderer/index.css';
import { useAppearance } from '../../src/renderer/appearance';

type WizardRequest = Parameters<WindowApi['agent']['wizard']>[0];
const requests: WizardRequest[] = [];
const chapters: OutlineNode[] = [];
const projects: Project[] = [];
const characters: Character[] = [];
const locations: Location[] = [];
let recordSaveFails = false;
let projectError: string | null = null;
const ideaRequests: Array<{ kind: string; prompt?: string; provider?: string; modelId?: string }> = [];
let finishIdea: (() => void) | undefined;
let fallbackIdea: (() => void) | undefined;
let rejectIdea: ((error: Error) => void) | undefined;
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
  if (projectError !== null) throw new Error(projectError);
  const project: Project = {
    id: `book-${projects.length}`, name: input.name || '未命名作品', description: '', template: input.template || 'novel',
    seriesId: input.seriesId ?? null, axioms: [], createdAt: date, updatedAt: date,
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
  character: { ...api.character, list: async () => characters, create: async (input) => {
    if (recordSaveFails) throw new Error('验收：写入失败');
    const character: Character = {
      id: `person-${characters.length}`, name: '', role: 'supporting', summary: '', aliases: [],
      appearance: '', visualAnchorPrompt: '', personality: [], backstory: '', motivation: '', weaknesses: [],
      abilities: [], constraints: [], relationships: [], portraits: [], currentState: { alive: true, tags: [] },
      createdAt: date, updatedAt: date, ...input,
    };
    characters.push(character);
    return character;
  } },
  location: { ...api.location, list: async () => locations, create: async (input) => {
    if (recordSaveFails) throw new Error('验收：写入失败');
    const location: Location = {
      id: `place-${locations.length}`, scope: 'project', name: '', type: 'landmark',
      summary: '', description: '', visualAnchorPrompt: '', factions: [], rules: [],
      createdAt: date, updatedAt: date, ...input,
    };
    locations.push(location);
    return location;
  } },
  agent: {
    ...api.agent,
    generateCharacter: async (input) => {
      ideaRequests.push({ kind: 'character', ...input });
      return new Promise((resolve, reject) => {
        rejectIdea = reject;
        fallbackIdea = () => resolve({ isNew: true, usedFallback: true, fallbackReason: '验收：模型连接失败', proposal: { ...draft.protagonist, role: 'protagonist' } });
        finishIdea = () => resolve({ isNew: true, proposal: { ...draft.protagonist, role: 'protagonist' } });
      });
    },
    generateLocation: async (input) => {
      ideaRequests.push({ kind: 'location', ...input });
      return new Promise((resolve, reject) => {
        rejectIdea = reject;
        finishIdea = () => resolve({ isNew: true, proposal: { name: '退潮集市', type: 'exterior', summary: '用记忆交换货物的集市', description: '潮水退去，摊位才会显现。', visualAnchorPrompt: 'moonlit market' } });
      });
    },
    wizard: async (request) => {
      requests.push(structuredClone(request));
      if (request.draft) {
        const project = await createProject({ name: request.draft.projectName, template: request.template === 'short-story' ? 'short-story' : 'novel', seriesId: request.seriesId ?? null });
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
useSeriesStore.setState({ series: [
  { id: 'series-b', name: '海边故事', description: '', createdAt: date, updatedAt: date },
] });
Object.assign(window, { startAcceptance: {
  requests, chapters, projects, characters, locations, ideaRequests,
  activeModel: () => ({ provider: useAgentStore.getState().activeProvider, modelId: useAgentStore.getState().activeModelId }),
  finishIdea: () => finishIdea?.(),
  fallbackIdea: () => fallbackIdea?.(),
  failIdea: () => rejectIdea?.(new Error('验收：模型暂时不可用')),
  setRecordSaveFails: (fails: boolean) => { recordSaveFails = fails; },
  setProjectError: (error: string | null) => { projectError = error; },
  finish: () => finishGeneration?.({ draft }),
  finishDuplicates: () => finishGeneration?.({ draft: {
    ...draft,
    axioms: [...draft.axioms, { title: '潮汐法则', content: '清晨，记忆重现。', category: 'custom' }],
    outline: { ...draft.outline, chapters: draft.outline.chapters.map((chapter) => ({ ...chapter, title: '灯塔来信' })) },
  } }),
  fail: () => rejectGeneration?.(new Error('验收：网络暂时不可用')),
} });
function Fixture() {
  useAppearance();
  const project = useProjectStore((state) => state.currentProject);
  return <div className="flex h-screen flex-col bg-[var(--sidebar)]">
    {project ? <><main aria-label="已打开作品">{project.name}</main>
      <button onClick={() => useProjectStore.getState().startNewProject()}>开始新作品</button>
      <button onClick={() => useProjectStore.getState().openCreateCharacterModal()}>新增人物</button>
      <button onClick={() => useLocationStore.getState().openCreateLocationModal()}>新增地点</button>
    </> : <WelcomeHub />}
    <NewProjectModal /><StoryWizardModal /><SettingsModal /><ImportTxtModal /><CharacterModal /><LocationModal /><Toaster />
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Fixture /></React.StrictMode>);
