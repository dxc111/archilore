// ============================================================================
// Archilore — 出版物导出弹窗 (Export Modal - Lucide + Motion 物理动画版)
// 支持 EPUB 电子书与 TXT 纯文本一键排版导出与退出弹性过渡
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Download,
  BookOpen,
  FileText,
  Check,
  Copy,
  X,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { showToast } from '../../stores/toast.store';
import type { OutlineNode } from '@shared/types/index.js';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose }) => {
  const { currentProject } = useProjectStore();
  const roots = useOutlineStore((state) => state.roots);
  const exportableCount = countChaptersWithProse(roots);
  const [format, setFormat] = useState<'epub' | 'txt'>('epub');
  const [author, setAuthor] = useState(() => readExportAuthor());
  const [isExporting, setIsExporting] = useState(false);
  const [exportResult, setExportResult] = useState<{ path: string; words: number } | null>(null);

  // 监听 Escape 键快速关闭弹窗
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleExport = async () => {
    if (!currentProject) return;
    setIsExporting(true);
    setExportResult(null);

    try {
      const editor = useEditorStore.getState();
      if (!await (editor.flushEditor?.() ?? editor.flushPendingSaves())) throw new Error('正文尚未保存，请先重试保存');
      const filters =
        format === 'epub'
          ? [{ name: 'EPUB 电子书', extensions: ['epub'] }]
          : [{ name: 'TXT 纯文本', extensions: ['txt'] }];

      const chosenPath = (await window.api.dialog.saveFile({
        title: `导出 ${currentProject.name}`,
        defaultPath: `${currentProject.name}.${format}`,
        filters,
      }));
      if (!chosenPath) return;

      rememberExportAuthor(author);
      const res = await window.api.export.start({
        projectId: currentProject.id,
        format,
        outputPath: chosenPath,
        author,
      });

      if (res.success) {
        setExportResult({ path: res.outputPath, words: res.totalWords });
        showToast(`【${currentProject.name}】已成功导出为 ${format.toUpperCase()}`, 'success');
      }
    } catch (err) {
      showToast(`导出失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && currentProject && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden text-xs"
          >
            <div className="p-5 border-b border-zinc-100 dark:border-zinc-800 flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                  <BookOpen className="w-5 h-5 text-[#5671CB] dark:text-[#9cb1f7]" />
                  <span>出版物与成品导出</span>
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  将导出 {exportableCount} 章。只含已经写进章节的正文，不含伴写草稿。
                </p>
              </div>
              <button
                onClick={onClose}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* 格式选择 */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  导出格式
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFormat('epub')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      format === 'epub'
                        ? 'border-[#5671CB] bg-[#5671CB]/5 dark:bg-[#5671CB]/10 text-zinc-900 dark:text-zinc-100 ring-2 ring-[#5671CB]/20'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="font-bold text-sm flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
                      <BookOpen className="w-4 h-4 text-[#5671CB]" />
                      <span>EPUB 电子书</span>
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      给编辑或自己在阅读器里打开
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormat('txt')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      format === 'txt'
                        ? 'border-[#5671CB] bg-[#5671CB]/5 dark:bg-[#5671CB]/10 text-zinc-900 dark:text-zinc-100 ring-2 ring-[#5671CB]/20'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="font-bold text-sm flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
                      <FileText className="w-4 h-4 text-emerald-500" />
                      <span>TXT 纯文本</span>
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      纯文本，同样不含没有正文的章节
                    </div>
                  </button>
                </div>
              </div>

              {/* 作者设定 */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  署名作者
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl outline-none focus:ring-1 focus:ring-[#5671CB] text-zinc-900 dark:text-zinc-100"
                />
              </div>

              {exportResult && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-1.5"
                >
                  <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span>导出成功！(共计约 {exportResult.words.toLocaleString()} 字)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(exportResult.path);
                        showToast('文件路径已复制到剪贴板', 'info');
                      }}
                      className="px-2 py-0.5 rounded bg-emerald-200/60 dark:bg-emerald-800/60 hover:bg-emerald-300 text-emerald-900 dark:text-emerald-100 text-[10px] font-medium transition flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>复制路径</span>
                    </button>
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 break-all font-mono select-all">
                    路径: {exportResult.path}
                  </div>
                </motion.div>
              )}
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/40 border-t border-zinc-100 dark:border-zinc-800 flex justify-end gap-2">
              <button
                onClick={onClose}
                className="px-4 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-700 rounded-lg transition"
              >
                关闭
              </button>
              <button
                onClick={handleExport}
                disabled={isExporting}
                className="btn-primary px-5 py-2 font-semibold disabled:opacity-50 rounded-lg shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在导出…</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>立即导出</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const EXPORT_AUTHOR_KEY = 'archilore_export_author';

function readExportAuthor(): string {
  try {
    return localStorage.getItem(EXPORT_AUTHOR_KEY) || '筑界作者';
  } catch {
    return '筑界作者';
  }
}

function rememberExportAuthor(author: string): void {
  const name = author.trim() || '筑界作者';
  try {
    localStorage.setItem(EXPORT_AUTHOR_KEY, name);
  } catch {
    // 记住署名失败时，这次导出仍使用输入框里的名字。
  }
}

function countChaptersWithProse(nodes: OutlineNode[]): number {
  let count = 0;
  for (const node of nodes) {
    if (node.level === 'chapter' && node.wordCount > 0) count += 1;
    count += countChaptersWithProse(node.children || []);
  }
  return count;
}
