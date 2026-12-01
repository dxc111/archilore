// ============================================================================
// Archilore — 全局命令面板组件 (Raycast / Linear 风格 Command Palette)
// 基于 cmdk 构建，支持章节直达、人物/规则搜索、AI 动作与偏好切换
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
  Plus,
  PenLine,
  Type,
  LayoutGrid,
  History,
  Columns2,
} from 'lucide-react';
import { useUIStore } from '../../stores/ui.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useAgentStore } from '../../stores/agent.store';
import { useNamingStore } from '../../stores/naming.store';
import { showToast } from '../../stores/toast.store';
import type { OutlineNode } from '@shared/types/index.js';
import { IconButton } from '../ui';

export const CommandPalette: React.FC = () => {
  const {
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isZenMode,
    toggleZenMode,
    paperTheme,
    togglePaperMode,
    typewriterMode,
    toggleTypewriterMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    setIsGraphModalOpen,
    setIsManuscriptSearchOpen,
    setIsOutlineBoardOpen,
    setIsChapterSnapshotOpen,
    isReferencePaneOpen,
    toggleReferencePane,
    openWritingStylePanel,
  } = useUIStore();

  const { currentProject, characters, startNewProject, setIsSettingsOpen, setIsExportModalOpen } = useProjectStore();
  const { roots, activeNode, setActiveNodeId } = useOutlineStore();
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
    showToast(`已打开「${nodeTitle}」`, 'info');
    closePalette();
  };

  const handleSelectCharacter = (charName: string) => {
    insertTextToEditor(` @${charName} `);
    showToast(`已插入「${charName}」`, 'success');
    closePalette();
  };

  const handleSelectAxiom = (title: string, content: string) => {
    insertTextToEditor(`\n【规则：${title}】${content}\n`);
    showToast(`已插入规则「${title}」`, 'success');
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
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] modal-scrim p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-xl bg-[var(--surface)] rounded-xl shadow-dialog overflow-hidden flex flex-col max-h-[70vh]"
          >
            <Command
              className="flex flex-col h-full outline-none"
              loop
              value={search}
              onValueChange={setSearch}
            >
              {/* 顶部搜索输入条 */}
              <div className="flex items-center px-5 py-4 border-b border-[var(--separator)] gap-3">
                <Search className="w-5 h-5 text-[var(--label-tertiary)] shrink-0" />
                <Command.Input
                  autoFocus
                  placeholder="搜索章节、人物、规则或操作…"
                  className="w-full bg-transparent text-[15px] text-[var(--label)] outline-none placeholder:text-[var(--label-tertiary)]"
                />
                <IconButton size="sm" label="关闭" onClick={closePalette}>
                  <X />
                </IconButton>
              </div>

              {/* 结果列表 */}
              <Command.List className="flex-1 overflow-y-auto p-2 space-y-1">
                <Command.Empty className="ui-empty-desc mx-auto py-10 text-center">
                  没有找到。换个章节名或关键词试试。
                </Command.Empty>

                {/* 1. 全局快捷动作 */}
                <Command.Group
                  heading="常用操作"
                  className="cmdk-group"
                >
                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      startNewProject();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Plus />
                      <span>开始新作品</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsGraphModalOpen(true);
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Network  />
                      <span>人物关系图</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  {currentProject && (
                  <>
                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsManuscriptSearchOpen(true);
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Search />
                      <span>全书查找与替换</span>
                    </div>
                    <kbd className="ui-kbd">⌘⇧F</kbd>
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsOutlineBoardOpen(true);
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <LayoutGrid />
                      <span>细纲总览</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  {activeNode && activeNode.level !== 'volume' && activeNode.level !== 'part' && (
                    <Command.Item
                      onSelect={() => {
                        closePalette();
                        setIsChapterSnapshotOpen(true);
                      }}
                      className="cmdk-item"
                    >
                      <div className="flex items-center gap-2.5">
                        <History />
                        <span>本章历史版本</span>
                      </div>
                      <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                    </Command.Item>
                  )}

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleReferencePane();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Columns2 />
                      <span>{isReferencePaneOpen ? '关闭对照分栏' : '打开对照分栏'}</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsExportModalOpen(true);
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Download  />
                      <span>导出这一本</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>
                  </>
                  )}

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleZenMode();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      {isZenMode ? (
                        <Minimize2  />
                      ) : (
                        <Maximize2  />
                      )}
                      <span>
                        {isZenMode ? '退出专注模式' : '专注模式'}
                      </span>
                    </div>
                    <kbd className="ui-kbd">
                      ⌘\
                    </kbd>
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      togglePaperMode();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Scroll  />
                      <span>
                        {paperTheme === 'paper' ? '换回白纸' : '换成羊皮纸'}
                      </span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      toggleTypewriterMode();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Crosshair  />
                      <span>
                        {typewriterMode ? '关闭打字机模式' : '打字机模式'}
                      </span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      setIsSettingsOpen(true);
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Key  />
                      <span>模型与密钥</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      openWritingStylePanel();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <PenLine />
                      <span>文风与人称</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>

                  <Command.Item
                    onSelect={() => {
                      closePalette();
                      useNamingStore.getState().openNamingForge();
                    }}
                    className="cmdk-item"
                  >
                    <div className="flex items-center gap-2.5">
                      <Type />
                      <span>起名</span>
                    </div>
                    <CornerDownLeft className="!w-3.5 !h-3.5 opacity-50" />
                  </Command.Item>
                </Command.Group>

                {/* 2. 章节大纲跳转 */}
                {allNodes.length > 0 && (
                  <Command.Group
                    heading="章节"
                    className="cmdk-group"
                  >
                    {allNodes.map((node) => (
                      <Command.Item
                        key={node.id}
                        value={`${node.title} ${node.level === 'volume' ? '卷' : '章'}`}
                        onSelect={() => handleSelectNode(node.id, node.title)}
                        className="cmdk-item"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          {node.level === 'volume' ? (
                            <Folder className="shrink-0" />
                          ) : (
                            <FileText className="shrink-0" />
                          )}
                          <span className="truncate">{node.title}</span>
                        </div>
                        {node.wordCount > 0 && (
                          <span className="text-[11px] opacity-70 font-mono">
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
                    heading="人物"
                    className="cmdk-group"
                  >
                    {characters.map((char) => (
                      <Command.Item
                        key={char.id}
                        value={`${char.name} ${char.role} ${char.summary || ''}`}
                        onSelect={() => handleSelectCharacter(char.name)}
                        className="cmdk-item"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <User className="shrink-0" />
                          <span className="font-medium text-[var(--label)]">{char.name}</span>
                          <span className="ui-tag ui-tag--character">
                            {char.role === 'protagonist' ? '主角' : '配角'}
                          </span>
                          <span className="text-[var(--label-tertiary)] text-[11px] truncate max-w-[200px]">
                            {char.summary}
                          </span>
                        </div>
                        <span className="text-[11px] opacity-70">插入</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {/* 4. 规则 */}
                {currentProject?.axioms && currentProject.axioms.length > 0 && (
                  <Command.Group
                    heading="规则"
                    className="cmdk-group"
                  >
                    {currentProject.axioms.map((axiom) => (
                      <Command.Item
                        key={axiom.id}
                        value={`${axiom.title} ${axiom.category} ${axiom.content}`}
                        onSelect={() => handleSelectAxiom(axiom.title, axiom.content)}
                        className="cmdk-item"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Scroll className="shrink-0" />
                          <span className="font-medium text-[var(--label)]">{axiom.title}</span>
                          <span className="text-[var(--label-tertiary)] text-[11px] truncate max-w-[220px]">
                            {axiom.content}
                          </span>
                        </div>
                        <span className="text-[11px] opacity-70">插入</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>

              {/* 底部快捷按键提示栏 */}
              <div className="px-5 py-3 border-t border-[var(--separator)] flex items-center justify-between text-[11px] text-[var(--label-tertiary)]">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <kbd className="ui-kbd">
                      ↑↓
                    </kbd>{' '}
                    导航
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="ui-kbd">
                      ↵
                    </kbd>{' '}
                    选择
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="ui-kbd">
                      esc
                    </kbd>{' '}
                    退出
                  </span>
                </div>

              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
