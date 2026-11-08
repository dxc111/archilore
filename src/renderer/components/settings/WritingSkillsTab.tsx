// ============================================================================
// Archilore — 写作技法：内置与导入的写法参考，按书启用
// 只导入 SKILL.md 与 Markdown / 文本参考，不运行脚本。
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showToast } from '../../stores/toast.store';
import type { WritingSkill, WritingSkillMode } from '@shared/types/index.js';
import { skillReading } from '@shared/manuscript-rules';

const MODE_LABELS: Record<WritingSkillMode | 'off', string> = {
  always: '总是带上',
  auto: '需要时取用',
  off: '不启用',
};

export const WritingSkillsTab: React.FC = () => {
  const project = useProjectStore((s) => s.currentProject);
  const [skills, setSkills] = useState<WritingSkill[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setSkills(await window.api.skills.list(project?.id));
    } catch (error: unknown) {
      showToast(`写作技法读取失败：${String(error)}`, 'error');
    }
  }, [project?.id]);

  useEffect(() => { void reload(); }, [reload]);

  const importFolder = async () => {
    const picked = await window.api.dialog.openFile({ title: '选择包含 SKILL.md 的文件夹', properties: ['openDirectory'] });
    if (!picked?.[0]) return;
    try {
      const report = await window.api.skills.import(picked[0]);
      const ignored = report.ignored.length > 0 ? `；没有导入：${report.ignored.join('、')}` : '';
      showToast(`已导入「${report.skill?.name ?? ''}」${ignored}`, report.ignored.length > 0 ? 'info' : 'success');
      await reload();
    } catch (error: unknown) {
      showToast(`没有导入：${String(error)}`, 'error');
    }
  };

  const setMode = async (name: string, mode: WritingSkillMode | 'off') => {
    if (!project) return;
    try {
      await window.api.skills.setMode(project.id, name, mode);
      await reload();
    } catch (error: unknown) {
      showToast(`没有保存：${String(error)}`, 'error');
    }
  };

  const remove = async (name: string) => {
    try {
      await window.api.skills.remove(name);
      await reload();
    } catch (error: unknown) {
      showToast(`没有移除：${String(error)}`, 'error');
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 text-xs">
      <div className="flex items-start justify-between gap-4">
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-lg">
          写作技法是给伴写看的写法参考，例如悬疑诡计、开篇节奏、去套话。“总是带上”会放进每一轮；“需要时取用”只列出名字，伴写需要时再读全文。
          {project ? `下面的启用状态只作用于《${project.name}》${project.seriesId ? '所在的系列' : ''}。` : '打开一本书后，可以为这本书启用。'}
          使用云端模型时，带上的技法内容会随请求发送。
        </p>
        <button type="button" onClick={() => void importFolder()} className="btn-secondary h-8 px-3 text-xs flex items-center gap-1.5 shrink-0">
          <FolderOpen className="w-3.5 h-3.5" />导入文件夹
        </button>
      </div>
      <div className="space-y-2">
        {skills.map((skill) => (
          <div key={skill.name} className="rounded-xl bg-zinc-50 dark:bg-zinc-900/60 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <button type="button" onClick={() => setOpen(open === skill.name ? null : skill.name)} className="text-left min-w-0">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {skill.name}
                  <span className="ml-2 text-[10px] font-normal text-zinc-400">{skill.builtin ? '内置' : '已导入'}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{skill.description}</p>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  aria-label={`${skill.name}的启用方式`}
                  disabled={!project}
                  value={skill.mode ?? 'off'}
                  onChange={(e) => void setMode(skill.name, e.target.value as WritingSkillMode | 'off')}
                  className="h-7 rounded-md bg-white dark:bg-zinc-800 px-1.5 text-[11px] disabled:opacity-50"
                >
                  {(Object.keys(MODE_LABELS) as Array<WritingSkillMode | 'off'>).map((m) => <option key={m} value={m}>{MODE_LABELS[m]}</option>)}
                </select>
                {!skill.builtin && (
                  <button type="button" aria-label={`移除${skill.name}`} onClick={() => void remove(skill.name)} className="p-1 rounded text-zinc-400 hover:text-red-500">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {open === skill.name && (
              <pre className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-300 font-sans">{skillReading(skill.name, skill.body)}</pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
