// ============================================================================
// Archilore — 场景与地理空间工坊 (Location Modal)
// 地点档案：感官细节、外观描述、就近操作与 AI 起草
// ============================================================================

import React, { useState, useEffect } from 'react';
import {
  type LucideIcon,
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
  Loader2,
  Tag,
} from 'lucide-react';
import { useLocationStore } from '../../stores/location.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
import { NarrativeIdeaForm } from '../common/NarrativeIdeaForm';
import { InPlaceNameHelper } from '../naming/InPlaceNameHelper';
import type { Location, LocationType, LoreScope } from '@shared/types/index.js';

const TYPE_OPTIONS: Array<{ value: LocationType; label: string; desc: string; icon: LucideIcon }> = [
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

  const [name, setName] = useState('');
  const [type, setType] = useState<LocationType>('landmark');
  const [scope, setScope] = useState<LoreScope>('project');
  const [contextMode, setContextMode] = useState<'always' | 'auto' | 'never'>('auto');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [visualAnchorPrompt, setVisualAnchorPrompt] = useState('');
  const [factions, setFactions] = useState<string[]>([]);
  const [factionInput, setFactionInput] = useState('');
  const [rules, setRules] = useState<string[]>([]);
  const [ruleInput, setRuleInput] = useState('');

  const [stage, setStage] = useState<'idea' | 'review'>('idea');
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
      setContextMode(editingLocation.contextMode ?? 'auto');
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
    setStage(editingLocation?.name ? 'review' : 'idea');
    setShowDeleteConfirm(false);
  }, [isLocationModalOpen, editingLocation]);

  const dialogRef = useDialog(isLocationModalOpen, closeLocationModal);

  useEffect(() => {
    if (isLocationModalOpen && stage === 'review') {
      dialogRef.current?.querySelector<HTMLInputElement>('#location-name')?.focus();
    }
  }, [isLocationModalOpen, stage, dialogRef]);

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

  // 复制参考词
  const handleCopyPrompt = () => {
    if (!visualAnchorPrompt) return;
    navigator.clipboard.writeText(visualAnchorPrompt);
    setIsCopiedPrompt(true);
    setTimeout(() => setIsCopiedPrompt(false), 2000);
    showToast('插画参考词已复制', 'success');
  };

  const applyDraft = (draft: Partial<Location>) => {
    setName(draft.name || name);
    setType(draft.type || type);
    setSummary(draft.summary || summary);
    setDescription(draft.description || description);
    setVisualAnchorPrompt(draft.visualAnchorPrompt || visualAnchorPrompt);
    setFactions(draft.factions || factions);
    setRules(draft.rules || rules);
    setStage('review');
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
    if (!currentProject) return;

    setIsSubmitting(true);
    try {
      const payload: Partial<Location> & { projectId: string; scope: LoreScope } = {
        projectId: currentProject.id,
        name: name.trim(),
        type,
        // 单本书没有共享范围可选
        scope: currentProject.seriesId ? scope : 'project',
        contextMode,
        summary: summary.trim(),
        description: description.trim(),
        visualAnchorPrompt: visualAnchorPrompt.trim(),
        factions,
        rules,
      };

      if (isEditing && editingLocation?.id) {
        const saved = await updateLocation(editingLocation.id, payload);
        if (!saved) return;
      } else {
        const saved = await createLocation(payload);
        if (!saved) return;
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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-dialog-title"
        tabIndex={-1}
        className="studio-dialog record-dialog w-full max-w-xl max-h-[calc(100dvh-32px)] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex shrink-0 items-start justify-between px-6 py-5 gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--world-tint)] text-[var(--world-ink)] flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h2 id="location-dialog-title" className="text-lg font-semibold text-[var(--label)]">
                {isEditing ? `编辑地点：${editingLocation?.name}` : '新增地点'}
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
              onClick={closeLocationModal}
              aria-label="关闭"
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {stage === 'idea' ? <NarrativeIdeaForm
          key={currentProject?.id}
          subject="地点" initialPrompt={[name, summary].filter(Boolean).join('，')}
          manualLabel={name || summary ? '返回草案' : '自己填写'}
          placeholder="例如：一座每逢退潮才出现的集市，来客必须用记忆交换货物"
          generate={async (prompt, provider, modelId) => {
            if (!currentProject) throw new Error('请先打开作品');
            const request = name || summary ? JSON.stringify({ instruction: prompt, currentDraft: { name, type, summary, description, visualAnchorPrompt, factions, rules } }) : prompt;
            const result = await window.api.agent.generateLocation({ projectId: currentProject.id, prompt: request, provider, modelId });
            if (result.usedFallback) throw new Error(result.fallbackReason || '模型暂时不可用，请重试');
            return result.proposal;
          }}
          onDraft={applyDraft} onManual={() => setStage('review')}
        /> : <>
        {/* 表单内容区 */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="record-body space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="location-name" className="text-sm font-medium">地点名字</label>
              <InPlaceNameHelper category="location" hint={summary} onSelect={setName} />
            </div>
            <input id="location-name" data-autofocus required value={name} onChange={(e) => setName(e.target.value)}
              placeholder="故事会在哪里发生？" className="studio-input w-full" />
          </div>
          <div>
            <label htmlFor="location-summary" className="block text-sm font-medium mb-1.5">一句介绍（可选）</label>
            <input id="location-summary" value={summary} onChange={(e) => setSummary(e.target.value)}
              placeholder="例如：每天黄昏亮起灯光的旧灯塔" className="studio-input w-full" />
          </div>
          <details className="record-details">
            <summary>更多地点信息（可选）</summary>
            <div className="space-y-4 pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="location-type" className="block text-xs font-medium mb-1.5">地点类型</label>
                  <select id="location-type" value={type} onChange={(e) => setType(e.target.value as LocationType)} className="studio-input w-full">
                    {TYPE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                </div>
                  <div>
                  <label htmlFor="location-context" className="block text-xs font-medium mb-1.5">AI 带入</label>
                  <select id="location-context" value={contextMode} onChange={(e) => setContextMode(e.target.value as 'always' | 'auto' | 'never')} className="studio-input w-full">
                    <option value="auto">提到时带上</option>
                    <option value="always">总是带上</option>
                    <option value="never">从不带上</option>
                  </select>
                </div>
                {currentProject?.seriesId && (
                  <div>
                    <label htmlFor="location-scope" className="block text-xs font-medium mb-1.5">资料用于</label>
                    <select id="location-scope" value={scope} onChange={(e) => setScope(e.target.value === 'series' ? 'series' : 'project')} className="studio-input w-full">
                      <option value="project">仅这本书</option>
                      <option value="series">系列里的书都能用</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  环境描写
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="这里能看到、听到、闻到什么？"
                  className="w-full p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent transition leading-relaxed resize-none"
                />
              </div>

              {/* 生图锚点 Prompt */}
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
                  记下构图、光线和画风，之后可以复制到生图工具中作为参考。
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
                      className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent"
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
                    <span>此地规则与禁忌</span>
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
                      className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-accent"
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

            </div>
          </details>

          </div>
          {/* 底部操作工具栏 */}
          <div className="record-footer">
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

              {activeNode && isEditing && (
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
                <span>{isEditing ? '保存修改' : '保存地点'}</span>
              </button>
            </div>
          </div>
        </form>
        </>}
      </div>
    </div>
  );
};
