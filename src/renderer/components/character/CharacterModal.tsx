// ============================================================================
// Archilore — 人物档案与设定工坊 (Character Modal)
// 遵循 Refactoring UI 原则构建：层级清晰、呼吸感充足、就近操作与 AI 智能润色
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  BookOpen,
  Globe,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import { InPlaceNameHelper } from '../naming/InPlaceNameHelper';
import type { Character, CharacterRole, Ability } from '@shared/types/index.js';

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
  const { activeProvider, activeModelId } = useAgentStore();

  const [name, setName] = useState('');
  const [aliases, setAliases] = useState<string[]>([]);
  const [aliasInput, setAliasInput] = useState('');
  const [role, setRole] = useState<CharacterRole>('supporting');
  const [scope, setScope] = useState<'project' | 'universe'>('project');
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
  const [isAiPolishing, setIsAiPolishing] = useState(false);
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
    setShowDeleteConfirm(false);
  }, [isCharacterModalOpen, editingCharacter]);

  // Escape 键快速关闭
  useEffect(() => {
    if (!isCharacterModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCharacterModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCharacterModalOpen, closeCharacterModal]);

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
    showToast('生图锚点 Prompt 已复制到剪贴板', 'success');
  };

  // AI 智能润色补全人物
  const handleAiPolish = async () => {
    if (!currentProject) return;
    setIsAiPolishing(true);
    try {
      const hint = [
        name ? `角色名：${name}` : '',
        summary ? `定位：${summary}` : '',
        appearance ? `现有外貌：${appearance}` : '',
        personality.length > 0 ? `性格：${personality.join('、')}` : '',
        motivation ? `核心动机：${motivation}` : '',
      ]
        .filter(Boolean)
        .join('，');

      const res = await window.api.agent.generateCharacter({
        projectId: currentProject.id,
        prompt: hint || '请根据现有世界观设计一个特色人物',
        provider: activeProvider,
        modelId: activeModelId,
      });

      if (res && res.proposal) {
        const p = res.proposal;
        if (!name && p.name) setName(p.name);
        if (!summary && p.summary) setSummary(p.summary);
        if (p.appearance) setAppearance(p.appearance);
        if (p.visualAnchorPrompt) setVisualAnchorPrompt(p.visualAnchorPrompt);
        if (p.personality && p.personality.length > 0) {
          setPersonality(Array.from(new Set([...personality, ...p.personality])));
        }
        if (!backstory && p.backstory) setBackstory(p.backstory);
        if (!motivation && p.motivation) setMotivation(p.motivation);
        if (p.weaknesses && p.weaknesses.length > 0) {
          setWeaknesses(Array.from(new Set([...weaknesses, ...p.weaknesses])));
        }
        if (p.abilities && p.abilities.length > 0 && abilities.length === 0) {
          setAbilities(p.abilities);
        }
        showToast('AI 已成功补全人物人设与生图锚点', 'success');
      }
    } catch (err) {
      console.error('AI polish character failed:', err);
      showToast('AI 补全人物失败，请稍后重试', 'error');
    } finally {
      setIsAiPolishing(false);
    }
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
      const payload: Partial<Character> & { scope: 'project' | 'universe' } = {
        name: name.trim(),
        aliases,
        role,
        scope,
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
        await createCharacter(payload);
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
        className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#5671CB]/10 text-[#5671CB] flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isEditing ? `编辑角色：${editingCharacter?.name}` : '设计全新人物档案'}
              </h2>
              <p className="text-[11px] text-zinc-500">
                构建具有立体灵魂、清晰动机与跨模态生图一致性的角色设定
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAiPolish}
              disabled={isAiPolishing}
              className="px-2.5 py-1 text-xs font-medium text-[#5671CB] bg-[#5671CB]/10 hover:bg-[#5671CB]/20 rounded-lg flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              title="根据现有信息，由 AI 自动推演并补全高契合度的人设细节与生图锚点"
            >
              {isAiPolishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isAiPolishing ? 'AI 构想中...' : 'AI 补全人设'}</span>
            </button>

            <button
              type="button"
              onClick={closeCharacterModal}
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 标签栏导航 */}
        <div className="flex items-center px-6 border-b border-zinc-100 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('basic')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'basic'
                ? 'border-[#5671CB] text-[#5671CB]'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            基础身份
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('visual')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'visual'
                ? 'border-[#5671CB] text-[#5671CB]'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            体貌与生图锚点
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('psychology')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'psychology'
                ? 'border-[#5671CB] text-[#5671CB]'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            性格与动机
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('abilities')}
            className={`py-2.5 px-3 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'abilities'
                ? 'border-[#5671CB] text-[#5671CB]'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            能力与禁忌
          </button>
        </div>

        {/* 表单内容区 */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Tab 1: 基础身份 */}
          {activeTab === 'basic' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      角色姓名 <span className="text-rose-500">*</span>
                    </label>
                    <InPlaceNameHelper
                      category="character"
                      hint={summary || (role === 'protagonist' ? '主角' : role === 'antagonist' ? '反派' : '配角')}
                      onSelect={(suggestedName) => setName(suggestedName)}
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="如：苏格拉底、沈青霜"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    角色定位
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as CharacterRole)}
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} — {opt.desc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  共享作用域
                </label>
                <div className="flex gap-3">
                  <label
                    onClick={() => setScope('project')}
                    className={`flex-1 flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                      scope === 'project'
                        ? 'border-[#5671CB] bg-[#5671CB]/5 text-[#5671CB] font-semibold'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <div>
                      <div>📖 本作专属角色</div>
                      <div className="text-[10px] text-zinc-400 font-normal">仅在当前作品故事中出场</div>
                    </div>
                  </label>

                  <label
                    onClick={() => setScope('universe')}
                    className={`flex-1 flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                      scope === 'universe'
                        ? 'border-[#5671CB] bg-[#5671CB]/5 text-[#5671CB] font-semibold'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <div>
                      <div>🌌 宇宙母体共享角色</div>
                      <div className="text-[10px] text-zinc-400 font-normal">本 IP 宇宙所有系列作品跨书共享</div>
                    </div>
                  </label>
                </div>
              </div>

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
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB]"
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

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  一句话身份定位
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="如：身负师门重托、孤身游走在黑白两道边界的冷峻剑士"
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
                />
              </div>
            </div>
          )}

          {/* Tab 2: 体貌与生图锚点 */}
          {activeTab === 'visual' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  外貌体态与服饰特征（自然语言白描）
                </label>
                <textarea
                  rows={3}
                  value={appearance}
                  onChange={(e) => setAppearance(e.target.value)}
                  placeholder="描写角色的五官神态、身形骨相、常穿衣饰与标志性随身物品..."
                  className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition leading-relaxed resize-none"
                />
              </div>

              <div className="p-3.5 bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/40 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>跨模态 AI 生图专用视觉锚点 (Visual Anchor Prompt)</span>
                  </div>
                  {visualAnchorPrompt && (
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="text-[11px] text-purple-600 dark:text-purple-400 hover:text-purple-900 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      {isCopiedPrompt ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{isCopiedPrompt ? '已复制' : '复制英文 Prompt'}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  固定英文画风与人物特征关键词，保证在 Midjourney / Stable Diffusion / Flux 中跨章节生成的人物插画绝不崩脸换人。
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
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB]"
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
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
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
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB]"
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
                  className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition leading-relaxed resize-none"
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
                    className="text-[11px] text-[#5671CB] hover:underline font-medium flex items-center gap-1 cursor-pointer"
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
                        className="w-4/5 px-2.5 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:outline-hidden focus:border-[#5671CB]"
                      />
                      <textarea
                        rows={2}
                        value={ab.description}
                        onChange={(e) => handleUpdateAbility(idx, 'description', e.target.value)}
                        placeholder="描述该能力的效果、消耗与代价..."
                        className="w-full p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 focus:outline-hidden focus:border-[#5671CB] resize-none"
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
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB]"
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

          {/* 底部操作工具栏 */}
          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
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
                className="px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-medium text-white bg-[#5671CB] hover:bg-[#4860b8] rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isEditing ? '保存修改' : '创建角色'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
