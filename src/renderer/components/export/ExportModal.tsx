import React, { useEffect, useRef, useState } from 'react';
import { Download, Check, Copy, X, Loader2, FolderOpen } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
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
  const [isRevealing, setIsRevealing] = useState(false);
  const [error, setError] = useState('');
  const [exportResult, setExportResult] = useState<{ path: string; words: number } | null>(null);
  const dialogRef = useDialog(isOpen, onClose);
  const revealRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) { setExportResult(null); setError(''); }
  }, [isOpen, currentProject?.id]);

  useEffect(() => {
    if (exportResult) revealRef.current?.focus();
  }, [exportResult]);

  const handleExport = async () => {
    if (!currentProject || isExporting) return;
    setIsExporting(true);
    setError('');
    try {
      const editor = useEditorStore.getState();
      if (!await (editor.flushEditor?.() ?? editor.flushPendingSaves())) throw new Error('正文尚未保存，请先重试保存');
      const chosenPath = await window.api.dialog.saveFile({
        title: `导出 ${currentProject.name}`,
        defaultPath: `${currentProject.name}.${format}`,
        filters: format === 'epub' ? [{ name: 'EPUB 电子书', extensions: ['epub'] }] : [{ name: 'TXT 纯文本', extensions: ['txt'] }],
      });
      if (!chosenPath) return;
      rememberExportAuthor(author);
      const result = await window.api.export.start({ projectId: currentProject.id, format, outputPath: chosenPath, author });
      if (!result.success) throw new Error('文件未能写入，请重试');
      setExportResult({ path: result.outputPath, words: result.totalWords });
    } catch (cause: unknown) {
      setError(`导出失败：${cause instanceof Error ? cause.message : String(cause)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleReveal = async () => {
    if (!exportResult || isRevealing) return;
    setIsRevealing(true);
    setError('');
    try {
      await window.api.export.reveal(exportResult.path);
    } catch (cause: unknown) {
      setError(`无法显示文件：${cause instanceof Error ? cause.message : String(cause)}`);
    } finally {
      setIsRevealing(false);
    }
  };

  if (!isOpen || !currentProject) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="export-title" tabIndex={-1} className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-[var(--content)] text-[var(--label)] shadow-xl outline-none">
        <header className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 id="export-title" className="text-base font-semibold">{exportResult ? '书稿已导出' : '导出书稿'}</h2>
          <button type="button" aria-label="关闭导出" onClick={onClose} className="toolbar-btn"><X className="h-4 w-4" /></button>
        </header>
        <div className="overflow-y-auto px-5 pb-5 space-y-4 text-xs">
          {exportResult ? (
            <>
              <div className="flex items-start gap-3 py-2">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{exportResult.path.split(/[\\/]/).pop()}</p>
                  <p className="mt-1 text-zinc-500">{exportResult.words.toLocaleString()} 字，已保存到所选位置。</p>
                </div>
              </div>
              <details className="text-zinc-500">
                <summary className="cursor-pointer">保存位置</summary>
                <p className="mt-2 break-all select-text">{exportResult.path}</p>
                <button type="button" className="mt-2 inline-flex items-center gap-1" onClick={async () => {
                  try { await navigator.clipboard.writeText(exportResult.path); showToast('路径已复制', 'info'); }
                  catch (cause: unknown) { setError(`无法复制路径：${String(cause)}`); }
                }}><Copy className="h-3 w-3" />复制路径</button>
              </details>
              <button type="button" onClick={() => { setExportResult(null); setError(''); }} className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">重新导出</button>
            </>
          ) : (
            <>
              <p className="text-zinc-500 leading-relaxed">将导出 {exportableCount} 章正文，不含尚未插入的伴写草稿。</p>
              <fieldset className="space-y-2">
                <legend className="mb-2 font-medium">文件格式</legend>
                {(['epub', 'txt'] as const).map((value) => (
                  <label key={value} className="flex items-center gap-2 rounded-md bg-[var(--fill-quaternary)] px-3 py-3 cursor-pointer">
                    <input type="radio" name="export-format" value={value} checked={format === value} onChange={() => setFormat(value)} disabled={isExporting} />
                    <span>{value === 'epub' ? 'EPUB 电子书' : 'TXT 纯文本'}</span>
                  </label>
                ))}
              </fieldset>
              <div className="space-y-1.5">
                <label htmlFor="export-author" className="block font-medium">署名作者</label>
                <input id="export-author" data-autofocus value={author} disabled={isExporting} onChange={(event) => setAuthor(event.target.value)} className="w-full rounded-md border border-[var(--separator)] bg-transparent px-3 py-2" />
              </div>
            </>
          )}
          {error && <p role="alert" className="text-amber-700 dark:text-amber-400 leading-relaxed">{error}</p>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-[var(--separator)] px-5 py-3 text-xs">
          <button type="button" onClick={onClose} className="btn-secondary px-4 py-2">{exportResult ? '完成' : '取消'}</button>
          {exportResult ? (
            <button ref={revealRef} type="button" onClick={handleReveal} disabled={isRevealing} className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 disabled:opacity-50"><FolderOpen className="h-3.5 w-3.5" />在文件夹中显示</button>
          ) : (
            <button type="button" onClick={handleExport} disabled={isExporting || exportableCount === 0} className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 disabled:opacity-50">
              {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}{isExporting ? '正在导出…' : '导出'}
            </button>
          )}
        </footer>
      </div>
    </div>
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
