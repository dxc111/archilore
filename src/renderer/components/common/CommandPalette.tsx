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

  const { currentProject, characters, setIsWizardOpen, setIsSettingsOpen } = useProjectStore();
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
    insertTextToEditor(`\n【公理约束：${title}】${content}\n`);
    showToast(`已将公理【${title}】约束引用至正文`, 'success');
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
            className="w-full max-w-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
          >
            <Command
              className="flex flex-col h-full outline-none"
              loop
              value={search}
              onValueChange={setSearch}
            >
              {/* 顶部搜索输入条 */}
              <div className="flex items-center px-4 py-3.5 border-b border-gray-100 dark:border-gray-800 gap-3">
                <Search className="w-5 h-5 text-gray-400 shrink-0" />
                <Command.Input
                  autoFocus
                  placeholder="搜索章节、在场角色、公理法则或输入指令..."
                  className="w-full bg-transparent text-sm text-gray-900 dark:text-gray-100 outline-none placeholder:text-gray-400"
                />
                <button
                  onClick={closePalette}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-md transition"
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
                  className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-gray-400"
                >
                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsWizardOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-sky-500 group-data-[selected=true]:text-white" />
                      <span className="font-medium">一句话灵感创世向导 (Story Wizard)</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsGraphModalOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Network className="w-4 h-4 text-purple-500" />
                      <span className="font-medium">打开世界观与人物关系图谱画布 (ReactFlow)</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleZenMode();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      {isZenMode ? (
                        <Minimize2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Maximize2 className="w-4 h-4 text-emerald-500" />
                      )}
                      <span className="font-medium">
                        {isZenMode ? '退出沉浸式专注模式' : '开启沉浸式专注模式 (Zen Mode)'}
                      </span>
                    </div>
                    <kbd className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[10px] font-mono text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700">
                      ⌘\
                    </kbd>
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      togglePaperMode();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Scroll className="w-4 h-4 text-amber-500" />
                      <span className="font-medium">
                        {paperMode ? '切换至标准护眼配色' : '开启羊皮纸暖色护眼模式 (#fbf8f1)'}
                      </span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleTypewriterMode();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Crosshair className="w-4 h-4 text-blue-500" />
                      <span className="font-medium">
                        {typewriterMode ? '关闭打字机居中模式' : '开启打字机视口居中模式 (Typewriter)'}
                      </span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsSettingsOpen(true);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Key className="w-4 h-4 text-amber-500" />
                      <span className="font-medium">系统与模型密钥设置 (BYOK 与排版)</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      openWritingStylePanel();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#5671CB]" />
                      <span className="font-medium">宇宙文风微调抽屉 (流派预设、POV视角、去AI味)</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 opacity-60" />
                  </Command.Item>
                </Command.Group>

                {/* 2. 章节大纲跳转 */}
                {allNodes.length > 0 && (
                  <Command.Group
                    heading="章节大纲导航"
                    className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-gray-400"
                  >
                    {allNodes.map((node) => (
                      <Command.Item
                        key={node.id}
                        value={`${node.title} ${node.level === 'volume' ? '卷' : '章'}`}
                        onSelect={() => handleSelectNode(node.id, node.title)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          {node.level === 'volume' ? (
                            <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-gray-400 shrink-0" />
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
                    className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-gray-400"
                  >
                    {characters.map((char) => (
                      <Command.Item
                        key={char.id}
                        value={`${char.name} ${char.role} ${char.summary || ''}`}
                        onSelect={() => handleSelectCharacter(char.name)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <User className="w-4 h-4 text-sky-500 shrink-0" />
                          <span className="font-bold text-gray-900 dark:text-gray-100">{char.name}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded font-medium bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                            {char.role === 'protagonist' ? '主角' : '配角'}
                          </span>
                          <span className="text-gray-400 text-[10px] truncate max-w-[200px]">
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
                    heading="世界观绝对公理 (L0 约束)"
                    className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-2 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-gray-400"
                  >
                    {currentProject.axioms.map((axiom) => (
                      <Command.Item
                        key={axiom.id}
                        value={`${axiom.title} ${axiom.category} ${axiom.content}`}
                        onSelect={() => handleSelectAxiom(axiom.title, axiom.content)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-gray-700 dark:text-gray-200 data-[selected=true]:bg-sky-500 data-[selected=true]:text-white transition"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Scroll className="w-4 h-4 text-amber-500 shrink-0" />
                          <span className="font-bold text-gray-900 dark:text-gray-100">{axiom.title}</span>
                          <span className="text-gray-400 text-[10px] truncate max-w-[220px]">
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
              <div className="px-4 py-2.5 bg-gray-50/70 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-[11px] text-gray-400">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 font-mono text-[9px]">
                      ↑↓
                    </kbd>{' '}
                    导航
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 font-mono text-[9px]">
                      ↵
                    </kbd>{' '}
                    选择
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 font-mono text-[9px]">
                      esc
                    </kbd>{' '}
                    退出
                  </span>
                </div>
                <div className="font-mono text-[10px] text-sky-600 dark:text-sky-400">
                  Archilore Command Palette
                </div>
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
