// ============================================================================
// Archilore — 正文实体智能提取工坊 (Entity Extractor Modal)
// 扫描当前章节正文，自动识别出场人物与场景，进行消歧比对并一键批量入库
// ============================================================================

import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  User,
  MapPin,
  Check,
  Plus,
  Sparkles,
  Loader2,
  AlertCircle,
  Layers,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useLocationStore } from '../../stores/location.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import type { ExtractedEntitiesResult } from '@shared/types/index.js';

export const EntityExtractorModal: React.FC = () => {
  const {
    isEntityExtractorOpen,
    setIsEntityExtractorOpen,
    currentProject,
    characters,
    fetchCharacters,
  } = useProjectStore();
  const { activeNode } = useOutlineStore();
  const { blocks } = useEditorStore();
  const { locations, fetchLocations } = useLocationStore();
  const { activeProvider, activeModelId } = useAgentStore();

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractedResult, setExtractedResult] = useState<ExtractedEntitiesResult | null>(null);
  const [selectedChars, setSelectedChars] = useState<Record<string, boolean>>({});
  const [selectedLocs, setSelectedLocs] = useState<Record<string, boolean>>({});
  const [isImporting, setIsImporting] = useState(false);

  // 打开时自动执行提取
  useEffect(() => {
    if (!isEntityExtractorOpen || !currentProject) return;

    // 拼合当前章节正文
    const chapterText = blocks
      .map((b) => b.content)
      .filter(Boolean)
      .join('\n');

    if (!chapterText.trim()) {
      setExtractedResult({ characters: [], locations: [] });
      return;
    }

    let isMounted = true;
    setIsExtracting(true);

    window.api.agent
      .extractEntities({
        projectId: currentProject.id,
        text: chapterText,
        provider: activeProvider,
        modelId: activeModelId,
      })
      .then((res) => {
        if (!isMounted) return;
        setExtractedResult(res);
        // 默认全选新实体
        const cMap: Record<string, boolean> = {};
        res.characters.forEach((c) => {
          if (!c.isExisting) cMap[c.name] = true;
        });
        setSelectedChars(cMap);

        const lMap: Record<string, boolean> = {};
        res.locations.forEach((l) => {
          if (!l.isExisting) lMap[l.name] = true;
        });
        setSelectedLocs(lMap);
      })
      .catch((err) => {
        console.error('Extract entities failed:', err);
        showToast('提取正文实体失败', 'error');
      })
      .finally(() => {
        if (isMounted) setIsExtracting(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isEntityExtractorOpen, currentProject?.id, blocks]);

  // Escape 键关闭
  useEffect(() => {
    if (!isEntityExtractorOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEntityExtractorOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEntityExtractorOpen, setIsEntityExtractorOpen]);

  if (!isEntityExtractorOpen) return null;

  // 批量采纳入库
  const handleBatchImport = async () => {
    if (!currentProject || !extractedResult) return;
    setIsImporting(true);
    let importedCharCount = 0;
    let importedLocCount = 0;

    try {
      // 1. 采纳选中的新人物
      for (const char of extractedResult.characters) {
        if (selectedChars[char.name] && !char.isExisting) {
          await window.api.character.create({
            projectId: currentProject.id,
            workspaceId: currentProject.workspaceId,
            scope: 'project',
            name: char.name,
            role: char.role,
            summary: char.summary,
            appearance: char.appearance,
            visualAnchorPrompt: char.visualAnchorPrompt,
            personality: char.personality,
          });
          importedCharCount++;
        }
      }

      // 2. 采纳选中的新场景
      for (const loc of extractedResult.locations) {
        if (selectedLocs[loc.name] && !loc.isExisting) {
          await window.api.location.create({
            projectId: currentProject.id,
            workspaceId: currentProject.workspaceId,
            scope: 'project',
            name: loc.name,
            type: loc.type,
            summary: loc.summary,
            description: loc.description,
            visualAnchorPrompt: loc.visualAnchorPrompt,
            rules: loc.rules,
            firstAppearanceNodeId: activeNode?.id,
          });
          importedLocCount++;
        }
      }

      await fetchCharacters(currentProject.id);
      await fetchLocations(currentProject.id);

      showToast(`已成功入库 ${importedCharCount} 位新角色、${importedLocCount} 个新场景`, 'success');
      setIsEntityExtractorOpen(false);
    } catch (err) {
      console.error('Batch import failed:', err);
      showToast('批量入库失败', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const newChars = extractedResult?.characters.filter((c) => !c.isExisting) || [];
  const existingChars = extractedResult?.characters.filter((c) => c.isExisting) || [];
  const newLocs = extractedResult?.locations.filter((l) => !l.isExisting) || [];
  const existingLocs = extractedResult?.locations.filter((l) => l.isExisting) || [];

  const totalNewSelected =
    Object.values(selectedChars).filter(Boolean).length +
    Object.values(selectedLocs).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={() => setIsEntityExtractorOpen(false)}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#5671CB]/10 text-[#5671CB] flex items-center justify-center">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                本章实体识别与提取
              </h2>
              <p className="text-[11px] text-zinc-500">
                智能扫描当前章节，识别出场人物与发生场景，核对已有档案并一键登记
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEntityExtractorOpen(false)}
            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 提取结果区 */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isExtracting ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#5671CB] mx-auto opacity-80" />
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                正在深度剖析本章出场人物与环境地点...
              </p>
              <p className="text-[11px] text-zinc-400">
                严格比对宇宙与作品已有实体库，执行智能消歧与生图锚点提炼
              </p>
            </div>
          ) : !extractedResult || (extractedResult.characters.length === 0 && extractedResult.locations.length === 0) ? (
            <div className="py-16 text-center space-y-2 text-zinc-400">
              <AlertCircle className="w-8 h-8 mx-auto opacity-50" />
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                当前章节尚未检测到明确的角色或场景实体
              </p>
              <p className="text-[11px] text-zinc-400">
                请先在编辑器中输入正文内容后再次提取
              </p>
            </div>
          ) : (
            <>
              {/* 1. 角色提取模块 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-zinc-100 dark:border-zinc-800">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <User className="w-3.5 h-3.5 text-purple-500" />
                    <span>出场人物（共 {extractedResult.characters.length} 位）</span>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    发现 {newChars.length} 位新人物 · {existingChars.length} 位已登记
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {extractedResult.characters.map((c) => (
                    <div
                      key={c.name}
                      onClick={() => {
                        if (!c.isExisting) {
                          setSelectedChars((prev) => ({ ...prev, [c.name]: !prev[c.name] }));
                        }
                      }}
                      className={`p-3 rounded-xl border text-xs transition ${
                        c.isExisting
                          ? 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200/60 dark:border-zinc-800 opacity-70'
                          : selectedChars[c.name]
                          ? 'bg-purple-50/50 dark:bg-purple-950/20 border-purple-300 dark:border-purple-800/80 cursor-pointer shadow-2xs'
                          : 'bg-white dark:bg-zinc-850 border-zinc-200 dark:border-zinc-800 cursor-pointer hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100">
                          <span>{c.name}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                            {c.role === 'protagonist' ? '主角' : c.role === 'antagonist' ? '反派' : '配角'}
                          </span>
                        </div>
                        {c.isExisting ? (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                            <Check className="w-3 h-3" />
                            <span>已登记</span>
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={Boolean(selectedChars[c.name])}
                            onChange={() => {}}
                            className="rounded text-[#5671CB] focus:ring-0 cursor-pointer"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 line-clamp-2 leading-relaxed">
                        {c.summary || c.appearance || '正文中提取的人物'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. 场景提取模块 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-zinc-100 dark:border-zinc-800">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <MapPin className="w-3.5 h-3.5 text-teal-500" />
                    <span>出场场景（共 {extractedResult.locations.length} 处）</span>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    发现 {newLocs.length} 个新地点 · {existingLocs.length} 个已登记
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {extractedResult.locations.map((l) => (
                    <div
                      key={l.name}
                      onClick={() => {
                        if (!l.isExisting) {
                          setSelectedLocs((prev) => ({ ...prev, [l.name]: !prev[l.name] }));
                        }
                      }}
                      className={`p-3 rounded-xl border text-xs transition ${
                        l.isExisting
                          ? 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200/60 dark:border-zinc-800 opacity-70'
                          : selectedLocs[l.name]
                          ? 'bg-teal-50/50 dark:bg-teal-950/20 border-teal-300 dark:border-teal-800/80 cursor-pointer shadow-2xs'
                          : 'bg-white dark:bg-zinc-850 border-zinc-200 dark:border-zinc-800 cursor-pointer hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100">
                          <span>{l.name}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                            {l.type === 'landmark' ? '地标' : l.type === 'interior' ? '室内' : '旷野/秘境'}
                          </span>
                        </div>
                        {l.isExisting ? (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                            <Check className="w-3 h-3" />
                            <span>已登记</span>
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={Boolean(selectedLocs[l.name])}
                            onChange={() => {}}
                            className="rounded text-teal-600 focus:ring-0 cursor-pointer"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 line-clamp-2 leading-relaxed">
                        {l.summary || l.description || '正文中提取的场景'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* 底部操作工具栏 */}
        <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 flex items-center justify-between">
          <div className="text-xs text-zinc-500">
            {totalNewSelected > 0 ? (
              <span>已勾选 <strong>{totalNewSelected}</strong> 个全新实体待存盘</span>
            ) : (
              <span>勾选需要入库的新角色或新场景</span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsEntityExtractorOpen(false)}
              className="px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleBatchImport}
              disabled={isImporting || totalNewSelected === 0}
              className="px-5 py-2 text-xs font-medium text-white bg-[#5671CB] hover:bg-[#4860b8] rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>批量入库 ({totalNewSelected})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
