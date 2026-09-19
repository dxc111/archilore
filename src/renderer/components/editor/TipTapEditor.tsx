// ============================================================================
// ArchiLore — TipTap 复合画布编辑器组件 (优化版)
// 支持光标原位 @ 唤出、快捷键 (Cmd+S/J)、富文本排版与光标处外部插入
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bold as BoldIcon,
  Italic as ItalicIcon,
  Heading2,
  Quote,
  Scroll,
  Crosshair,
  ShieldAlert,
  Sparkles,
  Download,
  Maximize2,
  Minimize2,
  Bot,
  PanelLeft,
  BookOpen,
  User,
  Trees,
  Flame,
  Zap,
  BrainCircuit,
  Check,
  X,
  ArrowRight,
  Focus,
  ListTree,
  Clock,
  AlignLeft,
} from 'lucide-react';
import { useEditorStore } from '../../stores/editor.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { useUIStore } from '../../stores/ui.store';
import { ExportModal } from '../export/ExportModal';
import { useToastStore } from '../../stores/toast.store';
import { Tooltip } from '../common/Tooltip';
import type { ContentBlock, Character } from '@shared/types/index.js';

interface MentionCoords {
  top: number;
  left: number;
}

export const TipTapEditor: React.FC = () => {
  const { currentProject, characters } = useProjectStore();
  const { activeNode } = useOutlineStore();
  const { isSaving, lastSavedAt, loadBlocks, saveBlocks, registerInsertHandler } = useEditorStore();
  const { isGenerating, isAuditing, generateCowrite, auditContent } = useAgentStore();
  const { showToast } = useToastStore();
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    isZenMode,
    fontFamily,
    fontSize,
    paperMode,
    typewriterMode,
    focusMode,
    isChapterOutlineOpen,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
    toggleFontFamily,
    setFontSize,
    togglePaperMode,
    toggleTypewriterMode,
    toggleFocusMode,
    toggleChapterOutline,
  } = useUIStore();

  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionCoords, setMentionCoords] = useState<MentionCoords | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [saveIndicator, setSaveIndicator] = useState(false);

  // 选中文本悬浮工具栏 (Selection Bubble Toolbar)
  const [selectedText, setSelectedText] = useState('');
  const [selectionCoords, setSelectionCoords] = useState<{ top: number; left: number } | null>(null);

  // 角色卡片悬浮预览 (Character Hover Card)
  const [hoveredCharacter, setHoveredCharacter] = useState<{
    character: Character;
    rect: { top: number; left: number };
  } | null>(null);

  const editorContainerRef = React.useRef<HTMLDivElement>(null);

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
    onSelectionUpdate: ({ editor }) => {
      const { from, to, empty } = editor.state.selection;
      if (!empty) {
        const text = editor.state.doc.textBetween(from, to, ' ');
        if (text.trim().length > 0) {
          const start = editor.view.coordsAtPos(from);
          const end = editor.view.coordsAtPos(to);
          setSelectionCoords({
            top: Math.max(16, start.top - 46),
            left: (start.left + end.left) / 2,
          });
          setSelectedText(text);
          return;
        }
      }
      setSelectionCoords(null);
      setSelectedText('');

      // 打字机模式：将当前光标所在行自动居中滚动到视口中央
      if (useUIStore.getState().typewriterMode && editorContainerRef.current) {
        try {
          const coords = editor.view.coordsAtPos(from);
          const container = editorContainerRef.current;
          const containerRect = container.getBoundingClientRect();
          const targetY = containerRect.top + containerRect.height / 2;
          const diff = coords.top - targetY;
          if (Math.abs(diff) > 15) {
            container.scrollTo({
              top: container.scrollTop + diff,
              behavior: 'smooth',
            });
          }
        } catch {
          // ignore coordinate errors
        }
      }

      // Focus 模式：为当前光标所在顶层段落标记 is-focused
      if (useUIStore.getState().focusMode) {
        try {
          const domInfo = editor.view.domAtPos(from);
          const targetEl =
            domInfo.node instanceof Element ? domInfo.node : domInfo.node.parentElement;
          const blockEl = targetEl?.closest('.ProseMirror > *');
          if (blockEl) {
            editor.view.dom.querySelectorAll('.ProseMirror > .is-focused').forEach((el) => {
              if (el !== blockEl) el.classList.remove('is-focused');
            });
            blockEl.classList.add('is-focused');
          }
        } catch {
          // ignore
        }
      }
    },
  });

  // 实时阅读与精细字数度量
  const readingStats = React.useMemo(() => {
    if (!editor) {
      return { words: 0, chars: 0, paragraphs: 0, readingMin: 1, speechMin: 1 };
    }
    const text = editor.getText();
    const chars = text.replace(/\s+/g, '').length;
    const cjk = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const nonCjkWords = (text.replace(/[\u4e00-\u9fa5]/g, ' ').match(/\b\w+\b/g) || []).length;
    const words = cjk + nonCjkWords;
    let paragraphs = 0;
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'paragraph' && node.textContent.trim()) {
        paragraphs++;
      }
    });
    const readingMin = Math.max(1, Math.ceil(words / 380));
    const speechMin = Math.max(1, Math.ceil(words / 220));
    return { words, chars, paragraphs, readingMin, speechMin };
  }, [editor?.state.doc]);

  // 章节内小节与标题导航提取
  const chapterHeadings = React.useMemo(() => {
    if (!editor) return [];
    const items: Array<{ id: string; title: string; level: number; pos: number }> = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        const title = node.textContent.trim();
        if (title) {
          items.push({
            id: `heading-${pos}`,
            title,
            level: node.attrs.level || 2,
            pos,
          });
        }
      }
    });
    return items;
  }, [editor?.state.doc]);

  const scrollToPos = (pos: number) => {
    if (!editor || !editorContainerRef.current) return;
    try {
      editor.commands.setTextSelection(pos);
      const coords = editor.view.coordsAtPos(pos);
      const container = editorContainerRef.current;
      const rect = container.getBoundingClientRect();
      container.scrollTo({
        top: container.scrollTop + (coords.top - rect.top) - 80,
        behavior: 'smooth',
      });
    } catch {
      // ignore
    }
  };

  const handlePolishSelection = async () => {
    if (!currentProject || !activeNode || !selectedText) return;
    showToast('已启动局部段落深度文学润色...', 'info');
    const prompt = `请对以下选中的小说片段进行深度文学润色，提升冲突张力、遣词造句与氛围描写：\n"${selectedText}"`;
    await generateCowrite(currentProject.id, activeNode.id, prompt);
    setSelectionCoords(null);
  };

  const handleAuditSelection = async () => {
    if (!currentProject || !selectedText) return;
    showToast('正在排查选中文本的世界观公理冲突...', 'info');
    await auditContent(currentProject.id, selectedText);
    setSelectionCoords(null);
  };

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
        showToast('章节已实时存盘到本地 SQLite', 'success');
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
    showToast('Pi Agent 正在基于分层记忆续写正文...', 'info');
    const currentText = editor.getText();
    const prompt = `请基于前文剧情，继续往下描写紧随其后的冲突与动作展开。当前上下文末尾：\n"${currentText.slice(-300)}"`;

    await generateCowrite(currentProject.id, activeNode.id, prompt, (chunk) => {
      editor.commands.insertContent(chunk);
    });
  };

  // 设定一致性审计
  const handleAudit = async () => {
    if (!currentProject || !editor) return;
    showToast('正在排查世界观公理与人设一致性...', 'info');
    const currentText = editor.getText();
    await auditContent(currentProject.id, currentText);
  };

  // 角色卡片微交互鼠标悬浮跟踪
  const handleEditorMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest('.mention-capsule');
    if (target) {
      const name = target.textContent?.replace('@', '').trim();
      const found = characters.find((c) => c.name === name);
      if (found) {
        const rect = target.getBoundingClientRect();
        setHoveredCharacter({
          character: found,
          rect: { top: rect.bottom + 6, left: Math.max(16, rect.left) },
        });
        return;
      }
    }
    if (hoveredCharacter) {
      setHoveredCharacter(null);
    }
  };

  // 破冰起草预置灵感卡片
  const editorText = editor?.getText().trim() || '';
  const isDraftEmpty =
    !editorText ||
    editorText.includes('草稿创建完毕。键入 @ 唤出在场角色卡片') ||
    editorText === '正文内容加载中...';

  const starterTemplates = [
    {
      title: '环境渲染起笔',
      content:
        '夜幕低垂，暴雨如瀑布般冲刷着古老长廊的彩色玻璃，闪电撕裂苍穹的瞬间，将斑驳的石雕阴影拉得极长。',
    },
    {
      title: '冲突对白切入',
      content:
        '“你明明立过血誓，绝不再踏足这片被神明遗弃的禁域！”愤怒的声音在空荡的大殿石柱间回荡。',
    },
    {
      title: '危机动作突发',
      content:
        '刺耳的警报骤然划破寂静，液压阀伴随着浓烈蒸汽喷涌而出，厚重的防爆闸门正以不可逆的速度轰然坠落。',
    },
    {
      title: '悬念独白引入',
      content:
        '他低头凝视着掌心那枚散发着微弱幽蓝冷光的纹章——这是他在这个崩坏世界中，唯一能证明自己曾经存在过的信物。',
    },
  ];

  const handleApplyStarter = (content: string) => {
    if (!editor) return;
    editor.commands.setContent(`<p>${content}</p>`);
    editor.commands.focus('end');
    showToast('已填入起笔灵感，请继续尽情挥洒！', 'success');
  };

  if (!activeNode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8 space-y-2">
        <BookOpen className="w-12 h-12 text-gray-300 dark:text-gray-700 stroke-[1.2]" />
        <p className="text-sm font-medium text-gray-600 dark:text-gray-300">请在左侧大纲树中选择或新增章节开始创作</p>
        <p className="text-xs text-gray-400">快捷键: Cmd+J (AI 伴写) · Cmd+S (保存)</p>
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
          <Tooltip content={isLeftSidebarOpen ? "收起大纲树" : "展开大纲树"} shortcut="⌘+Shift+L" side="bottom">
            <button
              onClick={toggleLeftSidebar}
              className="p-1.5 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </Tooltip>
          <span className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate max-w-[180px]">
            {activeNode.title}
          </span>
          <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full hidden sm:inline">
            {activeNode.level === 'volume' ? '卷节点' : '章节正文'}
          </span>
          <span className="text-[10px] text-gray-400 font-mono hidden md:inline">
            ~{Math.max(1, Math.ceil((activeNode.wordCount || 0) / 400))}分钟读完
          </span>
          {saveIndicator || isSaving ? (
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 animate-pulse font-medium flex items-center gap-1">
              <Check className="w-3 h-3" /> 已存盘
            </span>
          ) : lastSavedAt ? (
            <span className="text-[10px] text-gray-400 font-mono hidden lg:inline">保存于 {lastSavedAt}</span>
          ) : null}
        </div>

        {/* 中间排版格式与文学阅读控制栏 */}
        {editor && (
          <div className="hidden lg:flex items-center gap-1.5 border-x border-gray-200 dark:border-gray-800 px-3 mx-2 app-no-drag">
            {/* 基础富文本 */}
            <Tooltip content="粗体" shortcut="⌘B" side="bottom">
              <button
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={`p-1 rounded text-xs w-6 h-6 flex items-center justify-center transition ${
                  editor.isActive('bold') ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <BoldIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content="斜体" shortcut="⌘I" side="bottom">
              <button
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={`p-1 rounded text-xs w-6 h-6 flex items-center justify-center transition ${
                  editor.isActive('italic') ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <ItalicIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content="二级标题" side="bottom">
              <button
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={`p-1 rounded text-xs font-bold px-1.5 h-6 flex items-center justify-center transition ${
                  editor.isActive('heading', { level: 2 }) ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Heading2 className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content="引用/对白块" side="bottom">
              <button
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                className={`p-1 rounded text-xs px-1.5 h-6 flex items-center justify-center transition ${
                  editor.isActive('blockquote') ? 'bg-gray-200 dark:bg-gray-700 text-sky-600' : 'text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Quote className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            <span className="w-px h-3.5 bg-gray-200 dark:bg-gray-800 mx-1" />

            {/* 文学排版字体与字号调节 */}
            <Tooltip content="切换字体（宋体/黑体）" side="bottom">
              <button
                onClick={toggleFontFamily}
                className="px-1.5 py-0.5 rounded text-[11px] font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition"
              >
                {fontFamily === 'serif' ? '宋体' : '黑体'}
              </button>
            </Tooltip>

            <div className="flex items-center gap-0.5 text-gray-500">
              <Tooltip content="缩小字号" side="bottom">
                <button
                  onClick={() => setFontSize(fontSize - 1)}
                  className="px-1 py-0.5 text-[11px] hover:bg-gray-100 dark:hover:bg-gray-800 rounded font-semibold"
                >
                  A-
                </button>
              </Tooltip>
              <span className="text-[10px] font-mono text-gray-400 w-4 text-center">{fontSize}</span>
              <Tooltip content="放大字号" side="bottom">
                <button
                  onClick={() => setFontSize(fontSize + 1)}
                  className="px-1 py-0.5 text-[11px] hover:bg-gray-100 dark:hover:bg-gray-800 rounded font-semibold"
                >
                  A+
                </button>
              </Tooltip>
            </div>

            {/* 护眼羊皮纸模式 */}
            <Tooltip content={paperMode ? "切换至默认配色" : "护眼羊皮纸模式"} side="bottom">
              <button
                onClick={togglePaperMode}
                className={`p-1 rounded transition ${
                  paperMode
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Scroll className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            {/* 打字机居中模式 */}
            <Tooltip content={typewriterMode ? "退出打字机居中模式" : "开启打字机居中模式 (光标行居中)"} side="bottom">
              <button
                onClick={toggleTypewriterMode}
                className={`p-1 rounded transition ${
                  typewriterMode
                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-300'
                    : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            {/* 段落聚焦模式 */}
            <Tooltip content={focusMode ? "退出段落聚焦模式" : "开启段落聚焦模式 (淡化非编辑段落)"} side="bottom">
              <button
                onClick={toggleFocusMode}
                className={`p-1 rounded transition ${
                  focusMode
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300'
                    : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Focus className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            {/* 章节内小节目录 */}
            <Tooltip content={isChapterOutlineOpen ? "收起章节小节目录" : "展开章节小节目录 (TOC)"} side="bottom">
              <button
                onClick={toggleChapterOutline}
                className={`p-1 rounded transition ${
                  isChapterOutlineOpen
                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-300'
                    : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          </div>
        )}

        <div className="flex items-center gap-1.5 app-no-drag">
          {/* 设定审计按钮 */}
          <Tooltip content="排查违背世界观公理与人设底线的语句" side="bottom">
            <button
              onClick={handleAudit}
              disabled={isAuditing}
              className="px-2 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 rounded-lg transition flex items-center gap-1 font-medium"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAuditing ? '审计中...' : '设定审计'}</span>
            </button>
          </Tooltip>

          {/* AI 伴写续写按钮 */}
          <Tooltip content="基于 L0~L3 分层记忆续写" shortcut="⌘J" side="bottom">
            <button
              onClick={handleCowrite}
              disabled={isGenerating}
              className="px-2.5 py-1 text-xs text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg shadow-sm transition flex items-center gap-1.5 font-medium"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGenerating ? 'Pi 伴写中...' : 'AI 续写 (⌘J)'}</span>
            </button>
          </Tooltip>

          {/* 导出成品按钮 */}
          <Tooltip content="导出 EPUB 电子书或 TXT 纯文本" side="bottom">
            <button
              onClick={() => setIsExportOpen(true)}
              className="px-2 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg transition flex items-center gap-1 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">导出</span>
            </button>
          </Tooltip>

          {/* 专注模式快捷开关 */}
          <Tooltip content={isZenMode ? "退出专注模式" : "进入专注模式"} shortcut="⌘\" side="bottom">
            <button
              onClick={toggleZenMode}
              className={`p-1.5 rounded-lg border transition ${
                isZenMode
                  ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 border-purple-300'
                  : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {isZenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </Tooltip>

          {/* 伴写助手面板切换 */}
          <Tooltip content={isRightSidebarOpen ? "收起伴写面板" : "展开伴写面板"} shortcut="⌘+Shift+R" side="bottom">
            <button
              onClick={toggleRightSidebar}
              className={`p-1.5 rounded-lg border transition ${
                isRightSidebarOpen
                  ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 border-sky-300'
                  : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        </div>
      </header>

      {/* 核心富文本画布区域 */}
      <div
        ref={editorContainerRef}
        onMouseMove={handleEditorMouseMove}
        onMouseLeave={() => setHoveredCharacter(null)}
        className={`flex-1 overflow-y-auto w-full transition-all duration-200 ${
          isZenMode ? 'px-8 sm:px-16 py-12 max-w-3xl mx-auto' : 'px-6 sm:px-12 py-8 max-w-4xl mx-auto'
        } ${fontFamily === 'serif' ? 'font-literary-serif' : 'font-literary-sans'} ${
          paperMode ? 'theme-paper' : ''
        } ${focusMode ? 'mode-focus' : ''}`}
        style={{ fontSize: `${fontSize}px` }}
      >
        {/* 破冰起草灵感引信 (仅在正文为空或默认模板时展示) */}
        {isDraftEmpty && (
          <div className="mb-6 p-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/40 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="text-xs font-bold text-sky-800 dark:text-sky-300 mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-600" />
              <span>破冰起草 · 灵感引信</span>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
              面对空白文档无从下笔？选择下方经典开篇范式，一键注入第一行文字：
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {starterTemplates.map((item, idx) => {
                const Icon = [Trees, Flame, Zap, BrainCircuit][idx] || Sparkles;
                return (
                  <motion.button
                    key={item.title}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleApplyStarter(item.content)}
                    className="text-left p-2.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700/60 hover:border-sky-400 dark:hover:border-sky-500 hover:shadow-sm transition group"
                  >
                    <div className="font-semibold text-xs text-gray-800 dark:text-gray-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-sky-500" />
                        <span>{item.title}</span>
                      </span>
                      <ArrowRight className="w-3 h-3 text-gray-400 group-hover:translate-x-0.5 transition" />
                    </div>
                    <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                      {item.content}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        <EditorContent editor={editor} />
      </div>

      {/* 选中文本上下文悬浮操作条 (Selection Floating Bubble + Motion Spring) */}
      <AnimatePresence>
        {selectionCoords && selectedText && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            style={{
              position: 'fixed',
              top: Math.max(56, selectionCoords.top),
              left: Math.max(140, Math.min(window.innerWidth - 180, selectionCoords.left)),
              transform: 'translateX(-50%)',
            }}
            className="z-50 bg-gray-900/95 text-white dark:bg-gray-800/95 border border-gray-700 shadow-2xl rounded-full px-2.5 py-1.5 flex items-center gap-1.5 backdrop-blur-md text-xs select-none"
          >
            <button
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={`p-1 rounded hover:bg-gray-700 transition ${
                editor?.isActive('bold') ? 'text-sky-400' : ''
              }`}
              title="粗体"
            >
              <BoldIcon className="w-3 h-3" />
            </button>
            <button
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={`p-1 rounded hover:bg-gray-700 transition ${
                editor?.isActive('italic') ? 'text-sky-400' : ''
              }`}
              title="斜体"
            >
              <ItalicIcon className="w-3 h-3" />
            </button>
            <button
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              className="p-1 rounded hover:bg-gray-700 transition"
              title="转为引用/对白"
            >
              <Quote className="w-3 h-3" />
            </button>
            <span className="w-px h-3.5 bg-gray-700 mx-0.5" />
            <button
              onClick={handlePolishSelection}
              className="px-2.5 py-0.5 rounded bg-sky-600 hover:bg-sky-500 font-medium text-[11px] flex items-center gap-1 shadow-xs transition"
              title="AI 对所选文字进行文学润色"
            >
              <Sparkles className="w-3 h-3" />
              <span>润色片段</span>
            </button>
            <button
              onClick={handleAuditSelection}
              className="px-2.5 py-0.5 rounded bg-amber-600 hover:bg-amber-500 font-medium text-[11px] flex items-center gap-1 shadow-xs transition"
              title="检查选中文句的世界观公理冲突"
            >
              <ShieldAlert className="w-3 h-3" />
              <span>排查冲突</span>
            </button>
            <button
              onClick={() => setSelectionCoords(null)}
              className="text-gray-400 hover:text-white p-0.5 rounded transition"
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 导出弹窗 */}
      <ExportModal isOpen={isExportOpen} onClose={() => setIsExportOpen(false)} />

      {/* 光标原位吸附 @ 角色唤出浮窗 (带 Motion 过渡) */}
      <AnimatePresence>
        {mentionCoords && matchedCharacters.length > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            style={{
              position: 'fixed',
              top: Math.min(window.innerHeight - 200, mentionCoords.top),
              left: Math.max(16, Math.min(window.innerWidth - 240, mentionCoords.left)),
            }}
            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-2xl rounded-xl p-1.5 z-50 min-w-[220px]"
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
                  <User className="w-3.5 h-3.5" />
                  <span className="font-semibold">{char.name}</span>
                </div>
                <span className={`text-[10px] ${index === selectedIndex ? 'text-sky-100' : 'text-gray-400'}`}>
                  {char.role === 'protagonist' ? '主角' : '配角'}
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 角色卡片微交互悬浮预览 (Character Hover Card + 自适应防溢出翻转) */}
      <AnimatePresence>
        {hoveredCharacter && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 4 }}
            transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            style={{
              position: 'fixed',
              top:
                hoveredCharacter.rect.top + 210 > window.innerHeight
                  ? Math.max(60, hoveredCharacter.rect.top - 190)
                  : hoveredCharacter.rect.top,
              left: Math.max(16, Math.min(window.innerWidth - 300, hoveredCharacter.rect.left)),
            }}
            className="z-50 bg-white/95 dark:bg-gray-800/95 border border-gray-200 dark:border-gray-700 shadow-2xl rounded-xl p-3.5 w-72 backdrop-blur-md pointer-events-none select-none text-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                  {hoveredCharacter.character.name}
                </span>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  hoveredCharacter.character.role === 'protagonist'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                }`}
              >
                {hoveredCharacter.character.role === 'protagonist' ? '主角' : '配角'}
              </span>
            </div>

            <p className="text-gray-600 dark:text-gray-300 leading-relaxed line-clamp-3 text-[11px] mb-2">
              {hoveredCharacter.character.summary || hoveredCharacter.character.appearance || '暂无人物小传'}
            </p>

            {hoveredCharacter.character.visualAnchorPrompt && (
              <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60 text-[10px] text-gray-500 dark:text-gray-400">
                <span className="font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1 mb-0.5">
                  <Sparkles className="w-3 h-3 text-purple-500" />
                  <span>视觉锚点:</span>
                </span>
                <span className="italic">{hoveredCharacter.character.visualAnchorPrompt}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 实时阅读度量胶囊 (Reading Stats Pill) */}
      <div className="absolute bottom-3 right-4 z-20 flex items-center gap-2 bg-white/90 dark:bg-gray-900/90 backdrop-blur border border-gray-200/80 dark:border-gray-800 shadow-sm rounded-full px-3 py-1 text-[11px] text-gray-500 dark:text-gray-400 select-none pointer-events-auto">
        <span className="flex items-center gap-1 font-mono font-medium text-gray-700 dark:text-gray-200">
          <AlignLeft className="w-3 h-3 text-sky-500" />
          {readingStats.words.toLocaleString()} 字
        </span>
        <span className="w-px h-2.5 bg-gray-200 dark:bg-gray-700" />
        <span className="flex items-center gap-1 font-mono hidden sm:inline-flex">
          <Clock className="w-3 h-3 text-amber-500" />
          读 ~{readingStats.readingMin} 分 / 朗 ~{readingStats.speechMin} 分
        </span>
        <span className="w-px h-2.5 bg-gray-200 dark:bg-gray-700 hidden sm:inline-block" />
        <span className="font-mono">{readingStats.paragraphs} 段</span>
      </div>

      {/* 章节段落大纲悬浮抽屉 (Chapter Headings TOC Drawer) */}
      <AnimatePresence>
        {isChapterOutlineOpen && (
          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ type: 'spring', stiffness: 450, damping: 30 }}
            className="absolute top-14 right-4 z-30 w-64 max-h-[calc(100vh-160px)] flex flex-col bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border border-gray-200 dark:border-gray-800 shadow-2xl rounded-2xl p-3 select-none"
          >
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-200">
                <ListTree className="w-3.5 h-3.5 text-sky-500" />
                <span>章节小节目录</span>
              </div>
              <button
                onClick={toggleChapterOutline}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto mt-2 space-y-1 pr-1 text-xs">
              {chapterHeadings.length === 0 ? (
                <div className="py-8 text-center text-gray-400 text-[11px] leading-relaxed">
                  暂无小节标题<br />
                  <span className="text-[10px] text-gray-400/80">在正文中使用「二级标题」即可生成</span>
                </div>
              ) : (
                chapterHeadings.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => scrollToPos(h.pos)}
                    className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:text-sky-600 dark:hover:text-sky-400 text-gray-600 dark:text-gray-300 transition truncate ${
                      h.level === 3 ? 'pl-5 text-[11px]' : 'font-medium'
                    }`}
                    title={h.title}
                  >
                    {h.title}
                  </button>
                ))
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};
