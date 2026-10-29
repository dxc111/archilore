import { v4 as uuidv4 } from 'uuid';
import { getDrizzleDb, schema } from '../storage/database.js';
import { saveBlocks } from '../storage/block-store.js';
import type { ContentBlock } from '@shared/types/index.js';
import {
  confirmedWizardPieces,
  type WizardDraftShape,
  type WizardSelection,
} from '../../shared/manuscript-rules.js';

export function commitConfirmedDraft(input: {
  draft: WizardDraftShape;
  selection: WizardSelection;
  workspaceId?: string;
  template?: string;
}): { projectId: string; projectName: string } {
  const pieces = confirmedWizardPieces(input.draft, input.selection);
  const drizzleDb = getDrizzleDb();
  const projectId = uuidv4();
  const workspaceId = input.workspaceId || 'default';
  const now = new Date().toISOString();

  drizzleDb
    .insert(schema.projects)
    .values({
      id: projectId,
      workspaceId,
      name: pieces.projectName,
      description: '',
      template: input.template || 'novel',
      settings: JSON.stringify({}),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  pieces.axioms.forEach((axiom, index) => {
    drizzleDb
      .insert(schema.axioms)
      .values({
        id: uuidv4(),
        projectId,
        title: axiom.title,
        content: axiom.content,
        category: axiom.category,
        enabled: 1,
        sortOrder: index,
        createdAt: now,
      })
      .run();
  });

  if (pieces.protagonist) {
    const person = pieces.protagonist;
    drizzleDb
      .insert(schema.characters)
      .values({
        id: uuidv4(),
        projectId,
        workspaceId,
        name: person.name,
        aliases: JSON.stringify(person.aliases || []),
        role: 'protagonist',
        summary: person.summary || '',
        appearance: person.appearance || '',
        visualAnchorPrompt: '',
        personality: JSON.stringify(person.personality || []),
        backstory: person.backstory || '',
        motivation: person.motivation || '',
        abilities: JSON.stringify(person.abilities || []),
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }

  const writeEmptyChapter = (chapterId: string) => {
    const block: ContentBlock = {
      id: `blk_${chapterId}`,
      nodeId: chapterId,
      type: 'paragraph',
      content: '<p></p>',
      order: 0,
      wordCount: 0,
      hash: '',
      mentionedCharacterIds: [],
      updatedAt: now,
    };
    saveBlocks(projectId, chapterId, [block]);
  };

  const writeChapter = (parentId: string | null, title: string, synopsis: string, sortOrder: number) => {
    const chapterId = uuidv4();
    drizzleDb
      .insert(schema.outlineNodes)
      .values({
        id: chapterId,
        projectId,
        parentId,
        title,
        level: 'chapter',
        sortOrder,
        synopsis,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    writeEmptyChapter(chapterId);
  };

  const shortStory = input.template === 'short-story';
  const chapters = pieces.outline?.chapters.length
    ? pieces.outline.chapters
    : [{ title: shortStory ? '正文' : '第一章', synopsis: '' }];

  let parentId: string | null = null;
  if (!shortStory) {
    const volumeId = uuidv4();
    parentId = volumeId;
    drizzleDb
      .insert(schema.outlineNodes)
      .values({
        id: volumeId,
        projectId,
        parentId: null,
        title: pieces.outline?.volumeTitle || '第一卷',
        level: 'volume',
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }

  chapters.forEach((chapter, index) => {
    writeChapter(parentId, chapter.title || `第${index + 1}章`, chapter.synopsis || '', index + 1);
  });

  return { projectId, projectName: pieces.projectName };
}
