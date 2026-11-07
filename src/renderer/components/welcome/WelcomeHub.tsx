import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Feather, HelpCircle, Plus, Upload, Users, Globe, HardDrive } from 'lucide-react';
import { formatChapterSavedAt } from '@shared/manuscript-rules';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { showToast } from '../../stores/toast.store';
import { readLastChapter } from '../../session-resume';
import { ArchiloreLogo } from '../common/ArchiloreLogo';
import { AppearanceMenu } from '../common/AppearancePicker';

export const WelcomeHub: React.FC = () => {
  const { projects, openProject, startNewProject, setIsImportModalOpen } = useProjectStore();
  const { loadOutline, setActiveNodeId } = useOutlineStore();
  const { series, openSeriesModal } = useSeriesStore();
  const seriesName = (id: string | null) => series.find((item) => item.id === id)?.name;
  const [guideOpen, setGuideOpen] = useState(false);
  const bookmark = readLastChapter();
  const continueTarget = useMemo(() => {
    const bookmarkedProject = projects.find((project) => project.id === bookmark?.projectId);
    if (bookmark && bookmarkedProject) return { ...bookmark, projectName: bookmarkedProject.name };
    if (projects.length === 0) return null;
    const latest = [...projects].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
    return { projectId: latest.id, projectName: latest.name, nodeId: '', nodeTitle: '', savedAt: latest.updatedAt };
  }, [projects, bookmark]);
  const otherProjects = useMemo(() => projects
    .filter((project) => project.id !== continueTarget?.projectId)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')), [projects, continueTarget]);

  const openChapter = async (projectId: string, nodeId?: string) => {
    try {
      await openProject(projectId);
      if (nodeId) setActiveNodeId(nodeId);
      await loadOutline(projectId);
    } catch (err) {
      showToast(`打开失败：${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };
  const showGuide = !continueTarget || guideOpen;

  return (
    <div className="welcome-page flex-1 h-full overflow-y-auto relative">
      <div data-tauri-drag-region className="absolute top-0 left-0 right-0 h-8 app-drag-region" />
      <div className="welcome-content">
        <header className="welcome-header">
          <div className="welcome-brand"><ArchiloreLogo size={32} /><span>筑界<span className="brand-english">Archilore</span></span></div>
          <div className="flex items-center gap-4">
            {continueTarget && <button className="welcome-quiet" type="button" aria-expanded={guideOpen} aria-controls="writing-guide" onClick={() => setGuideOpen(!guideOpen)}><HelpCircle size={16} />怎么开始</button>}
            <AppearanceMenu />
          </div>
        </header>

        <section className="welcome-hero">
          <div className="welcome-hero-copy">
            <p className="welcome-eyebrow">{continueTarget ? '你的故事，接着写。' : '给想象一个落脚的地方'}</p>
            <h1>{continueTarget ? continueTarget.projectName : <>把脑海里的故事，<br />写成一本书。</>}</h1>
            <p className="welcome-description">{continueTarget
              ? (continueTarget.nodeTitle || '回到上次的作品，让故事继续。')
              : '和 AI 一起构思情节、塑造人物，把想法写成故事。'}</p>
            {continueTarget?.savedAt && <p className="welcome-saved">{formatChapterSavedAt(continueTarget.savedAt)}</p>}
            <div className="welcome-actions">
              {continueTarget ? <>
                <button type="button" className="btn-primary welcome-primary" onClick={() => openChapter(continueTarget.projectId, continueTarget.nodeId || undefined)}
                  aria-label={`继续写作《${continueTarget.projectName}》${continueTarget.nodeTitle ? `，${continueTarget.nodeTitle}` : ''}`}>
                  继续写作<ArrowRight size={17} />
                </button>
                <button type="button" className="welcome-quiet" onClick={() => startNewProject()}><Plus size={16} />开始新作品</button>
              </> : <>
                <button type="button" className="btn-primary welcome-primary" onClick={() => startNewProject()}>开始新作品<ArrowRight size={17} /></button>
                <button type="button" className="welcome-quiet" onClick={() => setIsImportModalOpen(true)}><Upload size={16} />导入已有书稿</button>
              </>}
            </div>
            {!continueTarget && <p className="welcome-note">从一句想法开始，生成的内容由你确认。</p>}
          </div>
          <div className="story-books" aria-hidden="true">
            <div className="story-book story-book-world"><Globe size={22} /><span>世界</span></div>
            <div className="story-book story-book-people"><Users size={22} /><span>人物</span></div>
            <div className="story-book story-book-main"><Feather size={28} /><span>{continueTarget ? continueTarget.projectName : '故事从这里开始'}</span><small>未完待续</small></div>
          </div>
        </section>

        {showGuide && <section id="writing-guide" className="writing-guide" aria-label="写作入门">
          <div className="guide-item"><Feather size={19} className="text-[var(--story-ink)]" /><div><h2>说出故事想法</h2><p>AI 帮你起草设定、人物与章节大纲。</p></div></div>
          <div className="guide-item"><Users size={19} className="text-[var(--character-ink)]" /><div><h2>一起完善故事</h2><p>用伴写续写情节，推敲人物和细节。</p></div></div>
          <div className="guide-item"><BookOpen size={19} className="text-[var(--world-ink)]" /><div><h2>由你决定定稿</h2><p>修改、采纳草案，再导出自己的作品。</p></div></div>
        </section>}

        {otherProjects.length > 0 && <section className="welcome-library" aria-label="我的书架">
          <div className="welcome-section-heading"><h2>书架上的其他故事</h2><span>{otherProjects.length} 部作品</span></div>
          <ul className="book-list">
            {otherProjects.map((project, index) => <li key={project.id}>
              <button type="button" className="book-list-item" onClick={() => openChapter(project.id)}>
                <span className={`book-mini book-tone-${index % 3}`} aria-hidden="true"><BookOpen size={19} /></span>
                <span className="book-list-copy"><strong>{project.name}</strong><span>{seriesName(project.seriesId) ? `${seriesName(project.seriesId)} · ` : ''}{project.template === 'short-story' ? '短篇故事' : '长篇小说'}{project.updatedAt ? ` · ${formatChapterSavedAt(project.updatedAt)}` : ''}</span></span>
                <ArrowRight size={16} className="book-list-arrow" />
              </button>
            </li>)}
          </ul>
        </section>}

        <footer className="welcome-footer">
          <p><HardDrive size={14} />作品保存在这台电脑上。</p>
          <div className="flex flex-wrap gap-5">
            {continueTarget && <button type="button" className="welcome-quiet" onClick={() => setIsImportModalOpen(true)}><Upload size={14} />导入已有书稿</button>}
            {(series.length > 0 || projects.length > 1) && <button type="button" className="welcome-quiet" onClick={() => openSeriesModal()}>系列</button>}
          </div>
        </footer>
      </div>
    </div>
  );
};
