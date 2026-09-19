// ============================================================================
// ArchiLore — Zustand Store: Project & Worldbuilding
// ============================================================================

import { create } from 'zustand';
import type { Project, Axiom, Character } from '@shared/types/index.js';
import { useAgentStore } from './agent.store.js';

interface ProjectState {
  projects: Project[];
  currentProject: (Project & { axioms: Axiom[] }) | null;
  characters: Character[];
  isLoading: boolean;
  isWizardOpen: boolean;
  isSettingsOpen: boolean;

  fetchProjects: () => Promise<void>;
  openProject: (id: string) => Promise<void>;
  createProjectWithWizard: (
    prompt: string,
    provider?: string,
    modelId?: string
  ) => Promise<{ projectId: string; projectName: string }>;
  fetchCharacters: (projectId: string) => Promise<void>;
  createAxiom: (title: string, content: string, category: string) => Promise<void>;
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

  fetchProjects: async () => {
    set({ isLoading: true });
    try {
      const projects = await window.api.project.list();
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

  createProjectWithWizard: async (prompt: string, provider?: string, modelId?: string) => {
    set({ isLoading: true });
    try {
      const res = await window.api.agent.wizard({ prompt, provider, modelId });
      await get().openProject(res.projectId);
      await get().fetchProjects();
      set({ isWizardOpen: false });
      return res;
    } catch (err) {
      console.error('Wizard project creation failed:', err);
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

  createAxiom: async (title: string, content: string, category: string) => {
    const { currentProject } = get();
    if (!currentProject) return;

    try {
      const newAxiom = await window.api.axiom.create({
        projectId: currentProject.id,
        title,
        content,
        category: category as any,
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

  setIsWizardOpen: (open: boolean) => set({ isWizardOpen: open }),
  setIsSettingsOpen: (open: boolean) => set({ isSettingsOpen: open }),
}));
