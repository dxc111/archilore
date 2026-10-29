// ============================================================================
// Archilore — TipTap 复合画布编辑器组件 (优化版)
// 支持光标原位 @ 唤出、快捷键 (Cmd+S/J)、富文本排版与光标处外部插入
// ============================================================================

import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { DOMSerializer, Fragment } from '@tiptap/pm/model';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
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
  Sparkles,
  Square,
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
  Focus,
  ListTree,
  Clock,
  AlignLeft,
  Eraser,
  Pencil,
  ChevronDown,
  MapPin,
} from 'lucide-react';
import { useEditorStore } from '../../stores/editor.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { useUIStore } from '../../stores/ui.store';
import { useDeAiStore } from '../../stores/de-ai.store';
import { useLocationStore } from '../../stores/location.store';
import { ExportModal } from '../export/ExportModal';
import { DeAiModal } from './DeAiModal';
import { ChapterTitleModal } from './ChapterTitleModal';
import { ChapterPendingStrip } from '../agent/PendingMentions';
import { TypographyPopover } from './TypographyPopover';
import { useToastStore } from '../../stores/toast.store';
import { Tooltip } from '../common/Tooltip';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { paragraphFocusWindow } from './focus-band';
import type { ContentBlock, Character } from '@shared/types/index.js';
import { recentCharacterStatus } from '@shared/manuscript-rules';
import { rememberLastChapter } from '../../session-resume';

function proseHtml(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped.split(/\n\s*\n/).map((paragraph) => '<p>' + paragraph.replace(/\n/g, '<br>') + '</p>').join('');
}

interface MentionCoords {
  top: number;
  left: number;
}

interface ParagraphFocusMark {
  blocks: number[];
  tall: boolean;
  caretY: number;
  line: number;
  span: number;
  caretTop: number;
}

function sameFocusMark(a: ParagraphFocusMark | null, b: ParagraphFocusMark | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.tall !== b.tall || a.caretY !== b.caretY || a.line !== b.line || a.span !== b.span) return false;
  if (a.blocks.length !== b.blocks.length) return false;
  return a.blocks.every((pos, index) => pos === b.blocks[index]);
}

function topLevelBlocks(view: EditorView): number[] {
  const { from, to } = view.state.selection;
  const blocks: number[] = [];
  view.state.doc.forEach((node, offset) => {
    if (from < offset + node.nodeSize && to > offset) blocks.push(offset);
  });
  if (blocks.length === 0 && view.state.doc.childCount > 0) blocks.push(0);
  return blocks;
}

function revealCaret(root: HTMLElement, caretTop: number) {
  let scroller: HTMLElement | null = root.parentElement;
  while (scroller) {
    const overflow = getComputedStyle(scroller).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 8) {
      break;
    }
    scroller = scroller.parentElement;
  }
  if (!scroller) return;
  const box = scroller.getBoundingClientRect();
  if (caretTop < box.top + 72) {
    scroller.scrollTop += caretTop - (box.top + 72);
  } else if (caretTop > box.bottom - 96) {
    scroller.scrollTop += caretTop - (box.bottom - 96);
  }
}

function measureParagraphFocus(view: EditorView): ParagraphFocusMark | null {
  if (!useUIStore.getState().focusMode) return null;
  const blocks = topLevelBlocks(view);
  if (blocks.length === 0) return null;
  const mark: ParagraphFocusMark = {
    blocks,
    tall: false,
    caretY: 0,
    line: 0,
    span: 0,
    caretTop: 0,
  };
  if (blocks.length !== 1) return mark;
  const pos = blocks[0];
  if (pos === undefined) return mark;
  const dom = view.nodeDOM(pos);
  if (!(dom instanceof HTMLElement)) return mark;
  const { from, to } = view.state.selection;
  const start = view.coordsAtPos(Math.max(from, pos + 1));
  const end = view.coordsAtPos(Math.min(to, pos + (view.state.doc.nodeAt(pos)?.nodeSize ?? 2) - 1));
  const line = parseFloat(getComputedStyle(dom).lineHeight);
  const rect = dom.getBoundingClientRect();
  const band = paragraphFocusWindow(
    rect.height,
    Number.isFinite(line) ? line : 32,
    Math.min(start.top, end.top) - rect.top,
    Math.max(start.bottom, end.bottom) - rect.top,
  );
  mark.caretTop = (Math.min(start.top, end.top) + Math.max(start.bottom, end.bottom)) / 2;
  if (!band.tall) return mark;
  mark.tall = true;
  mark.caretY = Math.round(band.caretY);
  mark.line = Math.round(band.line);
  mark.span = Math.round(band.span);
  return mark;
}

