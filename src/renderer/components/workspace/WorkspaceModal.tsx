// ============================================================================
// ArchiLore — IP 宇宙 / 工作区管理与创世弹窗 (WorkspaceModal)
// 提供多宇宙平滑切换、新建 IP 世界观母体、主题色定制与系列管理
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Globe,
  Sparkles,
  Plus,
  Trash2,
  Check,
  X,
  Layers,
  Compass,
  Zap,
  Atom,
  Feather,
  FolderSync,
  ExternalLink,
  HardDriveDownload,
} from 'lucide-react';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useProjectStore } from '../../stores/project.store';
import { toast } from 'sonner';

const COLOR_PRESETS = [
  { label: '深空天蓝', value: '#0ea5e9', bg: 'bg-sky-500' },
  { label: '灵能幽紫', value: '#8b5cf6', bg: 'bg-purple-500' },
  { label: '赛博靛蓝', value: '#6366f1', bg: 'bg-indigo-500' },
  { label: '自然翠碧', value: '#10b981', bg: 'bg-emerald-500' },
  { label: '烈焰赤金', value: '#f59e0b', bg: 'bg-amber-500' },
  { label: '猩红警戒', value: '#f43f5e', bg: 'bg-rose-500' },
];

const ICONS = [
  { id: 'Sparkles', icon: Sparkles, label: '创世微光' },
  { id: 'Globe', icon: Globe, label: '星系宇宙' },
  { id: 'Compass', icon: Compass, label: '探索引擎' },
  { id: 'Atom', icon: Atom, label: '硬核物理' },
  { id: 'Feather', icon: Feather, label: '史诗篇章' },
];

