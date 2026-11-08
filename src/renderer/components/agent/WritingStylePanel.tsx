// ============================================================================
// Archilore — 文风与人称浮层 (WritingStylePanel)
// 严格遵循 Steve Schoger & Adam Wathan《Refactoring UI》交互与视觉原则：
// 1. 告别边框超载 (Avoid Border Overload)：剔除多重嵌套线框，用微色差与自然留白划分层级
// 2. 渐进式呈现 (Progressive Disclosure)：流派与人称点选即生效；基调与禁用套话折叠
// 3. 告别色彩噪音：平息大红警告色，使用温和中性灰阶，主色聚焦 Iris 理智蓝 (#5671CB)
// 4. 浮层绝不破坏布局：悬浮于伴写面板胶囊下方，点击外部或 Esc 即刻自闭，不遮挡正文与对话流
// ============================================================================

import React, { useState, useEffect, useMemo, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  ChevronDown,
  RotateCcw,
  Sliders,
  X,
  BookOpen,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import { useSeriesStore } from '../../stores/series.store';
import { useProjectStore } from '../../stores/project.store';
import { bookPov, bookWritingStyle } from '@shared/manuscript-rules';
import { showError, showToast } from '../../stores/toast.store';
import { STYLE_PRESETS } from '@shared/style-presets';
import { Button, IconButton, Tag } from '../ui';
import type { WritingStyleProfile } from '@shared/types/index.js';

interface WritingStylePanelProps {
  isOpen: boolean;
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  className?: string;
}

// 默认文风：自洽白描。基调第一段「自洽白描」也是伴写面板胶囊上的名字
export const DEFAULT_BOOK_STYLE: WritingStyleProfile = {
  pov: 'third_limited',
  tone: '自洽白描，写实，不用套话和空泛的形容',
  cadence: 'balanced',
  deAiRigor: 'strict',
  bannedClichés: [
    '嘴角勾起一抹弧度',
    '深吸一口气',
    '眼神中闪过一丝复杂',
    '天地为之一滞',
    '倒吸一口凉气',
  ],
  customStylePrompt: '',
};

// 预设流派精简列表 (包含默认自洽白描 + 4 大经典流派)
interface DisplayPreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  profile: WritingStyleProfile;
}

const ALL_PRESETS: DisplayPreset[] = [
  {
    id: 'default-realistic',
    name: '自洽白描（默认）',
    badge: '写实 · 少套话',
    description: '重动作和细节的白描，少用套话，适合多数长篇。',
    profile: { ...DEFAULT_BOOK_STYLE },
  },
  ...STYLE_PRESETS.map((p) => ({
    id: p.id,
    name: p.name.replace(/流$/, ''),
    badge: p.badge,
    description: p.description,
    profile: p.profile,
  })),
];

