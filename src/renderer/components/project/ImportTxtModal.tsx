// ============================================================================
// Archilore — 导入已有作品弹窗 (ImportTxtModal.tsx)
// 支持本地 TXT 拖拽与浏览选择、自适应编码探测、智能分卷分章预览与一键落盘导入
// ============================================================================

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Upload,
  FileText,
  ArrowRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
import type { TxtAnalysisResult } from '@shared/types/import.js';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { isTauriRuntime } from '../../platform/tauri-api';
import { useDialog } from '../common/useDialog';

export const ImportTxtModal: React.FC = () => {
  const {
    isImportModalOpen,
    setIsImportModalOpen,
    importInitialFilePath,
    importTxtProject,
  } = useProjectStore();
  const { workspaces, activeWorkspaceId, getActiveWorkspace } = useWorkspaceStore();

  const [filePath, setFilePath] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<TxtAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const closeModal = () => { if (!isImporting) setIsImportModalOpen(false); };
  const dialogRef = useDialog(isImportModalOpen, closeModal);

  // 编辑字段
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(activeWorkspaceId || 'default');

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
      setTargetWorkspaceId(activeWorkspaceId || 'default');
    } catch (err) {
      console.error('Failed to parse file:', err);
      showToast(
        `解析文本文件失败: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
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
      showToast(`无法接收拖入的文件：${String(error)}`, 'error');
    });
    return () => { void unlisten.then((off) => off(), () => undefined); };
  }, [isImportModalOpen, isImporting, isAnalyzing, activeWorkspaceId]);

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
      showToast('选择文件时出错', 'error');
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
        workspaceId: targetWorkspaceId,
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

      showToast(`《${name}》已导入，正在打开第一章`, 'success');
      setIsImportModalOpen(false);
    } catch (err) {
      console.error('Import failed:', err);
      showToast(
        `导入失败: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setIsImporting(false);
    }
  };

  if (!isImportModalOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
        {/* 背景遮罩 */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={() => {
            if (!isImporting) setIsImportModalOpen(false);
          }}
          className="absolute inset-0 bg-black/40 backdrop-blur-xs"
        />

        {/* 弹窗主体卡片 */}
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-project-title"
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.98, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: 8 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={`relative bg-white dark:bg-[#18181B] rounded-xl shadow-xl w-full ${analysis ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] flex flex-col overflow-hidden text-zinc-800 dark:text-zinc-200 outline-none`}
        >
          {/* 顶部标题栏 */}
          <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-50/50 dark:bg-zinc-900/30">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#5671CB]/10 text-[#5671CB] dark:text-[#8fa2eb]">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h2 id="import-project-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <span>导入书稿</span>

                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  导入为新作品，先预览识别出的章节。
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="关闭"
              onClick={() => setIsImportModalOpen(false)}
              disabled={isImporting}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 弹窗内容区 */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* 状态 1：正在解析分析文件 */}
            {isAnalyzing && (
              <div className="py-20 flex flex-col items-center justify-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#5671CB]" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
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
                className={`border-2 border-dashed rounded-2xl p-10 sm:p-14 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-3.5 ${
                  isDragOver
                    ? 'border-[#5671CB] bg-[#5671CB]/5 dark:bg-[#5671CB]/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-[#5671CB] dark:hover:border-[#5671CB] bg-zinc-50/60 dark:bg-zinc-900/40'
                }`}
              >
                <div className="p-4 rounded-2xl bg-white dark:bg-zinc-800 shadow-xs text-[#5671CB]">
                  <Upload className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                    选择或拖入书稿文件
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    支持 TXT 和 Markdown（.md），自动识别文本编码。
                  </p>
                </div>
                <button
                  type="button"
                  data-autofocus
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePickFile();
                  }}
                  className="px-4 py-2 text-xs font-medium bg-[#5671CB] text-white hover:bg-[#4860b5] rounded-xl shadow-xs transition cursor-pointer"
                >
                  浏览本地文件
                </button>
              </div>
            )}

            {/* 状态 3：已完成解析，呈现参数配置与章节树预览 */}
            {!isAnalyzing && analysis && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="import-book-name" className="text-xs font-medium">作品名称</label>
                    <input ref={nameRef} id="import-book-name" type="text" value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="作品名称" className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs" />
                  </div>
                  {workspaces.length > 1 && (
                    <div className="space-y-1.5">
                      <label htmlFor="import-series" className="text-xs font-medium">所属系列</label>
                      <select id="import-series" value={targetWorkspaceId} onChange={(e) => setTargetWorkspaceId(e.target.value)} className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs">
                        {workspaces.map((ws) => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
                      </select>
                    </div>
                  )}
                </div>

                <section aria-label="章节预览" className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <h3 className="font-medium">章节预览</h3>
                    <span className="text-zinc-500">{analysis.totalChapters} 章 · {analysis.totalWordCount.toLocaleString()} 字</span>
                  </div>
                  <div className="grid grid-cols-[minmax(150px,1fr)_minmax(0,2fr)] gap-4 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3">
                    <nav aria-label="识别出的章节" className="max-h-[36vh] overflow-y-auto space-y-1">
                      {chapters.map((chapter, index) => (
                        <React.Fragment key={index}>
                          {analysis.totalVolumes > 1 && (index === 0 || chapters[index - 1].volumeIndex !== chapter.volumeIndex) && <p className="px-2 pt-2 text-[11px] text-zinc-500">{chapter.volumeTitle}</p>}
                          <button type="button" aria-current={index === selectedChapter ? 'true' : undefined} onClick={() => setSelectedChapter(index)} className={`w-full rounded-md px-2 py-2 text-left text-xs ${index === selectedChapter ? 'bg-white dark:bg-zinc-800 shadow-sm font-medium' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}>
                            <span className="block break-words">{chapter.title}</span>
                            <span className="mt-0.5 block text-[11px] font-normal text-zinc-500">{chapter.wordCount.toLocaleString()} 字</span>
                          </button>
                        </React.Fragment>
                      ))}
                    </nav>
                    <article key={selectedChapter} aria-label={preview?.title || '正文预览'} tabIndex={0} className="max-h-[36vh] overflow-y-auto pr-2 text-xs leading-relaxed">
                      <h4 className="mb-3 font-medium">{preview?.title}</h4>
                      <p className="whitespace-pre-wrap break-words text-zinc-600 dark:text-zinc-300">{preview?.content || '这一章没有正文。'}</p>
                    </article>
                  </div>
                </section>

                {analysis.preamble && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-zinc-500">前言与简介（可选）</summary>
                    <label htmlFor="import-description" className="mt-3 mb-1 block text-zinc-500">章节之前的文字，可修改为作品简介</label>
                    <textarea id="import-description" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} rows={2} className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-2" />
                  </details>
                )}

                {(analysis.candidates || []).length > 0 && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-zinc-500">人物、地点与伏笔（可选，{analysis.candidates?.length} 项待核对{selectedCandidateIds.length > 0 ? `，已选 ${selectedCandidateIds.length} 项` : ''}）</summary>
                    <p className="mt-3 text-zinc-500">以下是可能的线索。请对照原文核对，仅勾选需要登记的条目。</p>
                    <div className="mt-2 space-y-3">
                      {(analysis.candidates || []).map((item) => (
                        <label key={item.id} className="flex items-start gap-2 text-xs cursor-pointer">
                          <input type="checkbox" checked={selectedCandidateIds.includes(item.id)} onChange={(e) => {
                            setSelectedCandidateIds((current) => e.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id));
                          }} />
                          <span>
                            {item.kind === 'character' ? '人物' : item.kind === 'location' ? '地点' : '伏笔'} · {item.name}
                            <span className="mt-1 block font-normal leading-relaxed text-zinc-500">原文：{item.detail}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>

          {/* 底部操作按钮栏 */}
          <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-50/50 dark:bg-zinc-900/30">
            <div className="text-xs text-zinc-400 flex items-center gap-3 min-w-0">
              {analysis && <span title={filePath || undefined} className="truncate max-w-[180px] text-[11px]">{analysis.fileName} · {analysis.detectedEncoding}</span>}
              {analysis && (
                <button
                  type="button"
                  onClick={() => void handlePickFile()}
                  disabled={isImporting || isAnalyzing}
                  className="text-[#5671CB] shrink-0 cursor-pointer"
                >
                  更换文件
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                disabled={isImporting}
                className="px-3.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                取消
              </button>

              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={!analysis || isImporting || isAnalyzing}
                className="px-4 py-2 text-xs font-medium bg-[#5671CB] text-white hover:bg-[#4860b5] rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在导入…</span>
                  </>
                ) : (
                  <>
                    <span>导入并打开第一章</span>
                    {analysis && (
                      <span className="opacity-90">({analysis.totalChapters} 章)</span>
                    )}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
