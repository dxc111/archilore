// ============================================================================
// Archilore — 宇宙万物灵感名录工坊模态框 (Naming Forge Modal)
// 支持角色、场景、功法、法宝、势力 5 大小说核心维度推演，全链路防重名与一键采纳建档
// ============================================================================

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Sparkles,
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
  CheckCheck,
  Tag,
  ArrowRight,
} from 'lucide-react';
import { useNamingStore } from '../../stores/naming.store.js';
import { useProjectStore } from '../../stores/project.store.js';
import { useLocationStore } from '../../stores/location.store.js';
import { useEditorStore } from '../../stores/editor.store.js';
import { showToast } from '../../stores/toast.store.js';
import type { NamingCategory, NamingCandidate } from '@shared/types/index.js';

const CATEGORIES: { id: NamingCategory; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'character', label: '角色人名', icon: User },
  { id: 'location', label: '场景空间', icon: MapPin },
  { id: 'technique', label: '功法绝技', icon: Scroll },
  { id: 'artifact', label: '神兵法宝', icon: Shield },
  { id: 'faction', label: '宗门势力', icon: Building },
];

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
    showToast(`已复制【${c.name}】`, 'success');
  };

  const handleInsertEditor = (c: NamingCandidate) => {
    insertTextToEditor(c.name);
    showToast(`已将【${c.name}】插入正文光标处`, 'success');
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={closeNamingForge}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#5671CB]/10 text-[#5671CB] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                宇宙万物灵感名录工坊
              </h2>
              <p className="text-[11px] text-zinc-500">
                深度感知当前 IP 宇宙文风与世界观法则，全模态推演名称并自动消歧防重名
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeNamingForge}
            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 范畴分类标签栏 */}
        <div className="flex items-center px-6 border-b border-zinc-100 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] text-xs">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center gap-1.5 py-3 px-3.5 border-b-2 font-medium transition cursor-pointer ${
                  isActive
                    ? 'border-[#5671CB] text-[#5671CB]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* 筛选与提示控制栏 */}
        <div className="p-4 px-6 bg-zinc-50/50 dark:bg-zinc-900/20 border-b border-zinc-100 dark:border-zinc-800/80 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && generateCandidates()}
                placeholder={
                  activeCategory === 'character'
                    ? '输入身份、性格或背景提示（如：药仙宗叛逃医圣、外柔内冷）'
                    : activeCategory === 'location'
                    ? '输入空间地貌或特色提示（如：常年雷暴肆虐的悬崖险境）'
                    : activeCategory === 'technique'
                    ? '输入功法特色提示（如：焚天烈焰、封锁神识的暗杀剑诀）'
                    : activeCategory === 'artifact'
                    ? '输入法宝特征提示（如：通体乌黑的染血本命飞剑）'
                    : '输入宗门性质提示（如：专司情报买卖的散修黑市盟会）'
                }
                className="w-full px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition shadow-2xs"
              />
            </div>

            {/* 角色专用筛选 */}
            {activeCategory === 'character' && (
              <>
                <div className="w-24">
                  <input
                    type="text"
                    value={surname}
                    onChange={(e) => setSurname(e.target.value)}
                    placeholder="指定姓氏"
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition text-center"
                  />
                </div>
                <div className="flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-white dark:bg-zinc-900 text-[11px]">
                  {(['all', 'male', 'female', 'neutral'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`px-2 py-1 rounded transition cursor-pointer ${
                        gender === g
                          ? 'bg-[#5671CB] text-white font-medium shadow-2xs'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {g === 'all' ? '不限' : g === 'male' ? '男名' : g === 'female' ? '女名' : '出尘'}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* 功法与法宝专用筛选 */}
            {(activeCategory === 'technique' || activeCategory === 'artifact') && (
              <>
                <div className="w-24">
                  <input
                    type="text"
                    value={tier}
                    onChange={(e) => setTier(e.target.value)}
                    placeholder="品阶/等级"
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition text-center"
                  />
                </div>
                <div className="w-24">
                  <input
                    type="text"
                    value={element}
                    onChange={(e) => setElement(e.target.value)}
                    placeholder="五行/属性"
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#5671CB] transition text-center"
                  />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={generateCandidates}
              disabled={isLoading}
              className="px-3.5 py-1.5 bg-[#5671CB] hover:bg-[#4860b5] text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? '推演中...' : '灵感推演'}</span>
            </button>
          </div>
        </div>

        {/* 候选卡片列表区 */}
        <div className="flex-1 overflow-y-auto p-6">
          {isLoading && candidates.length === 0 ? (
            <div className="py-16 text-center text-xs text-zinc-400 flex flex-col items-center justify-center gap-3">
              <RotateCw className="w-6 h-6 animate-spin text-[#5671CB]" />
              <p>正在基于宇宙文风推演专属名录，并与在册实体消歧防撞...</p>
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-16 text-center text-xs text-zinc-400 space-y-2">
              <p>暂无候选，请点击上方“灵感推演”生成</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {candidates.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#1E1E22] hover:border-[#5671CB]/40 dark:hover:border-[#5671CB]/40 transition group flex flex-col justify-between shadow-2xs hover:shadow-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#5671CB] transition-colors">
                        {c.name}
                      </span>
                      {c.tag && (
                        <span className="text-[10px] text-[#5671CB] bg-[#5671CB]/8 dark:bg-[#5671CB]/15 px-2 py-0.5 rounded-full font-medium">
                          {c.tag}
                        </span>
                      )}
                    </div>
                    {c.meaning && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {c.meaning}
                      </p>
                    )}
                    {c.detail && (
                      <span className="inline-block text-[10px] text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800/80 px-1.5 py-0.2 rounded font-normal">
                        {c.detail}
                      </span>
                    )}
                  </div>

                  {/* 动作栏 */}
                  <div className="pt-3 mt-2 border-t border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(c)}
                        className="px-2 py-1 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition cursor-pointer flex items-center gap-1 text-[11px]"
                        title="复制名称"
                      >
                        {copiedId === c.id ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === c.id ? '已复制' : '复制'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleInsertEditor(c)}
                        className="px-2 py-1 text-zinc-500 hover:text-[#5671CB] hover:bg-[#5671CB]/10 rounded transition cursor-pointer flex items-center gap-1 text-[11px]"
                        title="将此名称直接插入当前正文的光标位置"
                      >
                        <PenTool className="w-3 h-3" />
                        <span>填入正文</span>
                      </button>
                    </div>

                    {(c.category === 'character' || c.category === 'location') && (
                      <button
                        type="button"
                        onClick={() => handleRegisterEntity(c)}
                        className="px-2.5 py-1 text-[11px] font-medium text-[#5671CB] bg-[#5671CB]/10 hover:bg-[#5671CB]/20 rounded-lg flex items-center gap-1 transition cursor-pointer"
                        title={c.category === 'character' ? '一键以此名称开立人物档案' : '一键以此名称开立场景工坊'}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{c.category === 'character' ? '立案人物' : '立案场景'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 底部信息栏 */}
        <div className="px-6 py-3 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 flex items-center justify-between text-xs text-zinc-500">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>已启用宇宙级实体消歧，自动避让同名与音似冲突</span>
            {collisionCount > 0 && (
              <span className="text-[#5671CB]">（本次已成功规避 {collisionCount} 处重名）</span>
            )}
          </div>

          <div className="text-[11px] text-zinc-400">
            {usedFallback ? '离线高保真词库生成' : 'BYOK 模型智能生成'}
          </div>
        </div>
      </div>
    </div>
  );
};
