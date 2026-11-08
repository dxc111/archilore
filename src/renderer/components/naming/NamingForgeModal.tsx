// ============================================================================
// Archilore — 起名 (Naming Forge Modal)
// 支持人物、地点、功法、法宝、势力五类名字，避开已有名字，作者采纳后才建档
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  RotateCw,
  Copy,
  PenTool,
  Plus,
  User,
  MapPin,
  Scroll,
  Shield,
  Building,
  Check,
} from 'lucide-react';
import { useNamingStore } from '../../stores/naming.store.js';
import { useProjectStore } from '../../stores/project.store.js';
import { useLocationStore } from '../../stores/location.store.js';
import { useEditorStore } from '../../stores/editor.store.js';
import { showToast } from '../../stores/toast.store.js';
import type { NamingCategory, NamingCandidate } from '@shared/types/index.js';
import { Button, Dialog, EmptyState, Segmented, Tabs, Tag } from '../ui';

const CATEGORIES: { id: NamingCategory; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'character', label: '人名', icon: User },
  { id: 'location', label: '地名', icon: MapPin },
  { id: 'technique', label: '功法招式', icon: Scroll },
  { id: 'artifact', label: '法宝兵器', icon: Shield },
  { id: 'faction', label: '势力', icon: Building },
];

type GenderFilter = 'all' | 'male' | 'female' | 'neutral';

const GENDERS: ReadonlyArray<{ value: GenderFilter; label: string }> = [
  { value: 'all', label: '不限' },
  { value: 'male', label: '男名' },
  { value: 'female', label: '女名' },
  { value: 'neutral', label: '中性' },
];

const CATEGORY_TABS = CATEGORIES.map((cat) => {
  const Icon = cat.icon;
  return {
    id: cat.id,
    label: <span className="inline-flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" />{cat.label}</span>,
  };
});

