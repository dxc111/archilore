import React, { useMemo } from 'react';
import { formatChapterSavedAt } from '@shared/manuscript-rules';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
import { readLastChapter } from '../../session-resume';

const quietAction =
  'text-[13px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5671CB] rounded-sm';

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

  const otherProjects = useMemo(() => {
    return projects
      .filter((project) => project.id !== continueTarget?.projectId)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [projects, continueTarget]);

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
    <div className="flex-1 h-full overflow-y-auto relative">
      <div data-tauri-drag-region className="absolute top-0 left-0 right-0 h-8 app-drag-region" />
      <div className="max-w-md mx-auto px-8 pt-16 pb-20">
        <p className="text-[13px] text-zinc-400 dark:text-zinc-500">筑界</p>

        {continueTarget ? (
          <section className="mt-10">
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">接着写</p>
            <h1 className="mt-2 text-[26px] font-semibold leading-snug tracking-tight text-[var(--label)]">
              {continueTarget.projectName}
            </h1>
            {continueTarget.nodeTitle ? (
              <p className="mt-2 text-[16px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                {continueTarget.nodeTitle}
              </p>
            ) : null}
            {continueTarget.savedAt ? (
              <p className="mt-2 text-[13px] text-zinc-400 dark:text-zinc-500">
                {formatChapterSavedAt(continueTarget.savedAt)}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => openChapter(continueTarget.projectId, continueTarget.nodeId || undefined)}
              aria-label={`继续写作《${continueTarget.projectName}》${continueTarget.nodeTitle ? `，${continueTarget.nodeTitle}` : ''}`}
              className="btn-primary mt-8 h-8 px-4 text-[13px] cursor-pointer"
            >
              继续写作
            </button>
          </section>
        ) : (
          <section className="mt-10">
            <h1 className="text-[26px] font-semibold leading-snug tracking-tight text-[var(--label)]">
              开始你的第一部作品
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              写长篇小说或短篇故事，整理章节、人物与设定。
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              无需配置 AI，也能直接开始写作。
            </p>
            <button
              type="button"
              onClick={() => setIsNewProjectModalOpen(true)}
              className="btn-primary mt-8 h-8 px-4 text-[13px] cursor-pointer"
            >
              开始新作品
            </button>
          </section>
        )}

        {otherProjects.length > 0 && (
          <section className="mt-16">
            <h2 className="text-[13px] font-normal text-zinc-400 dark:text-zinc-500">其他作品</h2>
            <ul className="mt-2">
              {otherProjects.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => openChapter(project.id)}
                    className="source-row w-full !px-2"
                  >
                    <span className="min-w-0 truncate text-[15px] text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white">
                      {project.name}
                    </span>
                    <span className="shrink-0 text-[12px] text-zinc-400 dark:text-zinc-500">
                      {project.updatedAt ? formatChapterSavedAt(project.updatedAt) : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={`flex flex-wrap gap-x-5 gap-y-2 ${continueTarget || otherProjects.length > 0 ? 'mt-14' : 'mt-8'}`}>
          {continueTarget && (
            <button type="button" onClick={() => setIsNewProjectModalOpen(true)} className={quietAction}>
              开始新作品
            </button>
          )}
          <button type="button" onClick={() => setIsImportModalOpen(true)} className={quietAction}>
            导入已有书稿
          </button>
          {workspaces.length > 1 && (
            <button type="button" onClick={() => setIsWorkspaceModalOpen(true)} className={quietAction}>
              系列设定
            </button>
          )}
        </div>
        <p className="mt-10 text-[12px] text-zinc-500 dark:text-zinc-400">作品保存在这台电脑上。</p>
      </div>
    </div>
  );
};
