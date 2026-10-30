// ============================================================================
// Archilore — 宇宙文风与叙事视角微调浮层 (WritingStylePopover.tsx)
// 严格遵循 Steve Schoger & Adam Wathan《Refactoring UI》交互与视觉原则：
// 1. 告别边框超载 (Avoid Border Overload)：剔除多重嵌套线框，用微色差与自然留白划分层级
// 2. 渐进式呈现 (Progressive Disclosure)：核心流派与 POV 一键即时切换；深层禁忌词平滑折叠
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
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useProjectStore } from '../../stores/project.store';
import { bookPov } from '@shared/manuscript-rules';
import { showToast } from '../../stores/toast.store';
import { STYLE_PRESETS } from '@shared/style-presets';
import type { WritingStyleProfile } from '@shared/types/index.js';

interface WritingStylePanelProps {
  isOpen: boolean;
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  className?: string;
}

// 推荐的默认自洽白描文风档案
export const DEFAULT_UNIVERSE_STYLE: WritingStyleProfile = {
  pov: 'third_limited',
  tone: '自洽白描，冷峻写实，剔除套话与AI腔',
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
    name: '自洽白描 (推荐)',
    badge: '冷峻写实 · 沉浸自洽',
    description: '重事实细节与动作白描，彻底消除 AI 味与机械套话，适合严肃文学与深度长篇。',
    profile: { ...DEFAULT_UNIVERSE_STYLE },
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
  const { workspaces, activeWorkspaceId, updateWorkspace } = useWorkspaceStore();
  const { currentProject, updateProject } = useProjectStore();

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0],
    [workspaces, activeWorkspaceId]
  );

  const [currentStyle, setCurrentStyle] = useState<WritingStyleProfile>(DEFAULT_UNIVERSE_STYLE);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newBannedCliché, setNewBannedCliché] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 加载当前宇宙的文风设定
  useEffect(() => {
    if (!activeWorkspace) return;
    try {
      const s =
        typeof activeWorkspace.settings === 'string'
          ? JSON.parse(activeWorkspace.settings || '{}')
          : activeWorkspace.settings || {};
      const wsStyle = s.writingStyle as WritingStyleProfile | undefined;
      const projectPov = currentProject?.settings?.writingStyle?.pov;
      if (wsStyle) {
        setCurrentStyle({
          pov: bookPov(projectPov, wsStyle.pov),
          tone: wsStyle.tone || DEFAULT_UNIVERSE_STYLE.tone,
          cadence: wsStyle.cadence || DEFAULT_UNIVERSE_STYLE.cadence,
          deAiRigor: wsStyle.deAiRigor || DEFAULT_UNIVERSE_STYLE.deAiRigor,
          bannedClichés: Array.isArray(wsStyle.bannedClichés)
            ? wsStyle.bannedClichés
            : [...DEFAULT_UNIVERSE_STYLE.bannedClichés],
          customStylePrompt: wsStyle.customStylePrompt || '',
        });
      } else {
        setCurrentStyle({ ...DEFAULT_UNIVERSE_STYLE, pov: bookPov(projectPov, undefined) });
      }
    } catch {
      setCurrentStyle({ ...DEFAULT_UNIVERSE_STYLE });
    }
  }, [activeWorkspace?.id, activeWorkspace?.settings, currentProject?.id, currentProject?.settings, isOpen]);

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

  // 原子化更新并持久化到当前 IP 宇宙 (单次点击即刻生效)
  const persistStyle = async (newStyle: WritingStyleProfile, toastMsg?: string) => {
    if (!activeWorkspace) return;
    setCurrentStyle(newStyle);
    try {
      const currentSettings =
        typeof activeWorkspace.settings === 'string'
          ? JSON.parse(activeWorkspace.settings || '{}')
          : activeWorkspace.settings || {};

      const storedPov = currentSettings?.writingStyle?.pov || DEFAULT_UNIVERSE_STYLE.pov;
      await updateWorkspace(activeWorkspace.id, {
        settings: { ...currentSettings, writingStyle: { ...newStyle, pov: storedPov } },
      });
      if (toastMsg) {
        showToast(toastMsg, 'info');
      }
    } catch (err: any) {
      showToast(`保存文风失败: ${err?.message || err}`, 'error');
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
    const settings =
      typeof currentProject.settings === 'string'
        ? JSON.parse(currentProject.settings || '{}')
        : currentProject.settings || {};
    await updateProject(currentProject.id, {
      settings: {
        ...settings,
        writingStyle: { ...(settings.writingStyle || {}), pov },
      },
    });
    setCurrentStyle({ ...currentStyle, pov });
    showToast(`这本书的人称已改为${povLabels[pov]}。同一系列的另一本不会跟着变。`, 'info');
  };

  // 3. 切换去 AI 味白描强度
  const handleSelectDeAi = (deAiRigor: 'strict' | 'standard' | 'off') => {
    const rigorLabels = {
      strict: '严苛白描 (强力去AI套话)',
      standard: '标准均衡',
      off: '常规保留',
    };
    persistStyle({ ...currentStyle, deAiRigor }, `去AI强度: ${rigorLabels[deAiRigor]}`);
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
        '自定义文风已更新'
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
          aria-label="文风与叙事视角"
          style={panelStyle}
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className={`bg-white dark:bg-[#16171b] border border-zinc-200/90 dark:border-zinc-800 rounded-xl shadow-xl select-none overflow-hidden ${className}`}
        >
          {/* A. 顶栏：微标题与重置/关闭 (极度克制，建立层级) */}
          <div className="px-3 py-2 bg-zinc-50/70 dark:bg-zinc-900/60 border-b border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 truncate">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeWorkspace?.color || '#5671CB' }}
              />
              <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate text-[11px]">
                {activeWorkspace?.name || '默认宇宙'} · 文风
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  persistStyle({ ...DEFAULT_UNIVERSE_STYLE }, '已恢复推荐自洽白描')
                }
                className="text-[10px] text-zinc-400 hover:text-[#5671CB] dark:hover:text-[#9cb1f7] flex items-center gap-0.5 cursor-pointer transition"
                title="恢复推荐自洽白描"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>重置</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded p-0.5 cursor-pointer transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-3 text-xs max-h-[72vh] overflow-y-auto">
            {/* B. 核心区 1：流派预设列表 (无多重嵌套边框，依靠轻浅背景区分) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-zinc-400 font-medium px-0.5">
                <span className="flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  <span>创作流派预设</span>
                </span>
                <span>单选即时生效</span>
              </div>
              <div className="space-y-0.5 pt-0.5">
                {ALL_PRESETS.map((preset) => {
                  const isSelected = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg transition flex items-center justify-between cursor-pointer group ${
                        isSelected
                          ? 'bg-[#5671CB]/10 text-[#5671CB] dark:text-[#9cb1f7] font-medium'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60'
                      }`}
                      title={preset.description}
                    >
                      <div className="truncate pr-2">
                        <div className="flex items-center gap-1.5 text-[11.5px] leading-tight">
                          <span>{preset.name}</span>
                        </div>
                        <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                          {preset.badge}
                        </div>
                      </div>
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 text-[#5671CB] dark:text-[#9cb1f7] shrink-0" />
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

            {/* C. 核心区 2：叙事视角 (POV) 分段控制 */}
            <div className="space-y-1 pt-1 border-t border-zinc-100 dark:border-zinc-800/60">
              <div className="flex items-center gap-1 text-[10.5px] text-zinc-400 font-medium px-0.5">
                <Eye className="w-3 h-3" />
                <span>叙事视角 (POV 锁定)</span>
              </div>
              <div className="grid grid-cols-3 gap-0.5 bg-zinc-100/80 dark:bg-zinc-800/70 p-0.5 rounded-lg text-[10.5px]">
                {[
                  { id: 'third_limited' as const, label: '限知视角' },
                  { id: 'third_omniscient' as const, label: '全知视角' },
                  { id: 'first_person' as const, label: '第一人称' },
                ].map((item) => {
                  const isActive = currentStyle.pov === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPov(item.id)}
                      className={`py-1 px-1 rounded-md transition text-center truncate cursor-pointer ${
                        isActive
                          ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* D. 核心区 3：去 AI 味白描强度 */}
            <div className="space-y-1 pt-1 border-t border-zinc-100 dark:border-zinc-800/60">
              <div className="flex items-center gap-1 text-[10.5px] text-zinc-400 font-medium px-0.5">
                <ShieldCheck className="w-3 h-3" />
                <span>去 AI 味白描强度</span>
              </div>
              <div className="grid grid-cols-3 gap-0.5 bg-zinc-100/80 dark:bg-zinc-800/70 p-0.5 rounded-lg text-[10.5px]">
                {[
                  { id: 'strict' as const, label: '极严苛' },
                  { id: 'standard' as const, label: '标准' },
                  { id: 'off' as const, label: '常规' },
                ].map((item) => {
                  const isActive = currentStyle.deAiRigor === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectDeAi(item.id)}
                      className={`py-1 px-1 rounded-md transition text-center truncate cursor-pointer ${
                        isActive
                          ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* E. 渐进式折叠：深层自定义与禁忌词 (Progressive Disclosure) */}
            <div className="pt-1 border-t border-zinc-100 dark:border-zinc-800/60">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between py-1 text-[10.5px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition cursor-pointer"
              >
                <span className="flex items-center gap-1 font-medium">
                  <Sliders className="w-3 h-3 text-zinc-400" />
                  <span>自定义禁忌词与基调</span>
                </span>
                <ChevronDown
                  className={`w-3 h-3 text-zinc-400 transition-transform ${
                    showAdvanced ? 'rotate-180 text-[#5671CB]' : ''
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
                    className="space-y-2.5 pt-2 overflow-hidden text-[11px]"
                  >
                    {/* 自定义基调描述 */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-400">专属行文基调</label>
                      <input
                        type="text"
                        value={currentStyle.tone}
                        onChange={(e) =>
                          setCurrentStyle((prev) => ({ ...prev, tone: e.target.value }))
                        }
                        placeholder="如：爽快果断，强冲突，情节张力充沛"
                        className="w-full px-2 py-1 bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-700/80 rounded-md text-[11px] text-zinc-800 dark:text-zinc-200 outline-none focus:border-[#5671CB]"
                      />
                    </div>

                    {/* 禁忌套话黑名单 (温和灰阶标签，杜绝大红警报色) */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>禁忌套话黑名单 ({currentStyle.bannedClichés.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto p-1.5 rounded-md bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800">
                        {currentStyle.bannedClichés.map((cliche) => (
                          <span
                            key={cliche}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700 text-[10px]"
                          >
                            <span className="truncate max-w-[120px]">{cliche}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBanned(cliche)}
                              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100 cursor-pointer font-bold"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 pt-0.5">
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
                          placeholder="输入套话，回车添加..."
                          className="flex-1 px-2 py-0.5 bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-700/80 rounded text-[10.5px] outline-none focus:border-[#5671CB]"
                        />
                        <button
                          type="button"
                          onClick={handleAddBanned}
                          className="px-2 py-0.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded text-[10.5px] text-zinc-600 dark:text-zinc-300 font-medium transition cursor-pointer"
                        >
                          添加
                        </button>
                      </div>
                    </div>

                    {/* 专属提示词附注 */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-400">专属文风 Prompt 附注 (可选)</label>
                      <input
                        type="text"
                        value={currentStyle.customStylePrompt || ''}
                        onChange={(e) =>
                          setCurrentStyle((prev) => ({
                            ...prev,
                            customStylePrompt: e.target.value,
                          }))
                        }
                        placeholder="如：段落紧凑，章末多设悬念钩子"
                        className="w-full px-2 py-1 bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-700/80 rounded-md text-[11px] text-zinc-800 dark:text-zinc-200 outline-none focus:border-[#5671CB]"
                      />
                    </div>

                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveCustom}
                        disabled={isSaving}
                        className="px-3 py-1 bg-[#5671CB] text-white hover:bg-[#485fb0] rounded-md text-[11px] font-medium transition cursor-pointer shadow-2xs"
                      >
                        {isSaving ? '保存中...' : '保存自定义'}
                      </button>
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
