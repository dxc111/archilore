// ============================================================================
// Archilore — 人物资料 (Character Modal)
// 先写一句想法让 AI 起草，或自己填写；保存前作者核对
// ============================================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  Copy,
  Check,
  Plus,
  Trash2,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showError, showToast } from '../../stores/toast.store';
import { NarrativeIdeaForm } from '../common/NarrativeIdeaForm';
import { InPlaceNameHelper } from '../naming/InPlaceNameHelper';
import { LoreStateTimeline } from '../common/LoreStateTimeline';
import { Button, Dialog, Field, IconButton, Tabs, Tag, type TagProps } from '../ui';
import type { Character, CharacterRole, Ability, LoreScope } from '@shared/types/index.js';

type CharacterTab = 'basic' | 'visual' | 'psychology' | 'abilities' | 'states';

const BASE_TABS: ReadonlyArray<{ id: CharacterTab; label: string }> = [
  { id: 'basic', label: '基本信息' },
  { id: 'visual', label: '外貌' },
  { id: 'psychology', label: '性格经历' },
  { id: 'abilities', label: '能力与禁忌' },
];

const EDIT_TABS: ReadonlyArray<{ id: CharacterTab; label: string }> = [
  ...BASE_TABS,
  { id: 'states', label: '随章状态' },
];

/** 人物与地点表单的控件至少 40px 高 */
const inputClass = 'ui-input';
const selectClass = 'ui-select';

interface ChipFieldProps {
  id: string;
  label: React.ReactNode;
  value: string;
  placeholder: string;
  items: string[];
  tone?: TagProps['tone'];
  onChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}

/** 回车或点“添加”加入一枚标签，标签上的叉号移除。 */
function ChipField({ id, label, value, placeholder, items, tone, onChange, onAdd, onRemove }: ChipFieldProps): React.JSX.Element {
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onAdd();
            }
          }}
          placeholder={placeholder}
          className={`${inputClass} flex-1`}
        />
        <Button onClick={onAdd} className="min-h-10">添加</Button>
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <Tag key={i} tone={tone} className="pr-1">
              <span>{item}</span>
              <button
                type="button"
                aria-label={`移除“${item}”`}
                onClick={() => onRemove(i)}
                className="inline-flex h-4 w-4 items-center justify-center rounded-sm opacity-60 transition hover:opacity-100"
              >
                <X />
              </button>
            </Tag>
          ))}
        </div>
      )}
    </Field>
  );
}

const ROLE_OPTIONS: Array<{ value: CharacterRole; label: string; desc: string }> = [
  { value: 'protagonist', label: '主角', desc: '主线核心视角与行动推动者' },
  { value: 'antagonist', label: '反派', desc: '核心阻力、价值观交锋或宿命对手' },
  { value: 'supporting', label: '配角', desc: '拥有独立弧光或重要羁绊' },
  { value: 'minor', label: '龙套', desc: '关键功能性出场人物' },
];

