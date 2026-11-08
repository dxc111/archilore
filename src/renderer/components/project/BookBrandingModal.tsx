import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Loader2, Check } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Dialog, Field, Notice } from '../ui';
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

  if (!currentProject) return null;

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
      showError('保存', '填写的内容已保留，可以重试。');
    } finally {
      setIsSaving(false);
    }
  };

  const closeModal = () => setIsBrandingModalOpen(false);

  return (
    <Dialog
      open={isBrandingModalOpen}
      onClose={closeModal}
      title="作品信息"
      closeLabel="关闭作品信息"
      footer={<>
        <Button variant="ghost" onClick={closeModal}>取消</Button>
        <Button type="submit" form="book-info-form" variant="primary" disabled={isSaving || !name.trim()}>{isSaving ? '正在保存…' : '保存'}</Button>
      </>}
    >
      <div className="space-y-6">
        <form id="book-info-form" onSubmit={handleSave} className="space-y-5">
          <Field label="作品名称" htmlFor="book-info-name">
            <input id="book-info-name" data-autofocus required value={name} onChange={(event) => setName(event.target.value)} className="ui-input" />
          </Field>
          <Field label="简介" htmlFor="book-info-description" optional="（选填）">
            <textarea id="book-info-description" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="简单介绍这个故事，也可以以后再写。" className="ui-textarea" />
          </Field>
        </form>
        <details className="text-[13px]">
          <summary className="cursor-pointer text-xs text-[var(--label-tertiary)] hover:text-[var(--label-secondary)]">用 AI 构思书名与简介（可选）</summary>
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <label htmlFor="book-idea-genre" className="ui-label shrink-0">题材</label>
              <select id="book-idea-genre" value={genre} onChange={(event) => setGenre(event.target.value)} className="ui-select ui-select--sm min-w-0 flex-1">
                <option value="">不限题材</option>
                {GENRES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <Field label="补充想法" htmlFor="book-idea" optional="（选填）">
              <textarea id="book-idea" rows={2} value={customIdea} onChange={(event) => setCustomIdea(event.target.value)} placeholder="例如：想突出兄妹重逢与小镇的秘密。" className="ui-textarea" />
            </Field>
            <Button variant="tinted" disabled={isGenerating} onClick={handleGenerate}>
              {isGenerating ? <Loader2 className="animate-spin" /> : activeModelId ? <Sparkles /> : null}
              {isGenerating ? '正在生成…' : !activeModelId ? '配置模型' : '生成建议'}
            </Button>
            {error && (
              <Notice tone="danger" role="alert">
                <p>{error}</p>
                <Button variant="link" size="sm" className="mt-1" onClick={() => setIsSettingsOpen(true, activeProvider)}>检查模型配置</Button>
              </Notice>
            )}
            {candidates.map((candidate) => (
              <div key={candidate.id} className="ui-card ui-card--flat space-y-2">
                <h3 className="font-display text-sm font-semibold text-[var(--label)]">{candidate.title}</h3>
                <p className="whitespace-pre-wrap text-xs text-[var(--label-secondary)] leading-relaxed">{candidate.synopsis}</p>
                <Button size="sm" variant={selectedCandidateId === candidate.id ? 'tinted' : 'secondary'} onClick={() => {
                  setName(candidate.title);
                  setDescription(candidate.synopsis);
                  setSelectedCandidateId(candidate.id);
                }}>
                  {selectedCandidateId === candidate.id && <Check />}
                  {selectedCandidateId === candidate.id ? '已填入上方，保存后生效' : '填入名称和简介'}
                </Button>
              </div>
            ))}
          </div>
        </details>
      </div>
    </Dialog>
  );
};
