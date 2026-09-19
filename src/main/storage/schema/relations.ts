import { relations } from 'drizzle-orm';
import { workspaces } from './workspaces.js';
import { projects } from './projects.js';
import { axioms } from './axioms.js';
import { characters, portraitAssets } from './characters.js';
import { outlineNodes } from './outline.js';

export const workspacesRelations = relations(workspaces, ({ many }) => ({
  projects: many(projects),
  axioms: many(axioms),
  characters: many(characters),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [projects.workspaceId],
    references: [workspaces.id],
  }),
  axioms: many(axioms),
  characters: many(characters),
  outlineNodes: many(outlineNodes),
}));

export const axiomsRelations = relations(axioms, ({ one }) => ({
  project: one(projects, {
    fields: [axioms.projectId],
    references: [projects.id],
  }),
  workspace: one(workspaces, {
    fields: [axioms.workspaceId],
    references: [workspaces.id],
  }),
}));

export const charactersRelations = relations(characters, ({ one, many }) => ({
  project: one(projects, {
    fields: [characters.projectId],
    references: [projects.id],
  }),
  workspace: one(workspaces, {
    fields: [characters.workspaceId],
    references: [workspaces.id],
  }),
  portraits: many(portraitAssets),
}));

export const portraitAssetsRelations = relations(portraitAssets, ({ one }) => ({
  character: one(characters, {
    fields: [portraitAssets.characterId],
    references: [characters.id],
  }),
}));

export const outlineNodesRelations = relations(outlineNodes, ({ one, many }) => ({
  project: one(projects, {
    fields: [outlineNodes.projectId],
    references: [projects.id],
  }),
  parent: one(outlineNodes, {
    fields: [outlineNodes.parentId],
    references: [outlineNodes.id],
    relationName: 'outlineTree',
  }),
  children: many(outlineNodes, {
    relationName: 'outlineTree',
  }),
}));