const paragraphFocusPluginKey = new PluginKey<ParagraphFocusMark | null>('paragraphFocus');
let refreshingParagraphFocus = false;

function refreshParagraphFocus(view: EditorView) {
  if (refreshingParagraphFocus || !paragraphFocusPluginKey.get(view.state)) return;
  let next: ParagraphFocusMark | null = null;
  try {
    next = measureParagraphFocus(view);
  } catch {
    return;
  }
  const prev = paragraphFocusPluginKey.getState(view.state) ?? null;
  if (sameFocusMark(prev, next)) return;
  refreshingParagraphFocus = true;
  try {
    view.dispatch(view.state.tr.setMeta(paragraphFocusPluginKey, next));
  } finally {
    refreshingParagraphFocus = false;
  }
  if (next?.tall) revealCaret(view.dom as HTMLElement, next.caretTop);
}

const paragraphFocusPlugin = new Plugin<ParagraphFocusMark | null>({
  key: paragraphFocusPluginKey,
  state: {
    init() {
      return null;
    },
    apply(tr, value) {
      const meta = tr.getMeta(paragraphFocusPluginKey);
      return meta === undefined ? value : (meta as ParagraphFocusMark | null);
    },
  },
  view() {
    return {
      update(view) {
        requestAnimationFrame(() => {
          if (view.isDestroyed) return;
          refreshParagraphFocus(view);
        });
      },
    };
  },
  props: {
    decorations(state) {
      const mark = paragraphFocusPluginKey.getState(state);
      if (!mark || !useUIStore.getState().focusMode) return DecorationSet.empty;
      const decorations = mark.blocks.flatMap((pos) => {
        const node = state.doc.nodeAt(pos);
        if (!node) return [];
        const attrs: { class: string; style?: string } = {
          class: mark.blocks.length === 1 && mark.tall ? 'is-focused is-tall' : 'is-focused',
        };
        if (mark.blocks.length === 1 && mark.tall) {
          attrs.style = `--caret-y:${mark.caretY}px;--focus-line:${mark.line}px;--focus-span:${mark.span}px`;
        }
        return [Decoration.node(pos, pos + node.nodeSize, attrs)];
      });
      return DecorationSet.create(state.doc, decorations);
    },
  },
});

