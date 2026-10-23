// ============================================================================
// Archilore — 场景与地理空间工坊 (Location Modal)
// 遵循 Refactoring UI 原则构建：感官细节、生图锚点锁定、就近操作与 AI 智能润色
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  MapPin,
  Sparkles,
  Copy,
  Check,
  Plus,
  Trash2,
  ShieldAlert,
  Compass,
  Building,
  TreePine,
  Castle,
  Layers,
  BookOpen,
  Globe,
  Loader2,
  Tag,
} from 'lucide-react';
import { useLocationStore } from '../../stores/location.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import { InPlaceNameHelper } from '../naming/InPlaceNameHelper';
import type { Location, LocationType } from '@shared/types/index.js';

const TYPE_OPTIONS: Array<{ value: LocationType; label: string; desc: string; icon: any }> = [
  { value: 'landmark', label: '地标据点', desc: '城邦、宗门、宫殿或繁华聚集区', icon: Castle },
  { value: 'interior', label: '室内空间', desc: '殿堂、密室、茶肆、书斋或地底据点', icon: Building },
  { value: 'exterior', label: '旷野险境', desc: '荒原、绝壁、战场、深渊或山峦', icon: TreePine },
  { value: 'realm', label: '秘境位面', desc: '异度空间、古遗迹、太虚或小世界', icon: Layers },
];

