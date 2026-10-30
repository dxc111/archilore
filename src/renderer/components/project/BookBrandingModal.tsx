import React, { useEffect, useRef, useState } from 'react';
import { X, Sparkles, Loader2, Check } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
import type { BookBrandingCandidate } from '@shared/types/index.js';

const GENRES = ['奇幻', '仙侠', '科幻', '悬疑', '现实题材', '历史', '爱情', '冒险', '轻小说'];

export const BookBrandingModal: React.FC = () => {
  const { currentProject, isBrandingModalOpen, setIsBrandingModalOpen, setIsSettingsOpen, updateProject } = useProjectStore();
  const { activeProvider, activeModelId } = useAgentStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('');
  const [customIdea, setCustomIdea] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState<BookBrandingCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const requestId = useRef(0);
  const dialogRef = useDialog(isBrandingModalOpen, () => setIsBrandingModalOpen(false));

  useEffect(() => {
    if (isBrandingModalOpen && currentProject) {
      setName(currentProject.name);
      setDescription(currentProject.description || '');
      setGenre('');
      setCustomIdea('');
      setCandidates([]);
      setSelectedCandidateId(null);
      setError('');
      setIsGenerating(false);
    }
    return () => { requestId.current += 1; };
  }, [currentProject?.id, isBrandingModalOpen]);

  if (!isBrandingModalOpen || !currentProject) return null;

  const handleGenerate = async () => {
    if (!activeModelId) {
      setIsSettingsOpen(true, activeProvider);
      return;
    }
    const request = ++requestId.current;
    setIsGenerating(true);
    setError('');
    try {
      const result = await window.api.agent.generateBranding({
        idea: customIdea.trim() || undefined,
        currentName: name.trim() || undefined,
        currentDescription: description.trim() || undefined,
        genre: genre || undefined,
        axioms: currentProject.axioms?.map((axiom) => ({ title: axiom.title, content: axiom.content })),
        provider: activeProvider,
        modelId: activeModelId,
      });
      if (request !== requestId.current) return;
      setCandidates(result.candidates || []);
      setSelectedCandidateId(null);
      if (!result.candidates?.length) setError('这次没有生成建议，可以补充想法后重试。');
    } catch (cause: unknown) {
      if (request === requestId.current) {
        console.error('Book suggestions failed:', cause);
        setError('暂时无法生成建议。已填写的内容仍在，可以重试或检查模型配置。');
      }
    } finally {
      if (request === requestId.current) setIsGenerating(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setIsSaving(true);
    try {
      const saved = await updateProject(currentProject.id, { name: name.trim(), description: description.trim() });
      if (!saved) throw new Error('作品未能保存');
      showToast('已保存', 'success');
      setIsBrandingModalOpen(false);
    } catch (cause: unknown) {
      console.error('Book information save failed:', cause);
      showToast('保存失败，填写的内容已保留，请重试', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={(event) => {
      if (event.target === event.currentTarget) setIsBrandingModalOpen(false);
    }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="book-info-title" tabIndex={-1} className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-[var(--content)] text-[var(--label)] shadow-xl outline-none">
        <header className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 id="book-info-title" className="text-base font-semibold">作品信息</h2>
          <button type="button" aria-label="关闭作品信息" onClick={() => setIsBrandingModalOpen(false)} className="toolbar-btn"><X className="h-4 w-4" /></button>
        </header>
        <div className="overflow-y-auto px-5 pb-5 space-y-5">
          <form id="book-info-form" onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="book-info-name" className="block text-xs font-medium">作品名称</label>
              <input id="book-info-name" data-autofocus required value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-md border border-[var(--separator)] bg-transparent px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="book-info-description" className="block text-xs font-medium">简介 <span className="font-normal text-zinc-500">（选填）</span></label>
              <textarea id="book-info-description" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="简单介绍这个故事，也可以以后再写。" className="w-full resize-y rounded-md border border-[var(--separator)] bg-transparent px-3 py-2 text-xs leading-relaxed" />
            </div>
          </form>
          <details className="text-xs">
            <summary className="cursor-pointer text-zinc-500">用 AI 构思书名与简介（可选）</summary>
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3">
                <label htmlFor="book-idea-genre" className="shrink-0">题材</label>
                <select id="book-idea-genre" value={genre} onChange={(event) => setGenre(event.target.value)} className="min-w-0 flex-1 rounded-md border border-[var(--separator)] bg-transparent px-2 py-1.5">
                  <option value="">不限题材</option>
                  {GENRES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
              <label htmlFor="book-idea" className="block">补充想法 <span className="text-zinc-500">（选填）</span></label>
              <textarea id="book-idea" rows={2} value={customIdea} onChange={(event) => setCustomIdea(event.target.value)} placeholder="例如：想突出兄妹重逢与小镇的秘密。" className="w-full rounded-md border border-[var(--separator)] bg-transparent px-3 py-2 leading-relaxed" />
              <button type="button" disabled={isGenerating} onClick={handleGenerate} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 disabled:opacity-50">
                {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {isGenerating ? '正在生成…' : !activeModelId ? '配置模型' : '生成建议'}
              </button>
              {error && <div role="alert" className="space-y-2 text-zinc-500 leading-relaxed"><p>{error}</p><button type="button" onClick={() => setIsSettingsOpen(true, activeProvider)} className="text-[#5671CB]">检查模型配置</button></div>}
              {candidates.map((candidate) => (
                <div key={candidate.id} className="space-y-2 rounded-lg bg-[var(--fill-quaternary)] p-3">
                  <h3 className="font-medium">{candidate.title}</h3>
                  <p className="whitespace-pre-wrap text-zinc-500 leading-relaxed">{candidate.synopsis}</p>
                  <button type="button" onClick={() => {
                    setName(candidate.title);
                    setDescription(candidate.synopsis);
                    setSelectedCandidateId(candidate.id);
                  }} className="btn-secondary inline-flex items-center gap-1 px-2 py-1">
                    {selectedCandidateId === candidate.id && <Check className="h-3 w-3" />}
                    {selectedCandidateId === candidate.id ? '已填入上方，保存后生效' : '填入名称和简介'}
                  </button>
                </div>
              ))}
            </div>
          </details>
        </div>
        <footer className="flex justify-end gap-2 border-t border-[var(--separator)] px-5 py-3">
          <button type="button" onClick={() => setIsBrandingModalOpen(false)} className="btn-secondary px-4 py-2 text-xs">取消</button>
          <button type="submit" form="book-info-form" disabled={isSaving || !name.trim()} className="btn-primary px-4 py-2 text-xs disabled:opacity-50">{isSaving ? '正在保存…' : '保存'}</button>
        </footer>
      </div>
    </div>
  );
};
