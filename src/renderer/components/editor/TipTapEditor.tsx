// ============================================================================
// ArchiLore — TipTap 复合画布编辑器组件
// 支持行内 @ 唤出角色卡片、分块自动保存、AI 流式伴写与设定审计
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import { useEditorStore } from '../../stores/editor.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { ExportModal } from '../export/ExportModal';
import type { ContentBlock } from '@shared/types/index.js';

export const TipTapEditor: React.FC = () => {
  const { currentProject, characters } = useProjectStore();
  const { activeNode } = useOutlineStore();
  const { blocks, isSaving, lastSavedAt, loadBlocks, saveBlocks } = useEditorStore();
  const { isGenerating, isAuditing, generateCowrite, auditContent } = useAgentStore();

  const [mentionQuery, setMentionQuery] = useState('');
  const [isMentionOpen, setIsMentionOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);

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
            return {
              onStart: (props) => {
                setMentionQuery(props.query);
                setIsMentionOpen(true);
              },
              onUpdate: (props) => {
                setMentionQuery(props.query);
              },
              onExit: () => {
                setIsMentionOpen(false);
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
          `<p>【${activeNode.title}】草稿创建完毕。键入 @ 唤出在场角色卡片，或点击工具栏进行 AI 续写。</p>`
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
        <p className="text-sm">请在左侧大纲树中选择或新增章节开始创作</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-gray-950 overflow-hidden relative">
      {/* 顶部工具与状态栏 */}
      <header className="h-12 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between px-6 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm z-10">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
            {activeNode.title}
          </span>
          <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">
            {activeNode.level === 'volume' ? '卷节点' : '章节正文'}
          </span>
          {isSaving ? (
            <span className="text-[10px] text-amber-500 animate-pulse">正在存盘...</span>
          ) : lastSavedAt ? (
            <span className="text-[10px] text-gray-400">上次保存: {lastSavedAt}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {/* 设定审计按钮 */}
          <button
            onClick={handleAudit}
            disabled={isAuditing}
            className="px-2.5 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 rounded-lg transition flex items-center gap-1 font-medium"
          >
            <span>{isAuditing ? '⏳' : '🛡️'}</span>
            <span>{isAuditing ? '审计中...' : '设定审计'}</span>
          </button>

          {/* AI 伴写续写按钮 */}
          <button
            onClick={handleCowrite}
            disabled={isGenerating}
            className="px-3 py-1 text-xs text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg shadow-sm transition flex items-center gap-1.5 font-medium"
          >
            <span>{isGenerating ? '⚡' : '✨'}</span>
            <span>{isGenerating ? 'Pi 伴写中...' : 'AI 续写'}</span>
          </button>

          {/* 导出成品按钮 */}
          <button
            onClick={() => setIsExportOpen(true)}
            className="px-2.5 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg transition flex items-center gap-1 font-medium"
          >
            <span>📥</span>
            <span>导出</span>
          </button>
        </div>
      </header>

      {/* 核心富文本画布区域 */}
      <div className="flex-1 overflow-y-auto px-12 py-8 max-w-4xl mx-auto w-full">
        <EditorContent editor={editor} />
      </div>

      {/* 导出弹窗 */}
      <ExportModal isOpen={isExportOpen} onClose={() => setIsExportOpen(false)} />

      {/* @ 唤出角色浮窗 */}
      {isMentionOpen && (
        <div className="absolute bottom-6 left-12 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl rounded-xl p-2 z-30 min-w-[200px]">
          <div className="text-[10px] uppercase font-semibold text-gray-400 px-2 py-1">
            选择在场角色装配进记忆
          </div>
          {characters
            .filter((c) => c.name.toLowerCase().includes(mentionQuery.toLowerCase()))
            .map((char) => (
              <div
                key={char.id}
                onClick={() => {
                  editor?.commands.insertContent(` @${char.name} `);
                  setIsMentionOpen(false);
                }}
                className="px-2 py-1.5 hover:bg-sky-50 dark:hover:bg-sky-950/80 text-xs rounded-lg cursor-pointer flex items-center justify-between"
              >
                <span className="font-medium text-gray-800 dark:text-gray-200">
                  {char.name}
                </span>
                <span className="text-[10px] text-gray-400">{char.role}</span>
              </div>
            ))}
          {characters.length === 0 && (
            <div className="text-xs text-gray-400 p-2">未找到角色卡片</div>
          )}
        </div>
      )}
    </div>
  );
};