export const CharacterModal: React.FC = () => {
  const {
    isCharacterModalOpen,
    editingCharacter,
    closeCharacterModal,
    createCharacter,
    updateCharacter,
    deleteCharacter,
    currentProject,
  } = useProjectStore();

  const [name, setName] = useState('');
  const [aliases, setAliases] = useState<string[]>([]);
  const [aliasInput, setAliasInput] = useState('');
  const [role, setRole] = useState<CharacterRole>('supporting');
  const [scope, setScope] = useState<LoreScope>('project');
  const [contextMode, setContextMode] = useState<'always' | 'auto' | 'never'>('auto');
  const [summary, setSummary] = useState('');
  const [appearance, setAppearance] = useState('');
  const [visualAnchorPrompt, setVisualAnchorPrompt] = useState('');
  const [personality, setPersonality] = useState<string[]>([]);
  const [personalityInput, setPersonalityInput] = useState('');
  const [backstory, setBackstory] = useState('');
  const [motivation, setMotivation] = useState('');
  const [weaknesses, setWeaknesses] = useState<string[]>([]);
  const [weaknessInput, setWeaknessInput] = useState('');
  const [abilities, setAbilities] = useState<Ability[]>([]);
  const [constraints, setConstraints] = useState<string[]>([]);
  const [constraintInput, setConstraintInput] = useState('');

  const [activeTab, setActiveTab] = useState<CharacterTab>('basic');
  const [stage, setStage] = useState<'idea' | 'review'>('idea');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCopiedPrompt, setIsCopiedPrompt] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isEditing = Boolean(editingCharacter && editingCharacter.id);

  useEffect(() => {
    if (!isCharacterModalOpen) return;

    if (editingCharacter) {
      setName(editingCharacter.name || '');
      setAliases(editingCharacter.aliases || []);
      setRole(editingCharacter.role || 'supporting');
      setScope(editingCharacter.scope || 'project');
      setContextMode(editingCharacter.contextMode ?? 'auto');
      setSummary(editingCharacter.summary || '');
      setAppearance(editingCharacter.appearance || '');
      setVisualAnchorPrompt(editingCharacter.visualAnchorPrompt || '');
      setPersonality(editingCharacter.personality || []);
      setBackstory(editingCharacter.backstory || '');
      setMotivation(editingCharacter.motivation || '');
      setWeaknesses(editingCharacter.weaknesses || []);
      setAbilities(editingCharacter.abilities || []);
      setConstraints(editingCharacter.constraints || []);
    } else {
      setName('');
      setAliases([]);
      setRole('supporting');
      setScope('project');
      setSummary('');
      setAppearance('');
      setVisualAnchorPrompt('');
      setPersonality([]);
      setBackstory('');
      setMotivation('');
      setWeaknesses([]);
      setAbilities([]);
      setConstraints([]);
    }
    setActiveTab('basic');
    setStage(editingCharacter?.name ? 'review' : 'idea');
    setShowDeleteConfirm(false);
  }, [isCharacterModalOpen, editingCharacter]);

  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCharacterModalOpen && stage === 'review') {
      nameRef.current?.focus();
    }
  }, [isCharacterModalOpen, stage]);

  if (!isCharacterModalOpen) return null;

  // 别名添加
  const handleAddAlias = () => {
    const trimmed = aliasInput.trim();
    if (trimmed && !aliases.includes(trimmed)) {
      setAliases([...aliases, trimmed]);
      setAliasInput('');
    }
  };

  // 性格标签添加
  const handleAddPersonality = () => {
    const trimmed = personalityInput.trim();
    if (trimmed && !personality.includes(trimmed)) {
      setPersonality([...personality, trimmed]);
      setPersonalityInput('');
    }
  };

  // 弱点软肋添加
  const handleAddWeakness = () => {
    const trimmed = weaknessInput.trim();
    if (trimmed && !weaknesses.includes(trimmed)) {
      setWeaknesses([...weaknesses, trimmed]);
      setWeaknessInput('');
    }
  };

  // 禁忌约束添加
  const handleAddConstraint = () => {
    const trimmed = constraintInput.trim();
    if (trimmed && !constraints.includes(trimmed)) {
      setConstraints([...constraints, trimmed]);
      setConstraintInput('');
    }
  };

  // 能力动态添加
  const handleAddAbility = () => {
    setAbilities([...abilities, { name: '', description: '' }]);
  };

  const handleUpdateAbility = (index: number, field: keyof Ability, val: string) => {
    const copy = [...abilities];
    copy[index] = { ...copy[index], [field]: val };
    setAbilities(copy);
  };

  const handleRemoveAbility = (index: number) => {
    setAbilities(abilities.filter((_, i) => i !== index));
  };

  // 复制视觉锚点 Prompt
  const handleCopyPrompt = () => {
    if (!visualAnchorPrompt) return;
    navigator.clipboard.writeText(visualAnchorPrompt);
    setIsCopiedPrompt(true);
    setTimeout(() => setIsCopiedPrompt(false), 2000);
    showToast('已复制外观描述', 'success');
  };

  const applyDraft = (draft: Partial<Character>) => {
    setName(draft.name || name);
    setAliases(draft.aliases || aliases);
    setRole(draft.role || role);
    setSummary(draft.summary || summary);
    setAppearance(draft.appearance || appearance);
    setVisualAnchorPrompt(draft.visualAnchorPrompt || visualAnchorPrompt);
    setPersonality(draft.personality || personality);
    setBackstory(draft.backstory || backstory);
    setMotivation(draft.motivation || motivation);
    setWeaknesses(draft.weaknesses || weaknesses);
    setAbilities(draft.abilities || abilities);
    setConstraints(draft.constraints || constraints);
    setActiveTab('basic');
    setStage('review');
  };

  // 提交保存
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('先填写人物名字', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<Character> & { scope: LoreScope } = {
        name: name.trim(),
        aliases,
        role,
        // 单本书没有共享范围可选
        scope: currentProject?.seriesId ? scope : 'project',
        contextMode,
        summary: summary.trim(),
        appearance: appearance.trim(),
        visualAnchorPrompt: visualAnchorPrompt.trim(),
        personality,
        backstory: backstory.trim(),
        motivation: motivation.trim(),
        weaknesses,
        abilities: abilities.filter((a) => a.name.trim()),
        constraints,
      };

      if (isEditing && editingCharacter?.id) {
        await updateCharacter(editingCharacter.id, payload);
        showToast(`已保存「${name.trim()}」`, 'success');
      } else {
        const saved = await createCharacter(payload);
        if (!saved) {
          showToast('人物未保存，请重试。填写的内容已保留。', 'error');
          return;
        }
        showToast(`已添加「${name.trim()}」`, 'success');
      }
      closeCharacterModal();
    } catch (err) {
      console.error('Save character error:', err);
      showError('保存人物', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 删除角色
  const handleDelete = async () => {
    if (!editingCharacter?.id) return;
    try {
      await deleteCharacter(editingCharacter.id);
      showToast(`已删除「${editingCharacter.name}」`, 'success');
      closeCharacterModal();
    } catch (err) {
      showError('删除人物', err);
    }
  };

  return (
    <Dialog
      open={isCharacterModalOpen}
      onClose={closeCharacterModal}
      size="md"
      padded={false}
      title={isEditing ? `编辑人物：${editingCharacter?.name}` : '新增人物'}
      description={stage === 'idea' ? '写一句想法，AI 会起草一份人物资料。' : isEditing ? undefined : '草案还没保存，改好后再保存。'}
      headerExtra={stage === 'review' && (
        <Button variant="tinted" size="sm" onClick={() => setStage('idea')}>
          <Sparkles />AI 调整
        </Button>
      )}
    >
      {stage === 'idea' ? <NarrativeIdeaForm
        key={currentProject?.id}
        subject="人物" initialPrompt={[name, summary].filter(Boolean).join('，')}
        manualLabel={name || summary ? '返回草案' : '自己填写'}
        placeholder="例如：一个不肯承认自己怕海的守灯人"
        generate={async (prompt, provider, modelId) => {
          if (!currentProject) throw new Error('先打开一本书');
          const request = name || summary ? JSON.stringify({ instruction: prompt, currentDraft: { name, aliases, role, summary, appearance, visualAnchorPrompt, personality, backstory, motivation, weaknesses, abilities, constraints } }) : prompt;
          const result = await window.api.agent.generateCharacter({ projectId: currentProject.id, prompt: request, provider, modelId });
          if (result.usedFallback) throw new Error(result.fallbackReason || '模型暂时不可用，请重试');
          return result.proposal;
        }}
        onDraft={applyDraft} onManual={() => setStage('review')}
      /> : <>
        {/* 标签页 */}
        <div className="shrink-0 px-8 pt-5">
          <Tabs items={isEditing ? EDIT_TABS : BASE_TABS} value={activeTab} onChange={setActiveTab} label="人物资料分页" />
        </div>

        {/* 表单内容区 */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="ui-dialog-body">
          {/* Tab 1: 基础身份 */}
          {activeTab === 'basic' && (
            <div className="space-y-6">
              <div className="ui-field">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="character-name" className="ui-label">人物名字</label>
                  <InPlaceNameHelper category="character" hint={summary} onSelect={setName} />
                </div>
                <input id="character-name" ref={nameRef} data-autofocus required value={name}
                  onChange={(e) => setName(e.target.value)} placeholder="这个人物叫什么？" className={inputClass} />
              </div>
              <Field label="一句介绍（可选）" htmlFor="character-summary">
                <input id="character-summary" value={summary} onChange={(e) => setSummary(e.target.value)}
                  placeholder="例如：守着海边灯塔，等待一封回信的年轻人" className={inputClass} />
              </Field>
              <details className="record-details">
                <summary>更多身份信息（可选）</summary>
                <div className="space-y-6 pt-4">
                  <Field label="人物定位" htmlFor="character-role">
                    <select id="character-role" value={role} onChange={(e) => setRole(e.target.value as CharacterRole)} className={selectClass}>
                      {ROLE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </Field>
                  <Field label="AI 带入" htmlFor="character-context">
                    <select id="character-context" value={contextMode} onChange={(e) => setContextMode(e.target.value as 'always' | 'auto' | 'never')} className={selectClass}>
                      <option value="auto">提到时带上</option>
                      <option value="always">总是带上</option>
                      <option value="never">从不带上</option>
                    </select>
                  </Field>
                  {currentProject?.seriesId && (
                    <Field label="共享范围" htmlFor="character-scope">
                      <select id="character-scope" value={scope} onChange={(e) => setScope(e.target.value === 'series' ? 'series' : 'project')} className={selectClass}>
                        <option value="project">仅本书</option>
                        <option value="series">系列里的书都能用</option>
                      </select>
                    </Field>
                  )}
                  <ChipField
                    id="character-aliases"
                    label="别名"
                    value={aliasInput}
                    onChange={setAliasInput}
                    onAdd={handleAddAlias}
                    placeholder="回车添加，如：阿舟、林先生"
                    items={aliases}
                    onRemove={(index) => setAliases(aliases.filter((_, idx) => idx !== index))}
                  />
                </div>
              </details>
            </div>
          )}

          {/* Tab 2: 外貌与外观描述 */}
          {activeTab === 'visual' && (
            <div className="space-y-6">
              <Field label="外貌与衣着（可选）" htmlFor="character-appearance">
                <textarea
                  id="character-appearance"
                  rows={3}
                  value={appearance}
                  onChange={(e) => setAppearance(e.target.value)}
                  placeholder="如：瘦高，左手有旧烫伤，常穿灰色雨衣"
                  className="ui-textarea resize-none"
                />
              </Field>

              <div className="space-y-2 rounded-lg bg-[var(--fill-quaternary)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="character-visual-anchor" className="ui-label">外观描述（可选）</label>
                  {visualAnchorPrompt && (
                    <Button variant="ghost" size="sm" onClick={handleCopyPrompt}>
                      {isCopiedPrompt ? <Check className="text-[var(--success)]" /> : <Copy />}
                      <span>{isCopiedPrompt ? '已复制' : '复制'}</span>
                    </Button>
                  )}
                </div>
                <p className="ui-hint">
                  给生图工具用的外貌、服饰和画风，可以直接复制。
                </p>
                <textarea
                  id="character-visual-anchor"
                  rows={3}
                  value={visualAnchorPrompt}
                  onChange={(e) => setVisualAnchorPrompt(e.target.value)}
                  placeholder="如：young lighthouse keeper, grey raincoat, burn scar on left hand, overcast seaside"
                  className="ui-textarea ui-input--mono resize-none"
                />
              </div>
            </div>
          )}

          {/* Tab 3: 性格与动机 */}
          {activeTab === 'psychology' && (
            <div className="space-y-6">
              <ChipField
                id="character-personality"
                label="性格"
                value={personalityInput}
                onChange={setPersonalityInput}
                onAdd={handleAddPersonality}
                placeholder="回车添加，如：谨慎、嘴硬"
                items={personality}
                onRemove={(index) => setPersonality(personality.filter((_, idx) => idx !== index))}
              />

              <Field label="动机" htmlFor="character-motivation">
                <input
                  id="character-motivation"
                  type="text"
                  value={motivation}
                  onChange={(e) => setMotivation(e.target.value)}
                  placeholder="他最想要的或最怕的，如：找回失去的记忆"
                  className={inputClass}
                />
              </Field>

              <ChipField
                id="character-weaknesses"
                label="弱点"
                value={weaknessInput}
                onChange={setWeaknessInput}
                onAdd={handleAddWeakness}
                placeholder="回车添加，如：旧伤未愈、过于自负"
                items={weaknesses}
                onRemove={(index) => setWeaknesses(weaknesses.filter((_, idx) => idx !== index))}
              />

              <Field label="经历" htmlFor="character-backstory">
                <textarea
                  id="character-backstory"
                  rows={3}
                  value={backstory}
                  onChange={(e) => setBackstory(e.target.value)}
                  placeholder="如：十岁时父亲出海未归，之后由老守灯人带大"
                  className="ui-textarea resize-none"
                />
              </Field>
            </div>
          )}

          {/* Tab 4: 能力与禁忌 */}
          {activeTab === 'abilities' && (
            <div className="space-y-6">
              <div className="ui-field">
                <div className="flex items-center justify-between gap-3">
                  <span className="ui-label">能力</span>
                  <Button variant="link" size="sm" onClick={handleAddAbility}>
                    <Plus />
                    <span>添加能力</span>
                  </Button>
                </div>

                <div className="space-y-2">
                  {abilities.map((ab, idx) => (
                    <div
                      key={idx}
                      className="relative space-y-2 rounded-lg bg-[var(--fill-quaternary)] p-3"
                    >
                      <IconButton
                        label="删除这项能力"
                        size="sm"
                        tone="danger"
                        onClick={() => handleRemoveAbility(idx)}
                        className="absolute right-2 top-2"
                      >
                        <Trash2 />
                      </IconButton>
                      <input
                        type="text"
                        aria-label="能力名称"
                        value={ab.name}
                        onChange={(e) => handleUpdateAbility(idx, 'name', e.target.value)}
                        placeholder="名称，如：断水剑法"
                        className={`${inputClass} w-4/5 font-medium`}
                      />
                      <textarea
                        rows={2}
                        aria-label="能力说明"
                        value={ab.description}
                        onChange={(e) => handleUpdateAbility(idx, 'description', e.target.value)}
                        placeholder="效果、消耗和代价"
                        className="ui-textarea min-h-0 resize-none"
                      />
                    </div>
                  ))}
                  {abilities.length === 0 && (
                    <p className="rounded-lg bg-[var(--fill-quaternary)] p-4 text-center text-[12px] text-[var(--label-tertiary)]">
                      还没有能力。需要时点「添加能力」。
                    </p>
                  )}
                </div>
              </div>

              <ChipField
                id="character-constraints"
                label="不会做的事与能力限制"
                value={constraintInput}
                onChange={setConstraintInput}
                onAdd={handleAddConstraint}
                placeholder="回车添加，如：不杀无辜、月圆之夜内力减弱"
                items={constraints}
                onRemove={(index) => setConstraints(constraints.filter((_, idx) => idx !== index))}
              />
            </div>
          )}

          {/* Tab 5: 随章状态时间线 */}
          {activeTab === 'states' && isEditing && editingCharacter?.id && currentProject && (
            <LoreStateTimeline
              projectId={currentProject.id}
              subjectKind="character"
              subjectId={editingCharacter.id}
            />
          )}
          </div>

          {/* 底部操作区 */}
          <div className="ui-dialog-footer ui-dialog-footer--between">
            <div>
              {isEditing && (
                showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-medium text-[var(--danger-ink)]">删除这个人物？</span>
                    <Button variant="danger" size="sm" onClick={handleDelete}>删除</Button>
                    <Button variant="ghost" size="sm" onClick={() => setShowDeleteConfirm(false)}>取消</Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost-danger"
                    size="sm"
                    onClick={() => setShowDeleteConfirm(true)}
                  >
                    <Trash2 />
                    <span>删除人物</span>
                  </Button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={closeCharacterModal}>取消</Button>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                <span>{isEditing ? '保存修改' : '保存人物'}</span>
              </Button>
            </div>
          </div>
        </form>
      </>}
    </Dialog>
  );
};