export const LocationModal: React.FC = () => {
  const {
    isLocationModalOpen,
    editingLocation,
    closeLocationModal,
    createLocation,
    updateLocation,
    deleteLocation,
  } = useLocationStore();
  const { currentProject } = useProjectStore();
  const { activeNode, updateNode } = useOutlineStore();
  const { activeProvider, activeModelId } = useAgentStore();

  const [name, setName] = useState('');
  const [type, setType] = useState<LocationType>('landmark');
  const [scope, setScope] = useState<'project' | 'universe'>('project');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [visualAnchorPrompt, setVisualAnchorPrompt] = useState('');
  const [factions, setFactions] = useState<string[]>([]);
  const [factionInput, setFactionInput] = useState('');
  const [rules, setRules] = useState<string[]>([]);
  const [ruleInput, setRuleInput] = useState('');

  const [isAiPolishing, setIsAiPolishing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCopiedPrompt, setIsCopiedPrompt] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isEditing = Boolean(editingLocation && editingLocation.id);

  useEffect(() => {
    if (!isLocationModalOpen) return;

    if (editingLocation) {
      setName(editingLocation.name || '');
      setType(editingLocation.type || 'landmark');
      setScope(editingLocation.scope || 'project');
      setSummary(editingLocation.summary || '');
      setDescription(editingLocation.description || '');
      setVisualAnchorPrompt(editingLocation.visualAnchorPrompt || '');
      setFactions(editingLocation.factions || []);
      setRules(editingLocation.rules || []);
    } else {
      setName('');
      setType('landmark');
      setScope('project');
      setSummary('');
      setDescription('');
      setVisualAnchorPrompt('');
      setFactions([]);
      setRules([]);
    }
    setShowDeleteConfirm(false);
  }, [isLocationModalOpen, editingLocation]);

  // Escape 键快速关闭
  useEffect(() => {
    if (!isLocationModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLocationModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocationModalOpen, closeLocationModal]);

  if (!isLocationModalOpen) return null;

  // 势力添加
  const handleAddFaction = () => {
    const trimmed = factionInput.trim();
    if (trimmed && !factions.includes(trimmed)) {
      setFactions([...factions, trimmed]);
      setFactionInput('');
    }
  };

  // 规则禁忌添加
  const handleAddRule = () => {
    const trimmed = ruleInput.trim();
    if (trimmed && !rules.includes(trimmed)) {
      setRules([...rules, trimmed]);
      setRuleInput('');
    }
  };

  // 复制英文 Prompt
  const handleCopyPrompt = () => {
    if (!visualAnchorPrompt) return;
    navigator.clipboard.writeText(visualAnchorPrompt);
    setIsCopiedPrompt(true);
    setTimeout(() => setIsCopiedPrompt(false), 2000);
    showToast('生图锚点 Prompt 已复制到剪贴板', 'success');
  };

  // AI 智能丰富场景
  const handleAiPolish = async () => {
    if (!currentProject) return;
    setIsAiPolishing(true);
    try {
      const hint = [
        name ? `场景名：${name}` : '',
        summary ? `定位：${summary}` : '',
        description ? `现有描写：${description}` : '',
      ]
        .filter(Boolean)
        .join('，');

      const res = await window.api.agent.generateLocation({
        projectId: currentProject.id,
        prompt: hint || '请根据现有世界观设计一个特色场景',
        provider: activeProvider,
        modelId: activeModelId,
      });

      if (res && res.proposal) {
        const p = res.proposal;
        if (!name && p.name) setName(p.name);
        if (p.type) setType(p.type);
        if (!summary && p.summary) setSummary(p.summary);
        if (p.description) setDescription(p.description);
        if (p.visualAnchorPrompt) setVisualAnchorPrompt(p.visualAnchorPrompt);
        if (p.factions && p.factions.length > 0) {
          setFactions(Array.from(new Set([...factions, ...p.factions])));
        }
        if (p.rules && p.rules.length > 0) {
          setRules(Array.from(new Set([...rules, ...p.rules])));
        }
        showToast('AI 已成功丰富场景感官描写与生图锚点', 'success');
      }
    } catch (err) {
      console.error('AI polish location failed:', err);
      showToast('AI 补全场景失败，请稍后重试', 'error');
    } finally {
      setIsAiPolishing(false);
    }
  };

  // 设为当前章节地点
  const handleSetToCurrentChapter = async () => {
    if (!currentProject || !activeNode || !name.trim()) return;
    try {
      await updateNode(activeNode.id, {
        projectId: currentProject.id,
        location: name.trim(),
      });
      showToast(`已将当前章节【${activeNode.title}】的地点设为【${name.trim()}】`, 'success');
    } catch {
      showToast('设置章节地点失败', 'error');
    }
  };

  // 提交保存
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('请填写场景地点名称', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<Location> & { scope: 'project' | 'universe' } = {
        projectId: currentProject?.id,
        name: name.trim(),
        type,
        scope,
        summary: summary.trim(),
        description: description.trim(),
        visualAnchorPrompt: visualAnchorPrompt.trim(),
        factions,
        rules,
      };

      if (isEditing && editingLocation?.id) {
        await updateLocation(editingLocation.id, payload);
      } else {
        await createLocation(payload);
      }
      closeLocationModal();
    } catch (err) {
      console.error('Save location error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 删除场景
  const handleDelete = async () => {
    if (!editingLocation?.id) return;
    try {
      await deleteLocation(editingLocation.id);
      closeLocationModal();
    } catch {
      showToast('删除场景失败', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={closeLocationModal}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isEditing ? `编辑场景：${editingLocation?.name}` : '构想全新空间与地点'}
              </h2>
              <p className="text-[11px] text-zinc-500">
                构建具有感官细节、地理约束与画风一致性的世界空间与舞台
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAiPolish}
              disabled={isAiPolishing}
              className="px-2.5 py-1 text-xs font-medium text-teal-600 dark:text-teal-400 bg-teal-500/10 hover:bg-teal-500/20 rounded-lg flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              title="根据现有信息，由 AI 自动丰富感官细节与场景生图锚点"
            >
              {isAiPolishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isAiPolishing ? 'AI 构想中...' : 'AI 丰富场景'}</span>
            </button>

            <button
              type="button"
              onClick={closeLocationModal}
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 表单内容区 */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  场景/地点名称 <span className="text-rose-500">*</span>
                </label>
                <InPlaceNameHelper
                  category="location"
                  hint={summary || (type === 'landmark' ? '地标据点' : type === 'exterior' ? '旷野险境' : type === 'realm' ? '秘境位面' : '室内空间')}
                  tier={type === 'realm' ? '小世界/位面' : undefined}
                  onSelect={(suggestedName) => setName(suggestedName)}
                />
              </div>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：断剑峰、第七号地下黑市、栖云古渡"
                className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                场景类型
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as LocationType)}
                className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
              >
                {TYPE_OPTIONS.map((opt) => (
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
                  <div>📖 本作专属场景</div>
                  <div className="text-[10px] text-zinc-400 font-normal">仅在当前作品故事中生效</div>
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
                  <div>🌌 宇宙母体共享场景</div>
                  <div className="text-[10px] text-zinc-400 font-normal">如宇宙主城、圣山等跨书通用地理</div>
                </div>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              一句话空间定位
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="如：横跨天堑巨渊的废弃浮空渡口，常年笼罩在不散的青霭与电芒之中"
              className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              细腻感官环境描写（光影、色彩、气味、声音与建筑地貌）
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="细腻描写此处的视觉光影变化、空气温度、微风中的特殊气味、回荡的声音声效，以及建筑材质与地貌轮廓。AI 伴写助手将根据这段环境描写实时渲染在场氛围..."
              className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition leading-relaxed resize-none"
            />
          </div>

          {/* 生图锚点 Prompt */}
          <div className="p-3.5 bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/40 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>跨模态 AI 生图专用场景视觉锚点 (Visual Anchor Prompt)</span>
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
              用于生成该场景概念插画的英文关键词。固定环境构图、光影材质与色调，保证场景跨模态一致性。
            </p>
            <textarea
              rows={2}
              value={visualAnchorPrompt}
              onChange={(e) => setVisualAnchorPrompt(e.target.value)}
              placeholder="如: ancient floating ferry dock, broken bronze chains connecting celestial floating rocks, eerie blue phosphorescent mist, stormy overcast sky, epic depth, cinematic fantasy concept art, 8k"
              className="w-full p-2.5 bg-white dark:bg-zinc-900 font-mono text-xs text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-800/60 rounded-lg focus:outline-hidden focus:border-purple-500 resize-none leading-relaxed"
            />
          </div>

          {/* 势力标签与场景规则 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                归属势力与常驻群体
              </label>
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="text"
                  value={factionInput}
                  onChange={(e) => setFactionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddFaction();
                    }
                  }}
                  placeholder="如：黑市商会、流亡修士"
                  className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB]"
                />
                <button
                  type="button"
                  onClick={handleAddFaction}
                  className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium rounded-xl transition cursor-pointer"
                >
                  添加
                </button>
              </div>
              {factions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {factions.map((f, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[11px]"
                    >
                      <span>{f}</span>
                      <button
                        type="button"
                        onClick={() => setFactions(factions.filter((_, idx) => idx !== i))}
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
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                <span>场景特殊铁律与禁忌</span>
              </label>
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="text"
                  value={ruleInput}
                  onChange={(e) => setRuleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddRule();
                    }
                  }}
                  placeholder="如：暴雨期禁止御剑、不可动明火"
                  className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB]"
                />
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium rounded-xl transition cursor-pointer"
                >
                  添加
                </button>
              </div>
              {rules.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {rules.map((r, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/40 text-[11px]"
                    >
                      <span>{r}</span>
                      <button
                        type="button"
                        onClick={() => setRules(rules.filter((_, idx) => idx !== i))}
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

          {/* 底部操作工具栏 */}
          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isEditing && (
                showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-rose-500 font-medium">确认删除此场景？</span>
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
                    <span>删除场景</span>
                  </button>
                )
              )}

              {activeNode && (
                <button
                  type="button"
                  onClick={handleSetToCurrentChapter}
                  className="px-2.5 py-1.5 text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 rounded-lg transition flex items-center gap-1 cursor-pointer"
                  title="将本场景直接设为当前正在编辑章节的发生地点"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>设为本章地点</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={closeLocationModal}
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
                <span>{isEditing ? '保存修改' : '创建场景'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
