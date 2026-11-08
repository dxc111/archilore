// ============================================================================
// Archilore — 地点资料 (Location Modal)
// 先写一句想法让 AI 起草，或自己填写；保存前作者核对
// ============================================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  type LucideIcon,
  X,
  MapPin,
  Sparkles,
  Copy,
  Check,
  Trash2,
  Building,
  TreePine,
  Castle,
  Layers,
  Loader2,
} from 'lucide-react';
import { useLocationStore } from '../../stores/location.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { showError, showToast } from '../../stores/toast.store';
import { NarrativeIdeaForm } from '../common/NarrativeIdeaForm';
import { InPlaceNameHelper } from '../naming/InPlaceNameHelper';
import { Button, Dialog, Field, Tag, type TagProps } from '../ui';
import type { Location, LocationType, LoreScope } from '@shared/types/index.js';

const TYPE_OPTIONS: Array<{ value: LocationType; label: string; desc: string; icon: LucideIcon }> = [
  { value: 'landmark', label: '城镇地标', desc: '城市、宗门、宫殿等聚居处', icon: Castle },
  { value: 'interior', label: '室内', desc: '殿堂、密室、茶馆、书房', icon: Building },
  { value: 'exterior', label: '野外', desc: '荒原、山崖、海岸、战场', icon: TreePine },
  { value: 'realm', label: '秘境', desc: '遗迹、异界或独立的小世界', icon: Layers },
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

  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isLocationModalOpen && stage === 'review') {
      nameRef.current?.focus();
    }
  }, [isLocationModalOpen, stage]);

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
    showToast('已复制外观描述', 'success');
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
      showToast(`已把「${activeNode.title}」的地点设为「${name.trim()}」`, 'success');
    } catch (err) {
      showError('设置本章地点', err);
    }
  };

  // 提交保存
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('先填写地点名字', 'warning');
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
    } catch (err) {
      showError('删除地点', err);
    }
  };

  return (
    <Dialog
      open={isLocationModalOpen}
      onClose={closeLocationModal}
      size="md"
      padded={false}
      title={isEditing ? `编辑地点：${editingLocation?.name}` : '新增地点'}
      description={stage === 'idea' ? '写一句想法，AI 会起草一份地点资料。' : isEditing ? undefined : '草案还没保存，改好后再保存。'}
      headerExtra={stage === 'review' && (
        <Button variant="tinted" size="sm" onClick={() => setStage('idea')}>
          <Sparkles />AI 调整
        </Button>
      )}
    >
      {stage === 'idea' ? <NarrativeIdeaForm
        key={currentProject?.id}
        subject="地点" initialPrompt={[name, summary].filter(Boolean).join('，')}
        manualLabel={name || summary ? '返回草案' : '自己填写'}
        placeholder="例如：一座每逢退潮才出现的集市，来客必须用记忆交换货物"
        generate={async (prompt, provider, modelId) => {
          if (!currentProject) throw new Error('先打开一本书');
          const request = name || summary ? JSON.stringify({ instruction: prompt, currentDraft: { name, type, summary, description, visualAnchorPrompt, factions, rules } }) : prompt;
          const result = await window.api.agent.generateLocation({ projectId: currentProject.id, prompt: request, provider, modelId });
          if (result.usedFallback) throw new Error(result.fallbackReason || '模型暂时不可用，请重试');
          return result.proposal;
        }}
        onDraft={applyDraft} onManual={() => setStage('review')}
      /> : (
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="ui-dialog-body space-y-6">
            <div className="ui-field">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="location-name" className="ui-label">地点名字</label>
                <InPlaceNameHelper category="location" hint={summary} onSelect={setName} />
              </div>
              <input id="location-name" ref={nameRef} data-autofocus required value={name} onChange={(e) => setName(e.target.value)}
                placeholder="故事会在哪里发生？" className={inputClass} />
            </div>
            <Field label="一句介绍（可选）" htmlFor="location-summary">
              <input id="location-summary" value={summary} onChange={(e) => setSummary(e.target.value)}
                placeholder="例如：每天黄昏亮起灯光的旧灯塔" className={inputClass} />
            </Field>
            <details className="record-details">
              <summary>更多地点信息（可选）</summary>
              <div className="space-y-6 pt-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="地点类型" htmlFor="location-type">
                    <select id="location-type" value={type} onChange={(e) => setType(e.target.value as LocationType)} className={selectClass}>
                      {TYPE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </Field>
                  <Field label="AI 带入" htmlFor="location-context">
                    <select id="location-context" value={contextMode} onChange={(e) => setContextMode(e.target.value as 'always' | 'auto' | 'never')} className={selectClass}>
                      <option value="auto">提到时带上</option>
                      <option value="always">总是带上</option>
                      <option value="never">从不带上</option>
                    </select>
                  </Field>
                  {currentProject?.seriesId && (
                    <Field label="共享范围" htmlFor="location-scope">
                      <select id="location-scope" value={scope} onChange={(e) => setScope(e.target.value === 'series' ? 'series' : 'project')} className={selectClass}>
                        <option value="project">仅本书</option>
                        <option value="series">系列里的书都能用</option>
                      </select>
                    </Field>
                  )}
                </div>
                <Field label="环境描写" htmlFor="location-description">
                  <textarea
                    id="location-description"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="这里能看到、听到、闻到什么？"
                    className="ui-textarea resize-none"
                  />
                </Field>

                {/* 外观描述 */}
                <div className="space-y-2 rounded-lg bg-[var(--fill-quaternary)] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="location-visual-anchor" className="ui-label">外观描述（可选）</label>
                    {visualAnchorPrompt && (
                      <Button variant="ghost" size="sm" onClick={handleCopyPrompt}>
                        {isCopiedPrompt ? <Check className="text-[var(--success)]" /> : <Copy />}
                        <span>{isCopiedPrompt ? '已复制' : '复制'}</span>
                      </Button>
                    )}
                  </div>
                  <p className="ui-hint">
                    给生图工具用的构图、光线和画风，可以直接复制。
                  </p>
                  <textarea
                    id="location-visual-anchor"
                    rows={2}
                    value={visualAnchorPrompt}
                    onChange={(e) => setVisualAnchorPrompt(e.target.value)}
                    placeholder="如：old lighthouse on a rocky shore, low tide, grey fog, dusk"
                    className="ui-textarea ui-input--mono min-h-0 resize-none"
                  />
                </div>

                {/* 势力与此地规则 */}
                <div className="grid grid-cols-2 gap-4">
                  <ChipField
                    id="location-factions"
                    label="常驻势力与人群"
                    value={factionInput}
                    onChange={setFactionInput}
                    onAdd={handleAddFaction}
                    placeholder="如：黑市商会、流亡修士"
                    items={factions}
                    onRemove={(index) => setFactions(factions.filter((_, idx) => idx !== index))}
                  />
                  <ChipField
                    id="location-rules"
                    label="此地规则"
                    value={ruleInput}
                    onChange={setRuleInput}
                    onAdd={handleAddRule}
                    placeholder="如：涨潮前必须离开、不能点明火"
                    items={rules}
                    onRemove={(index) => setRules(rules.filter((_, idx) => idx !== index))}
                  />
                </div>
              </div>
            </details>
          </div>

          {/* 底部操作区 */}
          <div className="ui-dialog-footer ui-dialog-footer--between">
            <div className="flex items-center gap-2">
              {isEditing && (
                showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-medium text-[var(--danger-ink)]">删除这个地点？</span>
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
                    <span>删除地点</span>
                  </Button>
                )
              )}

              {activeNode && isEditing && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSetToCurrentChapter}
                  title="把这里设为正在写的这一章的地点"
                >
                  <MapPin />
                  <span>设为本章地点</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={closeLocationModal}>取消</Button>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                <span>{isEditing ? '保存修改' : '保存地点'}</span>
              </Button>
            </div>
          </div>
        </form>
      )}
    </Dialog>
  );
};
