// ============================================================================
// Archilore — 从本章找人物和地点 (Entity Extractor Modal)
// 扫描当前章节正文，找出人物与地点，和已有档案比对，作者勾选后才入库
// ============================================================================

import React, { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useLocationStore } from '../../stores/location.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useAgentStore } from '../../stores/agent.store';
import { showError, showToast } from '../../stores/toast.store';
import type { ExtractedEntitiesResult } from '@shared/types/index.js';
import { Button, Dialog, EmptyState, SectionTitle, Tag } from '../ui';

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
        showError('查找人物和地点', err);
      })
      .finally(() => {
        if (isMounted) setIsExtracting(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isEntityExtractorOpen, currentProject?.id, blocks]);

  // Escape 与点遮罩关闭由 Dialog 负责
  const close = () => setIsEntityExtractorOpen(false);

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

      showToast(`已添加 ${importedCharCount} 个人物、${importedLocCount} 个地点`, 'success');
      setIsEntityExtractorOpen(false);
    } catch (err) {
      console.error('Batch import failed:', err);
      showError('加入设定', err);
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

  const cardClass = (isExisting: boolean, isSelected: boolean) =>
    `ui-card p-3.5 text-xs ${
      isExisting ? 'ui-card--flat opacity-70' : `ui-card--interactive${isSelected ? ' is-selected' : ''}`
    }`;

  return (
    <Dialog
      open={isEntityExtractorOpen}
      onClose={close}
      size="lg"
      title="本章的人物和地点"
      description="找出本章出现的人物和地点，勾选的会加入设定。"
      bodyClassName="space-y-8"
      footerAlign="between"
      footer={
        <>
          <div className="text-xs text-[var(--label-tertiary)]">
            {totalNewSelected > 0 ? (
              <span>已勾选 <strong className="font-semibold text-[var(--label)] tabular-nums">{totalNewSelected}</strong> 项</span>
            ) : (
              <span>勾选要加入的人物和地点</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={close}>
              取消
            </Button>
            <Button
              variant="primary"
              onClick={handleBatchImport}
              disabled={isImporting || totalNewSelected === 0}
            >
              {isImporting && <Loader2 className="animate-spin" />}
              <span>加入设定（{totalNewSelected}）</span>
            </Button>
          </div>
        </>
      }
    >
      {isExtracting ? (
        <EmptyState
          className="py-16"
          icon={<Loader2 className="animate-spin" />}
          title="正在查找本章的人物和地点…"
          description="会和已有的人物、地点比对，同名的不重复添加。"
        />
      ) : !extractedResult || (extractedResult.characters.length === 0 && extractedResult.locations.length === 0) ? (
        <EmptyState
          className="py-16"
          title="本章没有找到人物或地点"
          description="写一些正文后再试。"
        />
      ) : (
        <>
          {/* 1. 出场人物 */}
          <section className="space-y-4">
            <SectionTitle
              as="h3"
              aside={<>新的 {newChars.length} 位 · 已有 {existingChars.length} 位</>}
            >
              出场人物（{extractedResult.characters.length}）
            </SectionTitle>

            <div className="grid grid-cols-2 gap-3">
              {extractedResult.characters.map((c) => (
                <div
                  key={c.name}
                  onClick={() => {
                    if (!c.isExisting) {
                      setSelectedChars((prev) => ({ ...prev, [c.name]: !prev[c.name] }));
                    }
                  }}
                  className={cardClass(Boolean(c.isExisting), Boolean(selectedChars[c.name]))}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[13px] font-semibold text-[var(--label)]">{c.name}</span>
                      <Tag>
                        {c.role === 'protagonist' ? '主角' : c.role === 'antagonist' ? '反派' : '配角'}
                      </Tag>
                    </div>
                    {c.isExisting ? (
                      <Tag className="shrink-0">已有</Tag>
                    ) : (
                      <input
                        type="checkbox"
                        checked={Boolean(selectedChars[c.name])}
                        onChange={() => {}}
                        className="shrink-0 cursor-pointer accent-accent"
                      />
                    )}
                  </div>
                  <p className="text-xs text-[var(--label-secondary)] line-clamp-2 leading-relaxed">
                    {c.summary || c.appearance || '本章出现的人物'}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 2. 出场地点 */}
          <section className="space-y-4">
            <SectionTitle
              as="h3"
              aside={<>新的 {newLocs.length} 个 · 已有 {existingLocs.length} 个</>}
            >
              出场地点（{extractedResult.locations.length}）
            </SectionTitle>

            <div className="grid grid-cols-2 gap-3">
              {extractedResult.locations.map((l) => (
                <div
                  key={l.name}
                  onClick={() => {
                    if (!l.isExisting) {
                      setSelectedLocs((prev) => ({ ...prev, [l.name]: !prev[l.name] }));
                    }
                  }}
                  className={cardClass(Boolean(l.isExisting), Boolean(selectedLocs[l.name]))}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[13px] font-semibold text-[var(--label)]">{l.name}</span>
                      <Tag>
                        {l.type === 'landmark' ? '地标' : l.type === 'interior' ? '室内' : l.type === 'exterior' ? '野外' : '秘境'}
                      </Tag>
                    </div>
                    {l.isExisting ? (
                      <Tag className="shrink-0">已有</Tag>
                    ) : (
                      <input
                        type="checkbox"
                        checked={Boolean(selectedLocs[l.name])}
                        onChange={() => {}}
                        className="shrink-0 cursor-pointer accent-accent"
                      />
                    )}
                  </div>
                  <p className="text-xs text-[var(--label-secondary)] line-clamp-2 leading-relaxed">
                    {l.summary || l.description || '本章出现的地点'}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </Dialog>
  );
};
