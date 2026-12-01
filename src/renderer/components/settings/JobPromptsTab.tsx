import React, { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showError, showToast } from '../../stores/toast.store';
import { Button, SectionTitle, Tag } from '../ui';

interface JobPromptItem {
  id: string;
  description: string;
  body: string;
  overridden: boolean;
}

const JOB_LABELS: Record<string, string> = {
  chat: '对话',
  draft: '续写与起草',
  rewrite: '润色改写',
  plan: '规划大纲',
  expand: '往下展开',
  brainstorm: '构思讨论',
  ask: '查设定',
  check: '核对设定',
  read: '试读本章',
  distill: '后台整理',
  reconcile: '对照大纲',
};

const MODEL_SLOTS = [
  { key: 'model_slot_draft', label: '写作模型槽', desc: '用于对话、续写、润色、往下展开、构思。留空则跟当前选用模型一致。' },
  { key: 'model_slot_check', label: '审校模型槽', desc: '用于核对设定、对照大纲、试读本章。可用更严谨或更便宜的模型。' },
  { key: 'model_slot_distill', label: '整理模型槽', desc: '用于后台章节摘要与前情整理。留空则跟当前选用模型一致。' },
] as const;

export const JobPromptsTab: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const [jobs, setJobs] = useState<JobPromptItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('draft');
  const [draftBody, setDraftBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [slots, setSlots] = useState<Record<string, string>>({});

  useEffect(() => {
    void Promise.all(
      MODEL_SLOTS.map(async (slot) => {
        const val = await window.api.appSettings.get<string>(slot.key);
        return [slot.key, typeof val === 'string' ? val : ''] as const;
      })
    ).then((entries) => {
      setSlots(Object.fromEntries(entries));
    });
  }, []);

  useEffect(() => {
    if (!currentProject) {
      setJobs([]);
      return;
    }
    void window.api.jobs
      .list(currentProject.id)
      .then((list) => {
        setJobs(list);
        const target = list.find((j) => j.id === selectedId) ?? list[0];
        if (target) {
          setSelectedId(target.id);
          setDraftBody(target.body);
        }
      })
      .catch((err) => showError('读取任务说明', err));
  }, [currentProject?.id]);

  const current = jobs.find((j) => j.id === selectedId) ?? null;

  const handleSelect = (item: JobPromptItem) => {
    setSelectedId(item.id);
    setDraftBody(item.body);
  };

  const handleSaveJob = async () => {
    if (!currentProject || !current) return;
    setSaving(true);
    try {
      const updated = await window.api.jobs.save(currentProject.id, current.id, draftBody);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      setDraftBody(updated.body);
      showToast(`已保存「${JOB_LABELS[updated.id] ?? updated.id}」说明`, 'success');
    } catch (err) {
      showError('保存任务说明', err);
    } finally {
      setSaving(false);
    }
  };

  const handleResetJob = async () => {
    if (!currentProject || !current) return;
    setSaving(true);
    try {
      const reset = await window.api.jobs.reset(currentProject.id, current.id);
      setJobs((prev) => prev.map((j) => (j.id === reset.id ? reset : j)));
      setDraftBody(reset.body);
      showToast(`已恢复「${JOB_LABELS[reset.id] ?? reset.id}」默认说明`, 'success');
    } catch (err) {
      showError('恢复默认', err);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSlot = async (key: string, value: string) => {
    try {
      await window.api.appSettings.set(key, value.trim());
      showToast('已更新模型槽配置', 'success');
    } catch (err) {
      showError('保存模型槽', err);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-5 px-8 py-4 overflow-y-auto">
      <section className="space-y-3">
        <SectionTitle>三个模型槽</SectionTitle>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {MODEL_SLOTS.map((slot) => (
            <div
              key={slot.key}
              className="rounded-xl bg-[var(--fill-quaternary)] p-3 space-y-1.5"
            >
              <div className="text-xs font-medium text-[var(--label)]">{slot.label}</div>
              <p className="text-[11px] text-[var(--label-tertiary)] leading-relaxed">{slot.desc}</p>
              <input
                type="text"
                value={slots[slot.key] ?? ''}
                onChange={(e) => setSlots((prev) => ({ ...prev, [slot.key]: e.target.value }))}
                onBlur={(e) => void handleSaveSlot(slot.key, e.target.value)}
                placeholder="例如 deepseek:deepseek-chat（留空走默认）"
                className="w-full rounded-lg bg-[var(--content)] border border-[var(--separator)] px-2.5 py-1.5 text-xs text-[var(--label)] focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="flex-1 min-h-0 flex flex-col gap-3">
        <SectionTitle>任务说明（按书或系列覆盖）</SectionTitle>
        {!currentProject ? (
          <p className="text-xs text-[var(--label-tertiary)]">
            打开一本书后，可以查看或改写这本书的 11 项任务说明；恢复默认随时可用。
          </p>
        ) : (
          <div className="flex-1 min-h-[260px] flex gap-3">
            <div className="w-44 shrink-0 overflow-y-auto rounded-lg bg-[var(--fill-quaternary)] p-2 space-y-1">
              {jobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => handleSelect(job)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left text-xs cursor-pointer ${
                    selectedId === job.id
                      ? 'bg-[var(--content)] text-[var(--label)] font-medium shadow-xs'
                      : 'text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]'
                  }`}
                >
                  <span>{JOB_LABELS[job.id] ?? job.id}</span>
                  {job.overridden && <Tag tone="accent">已改</Tag>}
                </button>
              ))}
            </div>

            {current && (
              <div className="flex-1 flex flex-col gap-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--label)]">
                      {JOB_LABELS[current.id] ?? current.id}
                      <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--label-tertiary)]">
                        {current.id}
                      </span>
                    </div>
                    {current.description && (
                      <p className="text-[11px] text-[var(--label-tertiary)] truncate">
                        {current.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {current.overridden && (
                      <Button variant="ghost" size="sm" disabled={saving} onClick={() => void handleResetJob()}>
                        <RotateCcw className="w-3.5 h-3.5" />
                        恢复默认
                      </Button>
                    )}
                    <Button variant="primary" size="sm" disabled={saving} onClick={() => void handleSaveJob()}>
                      <Save className="w-3.5 h-3.5" />
                      保存说明
                    </Button>
                  </div>
                </div>
                <textarea
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  className="flex-1 w-full resize-none rounded-xl bg-[var(--content)] border border-[var(--separator)] p-3 text-xs leading-relaxed text-[var(--label)] font-mono focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
