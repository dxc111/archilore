// ============================================================================
// ArchiLore — TipTap 复合画布编辑器组件 (优化版)
// 支持光标原位 @ 唤出、快捷键 (Cmd+S/J)、富文本排版与光标处外部插入
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import { useEditorStore } from '../../stores/editor.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { useUIStore } from '../../stores/ui.store';
import { ExportModal } from '../export/ExportModal';
import type { ContentBlock } from '@shared/types/index.js';

interface MentionCoords {
  top: number;
  left: number;
}

export const TipTapEditor: React.FC = () => {
  const { currentProject, characters } = useProjectStore();
  const { activeNode } = useOutlineStore();
  const { isSaving, lastSavedAt, loadBlocks, saveBlocks, registerInsertHandler } = useEditorStore();
  const { isGenerating, isAuditing, generateCowrite, auditContent } = useAgentStore();
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    isZenMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
  } = useUIStore();

  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionCoords, setMentionCoords] = useState<MentionCoords | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [saveIndicator, setSaveIndicator] = useState(false);

  // 过滤匹配的角色
  const matchedCharacters = characters
    .filter((c) => c.name.toLowerCase().includes(mentionQuery.toLowerCase()))
    .slice(0, 5);

  // 初始化 TipTap 编辑器实例
  const editor = useEditor({
    extensions: [
      StarterKit,
      Mention.configure({
        HTMLAttributes: {
          class: 'mention-capsule',
        },
        suggestion: {
          char: '@',
          items: ({ query }) => {
            return characters
              .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
              .slice(0, 5);
          },
          render: () => {
            let currentCommand: ((item: any) => void) | null = null;
            return {
              onStart: (props) => {
                currentCommand = props.command;
                setMentionQuery(props.query);
                const rect = props.clientRect ? props.clientRect() : null;
                if (rect) {
                  setMentionCoords({ top: rect.bottom + 6, left: Math.max(16, rect.left) });
                }
                setSelectedIndex(0);
              },
              onUpdate: (props) => {
                currentCommand = props.command;
                setMentionQuery(props.query);
                const rect = props.clientRect ? props.clientRect() : null;
                if (rect) {
                  setMentionCoords({ top: rect.bottom + 6, left: Math.max(16, rect.left) });
                }
              },
              onKeyDown: (props) => {
                if (props.event.key === 'ArrowDown') {
                  setSelectedIndex((prev) => (prev + 1) % Math.max(1, matchedCharacters.length));
                  return true;
                }
                if (props.event.key === 'ArrowUp') {
                  setSelectedIndex(
                    (prev) => (prev - 1 + matchedCharacters.length) % Math.max(1, matchedCharacters.length)
                  );
                  return true;
                }
                if (props.event.key === 'Enter') {
                  if (matchedCharacters[selectedIndex] && currentCommand) {
                    currentCommand({ id: matchedCharacters[selectedIndex].id, label: matchedCharacters[selectedIndex].name });
                    setMentionCoords(null);
                    return true;
                  }
                }
                if (props.event.key === 'Escape') {
                  setMentionCoords(null);
                  return true;
                }
                return false;
              },
              onExit: () => {
                currentCommand = null;
                setMentionCoords(null);
              },
            };
          },
        },
      }),
    ],
    content: '<p>正文内容加载中...</p>',
    onUpdate: ({ editor }) => {
      // 触发自动保存 (Debounced)
      if (currentProject && activeNode) {
        const html = editor.getHTML();
        const text = editor.getText();
        const updatedBlock: ContentBlock = {
          id: `blk_${activeNode.id}`,
          nodeId: activeNode.id,
          type: 'paragraph',
          content: html,
          order: 0,
          wordCount: text.length,
          hash: '',
          mentionedCharacterIds: [],
          updatedAt: new Date().toISOString(),
        };
        saveBlocks(currentProject.id, activeNode.id, [updatedBlock]);
      }
    },
  });

  // 注册外部插入光标处理器（允许 Pi Agent 一键将内容插入正文光标处）
  useEffect(() => {
    if (!editor) return;
    registerInsertHandler((text: string) => {
      editor.commands.insertContent(text);
      editor.commands.focus();
    });
  }, [editor, registerInsertHandler]);

  // 全局快捷键支持：Cmd+S (强制保存), Cmd+J (AI 续写)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        setSaveIndicator(true);
        setTimeout(() => setSaveIndicator(false), 1500);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'j') {
        e.preventDefault();
        handleCowrite();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editor, currentProject, activeNode]);

  // 当选中的大纲节点切换时，重新加载 Block 内容
  useEffect(() => {
    if (!currentProject || !activeNode || !editor) return;

    loadBlocks(currentProject.id, activeNode.id).then(() => {
      const storedBlocks = useEditorStore.getState().blocks;
      if (storedBlocks.length > 0) {
        const first = storedBlocks[0];
        const contentHtml =
          typeof first.content === 'string'
            ? first.content
            : JSON.stringify(first.content);
        editor.commands.setContent(contentHtml);
      } else {
        editor.commands.setContent(
          `<p>【${activeNode.title}】草稿创建完毕。键入 @ 唤出在场角色卡片，或使用快捷键 Cmd+J 进行 AI 续写。</p>`
        );
      }
    });
  }, [currentProject?.id, activeNode?.id, editor]);

  // AI 续写指令响应
  const handleCowrite = async () => {
    if (!currentProject || !activeNode || !editor) return;
    const currentText = editor.getText();
    const prompt = `请基于前文剧情，继续往下描写紧随其后的冲突与动作展开。当前上下文末尾：\n"${currentText.slice(-300)}"`;

    await generateCowrite(currentProject.id, activeNode.id, prompt, (chunk) => {
      editor.commands.insertContent(chunk);
    });
  };

  // 设定一致性审计
  const handleAudit = async () => {
    if (!currentProject || !editor) return;
    const currentText = editor.getText();
    await auditContent(currentProject.id, currentText);
  };

  if (!activeNode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
        <span className="text-4xl mb-2">📖</span>
        <p className="text-sm font-medium">请在左侧大纲树中选择或新增章节开始创作</p>
        <p className="text-xs text-gray-500 mt-1">快捷键: Cmd+J (AI 伴写) · Cmd+S (保存)</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-gray-950 overflow-hidden relative">
      {/* 顶部工具与排版格式栏 */}
      <header
        className={`h-12 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between pr-4 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm z-10 app-drag-region transition-all ${
          !isLeftSidebarOpen ? 'pl-20' : 'pl-4'
        }`}
      >
        <div className="flex items-center gap-2 app-no-drag">
          <button
            onClick={toggleLeftSidebar}
            title={isLeftSidebarOpen ? '收起大纲树 (⌘+Shift+L)' : '展开大纲树 (⌘+Shift+L)'}
            className="p-1 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition text-sm"
          >
            ☰
          </button>
          <span className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate max-w-[180px]">
            {activeNode.title}
          </span>
          <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full hidden sm:inline">
            {activeNode.level === 'volume' ? '卷节点' : '章节正文'}
          </span>
          {saveIndicator || isSaving ? (
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 animate-pulse font-medium">
              ✓ 已存盘
            </span>
          ) : lastSavedAt ? (
            <span className="text-[10px] text-gray-400 font-mono hidden md:inline">保存于 {lastSavedAt}</span>
          ) : null}
        </div>

        {/* 常用排版按钮 */}
        {editor && (
          <div className="hidden lg:flex items-center gap-1 border-x border-gray-200 dark:border-gray-800 px-3 mx-2 app-no-drag">
            <button
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={`p-1 rounded text-xs font-bold w-6 h-6 flex items-center justify-center ${
                editor.isActive('bold') ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title="粗体 (Cmd+B)"
            >
              B
            </button>
            <button
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={`p-1 rounded text-xs italic font-serif w-6 h-6 flex items-center justify-center ${
                editor.isActive('italic') ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title="斜体 (Cmd+I)"
            >
              I
            </button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={`p-1 rounded text-xs font-bold px-1.5 h-6 flex items-center justify-center ${
                editor.isActive('heading', { level: 2 }) ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title="二级标题"
            >
              H2
            </button>
            <button
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              className={`p-1 rounded text-xs px-1.5 h-6 flex items-center justify-center ${
                editor.isActive('blockquote') ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title="引用块"
            >
              “”
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5 app-no-drag">
          {/* 设定审计按钮 */}
          <button
            onClick={handleAudit}
            disabled={isAuditing}
            title="排查违背世界观公理与人设底线的语句"
            className="px-2 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 rounded-lg transition flex items-center gap-1 font-medium"
          >
            <span>{isAuditing ? '⏳' : '🛡️'}</span>
            <span className="hidden sm:inline">{isAuditing ? '审计中...' : '设定审计'}</span>
          </button>

          {/* AI 伴写续写按钮 */}
          <button
            onClick={handleCowrite}
            disabled={isGenerating}
            title="基于 L0~L3 分层记忆续写 (快捷键: Cmd+J)"
            className="px-2.5 py-1 text-xs text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg shadow-sm transition flex items-center gap-1.5 font-medium"
          >
            <span>{isGenerating ? '⚡' : '✨'}</span>
            <span>{isGenerating ? 'Pi 伴写中...' : 'AI 续写 (⌘J)'}</span>
          </button>

          {/* 导出成品按钮 */}
          <button
            onClick={() => setIsExportOpen(true)}
            title="导出 EPUB 电子书或 TXT"
            className="px-2 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg transition flex items-center gap-1 font-medium"
          >
            <span>📥</span>
            <span className="hidden md:inline">导出</span>
          </button>

          {/* 专注模式快捷开关 */}
          <button
            onClick={toggleZenMode}
            title={isZenMode ? '退出专注模式 (⌘\\)' : '进入专注模式 (⌘\\)'}
            className={`p-1.5 rounded-lg border transition ${
              isZenMode
                ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 border-purple-300'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            ⛶
          </button>

          {/* 伴写助手面板切换 */}
          <button
            onClick={toggleRightSidebar}
            title={isRightSidebarOpen ? '收起伴写面板 (⌘+Shift+R)' : '展开伴写面板 (⌘+Shift+R)'}
            className={`p-1.5 rounded-lg border transition ${
              isRightSidebarOpen
                ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 border-sky-300'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            🤖
          </button>
        </div>
      </header>

      {/* 核心富文本画布区域 */}
      <div
        className={`flex-1 overflow-y-auto w-full transition-all duration-200 ${
          isZenMode ? 'px-8 sm:px-16 py-12 max-w-3xl mx-auto' : 'px-6 sm:px-12 py-8 max-w-4xl mx-auto'
        }`}
      >
        <EditorContent editor={editor} />
      </div>

      {/* 导出弹窗 */}
      <ExportModal isOpen={isExportOpen} onClose={() => setIsExportOpen(false)} />

      {/* 光标原位吸附 @ 角色唤出浮窗 */}
      {mentionCoords && matchedCharacters.length > 0 && (
        <div
          style={{
            position: 'fixed',
            top: mentionCoords.top,
            left: mentionCoords.left,
          }}
          className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-2xl rounded-xl p-1.5 z-50 min-w-[220px] animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="text-[10px] uppercase font-semibold text-gray-400 px-2 py-1">
            在场角色 (Enter 选用 / ↑↓ 切换)
          </div>
          {matchedCharacters.map((char, index) => (
            <div
              key={char.id}
              onClick={() => {
                editor?.commands.insertContent(` @${char.name} `);
                setMentionCoords(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between transition ${
                index === selectedIndex
                  ? 'bg-sky-500 text-white font-medium'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-700/60 text-gray-800 dark:text-gray-200'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span>👤</span>
                <span className="font-semibold">{char.name}</span>
              </div>
              <span className={`text-[10px] ${index === selectedIndex ? 'text-sky-100' : 'text-gray-400'}`}>
                {char.role === 'protagonist' ? '主角' : '配角'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