export const NamingForgeModal: React.FC = () => {
  const {
    isNamingForgeOpen,
    closeNamingForge,
    activeCategory,
    setActiveCategory,
    candidates,
    isLoading,
    usedFallback,
    collisionCount,
    hint,
    setHint,
    surname,
    setSurname,
    gender,
    setGender,
    tier,
    setTier,
    element,
    setElement,
    generateCandidates,
  } = useNamingStore();

  const { openCreateCharacterModal } = useProjectStore();
  const { openCreateLocationModal } = useLocationStore();
  const { insertTextToEditor } = useEditorStore();

  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isNamingForgeOpen) return null;

  const handleCopy = (c: NamingCandidate) => {
    navigator.clipboard.writeText(c.name);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 1500);
    showToast(`已复制「${c.name}」`, 'success');
  };

  const handleInsertEditor = (c: NamingCandidate) => {
    insertTextToEditor(c.name);
    showToast(`已插入「${c.name}」`, 'success');
  };

  const handleRegisterEntity = (c: NamingCandidate) => {
    if (c.category === 'character') {
      closeNamingForge();
      openCreateCharacterModal({
        name: c.name,
        summary: c.meaning,
      });
    } else if (c.category === 'location') {
      closeNamingForge();
      openCreateLocationModal({
        name: c.name,
        summary: c.meaning,
      });
    } else {
      handleInsertEditor(c);
    }
  };

  return (
    <Dialog
      open={isNamingForgeOpen}
      onClose={closeNamingForge}
      size="lg"
      padded={false}
      title="起名"
      description="参考这本书的文风和规则起名。"
      footerAlign="between"
      footer={<>
        <div className="flex items-center gap-2 text-[11px] text-[var(--label-tertiary)]">
          <span>会避开这本书及所属系列里已有的名字</span>
          {collisionCount > 0 && (
            <span>，这次避开了 {collisionCount} 个重名</span>
          )}
        </div>

        <div className="text-[11px] text-[var(--label-tertiary)]">
          {usedFallback ? '来自内置词库' : '由模型生成'}
        </div>
      </>}
    >
      {/* 名字类型与筛选 */}
      <div className="shrink-0 space-y-4 px-8 pt-5">
        <Tabs items={CATEGORY_TABS} value={activeCategory} onChange={setActiveCategory} label="名字类型" />

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="起名提示"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && generateCandidates()}
            placeholder={
              activeCategory === 'character'
                ? '身份、性格或背景，如：逃出宗门的医师，外柔内冷'
                : activeCategory === 'location'
                ? '地貌或特点，如：常年打雷的山崖'
                : activeCategory === 'technique'
                ? '功法特点，如：以火为主的剑法'
                : activeCategory === 'artifact'
                ? '法宝特点，如：一把黑色的飞剑'
                : '势力性质，如：买卖情报的散修组织'
            }
            className="ui-input min-w-[200px] flex-1"
          />

          {/* 角色专用筛选 */}
          {activeCategory === 'character' && (
            <>
              <input
                type="text"
                aria-label="指定姓氏"
                value={surname}
                onChange={(e) => setSurname(e.target.value)}
                placeholder="指定姓氏"
                className="ui-input w-24 text-center"
              />
              <Segmented options={GENDERS} value={gender} onChange={setGender} label="性别" />
            </>
          )}

          {/* 功法与法宝专用筛选 */}
          {(activeCategory === 'technique' || activeCategory === 'artifact') && (
            <>
              <input
                type="text"
                aria-label="品阶/等级"
                value={tier}
                onChange={(e) => setTier(e.target.value)}
                placeholder="品阶/等级"
                className="ui-input w-24 text-center"
              />
              <input
                type="text"
                aria-label="五行/属性"
                value={element}
                onChange={(e) => setElement(e.target.value)}
                placeholder="五行/属性"
                className="ui-input w-24 text-center"
              />
            </>
          )}

          <Button
            variant="primary"
            onClick={generateCandidates}
            disabled={isLoading}
            className="shrink-0"
          >
            <RotateCw className={isLoading ? 'animate-spin' : ''} />
            <span>{isLoading ? '正在起名…' : '起名'}</span>
          </Button>
        </div>
      </div>

      {/* 候选列表 */}
      <div className="ui-dialog-body">
        {isLoading && candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-[12px] text-[var(--label-tertiary)]">
            <RotateCw className="h-5 w-5 animate-spin text-accent-ink" />
            <p>正在起名，并和已有的人物、地点比对…</p>
          </div>
        ) : candidates.length === 0 ? (
          <EmptyState title="还没有候选名字" description="写一点提示，点「起名」。" />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {candidates.map((c) => (
              <div
                key={c.id}
                className="ui-card ui-card--flat group flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[15px] font-semibold text-[var(--label)]">
                      {c.name}
                    </span>
                    {c.tag && <Tag>{c.tag}</Tag>}
                  </div>
                  {c.meaning && (
                    <p className="text-[12.5px] leading-relaxed text-[var(--label-secondary)]">
                      {c.meaning}
                    </p>
                  )}
                  {c.detail && <Tag>{c.detail}</Tag>}
                </div>

                {/* 动作栏 */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy(c)}
                      title="复制名称"
                    >
                      {copiedId === c.id ? (
                        <Check className="text-[var(--success)]" />
                      ) : (
                        <Copy />
                      )}
                      <span>{copiedId === c.id ? '已复制' : '复制'}</span>
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleInsertEditor(c)}
                      title="插入到正文光标处"
                    >
                      <PenTool />
                      <span>插入正文</span>
                    </Button>
                  </div>

                  {(c.category === 'character' || c.category === 'location') && (
                    <Button
                      variant="tinted"
                      size="sm"
                      onClick={() => handleRegisterEntity(c)}
                      title={c.category === 'character' ? '用这个名字新建人物' : '用这个名字新建地点'}
                    >
                      <Plus />
                      <span>{c.category === 'character' ? '新建人物' : '新建地点'}</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
};