export const WorkspaceModal: React.FC = () => {
  const {
    workspaces,
    activeWorkspaceId,
    isWorkspaceModalOpen,
    setIsWorkspaceModalOpen,
    setActiveWorkspaceId,
    createWorkspace,
    deleteWorkspace,
    getVaultPath,
    setVaultPath,
    revealVault,
    syncVault,
  } = useWorkspaceStore();

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#0ea5e9');
  const [icon, setIcon] = useState('Sparkles');
  const [vaultPathState, setVaultPathState] = useState('');

  useEffect(() => {
    if (activeWorkspaceId && isWorkspaceModalOpen) {
      getVaultPath(activeWorkspaceId).then((p) => setVaultPathState(p));
    }
  }, [activeWorkspaceId, isWorkspaceModalOpen]);

  if (!isWorkspaceModalOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('请输入 IP 宇宙名称');
      return;
    }
    await createWorkspace(name.trim(), description.trim(), color, icon);
    setName('');
    setDescription('');
    setIsCreating(false);
  };

  const handleSelect = async (wsId: string) => {
    await setActiveWorkspaceId(wsId);
    toast.success('已切换当前 IP 宇宙空间');
    setIsWorkspaceModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ duration: 0.15 }}
        className="w-full max-w-xl bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col max-h-[85vh] select-none text-gray-800 dark:text-gray-100"
      >
        {/* 弹窗头部 */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-xs">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">IP 宇宙 / 创世工作区管理</h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                按世界观母体划分创作空间，公理与人物独立自洽
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsWorkspaceModalOpen(false)}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 弹窗主体 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 新建宇宙折叠表单 */}
          <AnimatePresence>
            {isCreating ? (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleCreate}
                className="p-3.5 bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 rounded-2xl space-y-3 overflow-hidden shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>拓展全新世界观母体</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCreating(false)}
                    className="text-[11px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    取消
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    IP 宇宙名称 *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="如：大苍仙途 · 修仙宇宙、赛博纪元 2088、蒸汽朋克航海志"
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    世界观核心基调与公理纲领
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="描述该宇宙不可动摇的物理定律、力量天花板或叙事母题..."
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 resize-none"
                  />
                </div>

                {/* 颜色与徽章 */}
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-500 mb-1">
                      宇宙主题色
                    </label>
                    <div className="flex items-center gap-1.5">
                      {COLOR_PRESETS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setColor(c.value)}
                          className={`w-5 h-5 rounded-full ${c.bg} transition flex items-center justify-center ${
                            color === c.value
                              ? 'ring-2 ring-offset-2 ring-sky-500 scale-110'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          {color === c.value && <Check className="w-3 h-3 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-xs transition"
                    >
                      立项开辟
                    </button>
                  </div>
                </div>
              </motion.form>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreating(true)}
                className="w-full py-2.5 px-3 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 hover:border-sky-400 dark:hover:border-sky-500 hover:bg-sky-50/50 dark:hover:bg-sky-950/20 text-sky-600 dark:text-sky-400 font-medium text-xs flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>拓展全新 IP 宇宙母体</span>
              </button>
            )}
          </AnimatePresence>

          {/* 现有宇宙列表 */}
          <div className="space-y-2">
            <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider px-1">
              已开辟的 IP 宇宙 ({workspaces.length})
            </div>

            <div className="space-y-1.5">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <div
                    key={ws.id}
                    onClick={() => handleSelect(ws.id)}
                    className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between group ${
                      isActive
                        ? 'bg-sky-50/80 dark:bg-sky-950/60 border-sky-400 dark:border-sky-600 shadow-2xs'
                        : 'bg-gray-50/50 dark:bg-gray-800/40 border-gray-200/80 dark:border-gray-700/60 hover:bg-gray-100/70 dark:hover:bg-gray-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 truncate min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs font-bold text-xs"
                        style={{ backgroundColor: ws.color || '#0ea5e9' }}
                      >
                        <Globe className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-gray-900 dark:text-gray-100 truncate">
                            {ws.name}
                          </span>
                          {ws.isDefault && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                              主母体
                            </span>
                          )}
                          {isActive && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-sky-500 text-white font-semibold">
                              当前工作区
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                          {ws.description || '暂无世界观设定描述'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      {!ws.isDefault && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`确定要解散 IP 宇宙【${ws.name}】吗？属下作品将归入主宇宙。`)) {
                              deleteWorkspace(ws.id);
                            }
                          }}
                          className="p-1.5 text-gray-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition opacity-0 group-hover:opacity-100"
                          title="解散此宇宙空间"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isActive && <Check className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 本地物理 Vault 磁盘目录与透明化同步 */}
          <div className="p-3.5 bg-gray-50/80 dark:bg-gray-800/60 rounded-2xl border border-gray-200/80 dark:border-gray-700/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                <FolderSync className="w-3.5 h-3.5 text-sky-500" />
                <span>当前宇宙物理 Vault 目录 (Local-First 存储)</span>
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                透明文件 · 兼容 Git/网盘
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl font-mono text-[11px] text-gray-600 dark:text-gray-300">
              <span className="truncate flex-1 select-all">{vaultPathState || '计算路径中...'}</span>
              <button
                type="button"
                onClick={async () => {
                  const newPath = await setVaultPath(activeWorkspaceId);
                  if (newPath) setVaultPathState(newPath);
                }}
                className="text-sky-600 dark:text-sky-400 hover:underline font-sans text-xs shrink-0 cursor-pointer"
              >
                更换目录
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => revealVault(activeWorkspaceId)}
                className="px-2.5 py-1 text-xs border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-700 dark:text-gray-300 font-medium flex items-center gap-1 transition cursor-pointer"
              >
                <ExternalLink className="w-3 h-3 text-gray-400" />
                <span>在访达中打开</span>
              </button>
              <button
                type="button"
                onClick={() => syncVault(activeWorkspaceId)}
                className="px-2.5 py-1 text-xs bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-medium flex items-center gap-1 shadow-xs transition cursor-pointer"
              >
                <HardDriveDownload className="w-3 h-3" />
                <span>全量镜像同步至磁盘</span>
              </button>
            </div>
          </div>
        </div>

        {/* 弹窗底部提示 */}
        <div className="p-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 text-[11px] text-gray-400 flex items-center justify-between">
          <span>提示：不同宇宙的世界观公理与角色相互隔离，杜绝 AI 幻想串味。</span>
          <button
            onClick={() => setIsWorkspaceModalOpen(false)}
            className="px-3 py-1 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 rounded-lg font-medium text-gray-700 dark:text-gray-200 transition"
          >
            完成
          </button>
        </div>
      </motion.div>
    </div>
  );
};
