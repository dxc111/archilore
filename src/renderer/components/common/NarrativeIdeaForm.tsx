import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useAgentStore } from '../../stores/agent.store';
import { useProjectStore } from '../../stores/project.store';
import type { ModelMeta } from '@shared/models';
import { Button, Field, Notice } from '../ui';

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
    <div className="ui-dialog-body space-y-6">
      <Field label={`${subject}想法`} htmlFor="narrative-idea" hint="AI 会参考这本书的设定起草，你保存后才会加入设定。">
        <textarea id="narrative-idea" data-autofocus autoFocus rows={4} value={prompt} disabled={busy}
          onChange={(event) => setPrompt(event.target.value)} placeholder={placeholder} className="ui-textarea resize-y" />
      </Field>
      <details className="record-details">
        <summary>使用模型：{modelId || '选择模型'}</summary>
        <div className="grid grid-cols-2 gap-3 pt-3">
          <Field label="服务商" htmlFor="idea-provider">
            <select id="idea-provider" className="ui-select" value={provider} disabled={busy} onChange={(event) => { setProvider(event.target.value); setModelId(''); setModels([]); setCustomModel(false); }}>
              {providers.map((item) => <option key={item.provider} value={item.provider}>{item.provider}</option>)}
            </select>
          </Field>
          <Field label="模型" htmlFor="idea-model">
            <select id="idea-model" className="ui-select" value={customModel ? '__custom__' : modelId} disabled={busy} onChange={(event) => { setCustomModel(event.target.value === '__custom__'); if (event.target.value !== '__custom__') setModelId(event.target.value); }}>
              {!modelId && <option value="">选择模型</option>}
              {models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
              {modelId && !models.some((model) => model.id === modelId) && <option value={modelId}>{modelId}</option>}
              <option value="__custom__">手动填写模型名称</option>
            </select>
          </Field>
          {customModel && <input aria-label="模型名称" className="ui-input col-span-2" value={modelId} disabled={busy} onChange={(event) => setModelId(event.target.value)} />}
        </div>
      </details>
      {!ready && <p className="ui-hint">先连接一个模型才能起草。<Button variant="link" onClick={() => setIsSettingsOpen(true, provider)} className="ml-2">配置模型</Button></p>}
      {error !== null && (
        <Notice tone="danger" role="alert" details={error} detailsLabel="错误详情">
          没有生成草案，想法已保留。检查模型后可以重试。
          <Button variant="link" onClick={() => setIsSettingsOpen(true, provider)} className="ml-2">检查模型</Button>
        </Notice>
      )}
      <p className="ui-hint">使用云端模型时，想法与相关设定会发送给所选服务商。</p>
    </div>
    <div className="ui-dialog-footer ui-dialog-footer--between">
      <Button variant="ghost" onClick={onManual} disabled={busy}>{manualLabel}</Button>
      <Button type="submit" variant="primary" disabled={busy || !ready || !modelId.trim() || !prompt.trim()}>
        {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}{busy ? '正在生成…' : '生成草案'}
      </Button>
    </div>
  </form>;
}
