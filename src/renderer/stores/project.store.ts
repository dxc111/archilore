// ============================================================================
// ArchiLore — Zustand Store: Project & Worldbuilding
// ============================================================================

import { create } from 'zustand';
import type { Project, Axiom, Character } from '@shared/types/index.js';
import { useAgentStore } from './agent.store.js';
import { useOutlineStore } from './outline.store.js';
import { useWorkspaceStore } from './workspace.store.js';

interface ProjectState {
  projects: Project[];
  currentProject: (Project & { axioms: Axiom[] }) | null;
  characters: Character[];
  isLoading: boolean;
  isWizardOpen: boolean;
  isSettingsOpen: boolean;

  fetchProjects: (workspaceId?: string) => Promise<void>;
  openProject: (id: string) => Promise<void>;
  createProjectWithWizard: (
    prompt: string,
    provider?: string,
    modelId?: string,
    workspaceId?: string
  ) => Promise<{ projectId: string; projectName: string }>;
  createBlankProject: (
    name?: string,
    template?: string,
    workspaceId?: string
  ) => Promise<Project>;
  fetchCharacters: (projectId: string) => Promise<void>;
  createAxiom: (
    title: string,
    content: string,
    category: string,
    scope?: 'universe' | 'project'
  ) => Promise<void>;
  toggleAxiomScope: (axiomId: string) => Promise<void>;
  createCharacter: (
    data: Partial<Character> & { scope?: 'universe' | 'project' }
  ) => Promise<void>;
  toggleCharacterScope: (characterId: string) => Promise<void>;
  setIsWizardOpen: (open: boolean) => void;
  setIsSettingsOpen: (open: boolean) => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  currentProject: null,
  characters: [],
  isLoading: false,
  isWizardOpen: false,
  isSettingsOpen: false,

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

  createProjectWithWizard: async (
    prompt: string,
    provider?: string,
    modelId?: string,
    workspaceId?: string
  ) => {
    set({ isLoading: true });
    try {
      const targetWs = workspaceId || useWorkspaceStore.getState().activeWorkspaceId || 'default';
      const res = await window.api.agent.wizard({
        prompt,
        provider,
        modelId,
        workspaceId: targetWs,
      });
      await get().openProject(res.projectId);
      await get().fetchProjects(targetWs);
      set({ isWizardOpen: false });
      return res;
    } catch (err) {
      console.error('Wizard project creation failed:', err);
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  createBlankProject: async (name?: string, template?: string, workspaceId?: string) => {
    set({ isLoading: true });
    try {
      const targetWs = workspaceId || useWorkspaceStore.getState().activeWorkspaceId || 'default';
      const p = await window.api.project.create({
        name: name || '未命名小说',
        template: (template || 'novel') as any,
        description: '全新的创作世界',
        workspaceId: targetWs,
      });
      // 自动初始化第一卷与第一章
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
      await get().openProject(p.id);
      await get().fetchProjects(targetWs);
      const outlineStore = useOutlineStore.getState();
      await outlineStore.loadOutline(p.id);
      if (chap) {
        outlineStore.setActiveNodeId(chap.id);
      }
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
    if (!currentProject) return;

    try {
      const newChar = await window.api.character.create({
        ...data,
        projectId: currentProject.id,
        workspaceId: currentProject.workspaceId,
      });
      set({
        characters: [...get().characters, newChar],
      });
    } catch (err) {
      console.error('Failed to create character:', err);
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

  setIsWizardOpen: (open: boolean) => set({ isWizardOpen: open }),
  setIsSettingsOpen: (open: boolean) => set({ isSettingsOpen: open }),
}));
