// ============================================================================
// Archilore — 全局命令面板组件 (Raycast / Linear 风格 Command Palette)
// 基于 cmdk 构建，支持章节直达、角色/公理搜索、AI动作触发与全局偏好切换
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Command } from 'cmdk';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Sparkles,
  Maximize2,
  Minimize2,
  Scroll,
  Crosshair,
  Network,
  Download,
  Key,
  ShieldAlert,
  PanelLeft,
  PanelRight,
  FileText,
  Folder,
  User,
  CornerDownLeft,
  X,
} from 'lucide-react';
import { useUIStore } from '../../stores/ui.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useAgentStore } from '../../stores/agent.store';
import { useNamingStore } from '../../stores/naming.store';
import { showToast } from '../../stores/toast.store';
import type { OutlineNode } from '@shared/types/index.js';

export const CommandPalette: React.FC = () => {
  const {
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isZenMode,
    toggleZenMode,
    paperMode,
    togglePaperMode,
    typewriterMode,
    toggleTypewriterMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    setIsGraphModalOpen,
    openWritingStylePanel,
  } = useUIStore();

  const { currentProject, characters, setIsNewProjectModalOpen, setIsSettingsOpen, setIsExportModalOpen } = useProjectStore();
  const { roots, setActiveNodeId } = useOutlineStore();
  const { insertTextToEditor } = useEditorStore();
  const { auditContent, generateCowrite } = useAgentStore();

  const [search, setSearch] = useState('');

  // 快捷键 Cmd+K / Ctrl+K 监听
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const mod = isMac ? e.metaKey : e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(!isCommandPaletteOpen);
      }
      if (e.key === 'Escape' && isCommandPaletteOpen) {
        e.preventDefault();
        setIsCommandPaletteOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCommandPaletteOpen, setIsCommandPaletteOpen]);

  // 平铺所有大纲节点用于快速跳转
  const allNodes = React.useMemo(() => {
    const result: OutlineNode[] = [];
    const traverse = (nodes: OutlineNode[]) => {
      for (const node of nodes) {
        result.push(node);
        if (node.children && node.children.length > 0) {
          traverse(node.children);
        }
      }
    };
    traverse(roots);
    return result;
  }, [roots]);

  const closePalette = () => {
    setIsCommandPaletteOpen(false);
    setSearch('');
  };

  const handleSelectNode = (nodeId: string, nodeTitle: string) => {
    setActiveNodeId(nodeId);
    showToast(`已跳转至【${nodeTitle}】`, 'info');
    closePalette();
  };

  const handleSelectCharacter = (charName: string) => {
    insertTextToEditor(` @${charName} `);
    showToast(`已将角色 @${charName} 插入正文`, 'success');
    closePalette();
  };

  const handleSelectAxiom = (title: string, content: string) => {
    insertTextToEditor(`\n【世界观法则：${title}】${content}\n`);
    showToast(`已将世界观法则【${title}】引用至正文`, 'success');
    closePalette();
  };

  return (
    <AnimatePresence>
      {isCommandPaletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePalette();
          }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/60 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ type: 'spring', stiffness: 500, damping: 38 }}
            className="w-full max-w-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
          >
            <Command
              className="flex flex-col h-full outline-none"
              loop
              value={search}
              onValueChange={setSearch}
            >
              {/* 顶部搜索输入条 */}
              <div className="flex items-center px-4 py-3.5 border-b border-zinc-100 dark:border-zinc-800 gap-3">
                <Search className="w-5 h-5 text-zinc-400 shrink-0" />
                <Command.Input
                  autoFocus
                  placeholder="搜索章节、在场角色、世界观法则或输入指令..."
                  className="w-full bg-transparent text-sm text-zinc-900 dark:text-zinc-100 outline-none placeholder:text-zinc-400"
                />
                <button
                  onClick={closePalette}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1 rounded-md transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 结果列表 */}
              <Command.List className="flex-1 overflow-y-auto p-2 text-xs space-y-2">
                <Command.Empty className="p-8 text-center text-xs text-gray-400">
                  无匹配内容，可尝试输入其他章节名或指令关键词
                </Command.Empty>

                {/* 1. 全局快捷动作 */}
                <Command.Group
                  heading="全局创作动作"
                  className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-zinc-400"
                >
                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsNewProjectModalOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#5671CB] group-data-[selected=true]:text-white" />
                      <span className="font-medium">开始新作品</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsGraphModalOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Network className="w-4 h-4 text-purple-500" />
                      <span className="font-medium">打开世界观与人物势力关系图谱</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  {currentProject && (
                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsExportModalOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Download className="w-4 h-4 text-zinc-500" />
                      <span className="font-medium">导出这一本</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>
                  )}

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleZenMode();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      {isZenMode ? (
                        <Minimize2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Maximize2 className="w-4 h-4 text-emerald-500" />
                      )}
                      <span className="font-medium">
                        {isZenMode ? '退出沉浸式专注模式' : '开启沉浸式专注模式'}
                      </span>
                    </div>
                    <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                      ⌘\
                    </kbd>
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      togglePaperMode();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Scroll className="w-4 h-4 text-amber-500" />
                      <span className="font-medium">
                        {paperMode ? '切换至标准护眼配色' : '切换沉浸纸张护眼模式'}
                      </span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleTypewriterMode();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Crosshair className="w-4 h-4 text-blue-500" />
                      <span className="font-medium">
                        {typewriterMode ? '关闭打字机居中模式' : '开启打字机视口居中模式'}
                      </span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsSettingsOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Key className="w-4 h-4 text-amber-500" />
                      <span className="font-medium">模型引擎与密钥偏好设置</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      openWritingStylePanel();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#5671CB]" />
                      <span className="font-medium">宇宙文风微调设置 (流派、POV叙事视角、白描润色)</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      useNamingStore.getState().openNamingForge();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#5671CB]" />
                      <span className="font-medium">灵感起名工坊 (角色/场景/宗门法宝/势力组织)</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>
                </Command.Group>

                {/* 2. 章节大纲跳转 */}
                {allNodes.length > 0 && (
                  <Command.Group
                    heading="章节大纲导航"
                    className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-zinc-400"
                  >
                    {allNodes.map((node) => (
                      <Command.Item
                        key={node.id}
                        value={`${node.title} ${node.level === 'volume' ? '卷' : '章'}`}
                        onSelect={() => handleSelectNode(node.id, node.title)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          {node.level === 'volume' ? (
                            <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                          )}
                          <span className="font-medium truncate">{node.title}</span>
                        </div>
                        {node.wordCount > 0 && (
                          <span className="text-[10px] opacity-70 font-mono">
                            {node.wordCount} 字
                          </span>
                        )}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {/* 3. 在场人物档案 */}
                {characters.length > 0 && (
                  <Command.Group
                    heading="出场人物档案 (@ 角色名)"
                    className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-zinc-400"
                  >
                    {characters.map((char) => (
                      <Command.Item
                        key={char.id}
                        value={`${char.name} ${char.role} ${char.summary || ''}`}
                        onSelect={() => handleSelectCharacter(char.name)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <User className="w-4 h-4 text-[#5671CB] shrink-0" />
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">{char.name}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded font-medium bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/20 dark:text-[#9cb1f7]">
                            {char.role === 'protagonist' ? '主角' : '配角'}
                          </span>
                          <span className="text-zinc-400 text-[10px] truncate max-w-[200px]">
                            {char.summary}
                          </span>
                        </div>
                        <span className="text-[10px] opacity-70">插入正文 ↵</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {/* 4. 世界观公理法则 */}
                {currentProject?.axioms && currentProject.axioms.length > 0 && (
                  <Command.Group
                    heading="世界观法则与核心设定"
                    className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-zinc-400"
                  >
                    {currentProject.axioms.map((axiom) => (
                      <Command.Item
                        key={axiom.id}
                        value={`${axiom.title} ${axiom.category} ${axiom.content}`}
                        onSelect={() => handleSelectAxiom(axiom.title, axiom.content)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-zinc-700 dark:text-zinc-200 data-[selected=true]:bg-[#5671CB] data-[selected=true]:text-white transition"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Scroll className="w-4 h-4 text-amber-500 shrink-0" />
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">{axiom.title}</span>
                          <span className="text-zinc-400 text-[10px] truncate max-w-[220px]">
                            {axiom.content}
                          </span>
                        </div>
                        <span className="text-[10px] opacity-70">引用至正文 ↵</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>

              {/* 底部快捷按键提示栏 */}
              <div className="px-4 py-2.5 bg-zinc-50/70 dark:bg-zinc-800/40 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-700 border border-zinc-200 dark:border-zinc-600 font-mono text-[9px]">
                      ↑↓
                    </kbd>{' '}
                    导航
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-700 border border-zinc-200 dark:border-zinc-600 font-mono text-[9px]">
                      ↵
                    </kbd>{' '}
                    选择
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-700 border border-zinc-200 dark:border-zinc-600 font-mono text-[9px]">
                      esc
                    </kbd>{' '}
                    退出
                  </span>
                </div>
                <div className="font-mono text-[10px] text-[#5671CB] dark:text-[#9cb1f7]">
                  筑界 (Archilore) 快捷指令
                </div>
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
