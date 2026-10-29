// ============================================================================
// Archilore — 导入已有作品弹窗 (ImportTxtModal.tsx)
// 支持本地 TXT 拖拽与浏览选择、自适应编码探测、智能分卷分章预览与一键落盘导入
// ============================================================================

import React, { useState, useEffect } from 'react';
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

  // 编辑字段
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(activeWorkspaceId || 'default');

  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);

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

  // ESC 键平滑关闭
  useEffect(() => {
    if (!isImportModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) {
        setIsImportModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isImportModalOpen, isImporting, setIsImportModalOpen]);

  // 调起系统原生文件选择器
  const handlePickFile = async () => {
    try {
      const res = await window.api.dialog.openFile({
        title: '选择要导入的 TXT 小说或文本文件',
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
          initial={{ opacity: 0, scale: 0.98, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: 8 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-zinc-800 dark:text-zinc-200"
        >
          {/* 顶部标题栏 */}
          <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-50/50 dark:bg-zinc-900/30">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#5671CB]/10 text-[#5671CB] dark:text-[#8fa2eb]">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <span>导入已有作品 (TXT)</span>
                  {analysis && (
                    <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40">
                      编码：{analysis.detectedEncoding}
                    </span>
                  )}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  按章节拆开，段落保持原样，接到这本书的大纲上
                </p>
              </div>
            </div>

            <button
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
                <p className="text-xs text-zinc-400">已载入文件，稍候即刻呈现目录大纲树</p>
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
                    点击选择或将 TXT 文件拖拽至此处
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    支持 .txt 与 .md 格式，自适应识别 UTF-8、GBK、GB2312、GB18030 等各种中文编码
                  </p>
                </div>
                <button
                  type="button"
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
                {/* 概览数据卡片 */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/80 rounded-xl space-y-0.5">
                    <span className="text-[11px] text-zinc-400">识别文本编码</span>
                    <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      {analysis.detectedEncoding}
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/80 rounded-xl space-y-0.5">
                    <span className="text-[11px] text-zinc-400">预估总字数</span>
                    <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      {analysis.totalWordCount.toLocaleString()} 字
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/80 rounded-xl space-y-0.5">
                    <span className="text-[11px] text-zinc-400">识别分卷数</span>
                    <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      {analysis.totalVolumes} 卷
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/80 rounded-xl space-y-0.5">
                    <span className="text-[11px] text-zinc-400">识别章节总数</span>
                    <div className="text-sm font-semibold text-[#5671CB] dark:text-[#8fa2eb]">
                      {analysis.totalChapters} 章
                    </div>
                  </div>
                </div>

                {/* 作品基本属性配置 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 rounded-xl border border-zinc-200/60 dark:border-zinc-800/60">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      作品书名
                    </label>
                    <input
                      type="text"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      placeholder="作品名称"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-hidden focus:border-[#5671CB] text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  {workspaces.length > 1 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      放进哪一系列
                    </label>
                    <select
                      value={targetWorkspaceId}
                      onChange={(e) => setTargetWorkspaceId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-hidden focus:border-[#5671CB] text-zinc-900 dark:text-zinc-100 cursor-pointer"
                    >
                      {workspaces.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          {ws.name} {ws.isDefault ? '(默认母体)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  )}

                  {analysis.preamble && (
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        提取到的作品前言 / 简介（可修改）
                      </label>
                      <textarea
                        value={projectDescription}
                        onChange={(e) => setProjectDescription(e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-hidden focus:border-[#5671CB] text-zinc-900 dark:text-zinc-100 resize-none leading-relaxed"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    从书稿里看到的人物、地点和伏笔
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    这些先不入库。要登记的再勾上。
                  </p>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {(analysis.candidates || []).length === 0 && (
                      <div className="text-xs text-zinc-400">这次没有抽出可登记的条目。</div>
                    )}
                    {(analysis.candidates || []).map((item) => (
                      <label key={item.id} className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedCandidateIds.includes(item.id)}
                          onChange={(e) => {
                            setSelectedCandidateIds((current) =>
                              e.target.checked
                                ? [...current, item.id]
                                : current.filter((id) => id !== item.id)
                            );
                          }}
                        />
                        <span>
                          {item.kind === 'character' ? '人物' : item.kind === 'location' ? '地点' : '伏笔'}
                          {' · '}
                          {item.name}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 底部操作按钮栏 */}
          <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-50/50 dark:bg-zinc-900/30">
            <div className="text-xs text-zinc-400 flex items-center gap-3 min-w-0">
              {filePath && <span className="truncate max-w-xs inline-block">{filePath}</span>}
              {analysis && (
                <button
                  type="button"
                  onClick={() => void handlePickFile()}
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