export const WritingStylePanel: React.FC<WritingStylePanelProps> = ({
  isOpen,
  anchorRef,
  onClose,
  className = '',
}) => {
  const containerRef = useDialog(isOpen, onClose, anchorRef);
  const panelStyle = useAnchoredPopup(isOpen, anchorRef, containerRef, { width: 295 });
  const { series, updateSeries } = useSeriesStore();
  const { currentProject, updateProject } = useProjectStore();

  // 单本书的文风存在书上；属于系列时改的是系列文风，人称始终存在书上。
  const owningSeries = useMemo(
    () => (currentProject?.seriesId ? series.find((item) => item.id === currentProject.seriesId) : undefined),
    [series, currentProject?.seriesId]
  );

  const [currentStyle, setCurrentStyle] = useState<WritingStyleProfile>(DEFAULT_BOOK_STYLE);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newBannedCliché, setNewBannedCliché] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 加载这本书实际使用的文风
  useEffect(() => {
    if (!currentProject) return;
    const style = bookWritingStyle(currentProject, series);
    setCurrentStyle({
      pov: bookPov(style.pov, undefined),
      tone: style.tone || DEFAULT_BOOK_STYLE.tone,
      cadence: style.cadence || DEFAULT_BOOK_STYLE.cadence,
      deAiRigor: style.deAiRigor || DEFAULT_BOOK_STYLE.deAiRigor,
      bannedClichés: Array.isArray(style.bannedClichés)
        ? style.bannedClichés
        : [...DEFAULT_BOOK_STYLE.bannedClichés],
      customStylePrompt: style.customStylePrompt || '',
    });
  }, [owningSeries?.id, owningSeries?.settings, currentProject?.id, currentProject?.settings, series, isOpen]);

  // 点击外部及按下 Escape 键自闭
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node) && !anchorRef.current?.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose, anchorRef, containerRef]);

  // 单次点击即刻保存：属于系列时写系列文风，否则写这本书的文风
  const persistStyle = async (newStyle: WritingStyleProfile, toastMsg?: string) => {
    if (!currentProject) return;
    setCurrentStyle(newStyle);
    try {
      if (owningSeries) {
        const seriesSettings = owningSeries.settings || {};
        const { pov: _bookPov, ...shared } = newStyle;
        await updateSeries(owningSeries.id, {
          settings: { ...seriesSettings, writingStyle: { ...seriesSettings.writingStyle, ...shared } },
        });
      } else {
        const settings = currentProject.settings;
        await updateProject(currentProject.id, {
          settings: { ...settings, writingStyle: { ...(settings.writingStyle || {}), ...newStyle } },
        });
      }
      if (toastMsg) {
        showToast(toastMsg, 'info');
      }
    } catch (err: unknown) {
      showError('保存文风', err);
    }
  };

  // 1. 快速切换流派预设
  const handleSelectPreset = (preset: DisplayPreset) => {
    persistStyle(
      {
        ...preset.profile,
        // 保留用户原本选定的视角 POV，不强行覆盖
        pov: currentStyle.pov,
      },
      `已切换为「${preset.name}」`
    );
  };

  // 2. 切换叙事视角 (POV)
  const handleSelectPov = async (pov: 'third_limited' | 'third_omniscient' | 'first_person') => {
    const povLabels = {
      third_limited: '第三人称限知',
      third_omniscient: '第三人称全知',
      first_person: '第一人称',
    };
    if (!currentProject) {
      showToast('先打开一本书，再改这本书的人称', 'info');
      return;
    }
    const settings = currentProject.settings;
    await updateProject(currentProject.id, {
      settings: {
        ...settings,
        writingStyle: { ...(settings.writingStyle || {}), pov },
      },
    });
    setCurrentStyle({ ...currentStyle, pov });
    showToast(
      owningSeries
        ? `人称已改为${povLabels[pov]}，只影响这本书`
        : `人称已改为${povLabels[pov]}`,
      'info'
    );
  };

  // 3. 切换去 AI 味白描强度
  const handleSelectDeAi = (deAiRigor: 'strict' | 'standard' | 'off') => {
    const rigorLabels = {
      strict: '严格',
      standard: '标准',
      off: '宽松',
    };
    persistStyle({ ...currentStyle, deAiRigor }, `去 AI 味已设为「${rigorLabels[deAiRigor]}」`);
  };

  // 4. 添加禁忌词
  const handleAddBanned = () => {
    const trimmed = newBannedCliché.trim();
    if (!trimmed) return;
    if (!currentStyle.bannedClichés.includes(trimmed)) {
      const updated = {
        ...currentStyle,
        bannedClichés: [...currentStyle.bannedClichés, trimmed],
      };
      persistStyle(updated);
    }
    setNewBannedCliché('');
  };

  // 5. 移除禁忌词
  const handleRemoveBanned = (word: string) => {
    const updated = {
      ...currentStyle,
      bannedClichés: currentStyle.bannedClichés.filter((c) => c !== word),
    };
    persistStyle(updated);
  };

  // 6. 保存深层自定义设置 (基调/提示词)
  const handleSaveCustom = async () => {
    setIsSaving(true);
    try {
      await persistStyle(
        {
          ...currentStyle,
          tone: currentStyle.tone.trim(),
          customStylePrompt: (currentStyle.customStylePrompt || '').trim(),
        },
        '已保存文风'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // 判断当前匹配哪个预设
  const activePresetId = useMemo(() => {
    const matched = ALL_PRESETS.find(
      (p) => p.profile.tone === currentStyle.tone || p.name === currentStyle.tone
    );
    return matched ? matched.id : null;
  }, [currentStyle.tone]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={containerRef}
          role="dialog"
          aria-label="文风与人称"
          style={panelStyle}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className={`ui-popover p-0 select-none overflow-hidden ${className}`}
        >
          {/* A. 顶栏：标题与重置/关闭 */}
          <div className="flex items-center justify-between gap-2 pl-4 pr-2 pt-2.5 pb-1">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: owningSeries?.color || 'var(--accent)' }}
              />
              <span className="ui-popover-title truncate">
                {owningSeries ? `系列《${owningSeries.name}》· 文风` : '这本书的文风'}
              </span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  persistStyle({ ...DEFAULT_BOOK_STYLE }, '已恢复默认文风')
                }
                className="px-2"
                title="恢复默认文风"
              >
                <RotateCcw />
                <span>重置</span>
              </Button>
              <IconButton label="关闭" size="sm" onClick={onClose}>
                <X />
              </IconButton>
            </div>
          </div>

          <div className="px-4 pt-2 pb-4 space-y-5 text-xs max-h-[72vh] overflow-y-auto">
            {/* B. 流派预设：浅底区分选中项，不加框 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <SectionLabel icon={<BookOpen />}>流派</SectionLabel>
                <span className="text-[11px] text-[var(--label-tertiary)]">点选即生效</span>
              </div>
              <div className="space-y-0.5 -mx-1.5">
                {ALL_PRESETS.map((preset) => {
                  const isSelected = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors flex items-center justify-between cursor-pointer group ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                          : 'text-[var(--label)] hover:bg-[var(--fill-tertiary)]'
                      }`}
                      title={preset.description}
                    >
                      <div className="truncate pr-2">
                        <div className="flex items-center gap-1.5 text-[12.5px] leading-tight">
                          <span>{preset.name}</span>
                        </div>
                        <div className="text-[11px] text-[var(--label-tertiary)] truncate mt-0.5">
                          {preset.badge}
                        </div>
                      </div>
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 text-accent-ink shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-30">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* C. 叙事视角 (POV) 分段控制 */}
            <div className="space-y-1.5">
              <SectionLabel icon={<Eye />}>人称</SectionLabel>
              <SegmentGroup
                items={[
                  { id: 'third_limited' as const, label: '限知视角' },
                  { id: 'third_omniscient' as const, label: '全知视角' },
                  { id: 'first_person' as const, label: '第一人称' },
                ]}
                value={currentStyle.pov}
                onSelect={(id) => handleSelectPov(id)}
              />
            </div>

            {/* D. 去 AI 味白描强度 */}
            <div className="space-y-1.5">
              <SectionLabel icon={<ShieldCheck />}>去 AI 味</SectionLabel>
              <SegmentGroup
                items={[
                  { id: 'strict' as const, label: '严格' },
                  { id: 'standard' as const, label: '标准' },
                  { id: 'off' as const, label: '宽松' },
                ]}
                value={currentStyle.deAiRigor}
                onSelect={(id) => handleSelectDeAi(id)}
              />
            </div>

            {/* E. 渐进式折叠：深层自定义与禁忌词 */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between py-1 text-xs text-[var(--label-secondary)] hover:text-[var(--label)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <Sliders className="w-3.5 h-3.5 text-[var(--label-tertiary)]" />
                  <span>基调与禁用套话</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[var(--label-tertiary)] transition-transform ${
                    showAdvanced ? 'rotate-180 text-accent-ink' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {showAdvanced && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-4 pt-3 overflow-hidden"
                  >
                    {/* 自定义基调描述 */}
                    <div className="space-y-1.5">
                      <label className="block text-xs text-[var(--label-secondary)]">行文基调</label>
                      <input
                        type="text"
                        value={currentStyle.tone}
                        onChange={(e) =>
                          setCurrentStyle((prev) => ({ ...prev, tone: e.target.value }))
                        }
                        placeholder="如：克制、冷静，少抒情"
                        className="ui-input ui-input--sm"
                      />
                    </div>

                    {/* 禁忌套话黑名单（中性标签，不用警告色） */}
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--label-secondary)]">
                        <span>禁用套话（{currentStyle.bannedClichés.length}）</span>
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto p-2 rounded-md bg-[var(--fill-quaternary)]">
                        {currentStyle.bannedClichés.map((cliche) => (
                          <Tag key={cliche} className="pr-1">
                            <span className="truncate max-w-[120px]">{cliche}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBanned(cliche)}
                              aria-label={`移除「${cliche}」`}
                              className="px-0.5 rounded-sm text-[var(--label-tertiary)] hover:text-[var(--label)] cursor-pointer font-bold"
                            >
                              ×
                            </button>
                          </Tag>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newBannedCliché}
                          onChange={(e) => setNewBannedCliché(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddBanned();
                            }
                          }}
                          placeholder="输入一句套话，回车添加"
                          className="ui-input ui-input--sm flex-1"
                        />
                        <Button size="sm" onClick={handleAddBanned}>
                          添加
                        </Button>
                      </div>
                    </div>

                    {/* 专属提示词附注 */}
                    <div className="space-y-1.5">
                      <label className="block text-xs text-[var(--label-secondary)]">补充要求（可选）</label>
                      <input
                        type="text"
                        value={currentStyle.customStylePrompt || ''}
                        onChange={(e) =>
                          setCurrentStyle((prev) => ({
                            ...prev,
                            customStylePrompt: e.target.value,
                          }))
                        }
                        placeholder="如：段落短，章末留一个悬念"
                        className="ui-input ui-input--sm"
                      />
                    </div>

                    <div className="flex justify-end">
                      <Button variant="primary" size="sm" onClick={handleSaveCustom} disabled={isSaving}>
                        {isSaving ? '正在保存…' : '保存'}
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

/** 浮层内的小节名：图标 + 黑体小字，不用全大写宽字距。 */
const SectionLabel: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--label-secondary)] [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-[var(--label-tertiary)]">
    {icon}
    <span>{children}</span>
  </div>
);

interface SegmentGroupProps<T extends string> {
  items: Array<{ id: T; label: string }>;
  value: string;
  onSelect: (id: T) => void;
}

/** 三选一的分段按钮：浅底托住，选中项抬起。 */
function SegmentGroup<T extends string>({ items, value, onSelect }: SegmentGroupProps<T>): React.JSX.Element {
  return (
    <div className="grid grid-cols-3 gap-0.5 bg-[var(--fill-tertiary)] p-0.5 rounded-md text-xs">
      {items.map((item) => {
        const isActive = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`h-7 px-1 rounded-sm transition-colors text-center truncate cursor-pointer ${
              isActive
                ? 'bg-[var(--surface)] text-accent-ink shadow-raised font-semibold'
                : 'text-[var(--label-secondary)] hover:text-[var(--label)]'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
