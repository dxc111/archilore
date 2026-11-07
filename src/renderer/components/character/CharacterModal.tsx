// ============================================================================
// Archilore — 人物档案与设定工坊 (Character Modal)
// 遵循 Refactoring UI 原则构建：层级清晰、呼吸感充足、就近操作与 AI 智能润色
// ============================================================================

import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Sparkles,
  Copy,
  Check,
  Plus,
  Trash2,
  ShieldAlert,
  Zap,
  Tag,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
import { NarrativeIdeaForm } from '../common/NarrativeIdeaForm';
import { InPlaceNameHelper } from '../naming/InPlaceNameHelper';
import type { Character, CharacterRole, Ability, LoreScope } from '@shared/types/index.js';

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

  const [activeTab, setActiveTab] = useState<'basic' | 'visual' | 'psychology' | 'abilities'>('basic');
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

  const dialogRef = useDialog(isCharacterModalOpen, closeCharacterModal);

  useEffect(() => {
    if (isCharacterModalOpen && stage === 'review') {
      dialogRef.current?.querySelector<HTMLInputElement>('#character-name')?.focus();
    }
  }, [isCharacterModalOpen, stage, dialogRef]);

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
    showToast('插画参考词已复制', 'success');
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
      showToast('请填写角色姓名', 'warning');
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
        showToast(`角色【${name.trim()}】已更新`, 'success');
      } else {
        const saved = await createCharacter(payload);
        if (!saved) {
          showToast('人物未保存，请重试。填写的内容已保留。', 'error');
          return;
        }
        showToast(`角色【${name.trim()}】已创建`, 'success');
      }
      closeCharacterModal();
    } catch (err) {
      console.error('Save character error:', err);
      showToast('保存角色失败', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 删除角色
  const handleDelete = async () => {
    if (!editingCharacter?.id) return;
    try {
      await deleteCharacter(editingCharacter.id);
      showToast(`角色【${editingCharacter.name}】已删除`, 'success');
      closeCharacterModal();
    } catch {
      showToast('删除角色失败', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={closeCharacterModal}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="character-dialog-title"
        tabIndex={-1}
        className="studio-dialog record-dialog w-full max-w-xl max-h-[calc(100dvh-32px)] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex shrink-0 items-start justify-between px-6 py-5 gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--character-tint)] text-[var(--character-ink)] flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 id="character-dialog-title" className="text-lg font-semibold text-[var(--label)]">
                {isEditing ? `编辑人物：${editingCharacter?.name}` : '新增人物'}
              </h2>
              <p className="mt-1 text-xs text-[var(--label-secondary)]">
                {stage === 'idea' ? '说出你的想法，让 AI 帮你展开。' : '核对并修改这份草案，确认后再保存。'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {stage === 'review' && <button type="button" onClick={() => setStage('idea')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-accent-ink hover:bg-accent/10">
              <Sparkles size={14} />AI 调整
            </button>}

            <button
              type="button"
              onClick={closeCharacterModal}
              aria-label="关闭"
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {stage === 'idea' ? <NarrativeIdeaForm
          key={currentProject?.id}
          subject="人物" initialPrompt={[name, summary].filter(Boolean).join('，')}
          manualLabel={name || summary ? '返回草案' : '自己填写'}
          placeholder="例如：一位不肯承认自己怕海的灯塔守护者，藏着一次失踪的秘密"
          generate={async (prompt, provider, modelId) => {
            if (!currentProject) throw new Error('请先打开作品');
            const request = name || summary ? JSON.stringify({ instruction: prompt, currentDraft: { name, aliases, role, summary, appearance, visualAnchorPrompt, personality, backstory, motivation, weaknesses, abilities, constraints } }) : prompt;
            const result = await window.api.agent.generateCharacter({ projectId: currentProject.id, prompt: request, provider, modelId });
            if (result.usedFallback) throw new Error(result.fallbackReason || '模型暂时不可用，请重试');
            return result.proposal;
          }}
          onDraft={applyDraft} onManual={() => setStage('review')}
        /> : <>
        {/* 标签栏导航 */}
        <div className="flex shrink-0 items-center px-6 border-b border-zinc-100 dark:border-zinc-800/80 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('basic')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'basic'
                ? 'border-accent text-accent-ink'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            基本信息
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('visual')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'visual'
                ? 'border-accent text-accent-ink'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            外貌
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('psychology')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'psychology'
                ? 'border-accent text-accent-ink'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            性格经历
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('abilities')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'abilities'
                ? 'border-accent text-accent-ink'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            能力与禁忌
          </button>
        </div>

        {/* 表单内容区 */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="record-body space-y-4">
          {/* Tab 1: 基础身份 */}
          {activeTab === 'basic' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="character-name" className="text-sm font-medium">人物名字</label>
                  <InPlaceNameHelper category="character" hint={summary} onSelect={setName} />
                </div>
                <input id="character-name" data-autofocus required value={name}
                  onChange={(e) => setName(e.target.value)} placeholder="这个人物叫什么？" className="studio-input w-full" />
              </div>
              <div>
                <label htmlFor="character-summary" className="block text-sm font-medium mb-1.5">一句介绍（可选）</label>
                <input id="character-summary" value={summary} onChange={(e) => setSummary(e.target.value)}
                  placeholder="例如：守着海边灯塔，等待一封回信的年轻人" className="studio-input w-full" />
              </div>
              <details className="record-details">
                <summary>更多身份信息（可选）</summary>
                <div className="space-y-4 pt-4">
                  <div>
                    <label htmlFor="character-role" className="block text-xs font-medium mb-1.5">人物定位</label>
                    <select id="character-role" value={role} onChange={(e) => setRole(e.target.value as CharacterRole)} className="studio-input w-full">
                      {ROLE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="character-context" className="block text-xs font-medium mb-1.5">AI 带入</label>
                    <select id="character-context" value={contextMode} onChange={(e) => setContextMode(e.target.value as 'always' | 'auto' | 'never')} className="studio-input w-full">
                      <option value="auto">提到时带上</option>
                      <option value="always">总是带上</option>
                      <option value="never">从不带上</option>
                    </select>
                  </div>
                  {currentProject?.seriesId && (
                    <div>
                      <label htmlFor="character-scope" className="block text-xs font-medium mb-1.5">资料用于</label>
                      <select id="character-scope" value={scope} onChange={(e) => setScope(e.target.value === 'series' ? 'series' : 'project')} className="studio-input w-full">
                        <option value="project">仅这本书</option>
                        <option value="series">系列里的书都能用</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      代称与别名
                    </label>
                    <div className="flex items-center gap-2 mb-2">
                      <input
                        type="text"
                        value={aliasInput}
                        onChange={(e) => setAliasInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddAlias();
                          }
                        }}
                        placeholder="输入别名后回车添加，如：夜游子、青玉剑客"
                        className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent"
                      />
                      <button
                        type="button"
                        onClick={handleAddAlias}
                        className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium rounded-xl transition cursor-pointer"
                      >
                        添加
                      </button>
                    </div>
                    {aliases.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {aliases.map((a, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[11px]"
                          >
                            <span>{a}</span>
                            <button
                              type="button"
                              onClick={() => setAliases(aliases.filter((_, idx) => idx !== i))}
                              className="hover:text-rose-500"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              </details>
            </div>
          )}

          {/* Tab 2: 体貌与生图锚点 */}
          {activeTab === 'visual' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  外貌与衣着（可选）
                </label>
                <textarea
                  rows={3}
                  value={appearance}
                  onChange={(e) => setAppearance(e.target.value)}
                  placeholder="描写角色的五官神态、身形骨相、常穿衣饰与标志性随身物品..."
                  className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent transition leading-relaxed resize-none"
                />
              </div>

              <div className="p-3.5 bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/40 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>插画参考词（可选）</span>
                  </div>
                  {visualAnchorPrompt && (
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="text-[11px] text-purple-600 dark:text-purple-400 hover:text-purple-900 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      {isCopiedPrompt ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{isCopiedPrompt ? '已复制' : '复制参考词'}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  记下外貌、服饰和画风，之后可以复制到生图工具中作为参考。
                </p>
                <textarea
                  rows={3}
                  value={visualAnchorPrompt}
                  onChange={(e) => setVisualAnchorPrompt(e.target.value)}
                  placeholder="如: young swordsman, silver-threaded black robe, cold piercing gaze, amber eyes, sharp jawline, cinematic fantasy lighting, high detail 8k"
                  className="w-full p-2.5 bg-white dark:bg-zinc-900 font-mono text-xs text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-800/60 rounded-lg focus:outline-hidden focus:border-purple-500 resize-none leading-relaxed"
                />
              </div>
            </div>
          )}

          {/* Tab 3: 性格与动机 */}
          {activeTab === 'psychology' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  核心性格特质标签
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={personalityInput}
                    onChange={(e) => setPersonalityInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPersonality();
                      }
                    }}
                    placeholder="输入性格标签回车添加，如：隐忍、果决、深沉"
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handleAddPersonality}
                    className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium rounded-xl transition cursor-pointer"
                  >
                    添加
                  </button>
                </div>
                {personality.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {personality.map((p, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/40 text-[11px]"
                      >
                        <span>{p}</span>
                        <button
                          type="button"
                          onClick={() => setPersonality(personality.filter((_, idx) => idx !== i))}
                          className="hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  核心内在驱动力与执念（Why）
                </label>
                <input
                  type="text"
                  value={motivation}
                  onChange={(e) => setMotivation(e.target.value)}
                  placeholder="驱动该角色不顾一切采取行动的终极欲望或恐惧..."
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  致命弱点或性格缺陷
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={weaknessInput}
                    onChange={(e) => setWeaknessInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddWeakness();
                      }
                    }}
                    placeholder="输入弱点标签回车添加，如：重度旧伤反噬、极度傲慢"
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handleAddWeakness}
                    className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium rounded-xl transition cursor-pointer"
                  >
                    添加
                  </button>
                </div>
                {weaknesses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {weaknesses.map((w, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/40 text-[11px]"
                      >
                        <span>{w}</span>
                        <button
                          type="button"
                          onClick={() => setWeaknesses(weaknesses.filter((_, idx) => idx !== i))}
                          className="hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  背景身世与过往渊源
                </label>
                <textarea
                  rows={3}
                  value={backstory}
                  onChange={(e) => setBackstory(e.target.value)}
                  placeholder="交待角色的成长经历、曾遭遇的重大转折事件与隐秘渊源..."
                  className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent transition leading-relaxed resize-none"
                />
              </div>
            </div>
          )}

          {/* Tab 4: 能力与禁忌 */}
          {activeTab === 'abilities' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    <span>招式与特殊能力列表</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddAbility}
                    className="text-[11px] text-accent hover:underline font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>新增能力</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {abilities.map((ab, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-zinc-50 dark:bg-zinc-850/60 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2 relative"
                    >
                      <button
                        type="button"
                        onClick={() => handleRemoveAbility(idx)}
                        className="absolute top-2 right-2 p-1 text-zinc-400 hover:text-rose-500 transition cursor-pointer"
                        title="删除该能力"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="text"
                        value={ab.name}
                        onChange={(e) => handleUpdateAbility(idx, 'name', e.target.value)}
                        placeholder="能力或招式名称，如：断水剑诀"
                        className="w-4/5 px-2.5 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:outline-hidden focus:border-accent"
                      />
                      <textarea
                        rows={2}
                        value={ab.description}
                        onChange={(e) => handleUpdateAbility(idx, 'description', e.target.value)}
                        placeholder="描述该能力的效果、消耗与代价..."
                        className="w-full p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 focus:outline-hidden focus:border-accent resize-none"
                      />
                    </div>
                  ))}
                  {abilities.length === 0 && (
                    <div className="p-4 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                      暂无特殊能力配置，点击右上角【新增能力】添加
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                  <span>行为红线与能力禁忌</span>
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={constraintInput}
                    onChange={(e) => setConstraintInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddConstraint();
                      }
                    }}
                    placeholder="输入行为红线回车添加，如：不可滥杀无辜、月圆之夜真气滞涩"
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handleAddConstraint}
                    className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium rounded-xl transition cursor-pointer"
                  >
                    添加
                  </button>
                </div>
                {constraints.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {constraints.map((c, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40 text-[11px]"
                      >
                        <span>{c}</span>
                        <button
                          type="button"
                          onClick={() => setConstraints(constraints.filter((_, idx) => idx !== i))}
                          className="hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          </div>
          {/* 底部操作工具栏 */}
          <div className="record-footer">
            <div>
              {isEditing && (
                showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-rose-500 font-medium">确认删除此角色？</span>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="px-2.5 py-1 bg-rose-500 text-white text-xs font-medium rounded-lg hover:bg-rose-600 transition cursor-pointer"
                    >
                      确认
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="px-2 py-1 text-zinc-500 text-xs hover:underline cursor-pointer"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>删除角色</span>
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={closeCharacterModal}
                className="btn-secondary h-9 px-4 text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary h-9 px-4 text-sm flex items-center gap-1.5 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isEditing ? '保存修改' : '保存人物'}</span>
              </button>
            </div>
          </div>
        </form>
        </>}
      </div>
    </div>
  );
};
