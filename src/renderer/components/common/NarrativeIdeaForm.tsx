import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useAgentStore } from '../../stores/agent.store';
import { useProjectStore } from '../../stores/project.store';
import type { ModelMeta } from '@shared/models';

interface NarrativeIdeaFormProps<T> {
  subject: string;
  initialPrompt: string;
  manualLabel?: string;
  placeholder: string;
  generate: (prompt: string, provider: string, modelId: string) => Promise<T>;
  onDraft: (draft: T) => void;
  onManual: () => void;
}

/** One idea in, an editable proposal out. This form never saves library records. */
export function NarrativeIdeaForm<T>({ subject, initialPrompt, manualLabel = '自己填写', placeholder, generate, onDraft, onManual }: NarrativeIdeaFormProps<T>): React.JSX.Element {
  const activeProvider = useAgentStore((state) => state.activeProvider);
  const activeModelId = useAgentStore((state) => state.activeModelId);
  const { isSettingsOpen, setIsSettingsOpen } = useProjectStore();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [providers, setProviders] = useState<Awaited<ReturnType<Window['api']['byok']['getProviders']>>>([]);
  const [provider, setProvider] = useState('');
  const [models, setModels] = useState<ModelMeta[]>([]);
  const [modelId, setModelId] = useState('');
  const [customModel, setCustomModel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const info = providers.find((item) => item.provider === provider);
  const ready = Boolean(info && (info.hasKey || provider === 'ollama' || provider === 'custom'));

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (isSettingsOpen) return;
    let active = true;
    window.api.byok.getProviders().then((list) => {
      if (!active) return;
      setProviders(list);
      setProvider((current) => current || list.find((item) => item.provider === activeProvider && (item.hasKey || item.provider === 'ollama' || item.provider === 'custom'))?.provider || list.find((item) => item.hasKey)?.provider || activeProvider || list[0]?.provider || '');
    }).catch((reason: unknown) => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [isSettingsOpen, activeProvider]);

  useEffect(() => {
    if (!info) return;
    let active = true;
    window.api.byok.getModels(info.provider).then((list) => {
      if (!active) return;
      setModels(list);
      setModelId((current) => current || info.defaultModel || (info.provider === activeProvider ? activeModelId : '') || list[0]?.id || '');
    }).catch((reason: unknown) => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [info, activeProvider, activeModelId]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !ready || !modelId.trim() || !prompt.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const draft = await generate(prompt.trim(), provider, modelId.trim());
      if (mounted.current) {
        useAgentStore.getState().setActiveModel(provider, modelId.trim());
        onDraft(draft);
      }
    } catch (reason) {
      if (mounted.current) setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
    <div className="record-body space-y-4">
      <div>
        <label htmlFor="narrative-idea" className="mb-2 block text-sm font-medium">{subject}想法</label>
        <textarea id="narrative-idea" data-autofocus autoFocus rows={4} value={prompt} disabled={busy}
          onChange={(event) => setPrompt(event.target.value)} placeholder={placeholder} className="studio-input resize-y" />
        <p className="mt-2 text-xs text-[var(--label-secondary)]">AI 会结合这部作品的设定生成草案，确认保存后才加入故事资料。</p>
      </div>
      <details className="record-details">
        <summary>使用模型：{modelId || '选择模型'}</summary>
        <div className="grid grid-cols-2 gap-3 pt-3">
          <div className="space-y-1.5 text-xs"><label htmlFor="idea-provider">服务商</label><select id="idea-provider" className="studio-input" value={provider} disabled={busy} onChange={(event) => { setProvider(event.target.value); setModelId(''); setModels([]); setCustomModel(false); }}>
            {providers.map((item) => <option key={item.provider} value={item.provider}>{item.provider}</option>)}
          </select></div>
          <div className="space-y-1.5 text-xs"><label htmlFor="idea-model">模型</label><select id="idea-model" className="studio-input" value={customModel ? '__custom__' : modelId} disabled={busy} onChange={(event) => { setCustomModel(event.target.value === '__custom__'); if (event.target.value !== '__custom__') setModelId(event.target.value); }}>
            {!modelId && <option value="">选择模型</option>}
            {models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
            {modelId && !models.some((model) => model.id === modelId) && <option value={modelId}>{modelId}</option>}
            <option value="__custom__">手动填写模型名称</option>
          </select></div>
          {customModel && <input aria-label="模型名称" className="studio-input col-span-2" value={modelId} disabled={busy} onChange={(event) => setModelId(event.target.value)} />}
        </div>
      </details>
      {!ready && <p className="text-xs text-[var(--label-secondary)]">先连接一个模型，就能开始构思。<button type="button" onClick={() => setIsSettingsOpen(true, provider)} className="ml-2 text-accent-ink">配置模型</button></p>}
      {error !== null && <div className="text-xs text-rose-700 dark:text-rose-300">
        <p role="alert">这次没有生成草案，想法已保留。可以检查模型后重试。</p>
        <button type="button" className="mt-2 underline" onClick={() => setIsSettingsOpen(true, provider)}>检查模型</button>
        <details className="mt-2"><summary>错误详情</summary><pre className="max-h-24 overflow-auto whitespace-pre-wrap break-words">{error}</pre></details>
      </div>}
      <p className="text-xs text-[var(--label-secondary)]">使用云端模型时，想法与相关设定会发送给所选服务商。</p>
    </div>
    <div className="record-footer">
      <button type="button" onClick={onManual} disabled={busy} className="text-sm text-[var(--label-secondary)] disabled:opacity-50">{manualLabel}</button>
      <button type="submit" disabled={busy || !ready || !modelId.trim() || !prompt.trim()} className="btn-primary inline-flex h-9 items-center gap-2 px-4 text-sm disabled:opacity-50">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}{busy ? '正在构思…' : '生成草案'}
      </button>
    </div>
  </form>;
}
