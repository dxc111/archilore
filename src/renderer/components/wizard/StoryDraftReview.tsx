import type { WizardOutput } from '@shared/types';
import { ProposalDetails } from '../agent/ProposalDetails';

export interface StoryDraftSelection {
  axiomIndices: number[];
  protagonist: boolean;
  chapterIndices: number[];
}

interface StoryDraftReviewProps {
  draft: WizardOutput;
  selection: StoryDraftSelection;
  onChange: (selection: StoryDraftSelection) => void;
  shortStory: boolean;
}

export function StoryDraftReview({
  draft,
  selection,
  onChange,
  shortStory,
}: StoryDraftReviewProps) {
  const toggleItem = (
    kind: 'axiomIndices' | 'chapterIndices',
    index: number,
    checked: boolean,
  ) => {
    const indices = selection[kind];
    onChange({
      ...selection,
      [kind]: checked
        ? [...indices, index]
        : indices.filter((item) => item !== index),
    });
  };
  const person = draft.protagonist;

  return (
    <div className="space-y-5 text-[13px] leading-relaxed">
      {draft.axioms.length > 0 && (
        <fieldset className="space-y-3">
          <legend className="mb-2 font-semibold">故事设定</legend>
          {draft.axioms.map((axiom, index) => (
            <label
              key={index}
              className="flex cursor-pointer items-start gap-2.5"
            >
              <input
                type="checkbox"
                className="mt-1 accent-[#5671CB]"
                checked={selection.axiomIndices.includes(index)}
                onChange={(event) =>
                  toggleItem('axiomIndices', index, event.target.checked)
                }
              />
              <span className="min-w-0">
                <span className="font-medium">{axiom.title}</span>
                <span className="mt-1 block whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">
                  {axiom.content}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {person?.name && (
        <fieldset>
          <legend className="mb-2 font-semibold">主角</legend>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              className="mt-1 accent-[#5671CB]"
              checked={selection.protagonist}
              onChange={(event) =>
                onChange({ ...selection, protagonist: event.target.checked })
              }
            />
            <span>
              <span className="font-medium">{person.name}</span>
              <span className="mt-1 block text-zinc-600 dark:text-zinc-400">
                {person.summary}
              </span>
            </span>
          </label>
          <div className="ml-6 mt-1">
            <ProposalDetails visualAnchorPrompt={person.visualAnchorPrompt}>
              {person.aliases?.length > 0 && (
                <p>别名：{person.aliases.join('、')}</p>
              )}
              {person.appearance && <p>外貌：{person.appearance}</p>}
              {person.personality?.length > 0 && (
                <p>性格：{person.personality.join('、')}</p>
              )}
              {person.backstory && <p>经历：{person.backstory}</p>}
              {person.motivation && <p>动机：{person.motivation}</p>}
              {person.abilities?.map((ability) => (
                <p key={ability.name}>
                  {ability.name}：{ability.description}
                </p>
              ))}
            </ProposalDetails>
          </div>
        </fieldset>
      )}
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">章节大纲</legend>
        {!shortStory && (
          <p className="text-zinc-600 dark:text-zinc-400">
            {draft.outline.volumeTitle || '第一卷'}
          </p>
        )}
        {draft.outline.chapters.map((chapter, index) => (
          <label
            key={index}
            className="flex cursor-pointer items-start gap-2.5"
          >
            <input
              type="checkbox"
              className="mt-1 accent-[#5671CB]"
              checked={selection.chapterIndices.includes(index)}
              onChange={(event) =>
                toggleItem(
                  'chapterIndices',
                  index,
                  event.target.checked,
                )
              }
            />
            <span>
              <span className="font-medium">{chapter.title}</span>
              <span className="mt-1 block whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">
                {chapter.synopsis}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-[12px] text-zinc-600 dark:text-zinc-400">
        {selection.chapterIndices.length > 0
          ? '只创建勾选的设定、人物和章节梗概，章节正文留空。'
          : '未选择章节大纲，将创建一个空白章节供你开始写作。'}
      </p>
    </div>
  );
}
