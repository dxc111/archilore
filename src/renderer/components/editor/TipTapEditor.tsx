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
  PenLine,
  Quote,
  Scroll,
  Crosshair,
  Sparkles,
  Square,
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
  Eraser,
  Pencil,
  ChevronDown,
  MapPin,
  FileText,
  Type,
  MoreHorizontal,
  ShieldCheck,
  BookCheck,
  RefreshCw,
  Undo2,
  History,
  Columns2,
} from 'lucide-react';
import { ReferencePane } from './ReferencePane';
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
import { SceneCardPopover } from '../outline/SceneCardPopover';
import { BeatStrip } from './BeatStrip';
import { usePlanStore } from '../../stores/plan.store';
import { AgentActionMenu } from '../agent/AgentActionMenu';
import { showToast } from '../../stores/toast.store';
import { Tooltip } from '../common/Tooltip';
import { paragraphFocusWindow } from './focus-band';
import { insertRange } from './insert-range';
import type { ContentBlock, Character, CowriteRequestContext } from '@shared/types/index.js';
import { cowriteAnchor } from '@shared/cowrite-anchor';
import { recentCharacterStatus, resolveChapterLocation } from '@shared/manuscript-rules';
import { rememberLastChapter } from '../../session-resume';
import { Button, EmptyState } from '../ui';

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
  const { activeNode, roots, updateNode, createNode } = useOutlineStore();
  const { lastSavedAt, saveError, loadError, focusSnippet, reloadToken, loadBlocks, saveBlocks, registerInsertHandler, setDraftText } = useEditorStore();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [characterStates, setCharacterStates] = useState<Record<string, Record<string, string>>>({});
  const mentionCommandRef = React.useRef<((item: { id: string; label: string }) => void) | null>(null);
  const { isGenerating, generateCowrite, abortCowrite } = useAgentStore();
  const { openModal: openDeAiModal } = useDeAiStore();
  const { locations, openEditLocationModal, openCreateLocationModal } = useLocationStore();

  // 章节标题原位修改与智能起名状态
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  // 正文滚过页面标题后，顶栏显示章节名与分隔线
  const [isScrolled, setIsScrolled] = useState(false);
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
      showToast(`已改名为「${trimmed}」`, 'success');
    }
    setIsEditingTitle(false);
  };
  const {
    isLeftSidebarOpen,
    isZenMode,
    fontFamily,
    fontSize,
    lineHeight,
    firstLineIndent,
    editorMaxWidth,
    typewriterMode,
    focusMode,
    isChapterOutlineOpen,
    isReferencePaneOpen,
    toggleLeftSidebar,
    toggleZenMode,
    toggleChapterOutline,
    toggleReferencePane,
    setIsChapterSnapshotOpen,
    openAgentWithTab,
  } = useUIStore();

  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionCoords, setMentionCoords] = useState<MentionCoords | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // 选中文本悬浮工具栏 (Selection Bubble Toolbar)
  const [selectedText, setSelectedText] = useState('');
  const [selectionCoords, setSelectionCoords] = useState<{ top: number; left: number } | null>(null);

  // 角色卡片悬浮预览 (Character Hover Card)
  const [hoveredCharacter, setHoveredCharacter] = useState<{
    character: Character;
    rect: { top: number; left: number };
  } | null>(null);

  const editorContainerRef = React.useRef<HTMLDivElement>(null);
  const chapterRef = React.useRef({ projectId: '', nodeId: '' });
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = React.useRef<{
    projectId: string;
    nodeId: string;
    html: string;
    text: string;
  } | null>(null);
  const flushSaveRef = React.useRef<() => Promise<boolean>>(async () => true);
  /** 光标前后的纯文本，与后端 prose_text 同一口径（段落之间一个空行）。 */
  const anchorRef = React.useRef<(withSelection: boolean) => CowriteRequestContext | null>(() => null);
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
            return {
              onStart: (props) => {
                mentionCommandRef.current = props.command;
                setMentionQuery(props.query);
                const rect = props.clientRect ? props.clientRect() : null;
                if (rect) {
                  setMentionCoords({ top: rect.bottom + 6, left: Math.max(16, rect.left) });
                }
                setSelectedIndex(0);
              },
              onUpdate: (props) => {
                mentionCommandRef.current = props.command;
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
                  if (matchedCharacters[selectedIndex] && mentionCommandRef.current) {
                    mentionCommandRef.current({ id: matchedCharacters[selectedIndex].id, label: matchedCharacters[selectedIndex].name });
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
                mentionCommandRef.current = null;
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
      return { words: 0, chars: 0, paragraphs: 0, readingMin: 0, speechMin: 0 };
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
    const readingMin = Math.ceil(words / 380);
    const speechMin = Math.ceil(words / 220);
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

  const anchorContext = (withSelection: boolean): CowriteRequestContext | null => {
    const nodeId = chapterRef.current.nodeId;
    if (!editor || !nodeId) return null;
    const { doc, selection } = editor.state;
    const before = doc.textBetween(0, selection.from, '\n\n', '\n');
    const after = doc.textBetween(selection.to, doc.content.size, '\n\n', '\n');
    const selected = selection.empty ? '' : doc.textBetween(selection.from, selection.to, '\n\n', '\n');
    return cowriteAnchor(nodeId, before, after, selected, withSelection);
  };
  anchorRef.current = anchorContext;

  const handleLookAtSelection = async () => {
    if (!currentProject || !activeNode || !selectedText) return;
    openAgentWithTab('chat');
    const context = { ...(anchorContext(true) ?? {}), mode: 'rewrite' as const };
    await generateCowrite(currentProject.id, activeNode.id, '请看这一段，给出一版改写。', undefined, undefined, undefined, context);
    setSelectionCoords(null);
  };

  const handleScanChapterDeAi = () => {
    if (!currentProject || !editor?.isEditable) return;
    const fullText = editor.getText();
    if (!fullText.trim()) {
      showToast('这一章还没有正文', 'info');
      return;
    }
    const textToProcess = selectedText.trim() ? selectedText : fullText;
    const range = selectedText.trim()
      ? { from: editor.state.selection.from, to: editor.state.selection.to }
      : null;
    openDeAiModal(currentProject.id, textToProcess, async (newText: string) => {
      if (!editor.isEditable || chapterRef.current.nodeId !== activeNode?.id) {
        showToast('章节已切换，请回到原章节后重新润色', 'error');
        return;
      }
      if (!range && activeNode) {
        try {
          await flushSaveRef.current();
          await window.api.snapshots.create(currentProject.id, activeNode.id, 'rewrite', '全章润色前自动留档');
        } catch (err) {
          console.warn('Auto snapshot before rewrite failed:', err);
        }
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
        showToast('正文还没读出来，请先重试读取', 'error');
        return;
      }
      editor.chain().focus().insertContentAt(insertRange(editor.state.selection), proseHtml(text)).run();
      const projId = useProjectStore.getState().currentProject?.id;
      const nodeId = useOutlineStore.getState().activeNode?.id;
      const beatId = usePlanStore.getState().activeBeatId;
      if (projId && nodeId) {
        const blockTag = `ai-${Date.now()}`;
        void window.api.draft
          .register(projId, nodeId, beatId, [blockTag])
          .then(() => {
            void usePlanStore.getState().fetchDrafts(projId, nodeId);
            if (beatId) void usePlanStore.getState().fetchBeats(projId, nodeId);
          })
          .catch(() => undefined);
      }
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
    useEditorStore.getState().registerCursorContext((withSelection) => anchorRef.current(withSelection));
    return () => {
      void flushSaveRef.current();
      useEditorStore.getState().registerFlushHandler(null);
      useEditorStore.getState().registerCursorContext(null);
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
  }, [currentProject?.id, activeNode?.id, editor, loadAttempt, reloadToken]);

  // R15：拉取截至当前章节的人物最新状态，用于 @ 提及弹层与悬停卡片
  useEffect(() => {
    if (!currentProject?.id || !window.api?.states?.asOf) {
      setCharacterStates({});
      return;
    }
    let cancelled = false;
    const fetchStates = () => {
      void window.api.states
        .asOf(currentProject.id, 'character', activeNode?.id ?? null)
        .then((map) => {
          if (!cancelled) setCharacterStates(map || {});
        })
        .catch(() => {
          if (!cancelled) setCharacterStates({});
        });
    };
    fetchStates();
    const stop = window.api.memory?.onUpdated?.((event) => {
      if (event.projectId === currentProject.id) fetchStates();
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [currentProject?.id, activeNode?.id]);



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
    // 前文由后端从已保存的本章正文里按光标读取，不再拼进作者的话。
    const context = { ...(anchorContext(false) ?? {}), mode: 'draft' as const };
    await generateCowrite(currentProject.id, activeNode.id, '从光标处接着写下去。', undefined, undefined, undefined, context);
  };

  const handleAudit = () => {
    if (!currentProject || !editor) return;
    openAgentWithTab('audit');
  };

  // 定稿后由后台整理本章：摘要直接写入前情，状态与线索变化进入待确认
  const isProseNode = activeNode?.level !== 'volume' && activeNode?.level !== 'part';
  const isFinalized = activeNode?.status === 'finalized';
  const setChapterStatus = async (status: 'finalized' | 'revised') => {
    if (!currentProject || !activeNode) return;
    const id = activeNode.id;
    await updateNode(id, { status, projectId: currentProject.id });
    const now = useOutlineStore.getState().activeNode;
    if (now?.id !== id || now.status !== status) return;
    if (status === 'finalized') showToast(isFinalized ? '正在重新整理这一章' : '已定稿，正在后台整理这一章的前情', 'info');
    else showToast('已取消定稿', 'info');
  };

  useEffect(() => {
    if (!currentProject) return;
    const projectId = currentProject.id;
    return window.api.memory.onUpdated((event) => {
      if (event.projectId !== projectId) return;
      if (!event.ok) {
        showToast(`这一章没有整理完：${event.error ?? '请检查模型后重试'}`, 'error');
        return;
      }
      const count = event.report?.proposals ?? 0;
      if (event.report?.usedFallback) showToast('没有可用的模型，只记下了这一章的开头和结尾', 'info');
      else showToast(count > 0 ? `这一章整理好了，有 ${count} 条变化等你确认` : '这一章整理好了', count > 0 ? 'info' : 'success');
    });
  }, [currentProject]);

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
      <div className="flex-1 flex items-center justify-center p-8 select-none">
        <EmptyState
          icon={<FileText />}
          title="这一章还没打开"
          description="从左侧选一章，或新建一章再写。"
          action={currentProject && (
            <Button
              variant="primary"
              onClick={async () => {
                const node = await createNode(currentProject.id, '新章节', null, 'chapter');
                if (node) showToast('已创建新章节', 'success');
              }}
            >
              新建一章
            </Button>
          )}
        />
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

  // 正文栏居中，滚动条贴窗口边缘；底部留出半屏，让正在写的行不必贴着窗口底
  const widthClass = isZenMode
    ? 'manuscript-column max-w-[calc(72em+8rem)] px-8 sm:px-16'
    : {
        compact: 'manuscript-column max-w-[calc(65em+5rem)] px-6 sm:px-10',
        standard: 'manuscript-column max-w-[calc(72em+6rem)] px-6 sm:px-12',
        wide: 'manuscript-column max-w-[calc(80em+7rem)] px-6 sm:px-14',
        full: 'manuscript-column max-w-[calc(80em+8rem)] px-6 sm:px-16',
      }[editorMaxWidth] || 'manuscript-column max-w-[calc(72em+6rem)] px-6 sm:px-12';

  const parentTitle = activeNode.parentId
    ? roots.find((node) => node.id === activeNode.parentId)?.title
    : undefined;
  const statusLabel = ({
    idea: '构想',
    outline: '有梗概',
    draft: '草稿',
    revised: '修改中',
    finalized: '已定稿',
  } as Record<string, string>)[activeNode.status] ?? '';
  const resolvedLocation = resolveChapterLocation(activeNode.location, locations);
  const openChapterLocation = () => {
    if (resolvedLocation.location) openEditLocationModal(resolvedLocation.location);
    else openCreateLocationModal({ name: resolvedLocation.displayName });
  };
  const startTitleEdit = () => {
    setTempTitle(activeNode.title || '未命名章节');
    setIsEditingTitle(true);
  };
  const titleInputProps = {
    value: tempTitle,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setTempTitle(e.target.value),
    onBlur: handleSaveTitle,
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') void handleSaveTitle();
      if (e.key === 'Escape') setIsEditingTitle(false);
    },
    autoFocus: true,
    'aria-label': '章节标题',
  };

  const indentClass = firstLineIndent ? 'indent-enabled' : 'indent-disabled';

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--content)] overflow-hidden relative">
      <header
        data-tauri-drag-region
        className={`toolbar editor-toolbar h-12 flex items-center pr-3 z-20 app-drag-region transition-[padding-left] ${
          !isLeftSidebarOpen ? 'pl-20' : 'pl-3'
        } ${isScrolled ? 'is-scrolled' : ''}`}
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

          {/* 页面标题在视野内时，顶栏章节名淡出；滚过后再出现，可点击改名 */}
          {isEditingTitle && isScrolled ? (
            <input
              type="text"
              {...titleInputProps}
              className="editor-toolbar-name text-[13px] font-semibold text-[var(--label)] bg-[var(--surface)] rounded-md px-2 py-0.5 outline-none max-w-[16rem] ring-1 ring-accent"
            />
          ) : (
            <div className="editor-toolbar-title is-echo" aria-hidden={!isScrolled || undefined}>
              <button
                type="button"
                tabIndex={isScrolled ? undefined : -1}
                className="editor-toolbar-name text-[13px] font-medium text-[var(--label)] cursor-pointer text-left"
                onClick={startTitleEdit}
                title="点击修改标题"
              >
                {activeNode.title || '未命名章节'}
              </button>
            </div>
          )}

          {loadError && (
            <span className="text-[11px] text-[var(--warning-ink)] flex items-center gap-2" title={loadError}>
              正文读取失败
              <button type="button" className="text-accent cursor-pointer shrink-0" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                重试读取
              </button>
            </span>
          )}
          {saveError ? (
            <span className="text-[11px] text-[var(--warning-ink)] font-medium min-w-0 truncate select-none flex items-center gap-2">
              尚未写入磁盘
              <button
                type="button"
                className="text-accent cursor-pointer shrink-0"
                onClick={() => { void flushSaveRef.current(); }}
              >
                重试保存
              </button>
            </span>
          ) : null}
        </div>

        <div className="editor-toolbar-trail app-no-drag">
          {editor && (
            <AgentActionMenu label="格式" items={[
              { label: '粗体', icon: BoldIcon, active: editor.isActive('bold'), onSelect: () => { editor.chain().focus().toggleBold().run(); } },
              { label: '斜体', icon: ItalicIcon, active: editor.isActive('italic'), onSelect: () => { editor.chain().focus().toggleItalic().run(); } },
              { label: '二级标题', icon: Heading2, active: editor.isActive('heading', { level: 2 }), onSelect: () => { editor.chain().focus().toggleHeading({ level: 2 }).run(); } },
              { label: '引用', icon: Quote, active: editor.isActive('blockquote'), onSelect: () => { editor.chain().focus().toggleBlockquote().run(); } },
            ]}>
              <Type className="h-3.5 w-3.5" />格式<ChevronDown className="h-3 w-3" />
            </AgentActionMenu>
          )}

          <SceneCardPopover />
          <TypographyPopover />

          <Tooltip
            content={isGenerating ? '停止生成，保留已有草稿' : '打开伴写助手'}
            shortcut={isGenerating ? undefined : '⌘+Shift+R'}
            side="bottom"
          >
            <button
              onClick={isGenerating ? abortCowrite : () => openAgentWithTab('chat')}
              className={`ui-btn ui-btn--sm shrink-0 ${isGenerating ? 'ui-btn--danger' : 'ui-btn--tinted'}`}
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
          <AgentActionMenu label="更多写作工具" items={[
            { label: isChapterOutlineOpen ? '收起章节目录' : '章节目录', icon: ListTree, onSelect: toggleChapterOutline },
            { label: isReferencePaneOpen ? '关闭对照分栏' : '打开对照分栏', icon: Columns2, active: isReferencePaneOpen, onSelect: toggleReferencePane },
            ...(isProseNode
              ? [{ label: '历史版本', icon: History, onSelect: () => setIsChapterSnapshotOpen(true) }]
              : []),
            ...(isProseNode
              ? isFinalized
                ? [
                    { label: '重新整理本章', icon: RefreshCw, onSelect: () => { void setChapterStatus('finalized'); } },
                    { label: '取消定稿', icon: Undo2, onSelect: () => { void setChapterStatus('revised'); } },
                  ]
                : [{ label: '定稿本章', icon: BookCheck, onSelect: () => { void setChapterStatus('finalized'); } }]
              : []),
            { label: '核对本章', icon: ShieldCheck, onSelect: handleAudit },
            { label: '润色正文', icon: Eraser, onSelect: handleScanChapterDeAi },
            { label: '拟定章节标题', icon: Heading2, onSelect: () => setIsTitleModalOpen(true), disabled: activeNode.level === 'volume' },
          ]} footer={<>{readingStats.words.toLocaleString()} 字 · {readingStats.paragraphs} 段{readingStats.words > 0 && <><br />阅读约 {readingStats.readingMin} 分钟 · 朗读约 {readingStats.speechMin} 分钟</>}</>}>
            <MoreHorizontal className="h-4 w-4" />
          </AgentActionMenu>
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

      {/* 核心富文本画布区域 + 可选右侧只读对照分栏 */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
      <div
        ref={editorContainerRef}
        onMouseMove={handleEditorMouseMove}
        onMouseLeave={() => setHoveredCharacter(null)}
        onScroll={(e) => {
          const scrolled = e.currentTarget.scrollTop > 72;
          if (scrolled !== isScrolled) setIsScrolled(scrolled);
        }}
        className={`flex-1 min-w-0 overflow-y-auto w-full transition-colors duration-200 ${fontClass} ${indentClass} ${
          focusMode ? 'mode-focus' : ''
        }`}
        style={{
          fontSize: `${fontSize}px`,
          ['--editor-line-height' as string]: `${lineHeight}`,
        }}
      >
        <div className={widthClass}>
          <header className="manuscript-head">
            <p className="manuscript-eyebrow">
              {activeNode.level === 'volume' ? '分卷' : parentTitle || currentProject?.name}
            </p>
            {isEditingTitle && !isScrolled ? (
              <input type="text" {...titleInputProps} className="manuscript-title manuscript-title-input" />
            ) : (
              <h1 className="manuscript-title">
                <button type="button" onClick={startTitleEdit} title="点击修改标题">
                  {activeNode.title || '未命名章节'}
                </button>
              </h1>
            )}
            <p className="manuscript-meta">
              <span className="tabular-nums">
                {readingStats.words.toLocaleString()}
                {activeNode.targetWords && activeNode.targetWords > 0
                  ? ` / ${activeNode.targetWords.toLocaleString()}`
                  : ''}{' '}
                字
              </span>
              {statusLabel && <><span aria-hidden="true">·</span><span>{statusLabel}</span></>}
              {resolvedLocation.displayName && <><span aria-hidden="true">·</span>
                <button type="button" className="manuscript-place" onClick={openChapterLocation} title="查看或编辑这一章的场景地点">
                  <MapPin size={12} aria-hidden="true" />{resolvedLocation.displayName}
                </button>
              </>}
            </p>
          </header>
          <BeatStrip />
          <div className="relative">
            {editor?.isEmpty && !loadError && <div className="editor-start">
              <p>想从哪一幕开始？</p>
              <button type="button" onClick={() => useUIStore.getState().openAgentWithTab('chat')}><PenLine size={16} />让 AI 起草这一段</button>
              <span>也可以直接在这里写。</span>
            </div>}
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
      {isReferencePaneOpen && <ReferencePane />}
      </div>

      {/* 选中文本上下文悬浮操作条 (Selection Floating Bubble + Motion Spring) */}
      <AnimatePresence>
        {selectionCoords && selectedText && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'fixed',
              top: Math.max(56, selectionCoords.top),
              left: Math.max(140, Math.min(window.innerWidth - 180, selectionCoords.left)),
              transform: 'translateX(-50%)',
            }}
            className="ui-ink z-50 rounded-[10px] p-1 flex items-center gap-0.5 select-none"
          >
            <button
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={`ui-ink-btn ${editor?.isActive('bold') ? 'is-on' : ''}`}
              title="粗体"
              aria-label="粗体"
            >
              <BoldIcon />
            </button>
            <button
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={`ui-ink-btn ${editor?.isActive('italic') ? 'is-on' : ''}`}
              title="斜体"
              aria-label="斜体"
            >
              <ItalicIcon />
            </button>
            <button
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              className="ui-ink-btn"
              title="转为引用/对白"
              aria-label="转为引用"
            >
              <Quote />
            </button>
            <span className="ui-ink-sep" aria-hidden="true" />
            <button
              onClick={() => void handleLookAtSelection()}
              className="ui-ink-btn !text-white !bg-accent hover:!bg-[var(--accent-hover)] !px-2.5"
              title="改写先出现在伴写里，插入后才进入正文"
            >
              <Sparkles />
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
                  className="ui-ink-btn"
                >
                  记入待确认
                </button>
              );
            })()}
            <button
              onClick={() => setSelectionCoords(null)}
              className="ui-ink-btn"
              aria-label="关闭工具条"
            >
              <X />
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
            className="menu-panel z-50 min-w-[220px]"
          >
            <div className="ui-eyebrow px-2.5 pt-1.5 pb-1">
              人物
            </div>
            {matchedCharacters.map((char, index) => (
              <div
                key={char.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (mentionCommandRef.current) {
                    mentionCommandRef.current({ id: char.id, label: char.name });
                  } else {
                    editor?.commands.insertContent({
                      type: 'mention',
                      attrs: { id: char.id, label: char.name },
                    });
                  }
                  setMentionCoords(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between gap-2 transition ${
                  index === selectedIndex
                    ? 'bg-accent text-white font-medium'
                    : 'hover:bg-[var(--fill-tertiary)] text-[var(--label)]'
                }`}
              >
                <div className="flex items-center gap-1.5 shrink-0">
                  <User className="w-3.5 h-3.5" />
                  <span className="font-semibold">{char.name}</span>
                </div>
                <span className={`text-[11px] truncate max-w-[140px] ${index === selectedIndex ? 'text-white/80' : 'text-[var(--label-tertiary)]'}`}>
                  {recentCharacterStatus({
                    summary: char.summary,
                    state: characterStates[char.id] ?? char.currentState,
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
            className="ui-popover z-50 w-72 pointer-events-none select-none text-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[var(--character-ink)]" />
                <span className="font-display font-semibold text-[var(--label)] text-[15px]">
                  {hoveredCharacter.character.name}
                </span>
              </div>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                  hoveredCharacter.character.role === 'protagonist'
                    ? 'bg-[var(--success-soft)] text-[var(--success-ink)]'
                    : 'bg-[var(--accent-soft)] text-accent-ink'
                }`}
              >
                {hoveredCharacter.character.role === 'protagonist' ? '主角' : '配角'}
              </span>
            </div>

            <p className="text-[var(--label-secondary)] leading-relaxed line-clamp-3 text-[12px] mb-2">
              {hoveredCharacter.character.summary || hoveredCharacter.character.appearance || '还没有简介'}
            </p>

            {(() => {
              const stateMap = characterStates[hoveredCharacter.character.id];
              const entries = stateMap ? Object.entries(stateMap) : [];
              if (entries.length === 0) return null;
              return (
                <div className="pt-2 mb-2 border-t border-[var(--separator)] space-y-1 text-[11px]">
                  <span className="font-semibold text-[var(--label-secondary)] block">截至本章状态</span>
                  <div className="flex flex-wrap gap-1.5">
                    {entries.slice(0, 4).map(([aspect, val]) => (
                      <span key={aspect} className="rounded bg-[var(--fill-quaternary)] px-1.5 py-0.5 text-[var(--label-secondary)]">
                        {aspect}：{val}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

            {hoveredCharacter.character.visualAnchorPrompt && (
              <div className="pt-2 border-t border-[var(--separator)] text-[11px] text-[var(--label-tertiary)]">
                <span className="font-semibold text-accent-ink flex items-center gap-1 mb-0.5">
                  
                  <span>外观</span>
                </span>
                <span className="italic">{hoveredCharacter.character.visualAnchorPrompt}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 章节段落大纲悬浮抽屉 (Chapter Headings TOC Drawer) */}
      <AnimatePresence>
        {isChapterOutlineOpen && (
          <motion.aside
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 450, damping: 30 }}
            className="ui-popover absolute top-14 right-4 z-30 w-64 max-h-[calc(100vh-160px)] flex flex-col !p-3 select-none"
          >
            <div className="flex items-center justify-between pb-1">
              <div className="ui-popover-title flex items-center gap-1.5">
                <ListTree className="w-3.5 h-3.5 text-accent" />
                <span>本章小节</span>
              </div>
              <button
                onClick={toggleChapterOutline}
                className="p-1 text-[var(--label-tertiary)] hover:text-[var(--label)] rounded-lg hover:bg-[var(--fill-tertiary)] transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto mt-2 space-y-1 pr-1 text-xs">
              {chapterHeadings.length === 0 ? (
                <div className="py-8 text-center text-[var(--label-tertiary)] text-[11px] leading-relaxed">
                  暂无小节标题<br />
                  <span className="text-[11px] text-[var(--label-tertiary)]">用「二级标题」分节后，会列在这里</span>
                </div>
              ) : (
                chapterHeadings.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => scrollToPos(h.pos)}
                    className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)] text-[var(--label-secondary)] transition truncate ${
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
