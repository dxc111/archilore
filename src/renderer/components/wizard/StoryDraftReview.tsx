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
    <div className="space-y-6 text-[13px] leading-relaxed text-[var(--label)]">
      {draft.axioms.length > 0 && (
        <fieldset className="space-y-3">
          <legend className="ui-section-title ui-section-title--plain mb-3">规则</legend>
          {draft.axioms.map((axiom, index) => (
            <label
              key={index}
              className="ui-check flex"
            >
              <input
                type="checkbox"
                checked={selection.axiomIndices.includes(index)}
                onChange={(event) =>
                  toggleItem('axiomIndices', index, event.target.checked)
                }
              />
              <span className="min-w-0">
                <span className="font-medium text-[var(--label)]">{axiom.title}</span>
                <span className="mt-1 block whitespace-pre-wrap text-[var(--label-secondary)]">
                  {axiom.content}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {person?.name && (
        <fieldset>
          <legend className="ui-section-title ui-section-title--plain mb-3">主角</legend>
          <label className="ui-check flex">
            <input
              type="checkbox"
              checked={selection.protagonist}
              onChange={(event) =>
                onChange({ ...selection, protagonist: event.target.checked })
              }
            />
            <span>
              <span className="font-medium text-[var(--label)]">{person.name}</span>
              <span className="mt-1 block text-[var(--label-secondary)]">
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
        <legend className="ui-section-title ui-section-title--plain mb-3">章节大纲</legend>
        {!shortStory && (
          <p className="text-[var(--label-secondary)]">
            {draft.outline.volumeTitle || '第一卷'}
          </p>
        )}
        {draft.outline.chapters.map((chapter, index) => (
          <label
            key={index}
            className="ui-check flex"
          >
            <input
              type="checkbox"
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
              <span className="font-medium text-[var(--label)]">{chapter.title}</span>
              <span className="mt-1 block whitespace-pre-wrap text-[var(--label-secondary)]">
                {chapter.synopsis}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="ui-hint">
        {selection.chapterIndices.length > 0
          ? '只创建勾选的规则、主角和章节梗概，正文留空。'
          : '没有勾选章节，会先建一个空白章节。'}
      </p>
    </div>
  );
}
