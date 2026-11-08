// ============================================================================
// Archilore — 导入已有作品弹窗 (ImportTxtModal.tsx)
// 拖入或选择 TXT / Markdown，识别编码，预览分卷分章后导入为新作品
// ============================================================================

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Upload, ArrowRight, Loader2 } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useSeriesStore } from '../../stores/series.store';
import { showError, showToast } from '../../stores/toast.store';
import type { TxtAnalysisResult } from '@shared/types/import.js';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { isTauriRuntime } from '../../platform/tauri-api';
import { Button, Dialog, Field, SectionTitle } from '../ui';

export const ImportTxtModal: React.FC = () => {
  const {
    isImportModalOpen,
    setIsImportModalOpen,
    importInitialFilePath,
    importTxtProject,
  } = useProjectStore();
  const series = useSeriesStore((state) => state.series);

  const [filePath, setFilePath] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<TxtAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const closeModal = () => { if (!isImporting) setIsImportModalOpen(false); };

  // 编辑字段
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  // 导入的书默认是单本书；已有系列时可以直接放进去
  const [targetSeriesId, setTargetSeriesId] = useState('');

  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [selectedChapter, setSelectedChapter] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const chapters = useMemo(() => analysis?.volumes.flatMap((volume, volumeIndex) =>
    volume.chapters.map((chapter) => ({ ...chapter, volumeTitle: volume.title, volumeIndex }))
  ) ?? [], [analysis]);
  const preview = chapters[selectedChapter];

  useEffect(() => {
    if (analysis && !isAnalyzing && isImportModalOpen) nameRef.current?.focus();
  }, [analysis, isAnalyzing, isImportModalOpen]);

  // 分析指定文件
  const handleAnalyzeFile = async (targetPath: string) => {
    setFilePath(targetPath);
    setIsAnalyzing(true);
    try {
      const result = await window.api.project.importTxtAnalyze(targetPath);
      setAnalysis(result);
      setProjectName(result.suggestedTitle);
      setProjectDescription(result.preamble.slice(0, 300));
      setSelectedCandidateIds([]);
      setSelectedChapter(0);
      setTargetSeriesId('');
    } catch (err) {
      console.error('Failed to parse file:', err);
      showError('读取书稿', err);
      setFilePath(null);
      setAnalysis(null);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 弹窗打开或收到传入路径时初始化
  useEffect(() => {
    if (isImportModalOpen) {
      if (importInitialFilePath) {
        handleAnalyzeFile(importInitialFilePath);
      } else {
        setFilePath(null);
        setAnalysis(null);
      }
    }
  }, [isImportModalOpen, importInitialFilePath]);

  useEffect(() => {
    if (!isImportModalOpen || !isTauriRuntime()) return;
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      setIsDragOver(payload.type === 'over' || payload.type === 'enter');
      if (payload.type === 'drop' && !isImporting && !isAnalyzing && payload.paths[0]) {
        void handleAnalyzeFile(payload.paths[0]);
      }
    });
    void unlisten.catch((error: unknown) => {
      showError('接收拖入的文件', error);
    });
    return () => { void unlisten.then((off) => off(), () => undefined); };
  }, [isImportModalOpen, isImporting, isAnalyzing]);

  // 调起系统原生文件选择器
  const handlePickFile = async () => {
    try {
      const res = await window.api.dialog.openFile({
        title: '选择要导入的书稿',
        filters: [
          { name: '文本文件 (*.txt, *.md)', extensions: ['txt', 'md', 'text'] },
          { name: '所有文件', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });

      if (res && res.length > 0) {
        await handleAnalyzeFile(res[0]);
      }
    } catch (err) {
      console.error('Failed to open file picker:', err);
      showError('选择文件', err);
    }
  };

  // 执行最终导入
  const handleConfirmImport = async () => {
    if (!analysis || !filePath) return;
    const name = projectName.trim() || analysis.suggestedTitle;
    setIsImporting(true);
    try {
      const chosen = (analysis.candidates || []).filter((item) =>
        selectedCandidateIds.includes(item.id)
      );
      await importTxtProject({
        filePath,
        projectName: name,
        seriesId: targetSeriesId || null,
        description: projectDescription.trim(),
        template: 'novel',
        volumes: analysis.volumes,
        characters: chosen
          .filter((item) => item.kind === 'character')
          .map((item) => ({ name: item.name, summary: item.detail })),
        locations: chosen
          .filter((item) => item.kind === 'location')
          .map((item) => ({ name: item.name, summary: item.detail })),
        hooks: chosen
          .filter((item) => item.kind === 'hook')
          .map((item) => ({ title: item.name, content: item.detail })),
      });

      showToast(`已导入《${name}》，正在打开第一章`, 'success');
      setIsImportModalOpen(false);
    } catch (err) {
      console.error('Import failed:', err);
      showError('导入', err);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog
      open={isImportModalOpen}
      onClose={closeModal}
      size={analysis ? 'lg' : 'md'}
      title="导入书稿"
      description="导入为新作品，先预览识别出的章节。"
      footerAlign="between"
      footer={<>
        <div className="flex min-w-0 items-center gap-3 text-[11px] text-[var(--label-tertiary)]">
          {analysis && <span title={filePath || undefined} className="truncate max-w-[180px]">{analysis.fileName} · {analysis.detectedEncoding}</span>}
          {analysis && (
            <Button variant="link" size="sm" className="shrink-0" onClick={() => void handlePickFile()} disabled={isImporting || isAnalyzing}>
              更换文件
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => setIsImportModalOpen(false)} disabled={isImporting}>
            取消
          </Button>
          <Button variant={analysis ? 'primary' : 'secondary'} onClick={handleConfirmImport} disabled={!analysis || isImporting || isAnalyzing}>
            {isImporting ? (
              <>
                <Loader2 className="animate-spin" />
                <span>正在导入…</span>
              </>
            ) : (
              <>
                <span>导入并打开第一章</span>
                {analysis && (
                  <span className="opacity-90 tabular-nums">· {analysis.totalChapters.toLocaleString('zh-CN')} 章</span>
                )}
                <ArrowRight />
              </>
            )}
          </Button>
        </div>
      </>}
    >
      {/* 状态 1：正在解析分析文件 */}
      {isAnalyzing && (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-accent" />
          <p className="text-[13px] text-[var(--label-secondary)]">
            正在识别编码并拆分章节…
          </p>
        </div>
      )}

      {/* 状态 2：未选择文件，展示拖拽/选择区域 */}
      {!isAnalyzing && !analysis && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => e.preventDefault()}
          onClick={handlePickFile}
          className={`rounded-lg px-8 py-12 text-center cursor-pointer transition-colors flex flex-col items-center justify-center ${
            isDragOver
              ? 'bg-[var(--accent-soft)] shadow-[inset_0_0_0_1.5px_rgb(var(--accent-rgb)/0.55)]'
              : 'bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)] shadow-[inset_0_0_0_1px_var(--separator)]'
          }`}
        >
          <span className="ui-empty-mark" aria-hidden="true">
            <Upload />
          </span>
          <p className="ui-empty-title">
            选择或拖入书稿文件
          </p>
          <p className="ui-empty-desc">
            支持 TXT 和 Markdown（.md），自动识别文本编码。
          </p>
          <div className="ui-empty-action">
            <Button
              variant="primary"
              data-autofocus
              onClick={(e) => {
                e.stopPropagation();
                handlePickFile();
              }}
            >
              浏览本地文件
            </Button>
          </div>
        </div>
      )}

      {/* 状态 3：已完成解析，呈现参数配置与章节树预览 */}
      {!isAnalyzing && analysis && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="作品名称" htmlFor="import-book-name">
              <input ref={nameRef} id="import-book-name" type="text" value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="作品名称" className="ui-input" />
            </Field>
            {series.length > 0 && (
              <Field label="所属系列" htmlFor="import-series">
                <select id="import-series" value={targetSeriesId} onChange={(e) => setTargetSeriesId(e.target.value)} className="ui-select">
                  <option value="">不属于系列（单本书）</option>
                  {series.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
            )}
          </div>

          <section aria-label="章节预览" className="space-y-3">
            <SectionTitle as="h3" aside={<span className="tabular-nums">{analysis.totalChapters.toLocaleString('zh-CN')} 章 · {analysis.totalWordCount.toLocaleString('zh-CN')} 字</span>}>章节预览</SectionTitle>
            <div className="grid grid-cols-[minmax(150px,1fr)_minmax(0,2fr)] gap-4 rounded-lg bg-[var(--fill-quaternary)] p-3">
              <nav aria-label="识别出的章节" className="max-h-[36vh] overflow-y-auto space-y-0.5">
                {chapters.map((chapter, index) => (
                  <React.Fragment key={index}>
                    {analysis.totalVolumes > 1 && (index === 0 || chapters[index - 1].volumeIndex !== chapter.volumeIndex) && <p className="ui-eyebrow px-2 pt-3 pb-1">{chapter.volumeTitle}</p>}
                    <button type="button" aria-current={index === selectedChapter ? 'true' : undefined} onClick={() => setSelectedChapter(index)} className={`w-full rounded-md px-2.5 py-2 text-left text-xs transition-colors ${index === selectedChapter ? 'bg-[var(--selection)] shadow-raised font-medium text-[var(--label)]' : 'text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]'}`}>
                      <span className="block break-words">{chapter.title}</span>
                      <span className="mt-0.5 block text-[11px] font-normal text-[var(--label-tertiary)] tabular-nums">{chapter.wordCount.toLocaleString('zh-CN')} 字</span>
                    </button>
                  </React.Fragment>
                ))}
              </nav>
              <article key={selectedChapter} aria-label={preview?.title || '正文预览'} tabIndex={0} className="max-h-[36vh] overflow-y-auto pr-2 text-[13px] leading-relaxed rounded-md outline-none focus-visible:shadow-[0_0_0_2px_var(--accent-soft)]">
                <h4 className="mb-3 font-display font-semibold text-[var(--label)]">{preview?.title}</h4>
                <p className="whitespace-pre-wrap break-words text-[var(--label-secondary)]">{preview?.content || '这一章没有正文。'}</p>
              </article>
            </div>
          </section>

          {analysis.preamble && (
            <details className="text-xs">
              <summary className="cursor-pointer text-[var(--label-tertiary)] hover:text-[var(--label-secondary)]">前言与简介（可选）</summary>
              <label htmlFor="import-description" className="ui-hint mt-3 mb-2 block">第一章之前的文字，可以改成作品简介。</label>
              <textarea id="import-description" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} rows={2} className="ui-textarea" />
            </details>
          )}

          {(analysis.candidates || []).length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-[var(--label-tertiary)] hover:text-[var(--label-secondary)]">人物、地点与线索（可选，{analysis.candidates?.length} 项候选{selectedCandidateIds.length > 0 ? `，已选 ${selectedCandidateIds.length} 项` : ''}）</summary>
              <p className="ui-hint mt-3">从原文里找出的候选，核对后勾选要登记的。</p>
              <div className="mt-3 space-y-3">
                {(analysis.candidates || []).map((item) => (
                  <label key={item.id} className="ui-check text-xs">
                    <input type="checkbox" checked={selectedCandidateIds.includes(item.id)} onChange={(e) => {
                      setSelectedCandidateIds((current) => e.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id));
                    }} />
                    <span>
                      {item.kind === 'character' ? '人物' : item.kind === 'location' ? '地点' : '线索'} · {item.name}
                      <span className="mt-1 block font-normal leading-relaxed text-[var(--label-tertiary)]">原文：{item.detail}</span>
                    </span>
                  </label>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </Dialog>
  );
};
