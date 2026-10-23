import React, { useMemo } from 'react';
import { formatChapterSavedAt } from '@shared/manuscript-rules';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
import { readLastChapter } from '../../session-resume';
import { ArchiloreLogo } from '../common/ArchiloreLogo';

export const WelcomeHub: React.FC = () => {
  const { projects, openProject, setIsNewProjectModalOpen, setIsImportModalOpen } = useProjectStore();
  const { loadOutline, setActiveNodeId } = useOutlineStore();
  const { workspaces, setIsWorkspaceModalOpen } = useWorkspaceStore();
  const bookmark = readLastChapter();

  const continueTarget = useMemo(() => {
    if (bookmark && projects.some((project) => project.id === bookmark.projectId)) {
      return bookmark;
    }
    if (projects.length === 0) return null;
    const latest = [...projects].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
    return {
      projectId: latest.id,
      projectName: latest.name,
      nodeId: '',
      nodeTitle: '',
      savedAt: latest.updatedAt,
    };
  }, [projects, bookmark]);

  const openChapter = async (projectId: string, nodeId?: string) => {
    try {
      await openProject(projectId);
      if (nodeId) setActiveNodeId(nodeId);
      await loadOutline(projectId);
    } catch (err) {
      showToast(`打开失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#FAFAFA] dark:bg-[#121214] px-6 py-10">
      <div className="max-w-xl mx-auto space-y-8">
        <div className="space-y-2">
          <ArchiloreLogo size={28} variant="brand" />
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">筑界</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">接着写今天的章节。稿子留在这台电脑上。</p>
        </div>

        {continueTarget ? (
          <button
            type="button"
            onClick={() => openChapter(continueTarget.projectId, continueTarget.nodeId || undefined)}
            className="w-full text-left rounded-2xl bg-[#5671CB] text-white px-5 py-4 shadow-sm cursor-pointer"
          >
            <div className="text-base font-semibold">继续写作</div>
            <div className="mt-1 text-sm text-white/85">
              《{continueTarget.projectName}》
              {continueTarget.nodeTitle ? ` · ${continueTarget.nodeTitle}` : ''}
              {continueTarget.savedAt ? ` · ${formatChapterSavedAt(continueTarget.savedAt)}` : ''}
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsNewProjectModalOpen(true)}
            className="w-full text-left rounded-2xl bg-[#5671CB] text-white px-5 py-4 shadow-sm cursor-pointer"
          >
            <div className="text-base font-semibold">新建长篇或短篇</div>
            <div className="mt-1 text-sm text-white/85">从空白章节开始写</div>
          </button>
        )}

        <div className="flex flex-wrap gap-3">
          {continueTarget && (
            <button
              type="button"
              onClick={() => setIsNewProjectModalOpen(true)}
              className="px-4 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
            >
              新建长篇或短篇
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="px-4 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
          >
            导入已有书稿
          </button>
        </div>

        {projects.length > 1 && (
          <div className="space-y-2">
            <div className="text-xs text-zinc-400">其他作品</div>
            {projects
              .filter((project) => project.id !== continueTarget?.projectId)
              .map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => openChapter(project.id)}
                  className="block w-full text-left px-3 py-2 rounded-xl hover:bg-white dark:hover:bg-zinc-900 text-sm text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  《{project.name}》
                </button>
              ))}
          </div>
        )}

        {workspaces.length > 1 && (
          <button
            type="button"
            onClick={() => setIsWorkspaceModalOpen(true)}
            className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
          >
            系列设定
          </button>
        )}
      </div>
    </div>
  );
};
