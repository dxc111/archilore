// ============================================================================
// Archilore — Zustand Store: Project & Worldbuilding
// ============================================================================

import { create } from 'zustand';
import { useEditorStore } from './editor.store';
import type { Project, Axiom, Character, ImportTxtOptions, WizardOutput } from '@shared/types/index.js';
import type { WizardSelection } from '@shared/manuscript-rules';
import { useAgentStore } from './agent.store.js';
import { useOutlineStore } from './outline.store.js';
import { useWorkspaceStore } from './workspace.store.js';
import { useLocationStore } from './location.store.js';


interface WizardSeed {
  name: string;
  template: 'novel' | 'short-story';
  workspaceId?: string;
}

interface ProjectState {
  projects: Project[];
  currentProject: (Project & { axioms: Axiom[] }) | null;
  characters: Character[];
  isLoading: boolean;
  isWizardOpen: boolean;
  isSettingsOpen: boolean;
  settingsProvider: string | null;
  isBrandingModalOpen: boolean;
  isNewProjectModalOpen: boolean;
  isRecycleBinModalOpen: boolean;
  isImportModalOpen: boolean;
  isExportModalOpen: boolean;
  importInitialFilePath: string | null;
  wizardSeed: WizardSeed | null;

  fetchProjects: (workspaceId?: string) => Promise<void>;
  openProject: (id: string) => Promise<void>;
  updateProject: (id: string, data: Partial<Project>) => Promise<Project | null>;
  trashProject: (id: string) => Promise<void>;
  restoreProject: (id: string) => Promise<void>;
  destroyProject: (id: string) => Promise<void>;
  clearTrashProjects: () => Promise<void>;
  fetchTrashProjects: () => Promise<Project[]>;
  previewStoryDraft: (
    prompt: string,
    provider?: string,
    modelId?: string
  ) => Promise<WizardOutput>;
  commitStoryDraft: (
    draft: WizardOutput,
    selection: WizardSelection,
    workspaceId?: string
  ) => Promise<{ projectId: string; projectName: string }>;
  createBlankProject: (
    name?: string,
    template?: string,
    workspaceId?: string
  ) => Promise<Project>;
  fetchCharacters: (projectId: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  createAxiom: (
    title: string,
    content: string,
    category: string,
    scope?: 'universe' | 'project'
  ) => Promise<void>;
  updateAxiom: (id: string, data: Partial<Axiom>) => Promise<Axiom | null>;
  deleteAxiom: (id: string) => Promise<void>;
  toggleAxiomScope: (axiomId: string) => Promise<void>;
  createCharacter: (
    data: Partial<Character> & { scope?: 'universe' | 'project' }
  ) => Promise<boolean>;
  updateCharacter: (id: string, data: Partial<Character>) => Promise<Character | null>;
  deleteCharacter: (id: string) => Promise<void>;
  toggleCharacterScope: (characterId: string) => Promise<void>;
  setIsWizardOpen: (
    open: boolean,
    seed?: WizardSeed | null
  ) => void;
  setIsSettingsOpen: (open: boolean, provider?: string) => void;
  setIsBrandingModalOpen: (open: boolean) => void;
  setIsNewProjectModalOpen: (open: boolean) => void;
  setIsRecycleBinModalOpen: (open: boolean) => void;
  setIsImportModalOpen: (open: boolean, initialFilePath?: string | null) => void;
  setIsExportModalOpen: (open: boolean) => void;
  importTxtProject: (options: ImportTxtOptions) => Promise<Project>;
  isCharacterModalOpen: boolean;
  editingCharacter: Character | null;
  isEntityExtractorOpen: boolean;
  openCreateCharacterModal: (initialData?: Partial<Character>) => void;
  openEditCharacterModal: (character: Character) => void;
  closeCharacterModal: () => void;
  setIsEntityExtractorOpen: (open: boolean) => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  currentProject: null,
  characters: [],
  isLoading: false,
  isWizardOpen: false,
  isSettingsOpen: false,
  settingsProvider: null,
  isBrandingModalOpen: false,
  isNewProjectModalOpen: false,
  isRecycleBinModalOpen: false,
  isImportModalOpen: false,
  isExportModalOpen: false,
  importInitialFilePath: null,
  wizardSeed: null,
  isCharacterModalOpen: false,
  editingCharacter: null,
  isEntityExtractorOpen: false,

  openCreateCharacterModal: (initialData?: Partial<Character>) => {
    const dummy: Character = {
      id: '',
      projectId: get().currentProject?.id || '',
      workspaceId: get().currentProject?.workspaceId || 'default',
      scope: 'project',
      name: initialData?.name || '',
      aliases: initialData?.aliases || [],
      role: initialData?.role || 'supporting',
      summary: initialData?.summary || '',
      appearance: initialData?.appearance || '',
      visualAnchorPrompt: initialData?.visualAnchorPrompt || '',
      personality: initialData?.personality || [],
      backstory: initialData?.backstory || '',
      motivation: initialData?.motivation || '',
      weaknesses: initialData?.weaknesses || [],
      abilities: initialData?.abilities || [],
      constraints: initialData?.constraints || [],
      relationships: [],
      portraits: [],
      currentState: { alive: true, tags: [] },
      createdAt: '',
      updatedAt: '',
    };
    set({
      isCharacterModalOpen: true,
      editingCharacter: dummy,
    });
  },

  openEditCharacterModal: (character: Character) => {
    set({
      isCharacterModalOpen: true,
      editingCharacter: character,
    });
  },

  closeCharacterModal: () => {
    set({
      isCharacterModalOpen: false,
      editingCharacter: null,
    });
  },

  setIsEntityExtractorOpen: (open: boolean) => {
    set({ isEntityExtractorOpen: open });
  },

  fetchProjects: async (workspaceId?: string) => {
    set({ isLoading: true });
    try {
      const targetWs = workspaceId !== undefined ? workspaceId : useWorkspaceStore.getState().activeWorkspaceId;
      const projects = await window.api.project.list(targetWs);
      set({ projects });
    } catch (err) {
      console.error('Failed to fetch projects:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  openProject: async (id: string) => {
    set({ isLoading: true });
    try {
      const currentProject = await window.api.project.open(id);
      if (currentProject) {
        set({ currentProject });
        await get().fetchCharacters(id);
        await useLocationStore.getState().fetchLocations(id);

        // 同步项目绑定的 Provider 与 ModelId
        if (currentProject.settings) {
          try {
            const s =
              typeof currentProject.settings === 'string'
                ? JSON.parse(currentProject.settings)
                : currentProject.settings;
            if (s.llmProvider) {
              useAgentStore.getState().setActiveModel(s.llmProvider, s.llmModel || '');
            }
          } catch {
            // ignore
          }
        }
      }
    } catch (err) {
      console.error(`Failed to open project ${id}:`, err);
    } finally {
      set({ isLoading: false });
    }
  },

  updateProject: async (id: string, data: Partial<Project>) => {
    try {
      const updated = await window.api.project.save({ id, ...data });
      if (updated) {
        set((state) => ({
          currentProject:
            state.currentProject?.id === id
              ? { ...state.currentProject, ...updated }
              : state.currentProject,
          projects: state.projects.map((p) => (p.id === id ? { ...p, ...updated } : p)),
        }));
        return updated;
      }
      return null;
    } catch (err) {
      console.error(`Failed to update project ${id}:`, err);
      throw err;
    }
  },

  trashProject: async (id: string) => {
    try {
      await window.api.project.trash(id);
      if (get().currentProject?.id === id) {
        set({ currentProject: null });
      }
      const activeWs = useWorkspaceStore.getState().activeWorkspaceId;
      await get().fetchProjects(activeWs);
    } catch (err) {
      console.error(`Failed to move project ${id} to trash:`, err);
      throw err;
    }
  },

  restoreProject: async (id: string) => {
    try {
      await window.api.project.restore(id);
      const activeWs = useWorkspaceStore.getState().activeWorkspaceId;
      await get().fetchProjects(activeWs);
    } catch (err) {
      console.error(`Failed to restore project ${id}:`, err);
      throw err;
    }
  },

  destroyProject: async (id: string) => {
    try {
      await window.api.project.destroy(id);
      useEditorStore.getState().discardDeletedDrafts({ projectId: id });
      if (get().currentProject?.id === id) {
        set({ currentProject: null });
      }
      const activeWs = useWorkspaceStore.getState().activeWorkspaceId;
      await get().fetchProjects(activeWs);
    } catch (err) {
      console.error(`Failed to permanently destroy project ${id}:`, err);
      throw err;
    }
  },

  clearTrashProjects: async () => {
    try {
      const projects = await window.api.project.trashList();
      await window.api.project.clearTrash();
      for (const project of projects) useEditorStore.getState().discardDeletedDrafts({ projectId: project.id });
      const activeWs = useWorkspaceStore.getState().activeWorkspaceId;
      await get().fetchProjects(activeWs);
    } catch (err) {
      console.error('Failed to clear trash projects:', err);
      throw err;
    }
  },

  fetchTrashProjects: async () => {
    try {
      return await window.api.project.trashList();
    } catch (err) {
      console.error('Failed to fetch trash projects:', err);
      return [];
    }
  },

  previewStoryDraft: async (prompt, provider, modelId) => {
    const res = await window.api.agent.wizard({ prompt, provider, modelId });
    if (!res.draft) throw new Error('没有得到待确认的草稿');
    return res.draft;
  },

  commitStoryDraft: async (draft, selection, workspaceId) => {
    set({ isLoading: true });
    try {
      const seed = get().wizardSeed;
      const named = seed?.name?.trim() ? { ...draft, projectName: seed.name.trim() } : draft;
      const targetWs = workspaceId || seed?.workspaceId || useWorkspaceStore.getState().activeWorkspaceId || 'default';
      const res = await window.api.agent.wizard({
        draft: named,
        selection,
        workspaceId: targetWs,
        template: seed?.template || 'novel',
      });
      if (!res.projectId || !res.projectName) throw new Error('草稿没有写入');
      await get().openProject(res.projectId);
      await get().fetchProjects(targetWs);
      set({ isWizardOpen: false, wizardSeed: null });
      return { projectId: res.projectId, projectName: res.projectName };
    } catch (err) {
      console.error('Wizard draft commit failed:', err);
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  createBlankProject: async (name?: string, template: string = 'novel', workspaceId?: string) => {
    set({ isLoading: true });
    try {
      const targetWs = workspaceId || useWorkspaceStore.getState().activeWorkspaceId || 'default';
      const defaultName =
        name ||
        (template === 'screenplay'
          ? '未命名剧本'
          : template === 'short-story'
          ? '未命名短篇故事'
          : '未命名长篇小说');
      const p = await window.api.project.create({
        name: defaultName,
        template: template as any,
        description: '',
        workspaceId: targetWs,
      });

      let chapId: string | null = null;
      if (template === 'screenplay') {
        const act = await window.api.outline.createNode({
          projectId: p.id,
          title: '第一幕 · 建置 (Act I)',
          level: 'volume' as any,
        });
        const scene = await window.api.outline.createNode({
          projectId: p.id,
          parentId: act.id,
          title: '第1场 · 日/内景 · 序幕',
          level: 'chapter' as any,
        });
        chapId = scene.id;
      } else if (template === 'short-story') {
        const chap = await window.api.outline.createNode({
          projectId: p.id,
          title: '正文 · 开篇',
          level: 'chapter' as any,
        });
        chapId = chap.id;
      } else {
        const vol = await window.api.outline.createNode({
          projectId: p.id,
          title: '第一卷 · 启程',
          level: 'volume' as any,
        });
        const chap = await window.api.outline.createNode({
          projectId: p.id,
          parentId: vol.id,
          title: '第一章 · 初见',
          level: 'chapter' as any,
        });
        chapId = chap.id;
      }

      await get().openProject(p.id);
      await get().fetchProjects(targetWs);
      const outlineStore = useOutlineStore.getState();
      await outlineStore.loadOutline(p.id);
      if (chapId) {
        outlineStore.setActiveNodeId(chapId);
      }
      set({ wizardSeed: null });
      return p;
    } catch (err) {
      console.error('Failed to create blank project:', err);
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  fetchCharacters: async (projectId: string) => {
    try {
      const characters = await window.api.character.list(projectId);
      set({ characters });
    } catch (err) {
      console.error(`Failed to fetch characters for project ${projectId}:`, err);
    }
  },

  createAxiom: async (
    title: string,
    content: string,
    category: string,
    scope: 'universe' | 'project' = 'project'
  ) => {
    const { currentProject } = get();
    if (!currentProject) return;

    try {
      const newAxiom = await window.api.axiom.create({
        projectId: currentProject.id,
        workspaceId: currentProject.workspaceId,
        title,
        content,
        category: category as any,
        scope,
      });
      set({
        currentProject: {
          ...currentProject,
          axioms: [...(currentProject.axioms || []), newAxiom],
        },
      });
    } catch (err) {
      console.error('Failed to create axiom:', err);
    }
  },

  toggleAxiomScope: async (axiomId: string) => {
    const { currentProject } = get();
    if (!currentProject) return;

    try {
      const updated = await window.api.axiom.toggleScope(axiomId);
      set({
        currentProject: {
          ...currentProject,
          axioms: (currentProject.axioms || []).map((a) => (a.id === axiomId ? updated : a)),
        },
      });
    } catch (err) {
      console.error('Failed to toggle axiom scope:', err);
    }
  },

  createCharacter: async (data: Partial<Character> & { scope?: 'universe' | 'project' }) => {
    const { currentProject } = get();
    if (!currentProject) return false;

    try {
      const newChar = await window.api.character.create({
        ...data,
        projectId: currentProject.id,
        workspaceId: currentProject.workspaceId,
      });
      set({
        characters: [...get().characters, newChar],
      });
      return true;
    } catch (err) {
      console.error('Failed to create character:', err);
      return false;
    }
  },

  deleteProject: async (id: string) => {
    try {
      await window.api.project.delete(id);
      set((state) => ({
        projects: state.projects.filter((p) => p.id !== id),
        currentProject: state.currentProject?.id === id ? null : state.currentProject,
      }));
    } catch (err) {
      console.error(`Failed to delete project ${id}:`, err);
      throw err;
    }
  },

  updateAxiom: async (id: string, data: Partial<Axiom>) => {
    try {
      const updated = await window.api.axiom.update({ id, ...data });
      if (updated) {
        set((state) => ({
          currentProject: state.currentProject
            ? {
                ...state.currentProject,
                axioms: (state.currentProject.axioms || []).map((a) => (a.id === id ? updated : a)),
              }
            : null,
        }));
      }
      return updated;
    } catch (err) {
      console.error(`Failed to update axiom ${id}:`, err);
      throw err;
    }
  },

  deleteAxiom: async (id: string) => {
    try {
      await window.api.axiom.delete(id);
      set((state) => ({
        currentProject: state.currentProject
          ? {
              ...state.currentProject,
              axioms: (state.currentProject.axioms || []).filter((a) => a.id !== id),
            }
          : null,
      }));
    } catch (err) {
      console.error(`Failed to delete axiom ${id}:`, err);
      throw err;
    }
  },

  updateCharacter: async (id: string, data: Partial<Character>) => {
    try {
      const updated = await window.api.character.update({ id, ...data });
      if (updated) {
        set((state) => ({
          characters: state.characters.map((c) => (c.id === id ? updated : c)),
        }));
      }
      return updated;
    } catch (err) {
      console.error(`Failed to update character ${id}:`, err);
      throw err;
    }
  },

  deleteCharacter: async (id: string) => {
    try {
      await window.api.character.delete(id);
      set((state) => ({
        characters: state.characters.filter((c) => c.id !== id),
      }));
    } catch (err) {
      console.error(`Failed to delete character ${id}:`, err);
      throw err;
    }
  },

  toggleCharacterScope: async (characterId: string) => {
    try {
      const updated = await window.api.character.toggleScope(characterId);
      set({
        characters: get().characters.map((c) => (c.id === characterId ? updated : c)),
      });
    } catch (err) {
      console.error('Failed to toggle character scope:', err);
    }
  },

  setIsWizardOpen: (open, seed) =>
    set((state) => ({
      isWizardOpen: open,
      wizardSeed: seed === undefined ? state.wizardSeed : seed,
    })),
  setIsSettingsOpen: (open, provider) => set({ isSettingsOpen: open, settingsProvider: provider || null }),
  setIsBrandingModalOpen: (open: boolean) => set({ isBrandingModalOpen: open }),
  setIsNewProjectModalOpen: (open: boolean) => set({ isNewProjectModalOpen: open }),
  setIsRecycleBinModalOpen: (open: boolean) => set({ isRecycleBinModalOpen: open }),
  setIsImportModalOpen: (open: boolean, initialFilePath?: string | null) =>
    set({ isImportModalOpen: open, importInitialFilePath: initialFilePath || null }),
  setIsExportModalOpen: (open: boolean) => set({ isExportModalOpen: open }),

  importTxtProject: async (options: ImportTxtOptions) => {
    set({ isLoading: true });
    try {
      const imported = await window.api.project.importTxtExecute(options);
      await get().openProject(imported.id);
      const outline = useOutlineStore.getState();
      await outline.loadOutline(imported.id);
      const roots = useOutlineStore.getState().roots;
      const firstChapter =
        roots.flatMap((node) => (node.level === 'chapter' ? [node] : node.children || [])).find((node) => node.level === 'chapter') ||
        roots[0]?.children?.[0];
      if (firstChapter) {
        useOutlineStore.getState().setActiveNodeId(firstChapter.id);
      }
      const activeWs = options.workspaceId || useWorkspaceStore.getState().activeWorkspaceId;
      await get().fetchProjects(activeWs);
      set({ isImportModalOpen: false, importInitialFilePath: null });
      return imported;
    } catch (err) {
      console.error('Failed to import TXT project:', err);
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },
}));
