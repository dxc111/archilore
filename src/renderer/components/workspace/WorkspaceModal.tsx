// ============================================================================
// Archilore — IP 宇宙 / 工作区管理与创世弹窗 (WorkspaceModal)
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
  Pencil,
  AlertTriangle,
} from 'lucide-react';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useProjectStore } from '../../stores/project.store';
import { useUIStore } from '../../stores/ui.store';
import { toast } from 'sonner';
import { ConfirmPopover } from '../common/ConfirmPopover';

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
    editingWorkspaceId,
    setEditingWorkspaceId,
    setActiveWorkspaceId,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    getVaultPath,
    setVaultPath,
    revealVault,
    syncVault,
  } = useWorkspaceStore();
  const { openWritingStylePanel } = useUIStore();

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#0ea5e9');
  const [icon, setIcon] = useState('Sparkles');
  const [vaultPathState, setVaultPathState] = useState('');

  // 宇宙名称与世界观设定编辑状态
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editColor, setEditColor] = useState('#0ea5e9');

  // 就近确认解散宇宙的目标 ID
  const [confirmDeleteWsId, setConfirmDeleteWsId] = useState<string | null>(null);

  const handleStartEdit = (ws: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingWsId(ws.id);
    setEditName(ws.name);
    setEditDescription(ws.description || '');
    setEditColor(ws.color || '#0ea5e9');
  };

  const handleCancelEdit = () => {
    setEditingWsId(null);
    setEditingWorkspaceId(null);
  };

  const handleSaveEdit = async (wsId: string, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editName.trim()) {
      toast.error('宇宙名称不能为空');
      return;
    }
    try {
      await updateWorkspace(wsId, {
        name: editName.trim(),
        description: editDescription.trim(),
        color: editColor,
      });
      setEditingWsId(null);
      setEditingWorkspaceId(null);
    } catch {
      // error handled in store
    }
  };

  useEffect(() => {
    if (activeWorkspaceId && isWorkspaceModalOpen) {
      getVaultPath(activeWorkspaceId).then((p) => setVaultPathState(p));
    }
    if (isWorkspaceModalOpen && editingWorkspaceId && workspaces.length > 0) {
      const target = workspaces.find((w) => w.id === editingWorkspaceId);
      if (target) {
        handleStartEdit(target);
      }
    }
  }, [activeWorkspaceId, isWorkspaceModalOpen, editingWorkspaceId, workspaces]);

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
        className="w-full max-w-xl bg-white dark:bg-[#18181B] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col max-h-[85vh] select-none text-zinc-800 dark:text-zinc-100"
      >
        {/* 弹窗头部 */}
        <div className="p-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center text-white dark:text-zinc-900 shadow-xs">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">IP 宇宙 / 创世工作区管理</h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                按世界观母体划分创作空间，设定法则与人物档案独立自洽
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsWorkspaceModalOpen(false)}
            className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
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
                className="p-3.5 bg-[#5671CB]/5 dark:bg-[#5671CB]/10 border border-[#5671CB]/20 dark:border-[#5671CB]/30 rounded-2xl space-y-3 overflow-hidden shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-[#5671CB] dark:text-[#9cb1f7] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>拓展全新世界观母体</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCreating(false)}
                    className="text-[11px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    取消
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
                    IP 宇宙名称 *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="如：大苍仙途 · 修仙宇宙、赛博纪元 2088、蒸汽朋克航海志"
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700 rounded-xl outline-none focus:ring-1 focus:ring-[#5671CB]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
                    世界观核心基调与设定法则
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="描述该宇宙不可动摇的物理定律、力量天花板或叙事母题..."
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700 rounded-xl outline-none focus:ring-1 focus:ring-[#5671CB] resize-none"
                  />
                </div>

                {/* 颜色与徽章 */}
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div>
                    <label className="block text-[10px] font-semibold text-zinc-500 mb-1">
                      宇宙主题色
                    </label>
                    <div className="flex items-center gap-1.5">
                      {COLOR_PRESETS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setColor(c.value)}
                          className={`w-5 h-5 rounded-full ${c.bg} transition flex items-center justify-center cursor-pointer ${
                            color === c.value
                              ? 'ring-2 ring-offset-2 ring-[#5671CB] scale-110'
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
                      className="btn-primary px-4 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer"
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
                className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 text-zinc-700 dark:text-zinc-300 font-medium text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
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
                const isEditingThis = editingWsId === ws.id;

                if (isEditingThis) {
                  return (
                    <form
                      key={ws.id}
                      onSubmit={(e) => handleSaveEdit(ws.id, e)}
                      onClick={(e) => e.stopPropagation()}
                      className="p-3.5 bg-[#5671CB]/5 dark:bg-[#5671CB]/10 border border-[#5671CB]/40 dark:border-[#5671CB]/50 rounded-2xl space-y-2.5 shadow-sm animate-in fade-in"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-[#5671CB] dark:text-[#9cb1f7] flex items-center gap-1.5">
                          <Pencil className="w-3.5 h-3.5" />
                          <span>编辑宇宙信息 {ws.isDefault && <span className="text-[10px] text-zinc-500 font-normal">(主创世母体)</span>}</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          取消
                        </button>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 mb-1">宇宙名称 *</label>
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-1 focus:ring-[#5671CB]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 mb-1">世界观核心基调与设定法则</label>
                        <textarea
                          rows={2}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="描述该宇宙不可动摇的物理定律或叙事母题..."
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-1 focus:ring-[#5671CB] resize-none"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5">
                          {COLOR_PRESETS.map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => setEditColor(c.value)}
                              className={`w-4 h-4 rounded-full ${c.bg} transition flex items-center justify-center cursor-pointer ${
                                editColor === c.value
                                  ? 'ring-2 ring-offset-1 ring-[#5671CB] scale-110'
                                  : 'opacity-80 hover:opacity-100'
                              }`}
                            >
                              {editColor === c.value && <Check className="w-2.5 h-2.5 text-white" />}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="px-2.5 py-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                          >
                            取消
                          </button>
                          <button
                            type="submit"
                            className="btn-primary px-3 py-1 text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                          >
                            保存修改
                          </button>
                        </div>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={ws.id}
                    onClick={() => handleSelect(ws.id)}
                    className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between group ${
                      isActive
                        ? 'bg-[#5671CB]/8 dark:bg-[#5671CB]/15 border-[#5671CB]/50 dark:border-[#5671CB]/60 shadow-2xs'
                        : 'bg-zinc-50/50 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-700/60 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 truncate min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs font-bold text-xs"
                        style={{ backgroundColor: ws.color || '#5671CB' }}
                      >
                        <Globe className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                            {ws.name}
                          </span>
                          {ws.isDefault && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300">
                              主母体
                            </span>
                          )}
                          {isActive && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-[#5671CB] text-white font-semibold">
                              当前工作区
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {ws.description || '暂无世界观设定描述'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (ws.id !== activeWorkspaceId) {
                            await setActiveWorkspaceId(ws.id);
                          }
                          setIsWorkspaceModalOpen(false);
                          openWritingStylePanel();
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-[#5671CB] dark:text-[#9cb1f7] hover:bg-[#5671CB]/10 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg hover:border-[#5671CB] shadow-2xs transition flex items-center gap-1 cursor-pointer"
                        title="打开伴写助手微调该宇宙专属文风"
                      >
                        <Sparkles className="w-3 h-3 text-[#5671CB] dark:text-[#9cb1f7]" />
                        <span>文风</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleStartEdit(ws, e)}
                        className="px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg hover:border-[#5671CB] shadow-2xs transition flex items-center gap-1 cursor-pointer"
                        title="编辑宇宙名称与世界观设定"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>编辑</span>
                      </button>

                      {!isActive ? (
                        <button
                          type="button"
                          onClick={() => handleSelect(ws.id)}
                          className="px-2.5 py-1 text-xs font-medium text-white bg-[#5671CB] hover:bg-[#485fb0] rounded-lg shadow-2xs transition cursor-pointer"
                        >
                          切换
                        </button>
                      ) : null}

                      {!ws.isDefault && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteWsId(confirmDeleteWsId === ws.id ? null : ws.id);
                            }}
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              confirmDeleteWsId === ws.id
                                ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 opacity-100'
                                : 'text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                            title="解散此宇宙空间"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <ConfirmPopover
                            isOpen={confirmDeleteWsId === ws.id}
                            onClose={() => setConfirmDeleteWsId(null)}
                            onConfirm={() => {
                              setConfirmDeleteWsId(null);
                              deleteWorkspace(ws.id);
                            }}
                            title="确认解散该宇宙？"
                            description={
                              <span>
                                解散宇宙 <span className="font-semibold text-zinc-800 dark:text-zinc-200">【{ws.name}】</span> 后，其属下作品将安全归入主创世宇宙。
                              </span>
                            }
                            confirmText="确认解散"
                          />
                        </div>
                      )}
                      {isActive && <Check className="w-4 h-4 text-[#5671CB] dark:text-[#9cb1f7]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 本地物理 Vault 磁盘目录与透明化同步 */}
          <div className="p-3.5 bg-zinc-50/80 dark:bg-zinc-800/60 rounded-2xl border border-zinc-200/80 dark:border-zinc-700/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <FolderSync className="w-3.5 h-3.5 text-[#5671CB]" />
                <span>当前宇宙物理 Vault 目录 (Local-First 存储)</span>
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                透明文件 · 兼容 Git/网盘
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2 bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700 rounded-xl font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
              <span className="truncate flex-1 select-all">{vaultPathState || '计算路径中...'}</span>
              <button
                type="button"
                onClick={async () => {
                  const newPath = await setVaultPath(activeWorkspaceId);
                  if (newPath) setVaultPathState(newPath);
                }}
                className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-sans text-xs shrink-0 cursor-pointer"
              >
                更换目录
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => revealVault(activeWorkspaceId)}
                className="px-2.5 py-1 text-xs border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-700 dark:text-zinc-300 font-medium flex items-center gap-1 transition cursor-pointer"
              >
                <ExternalLink className="w-3 h-3 text-zinc-400" />
                <span>在访达中打开</span>
              </button>
              <button
                type="button"
                onClick={() => syncVault(activeWorkspaceId)}
                className="btn-primary px-3 py-1.5 text-xs rounded-lg font-medium flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <HardDriveDownload className="w-3 h-3" />
                <span>全量镜像同步至磁盘</span>
              </button>
            </div>
          </div>
        </div>

        {/* 弹窗底部提示 */}
        <div className="p-3 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-[11px] text-zinc-400 flex items-center justify-between">
          <span>提示：不同宇宙的世界观法则与人物相互隔离，杜绝设定交叉串味。</span>
          <button
            onClick={() => setIsWorkspaceModalOpen(false)}
            className="px-3 py-1 bg-zinc-200 dark:bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 rounded-lg font-medium text-zinc-700 dark:text-zinc-200 transition cursor-pointer"
          >
            完成
          </button>
        </div>
      </motion.div>
    </div>
  );
};