export const TipTapEditor: React.FC = () => {
  const { currentProject, characters, isExportModalOpen, setIsExportModalOpen } = useProjectStore();
  const { activeNode, updateNode, createNode } = useOutlineStore();
  const { lastSavedAt, saveError, loadError, focusSnippet, loadBlocks, saveBlocks, registerInsertHandler, setDraftText } = useEditorStore();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const { isGenerating, generateCowrite, abortCowrite, addMessage } = useAgentStore();
  const { showToast } = useToastStore();
  const { openModal: openDeAiModal } = useDeAiStore();
  const { locations, openEditLocationModal, openCreateLocationModal } = useLocationStore();

  // 章节标题原位修改与智能起名状态
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState('');
  const [isTitleModalOpen, setIsTitleModalOpen] = useState(false);

  const handleSaveTitle = async () => {
    if (!activeNode || !currentProject) {
      setIsEditingTitle(false);
      return;
    }
    const trimmed = tempTitle.trim();
    if (trimmed && trimmed !== activeNode.title) {
      await updateNode(activeNode.id, { title: trimmed, projectId: currentProject.id });
      showToast(`章节标题已修改为【${trimmed}】`, 'success');
    }
    setIsEditingTitle(false);
  };
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    isZenMode,
    fontFamily,
    fontSize,
    lineHeight,
    firstLineIndent,
    editorMaxWidth,
    typewriterMode,
    focusMode,
    isChapterOutlineOpen,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
    toggleChapterOutline,
    openAgentWithTab,
  } = useUIStore();

  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionCoords, setMentionCoords] = useState<MentionCoords | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isAssistMenuOpen, setIsAssistMenuOpen] = useState(false);

  // 选中文本悬浮工具栏 (Selection Bubble Toolbar)
  const [selectedText, setSelectedText] = useState('');
  const [selectionCoords, setSelectionCoords] = useState<{ top: number; left: number } | null>(null);

  // 角色卡片悬浮预览 (Character Hover Card)
  const [hoveredCharacter, setHoveredCharacter] = useState<{
    character: Character;
    rect: { top: number; left: number };
  } | null>(null);

  const editorContainerRef = React.useRef<HTMLDivElement>(null);
  const assistMenuRef = React.useRef<HTMLDivElement>(null);
  const assistPanelRef = React.useRef<HTMLDivElement>(null);
  const assistPanelStyle = useAnchoredPopup(isAssistMenuOpen, assistMenuRef, assistPanelRef, {
    width: 224,
    gap: 6,
  });
  const chapterRef = React.useRef({ projectId: '', nodeId: '' });
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = React.useRef<{
    projectId: string;
    nodeId: string;
    html: string;
    text: string;
  } | null>(null);
  const flushSaveRef = React.useRef<() => Promise<boolean>>(async () => true);
  flushSaveRef.current = () => {
    const pending = pendingSaveRef.current;
    if (!pending) return useEditorStore.getState().flushPendingSaves();
    pendingSaveRef.current = null;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const block: ContentBlock = {
      id: `blk_${pending.nodeId}`,
      nodeId: pending.nodeId,
      type: 'paragraph',
      content: pending.html,
      order: 0,
      wordCount: pending.text.length,
      hash: '',
      mentionedCharacterIds: [...new Set(Array.from(new DOMParser().parseFromString(pending.html, 'text/html').querySelectorAll('[data-type="mention"][data-id]')).map((node) => node.getAttribute('data-id')).filter((id): id is string => Boolean(id)))],
      updatedAt: new Date().toISOString(),
    };
    const notes = useEditorStore.getState().blocks.filter((stored) => stored.nodeId === pending.nodeId && stored.type === 'note');
    return saveBlocks(pending.projectId, pending.nodeId, [block, ...notes]);
  };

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
            let currentCommand: ((item: { id: string; label: string }) => void) | null = null;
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
    editable: false,
    content: '<p></p>',
    onUpdate: ({ editor: currentEditor }) => {
      if (!currentEditor.isEditable) return;
      const text = currentEditor.getText();
      const html = currentEditor.getHTML();
      setDraftText(text);
      const { projectId, nodeId } = chapterRef.current;
      if (!projectId || !nodeId) return;
      pendingSaveRef.current = { projectId, nodeId, html, text };
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => flushSaveRef.current(), 800);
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
    },
  });

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (!paragraphFocusPluginKey.get(editor.state)) {
      editor.unregisterPlugin('paragraphFocus');
      editor.registerPlugin(paragraphFocusPlugin);
    }
    refreshParagraphFocus(editor.view);
  }, [editor, focusMode]);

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

  const handleLookAtSelection = async () => {
    if (!currentProject || !activeNode || !selectedText) return;
    openAgentWithTab('chat');
    const prompt = `请看这一段，在伴写面板里给出一版改写。先留在面板，等作者插入。\n"${selectedText}"`;
    await generateCowrite(currentProject.id, activeNode.id, prompt);
    setSelectionCoords(null);
  };

  const handleScanChapterDeAi = () => {
    if (!currentProject || !editor?.isEditable) return;
    const fullText = editor.getText();
    if (!fullText.trim()) {
      showToast('当前章节正文为空', 'info');
      return;
    }
    const textToProcess = selectedText.trim() ? selectedText : fullText;
    const range = selectedText.trim()
      ? { from: editor.state.selection.from, to: editor.state.selection.to }
      : null;
    openDeAiModal(currentProject.id, textToProcess, (newText: string) => {
      if (!editor.isEditable || chapterRef.current.nodeId !== activeNode?.id) {
        showToast('章节已切换，请回到原章节后重新润色', 'error');
        return;
      }
      if (range) {
        editor.chain().focus().setTextSelection(range).insertContent(proseHtml(newText)).run();
      } else {
        editor.commands.setContent(proseHtml(newText), true);
      }
      showToast('修订已插入正文', 'success');
    });
  };

  // 注册插入处理器，让作者将伴写草稿插入正文光标处。
  useEffect(() => {
    if (!editor) return;
    registerInsertHandler((text: string) => {
      if (!editor.isEditable) {
        showToast('正文尚未读入，请先重试读取', 'error');
        return;
      }
      editor.commands.insertContent(proseHtml(text));
      editor.commands.focus();
    });
  }, [editor, registerInsertHandler]);

  // 全局快捷键支持：Cmd+S (强制保存), Cmd+J (伴写)
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        void flushSaveRef.current();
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
    useEditorStore.getState().registerFlushHandler(() => flushSaveRef.current());
    return () => {
      void flushSaveRef.current();
      useEditorStore.getState().registerFlushHandler(null);
    };
  }, []);

  useEffect(() => {
    if (!currentProject || !activeNode || !editor) return;
    let cancelled = false;
    editor.setEditable(false, false);
    void (async () => {
      await flushSaveRef.current();
      if (cancelled) return;
      const storedBlocks = await loadBlocks(currentProject.id, activeNode.id);
      if (cancelled || !storedBlocks) return;
      const contents = storedBlocks.filter((block) => block.type !== 'note').map((block) => block.content);
      const html = contents.map((content) => {
        if (typeof content === 'string') return content;
        const node = editor.schema.nodeFromJSON(content);
        const container = document.createElement('div');
        container.appendChild(DOMSerializer.fromSchema(editor.schema).serializeFragment(node.type.name === 'doc' ? node.content : Fragment.from(node)));
        return container.innerHTML;
      }).join('');
      editor.commands.setContent(html || '<p></p>', false);
      chapterRef.current = { projectId: currentProject.id, nodeId: activeNode.id };
      setDraftText(editor.getText());
      editor.setEditable(true, false);
      editor.commands.focus('start');
      requestAnimationFrame(() => refreshParagraphFocus(editor.view));
    })().catch((error: unknown) => {
      if (!cancelled) useEditorStore.setState({ loadError: '正文读取失败：' + String(error) });
    });
    return () => { cancelled = true; };
  }, [currentProject?.id, activeNode?.id, editor, loadAttempt]);

  useEffect(() => {
    if (!isAssistMenuOpen) return;
    const closeOnPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (assistMenuRef.current?.contains(target) || assistPanelRef.current?.contains(target))
      ) {
        return;
      }
      setIsAssistMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsAssistMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOnPointerDown);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnPointerDown);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isAssistMenuOpen]);

  useEffect(() => {
    if (!currentProject || !activeNode) return;
    rememberLastChapter({
      projectId: currentProject.id,
      projectName: currentProject.name,
      nodeId: activeNode.id,
      nodeTitle: activeNode.title,
      savedAt: lastSavedAt || new Date().toISOString(),
    });
  }, [currentProject?.id, currentProject?.name, activeNode?.id, activeNode?.title, lastSavedAt]);

  useEffect(() => {
    if (!editor || !focusSnippet) return;
    let found = -1;
    editor.state.doc.descendants((node, pos) => {
      if (found >= 0 || !node.isText || !node.text) return;
      const local = node.text.indexOf(focusSnippet);
      if (local >= 0) found = pos + local;
    });
    if (found >= 0) {
      editor
        .chain()
        .focus()
        .setTextSelection({ from: found, to: found + focusSnippet.length })
        .scrollIntoView()
        .run();
    } else {
      showToast('这一句在稿纸上没找到', 'info');
    }
    useEditorStore.setState({ focusSnippet: null });
  }, [editor, focusSnippet]);

  // AI 续写指令响应
  const handleCowrite = async () => {
    if (!currentProject || !activeNode || !editor) return;
    openAgentWithTab('chat');
    const currentText = editor.getText();
    const prompt = `请基于前文，在伴写面板里继续写下去。草稿先留在面板，等作者插入。当前上下文末尾：\n"${currentText.slice(-300)}"`;
    await generateCowrite(currentProject.id, activeNode.id, prompt);
  };

  const handleAudit = () => {
    if (!currentProject || !editor) return;
    openAgentWithTab('audit');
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

  if (!activeNode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-3 max-w-md mx-auto text-center select-none">
        <h3 className="text-[15px] font-semibold text-[var(--label)]">
          这一章还没打开
        </h3>
        <p className="text-[13px] text-[var(--label-secondary)] leading-relaxed">
          从左侧选一章，或新建一章再写。
        </p>

        {currentProject && (
          <button
            type="button"
            onClick={async () => {
              const node = await createNode(currentProject.id, '新章节', null, 'chapter');
              if (node) showToast('已创建新章节', 'success');
            }}
            className="btn-primary h-8 px-4 text-[13px] cursor-pointer"
          >
            新建一章
          </button>
        )}
      </div>
    );
  }

  // 计算排版样式与主题类名
  const fontClass = {
    serif: 'font-literary-serif',
    sans: 'font-literary-sans',
    kaiti: 'font-literary-kaiti',
    fangsong: 'font-literary-fangsong',
  }[fontFamily] || 'font-literary-serif';

  const widthClass = isZenMode
    ? 'mx-auto w-full max-w-[calc(72em+8rem)] px-8 sm:px-16 py-12'
    : {
        compact: 'mx-auto w-full max-w-[calc(65em+5rem)] px-6 sm:px-10 py-8',
        standard: 'mx-auto w-full max-w-[calc(72em+6rem)] px-6 sm:px-12 py-8',
        wide: 'mx-auto w-full max-w-[calc(80em+7rem)] px-6 sm:px-14 py-8',
        full: 'mx-auto w-full max-w-[calc(80em+8rem)] px-6 sm:px-16 py-8',
      }[editorMaxWidth] || 'mx-auto w-full max-w-[calc(72em+6rem)] px-6 sm:px-12 py-8';

  const indentClass = firstLineIndent ? 'indent-enabled' : 'indent-disabled';

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--content)] overflow-hidden relative">
      <header
        data-tauri-drag-region
        className={`toolbar editor-toolbar h-11 flex items-center pr-3 z-20 app-drag-region transition-[padding-left] ${
          !isLeftSidebarOpen ? 'pl-20' : 'pl-3'
        }`}
      >
        <div className="editor-toolbar-lead app-no-drag">
          <Tooltip content={isLeftSidebarOpen ? "收起大纲树" : "展开大纲树"} shortcut="⌘+Shift+L" side="bottom">
            <button
              type="button"
              aria-label={isLeftSidebarOpen ? '收起大纲' : '展开大纲'}
              onClick={toggleLeftSidebar}
              className="toolbar-btn shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </Tooltip>

          <span className="toolbar-slot is-kind text-[11px] text-[var(--label-tertiary)] shrink-0 select-none">
            {activeNode.level === 'volume' ? '分卷' : '章节'}
          </span>

          {/* 标题呈现与行内编辑区 */}
          {isEditingTitle ? (
            <input
              type="text"
              value={tempTitle}
              onChange={(e) => setTempTitle(e.target.value)}
              onBlur={handleSaveTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveTitle();
                if (e.key === 'Escape') setIsEditingTitle(false);
              }}
              autoFocus
              className="editor-toolbar-name text-xs font-semibold text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-900 border border-[#5671CB] rounded px-2 py-0.5 outline-none max-w-[16rem] shadow-2xs"
            />
          ) : (
            <div className="editor-toolbar-title">
              <button
                type="button"
                className="editor-toolbar-name text-[13px] font-semibold text-[var(--label)] cursor-pointer text-left"
                onClick={() => {
                  setTempTitle(activeNode.title || '未命名章节');
                  setIsEditingTitle(true);
                }}
                title="点击直接修改标题"
              >
                {activeNode.title || '未命名章节'}
              </button>

              <div className="toolbar-slot is-rename flex items-center gap-0.5 shrink-0">
                <Tooltip content="重命名标题" side="bottom">
                  <button
                    type="button"
                    aria-label="重命名标题"
                    onClick={() => {
                      setTempTitle(activeNode.title || '未命名章节');
                      setIsEditingTitle(true);
                    }}
                    className="toolbar-btn !w-6 !h-6"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </Tooltip>

                {activeNode.level !== 'volume' && (
                  <Tooltip content="智能拟定章节标题" side="bottom">
                    <button
                      type="button"
                      aria-label="拟定章节标题"
                      onClick={() => setIsTitleModalOpen(true)}
                      className="toolbar-btn !w-6 !h-6"
                    >
                      <Sparkles className="w-3 h-3 shrink-0" />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>
          )}

          {/* 章节发生场景徽章 (Location Badge) */}
          {activeNode.location && (
            <Tooltip content={`当前章节场景：${activeNode.location}（点击查看或编辑）`} side="bottom">
              <button
                type="button"
                onClick={() => {
                  const match = locations.find((l) => l.name === activeNode.location);
                  if (match) {
                    openEditLocationModal(match);
                  } else {
                    openCreateLocationModal({ name: activeNode.location });
                  }
                }}
                className="toolbar-slot is-place flex items-center gap-1 px-1.5 h-6 rounded-md text-[11px] text-[var(--label-secondary)] bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)] cursor-pointer select-none truncate max-w-[120px] shrink-0"
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{activeNode.location}</span>
              </button>
            </Tooltip>
          )}

          <span className="toolbar-slot is-words text-[11px] text-[var(--label-tertiary)] shrink-0 select-none tabular-nums">{readingStats.words} 字</span>
          {loadError && (
            <span className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2" title={loadError}>
              正文读取失败
              <button type="button" className="text-[#5671CB] cursor-pointer shrink-0" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                重试读取
              </button>
            </span>
          )}
          {saveError ? (
            <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium min-w-0 truncate select-none flex items-center gap-2">
              尚未写入磁盘
              <button
                type="button"
                className="text-[#5671CB] cursor-pointer shrink-0"
                onClick={() => { void flushSaveRef.current(); }}
              >
                重试保存
              </button>
            </span>
          ) : null}
        </div>

        <div className="editor-toolbar-trail app-no-drag">
          {editor && (
            <div className="toolbar-slot is-format segmented" role="group" aria-label="格式">
              <Tooltip content="粗体" shortcut="⌘B" side="bottom">
                <button
                  type="button"
                  aria-label="粗体"
                  aria-pressed={editor.isActive('bold')}
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={`segmented-item ${editor.isActive('bold') ? 'is-on' : ''}`}
                >
                  <BoldIcon className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
              <Tooltip content="斜体" shortcut="⌘I" side="bottom">
                <button
                  type="button"
                  aria-label="斜体"
                  aria-pressed={editor.isActive('italic')}
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={`segmented-item ${editor.isActive('italic') ? 'is-on' : ''}`}
                >
                  <ItalicIcon className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
              <Tooltip content="二级标题" side="bottom">
                <button
                  type="button"
                  aria-label="二级标题"
                  aria-pressed={editor.isActive('heading', { level: 2 })}
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  className={`segmented-item ${editor.isActive('heading', { level: 2 }) ? 'is-on' : ''}`}
                >
                  <Heading2 className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
              <Tooltip content="引用/对白块" side="bottom">
                <button
                  type="button"
                  aria-label="引用"
                  aria-pressed={editor.isActive('blockquote')}
                  onClick={() => editor.chain().focus().toggleBlockquote().run()}
                  className={`segmented-item ${editor.isActive('blockquote') ? 'is-on' : ''}`}
                >
                  <Quote className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          )}

          <TypographyPopover />

          <Tooltip content={isChapterOutlineOpen ? "收起章节小节目录" : "展开章节小节目录 (TOC)"} side="bottom">
            <button
              type="button"
              aria-label={isChapterOutlineOpen ? '收起章节目录' : '展开章节目录'}
              onClick={toggleChapterOutline}
              className={`toolbar-slot is-toc toolbar-btn ${isChapterOutlineOpen ? 'is-on' : ''}`}
            >
              <ListTree className="w-3.5 h-3.5" />
            </button>
          </Tooltip>

          <div className="toolbar-slot is-rule w-px h-4 bg-[var(--separator)] shrink-0" />

          <Tooltip
            content={isGenerating ? '伴写进行中，点击可停止。已写出的草稿留在面板' : '在伴写面板起草，插入后才进入正文'}
            shortcut={isGenerating ? undefined : '⌘J'}
            side="bottom"
          >
            <button
              onClick={isGenerating ? abortCowrite : handleCowrite}
              className={`h-7 px-3 text-[13px] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                isGenerating
                  ? 'rounded-md bg-[#ff3b30] hover:bg-[#e0342b] text-white'
                  : 'btn-primary'
              }`}
            >
              {isGenerating ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>停止</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>伴写</span>
                </>
              )}
            </button>
          </Tooltip>
          <button
            type="button"
            onClick={handleAudit}
            className="toolbar-slot is-audit btn-secondary h-7 px-3 text-[13px] shrink-0 whitespace-nowrap cursor-pointer"
          >
            核对
          </button>

          <div className="toolbar-slot is-assist relative" ref={assistMenuRef}>
            <button
              type="button"
              onClick={() => setIsAssistMenuOpen(!isAssistMenuOpen)}
              aria-expanded={isAssistMenuOpen}
              aria-haspopup="menu"
              className="btn-secondary h-7 px-2.5 text-[13px] flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>润色辅助</span>
              <ChevronDown className="w-3 h-3 text-zinc-400" />
            </button>

            {isAssistMenuOpen &&
              createPortal(
              <div
                ref={assistPanelRef}
                role="menu"
                style={{
                  ...assistPanelStyle,
                  visibility: typeof assistPanelStyle.top === 'number' ? 'visible' : 'hidden',
                }}
                className="menu-panel p-1 space-y-0.5"
              >
                  <button
                    onClick={() => {
                      setIsAssistMenuOpen(false);
                      handleScanChapterDeAi();
                    }}
                    className="menu-item"
                  >
                    <Eraser className="w-4 h-4 text-[#5671CB] shrink-0" />
                    <div>
                      <div className="font-medium text-xs">去套话与白描重构</div>
                      <div className="text-[10px] text-zinc-400">剔除机械套话，强化动作画面感</div>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setIsAssistMenuOpen(false);
                      addMessage({
                        role: 'assistant',
                        content: '夜色压在屋檐上，灯还没亮。',
                      });
                      openAgentWithTab('chat');
                    }}
                    className="menu-item"
                  >
                    <Sparkles className="w-4 h-4 text-zinc-500 shrink-0" />
                    <div>
                      <div className="font-medium text-xs">看一句起笔</div>
                      <div className="text-[10px] text-zinc-400">先出现在伴写里，插入后才进入正文</div>
                    </div>
                  </button>
              </div>,
                document.body,
              )}
          </div>

          {/* 写作助手面板切换 */}
          <Tooltip content={isRightSidebarOpen ? "收起写作助手" : "展开写作助手"} shortcut="⌘+Shift+R" side="bottom">
            <button
              type="button"
              aria-label={isRightSidebarOpen ? '收起写作助手' : '展开写作助手'}
              onClick={toggleRightSidebar}
              className={`toolbar-btn ${isRightSidebarOpen ? 'is-on' : ''}`}
            >
              <Bot className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
          {isZenMode && (
            <button
              type="button"
              onClick={toggleZenMode}
              className="btn-secondary h-7 shrink-0 cursor-pointer whitespace-nowrap px-2.5 text-[13px]"
            >
              退出专注
            </button>
          )}
        </div>
      </header>

      <ChapterPendingStrip />

      {/* 核心富文本画布区域 */}
      <div
        ref={editorContainerRef}
        onMouseMove={handleEditorMouseMove}
        onMouseLeave={() => setHoveredCharacter(null)}
        className={`flex-1 overflow-y-auto w-full transition-colors duration-200 ${widthClass} ${fontClass} ${indentClass} ${
          focusMode ? 'mode-focus' : ''
        }`}
        style={{
          fontSize: `${fontSize}px`,
          ['--editor-line-height' as string]: `${lineHeight}`,
        }}
      >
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
            className="z-50 bg-zinc-900/95 text-white dark:bg-zinc-800/95 border border-zinc-700 shadow-2xl rounded-full px-2.5 py-1.5 flex items-center gap-1.5 backdrop-blur-md text-xs select-none"
          >
            <button
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={`p-1 rounded hover:bg-zinc-700 transition ${
                editor?.isActive('bold') ? 'text-[#9cb1f7]' : ''
              }`}
              title="粗体"
            >
              <BoldIcon className="w-3 h-3" />
            </button>
            <button
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={`p-1 rounded hover:bg-zinc-700 transition ${
                editor?.isActive('italic') ? 'text-[#9cb1f7]' : ''
              }`}
              title="斜体"
            >
              <ItalicIcon className="w-3 h-3" />
            </button>
            <button
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              className="p-1 rounded hover:bg-zinc-700 transition"
              title="转为引用/对白"
            >
              <Quote className="w-3 h-3" />
            </button>
            <span className="w-px h-3.5 bg-zinc-700 mx-0.5" />
            <button
              onClick={() => void handleLookAtSelection()}
              className="px-2.5 py-0.5 rounded btn-primary font-medium text-[11px] flex items-center gap-1 shadow-xs transition cursor-pointer"
              title="改写先出现在伴写里，插入后才进入正文"
            >
              <Sparkles className="w-3 h-3" />
              <span>让伴写看这段</span>
            </button>
            {(() => {
              const name = selectedText.trim();
              if (!currentProject || name.length < 2 || name.length > 12 || /\s/.test(name)) return null;
              return (
                <button
                  onClick={() => {
                    void window.api.mention
                      .note({
                        projectId: currentProject.id,
                        nodeId: activeNode?.id,
                        name,
                      })
                      .then((res) => {
                        showToast(res.success ? `「${name}」记入待确认` : '这个称呼已经在档案里', 'info');
                      });
                    setSelectionCoords(null);
                  }}
                  className="px-2.5 py-0.5 rounded bg-zinc-700 hover:bg-zinc-600 font-medium text-[11px] transition"
                >
                  记入待确认
                </button>
              );
            })()}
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
      <ExportModal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} />

      {/* 内置网文工具箱：去 AI 味道润色弹窗 */}
      <DeAiModal />

      {/* 章节智能起名与标题编辑弹窗 */}
      {isTitleModalOpen && activeNode && (
        <ChapterTitleModal
          isOpen={isTitleModalOpen}
          onClose={() => setIsTitleModalOpen(false)}
          nodeId={activeNode.id}
          currentTitle={activeNode.title}
          chapterText={editor?.getText()?.slice(0, 2000)}
          onApplyTitle={(newTitle) => {
            setTempTitle(newTitle);
          }}
        />
      )}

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
                    ? 'bg-[#5671CB] text-white font-medium'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-750 text-zinc-800 dark:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span className="font-semibold">{char.name}</span>
                </div>
                <span className={`text-[10px] truncate max-w-[120px] ${index === selectedIndex ? 'text-white/80' : 'text-zinc-400'}`}>
                  {recentCharacterStatus({
                    summary: char.summary,
                    location: char.currentState?.location,
                    mood: char.currentState?.mood,
                    alive: char.currentState?.alive,
                    tags: char.currentState?.tags,
                  })}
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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            style={{
              position: 'fixed',
              top:
                hoveredCharacter.rect.top + 210 > window.innerHeight
                  ? Math.max(60, hoveredCharacter.rect.top - 190)
                  : hoveredCharacter.rect.top,
              left: Math.max(16, Math.min(window.innerWidth - 300, hoveredCharacter.rect.left)),
            }}
            className="popup-surface z-50 shadow-2xl rounded-xl p-3.5 w-72 pointer-events-none select-none text-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#5671CB] dark:text-[#9cb1f7]" />
                <span className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                  {hoveredCharacter.character.name}
                </span>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  hoveredCharacter.character.role === 'protagonist'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/20 dark:text-[#9cb1f7]'
                }`}
              >
                {hoveredCharacter.character.role === 'protagonist' ? '主角' : '配角'}
              </span>
            </div>

            <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-3 text-[11px] mb-2">
              {hoveredCharacter.character.summary || hoveredCharacter.character.appearance || '暂无人物小传'}
            </p>

            {hoveredCharacter.character.visualAnchorPrompt && (
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-700/60 text-[10px] text-zinc-500 dark:text-zinc-400">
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
      <div className="absolute bottom-3 right-4 z-20 flex items-center gap-2 bg-white/90 dark:bg-zinc-900/90 backdrop-blur border border-zinc-200/80 dark:border-zinc-800 shadow-sm rounded-full px-3 py-1 text-[11px] text-zinc-500 dark:text-zinc-400 select-none pointer-events-auto">
        <span className="flex items-center gap-1 font-mono font-medium text-zinc-700 dark:text-zinc-200">
          <AlignLeft className="w-3 h-3 text-[#5671CB]" />
          {readingStats.words.toLocaleString()} 字
        </span>
        <span className="w-px h-2.5 bg-zinc-200 dark:bg-zinc-700" />
        <span className="flex items-center gap-1 font-mono hidden sm:inline-flex">
          <Clock className="w-3 h-3 text-amber-500" />
          读 ~{readingStats.readingMin} 分 / 朗 ~{readingStats.speechMin} 分
        </span>
        <span className="w-px h-2.5 bg-zinc-200 dark:bg-zinc-700 hidden sm:inline-block" />
        <span className="font-mono">{readingStats.paragraphs} 段</span>
      </div>

      {/* 章节段落大纲悬浮抽屉 (Chapter Headings TOC Drawer) */}
      <AnimatePresence>
        {isChapterOutlineOpen && (
          <motion.aside
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 450, damping: 30 }}
            className="popup-surface absolute top-14 right-4 z-30 w-64 max-h-[calc(100vh-160px)] flex flex-col shadow-2xl rounded-2xl p-3 select-none"
          >
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                <ListTree className="w-3.5 h-3.5 text-[#5671CB]" />
                <span>章节小节目录</span>
              </div>
              <button
                onClick={toggleChapterOutline}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto mt-2 space-y-1 pr-1 text-xs">
              {chapterHeadings.length === 0 ? (
                <div className="py-8 text-center text-zinc-400 text-[11px] leading-relaxed">
                  暂无小节标题<br />
                  <span className="text-[10px] text-zinc-400/80">在正文中使用「二级标题」即可生成</span>
                </div>
              ) : (
                chapterHeadings.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => scrollToPos(h.pos)}
                    className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-[#5671CB]/10 dark:hover:bg-[#5671CB]/20 hover:text-[#5671CB] dark:hover:text-[#9cb1f7] text-zinc-600 dark:text-zinc-300 transition truncate ${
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
