import React, { useEffect, useRef, useState } from 'react';
import { Download, Check, Copy, Loader2, FolderOpen } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { showToast } from '../../stores/toast.store';
import { Button, Dialog, Field, Notice } from '../ui';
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

  if (!currentProject) return null;
  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size="sm"
      title={exportResult ? '书稿已导出' : '导出书稿'}
      closeLabel="关闭导出"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{exportResult ? '完成' : '取消'}</Button>
        {exportResult ? (
          <Button ref={revealRef} variant="primary" onClick={handleReveal} disabled={isRevealing}><FolderOpen />在文件夹中显示</Button>
        ) : (
          <Button variant="primary" onClick={handleExport} disabled={isExporting || exportableCount === 0}>
            {isExporting ? <Loader2 className="animate-spin" /> : <Download />}{isExporting ? '正在导出…' : '导出'}
          </Button>
        )}
      </>}
    >
      <div className="space-y-5 text-[13px]">
        {exportResult ? (
          <>
            <div className="flex items-start gap-3">
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-[var(--label)]">{exportResult.path.split(/[\\/]/).pop()}</p>
                <p className="mt-1 text-xs text-[var(--label-tertiary)] tabular-nums">{exportResult.words.toLocaleString('zh-CN')} 字，已保存到所选位置。</p>
              </div>
            </div>
            <details className="text-xs text-[var(--label-tertiary)]">
              <summary className="cursor-pointer">保存位置</summary>
              <p className="mt-2 break-all select-text text-[var(--label-secondary)]">{exportResult.path}</p>
              <Button variant="link" size="sm" className="mt-2" onClick={async () => {
                try { await navigator.clipboard.writeText(exportResult.path); showToast('已复制路径', 'info'); }
                catch (cause: unknown) { setError(`无法复制路径：${String(cause)}`); }
              }}><Copy />复制路径</Button>
            </details>
            <Button variant="ghost" size="sm" className="-ml-2.5" onClick={() => { setExportResult(null); setError(''); }}>重新导出</Button>
          </>
        ) : (
          <>
            <p className="text-[var(--label-secondary)] leading-relaxed">将导出 {exportableCount.toLocaleString('zh-CN')} 章正文，不含尚未插入的伴写草稿。</p>
            <fieldset className="ui-field">
              <legend className="ui-label mb-2">文件格式</legend>
              <div className="space-y-2">
                {(['epub', 'txt'] as const).map((value) => (
                  <label key={value} className="ui-check w-full items-center rounded-md bg-[var(--fill-quaternary)] px-3 py-3 hover:bg-[var(--fill-tertiary)] transition-colors">
                    <input type="radio" name="export-format" value={value} checked={format === value} onChange={() => setFormat(value)} disabled={isExporting} className="!mt-0" />
                    <span>{value === 'epub' ? 'EPUB 电子书' : 'TXT 纯文本'}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="署名作者" htmlFor="export-author">
              <input id="export-author" data-autofocus value={author} disabled={isExporting} onChange={(event) => setAuthor(event.target.value)} className="ui-input" />
            </Field>
          </>
        )}
        {error && <Notice tone="danger" role="alert">{error}</Notice>}
      </div>
    </Dialog>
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
