// ============================================================================
// Archilore — 写作技法：内置与导入的写法参考，按书启用
// 只导入 SKILL.md 与 Markdown / 文本参考，不运行脚本。
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showError, showToast } from '../../stores/toast.store';
import type { WritingSkill, WritingSkillMode } from '@shared/types/index.js';
import { skillReading } from '@shared/manuscript-rules';
import { Button, IconButton, Tag } from '../ui';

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
      showError('读取写作技法', error);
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
      showError('导入', error);
    }
  };

  const setMode = async (name: string, mode: WritingSkillMode | 'off') => {
    if (!project) return;
    try {
      await window.api.skills.setMode(project.id, name, mode);
      await reload();
    } catch (error: unknown) {
      showError('保存', error);
    }
  };

  const remove = async (name: string) => {
    try {
      await window.api.skills.remove(name);
      await reload();
    } catch (error: unknown) {
      showError('移除', error);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6 space-y-5 text-[13px]">
      <div className="flex items-start justify-between gap-4">
        <div className="max-w-lg space-y-1 text-xs text-[var(--label-secondary)] leading-relaxed">
          <p>“总是带上”每轮都发送；“需要时取用”只列名字，伴写用到时再读全文。</p>
          <p>{project ? `启用状态只对《${project.name}》${project.seriesId ? '所在的系列' : ''}生效。` : '打开一本书后才能启用。'}</p>
          <p>用云端模型时，带上的技法内容会随请求发送。</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void importFolder()} className="shrink-0">
          <FolderOpen />导入文件夹
        </Button>
      </div>
      <div className="space-y-2">
        {skills.map((skill) => (
          <div key={skill.name} className="ui-card ui-card--flat !py-3">
            <div className="flex items-start justify-between gap-3">
              <button type="button" onClick={() => setOpen(open === skill.name ? null : skill.name)} className="text-left min-w-0 rounded-sm">
                <p className="flex items-center gap-2 font-semibold text-[var(--label)]">
                  {skill.name}
                  <Tag tone={skill.builtin ? 'neutral' : 'accent'}>{skill.builtin ? '内置' : '已导入'}</Tag>
                </p>
                <p className="mt-1 text-xs text-[var(--label-secondary)] leading-relaxed">{skill.description}</p>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <select
                  aria-label={`${skill.name}的启用方式`}
                  disabled={!project}
                  value={skill.mode ?? 'off'}
                  onChange={(e) => void setMode(skill.name, e.target.value as WritingSkillMode | 'off')}
                  className="ui-select ui-select--sm w-auto"
                >
                  {(Object.keys(MODE_LABELS) as Array<WritingSkillMode | 'off'>).map((m) => <option key={m} value={m}>{MODE_LABELS[m]}</option>)}
                </select>
                {!skill.builtin && (
                  <IconButton size="sm" tone="danger" label={`移除${skill.name}`} onClick={() => void remove(skill.name)}>
                    <Trash2 />
                  </IconButton>
                )}
              </div>
            </div>
            {open === skill.name && (
              <pre className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--label-secondary)] font-sans">{skillReading(skill.name, skill.body)}</pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
