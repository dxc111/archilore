// ============================================================================
// ArchiLore — Pi Agent 伴写助手 & 世界观资产面板 (Right Sidebar)
// ============================================================================

import React, { useState } from 'react';
import { useAgentStore } from '../../stores/agent.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';

export const PiAgentPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'chat' | 'axioms' | 'characters' | 'audit'>('chat');
  const [inputText, setInputText] = useState('');

  const { currentProject, characters, createAxiom } = useProjectStore();
  const { activeNode } = useOutlineStore();
  const { isGenerating, messages, violations, generateCowrite, clearViolations } = useAgentStore();

  const [newAxiomTitle, setNewAxiomTitle] = useState('');
  const [newAxiomContent, setNewAxiomContent] = useState('');
  const [newAxiomCategory, setNewAxiomCategory] = useState('power');
  const [isAddingAxiom, setIsAddingAxiom] = useState(false);

  const handleSendMessage = async () => {
    if (!inputText.trim() || !currentProject) return;
    const prompt = inputText.trim();
    setInputText('');
    await generateCowrite(currentProject.id, activeNode?.id || '', prompt);
  };

  const handleCreateAxiom = async () => {
    if (!newAxiomTitle.trim() || !newAxiomContent.trim()) return;
    await createAxiom(newAxiomTitle.trim(), newAxiomContent.trim(), newAxiomCategory);
    setNewAxiomTitle('');
    setNewAxiomContent('');
    setIsAddingAxiom(false);
  };

  return (
    <aside className="w-80 border-l border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col h-full select-none text-xs">
      {/* 顶部 Tab 切换 */}
      <div className="flex border-b border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 p-1 gap-1">
        <button
          onClick={() => setActiveTab('chat')}
          className={`flex-1 py-1.5 rounded-md font-semibold transition ${
            activeTab === 'chat'
              ? 'bg-white dark:bg-gray-800 shadow-sm text-sky-600 dark:text-sky-400'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          🤖 伴写
        </button>
        <button
          onClick={() => setActiveTab('axioms')}
          className={`flex-1 py-1.5 rounded-md font-semibold transition ${
            activeTab === 'axioms'
              ? 'bg-white dark:bg-gray-800 shadow-sm text-sky-600 dark:text-sky-400'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          📜 公理
        </button>
        <button
          onClick={() => setActiveTab('characters')}
          className={`flex-1 py-1.5 rounded-md font-semibold transition ${
            activeTab === 'characters'
              ? 'bg-white dark:bg-gray-800 shadow-sm text-sky-600 dark:text-sky-400'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          👤 角色
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`flex-1 py-1.5 rounded-md font-semibold transition relative ${
            activeTab === 'audit'
              ? 'bg-white dark:bg-gray-800 shadow-sm text-sky-600 dark:text-sky-400'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          🛡️ 审计
          {violations.length > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />
          )}
        </button>
      </div>

      {/* Tab 1: AI 伴写对话 */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] p-2.5 rounded-xl leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-sky-600 text-white rounded-br-none'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 rounded-bl-none'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {isGenerating && (
              <div className="flex items-center gap-1.5 text-gray-400 p-2 text-[11px] animate-pulse">
                <span className="w-1.5 h-1.5 bg-sky-500 rounded-full" />
                <span>Pi Agent 正在构思推演...</span>
              </div>
            )}
          </div>

          <div className="p-2.5 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendMessage();
                }}
                disabled={isGenerating}
                placeholder="指示 Pi Agent 推进剧情或描写细节..."
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <button
                onClick={handleSendMessage}
                disabled={isGenerating || !inputText.trim()}
                className="px-3 py-1.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-500 disabled:opacity-50 transition"
              >
                发送
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: L0 世界观绝对公理 */}
      {activeTab === 'axioms' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-gray-400 text-[11px] uppercase font-semibold">
              L0 绝对法则 (Prompt Caching 命中)
            </span>
            <button
              onClick={() => setIsAddingAxiom(!isAddingAxiom)}
              className="text-sky-600 font-bold hover:underline text-xs"
            >
              + 新增
            </button>
          </div>

          {isAddingAxiom && (
            <div className="p-2.5 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2">
              <input
                type="text"
                placeholder="公理名称 (如: 魔法能量守恒)"
                value={newAxiomTitle}
                onChange={(e) => setNewAxiomTitle(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-gray-900 border rounded text-xs"
              />
              <textarea
                rows={2}
                placeholder="具体不可逾越的规则与代价限制..."
                value={newAxiomContent}
                onChange={(e) => setNewAxiomContent(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-gray-900 border rounded text-xs resize-none"
              />
              <div className="flex justify-between items-center">
                <select
                  value={newAxiomCategory}
                  onChange={(e) => setNewAxiomCategory(e.target.value)}
                  className="px-1.5 py-1 text-xs border rounded bg-white dark:bg-gray-900"
                >
                  <option value="power">力量体系</option>
                  <option value="physics">物理法则</option>
                  <option value="geography">地理空间</option>
                  <option value="society">社会阶层</option>
                  <option value="constraint">行为红线</option>
                </select>
                <div className="flex gap-1">
                  <button
                    onClick={() => setIsAddingAxiom(false)}
                    className="px-2 py-0.5 text-gray-500 hover:bg-gray-200 rounded"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleCreateAxiom}
                    className="px-2.5 py-0.5 bg-sky-600 text-white rounded font-medium"
                  >
                    保存
                  </button>
                </div>
              </div>
            </div>
          )}

          {currentProject?.axioms && currentProject.axioms.length > 0 ? (
            currentProject.axioms.map((ax, idx) => (
              <div
                key={ax.id}
                className="p-2.5 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700/60 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-800 dark:text-gray-200">
                    {idx + 1}. {ax.title}
                  </span>
                  <span className="text-[10px] bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 px-1.5 py-0.2 rounded font-mono">
                    {ax.category}
                  </span>
                </div>
                <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-[11px]">
                  {ax.content}
                </p>
              </div>
            ))
          ) : (
            <div className="text-center text-gray-400 p-6">暂无公理设定</div>
          )}
        </div>
      )}

      {/* Tab 3: 角色卡片 */}
      {activeTab === 'characters' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="text-gray-400 text-[11px] uppercase font-semibold">
            出场人物卡片 (L1 知识图谱节点)
          </div>
          {characters.map((char) => (
            <div
              key={char.id}
              className="p-3 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700/60 space-y-2"
            >
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-gray-900 dark:text-gray-100">
                  {char.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-300 font-medium">
                  {char.role === 'protagonist' ? '主角' : '配角'}
                </span>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-[11px] leading-relaxed">
                {char.summary}
              </p>
              {char.visualAnchorPrompt && (
                <div className="p-2 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800">
                  <div className="text-[10px] text-gray-400 font-semibold mb-0.5">
                    🎨 视觉生图锚点 Prompt:
                  </div>
                  <div className="font-mono text-[10px] text-gray-700 dark:text-gray-300 break-words">
                    {char.visualAnchorPrompt}
                  </div>
                </div>
              )}
            </div>
          ))}
          {characters.length === 0 && (
            <div className="text-center text-gray-400 p-6">暂无角色卡片</div>
          )}
        </div>
      )}

      {/* Tab 4: 设定一致性审计 */}
      {activeTab === 'audit' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-gray-400 text-[11px] uppercase font-semibold">
              一致性冲突检查报告
            </span>
            {violations.length > 0 && (
              <button
                onClick={clearViolations}
                className="text-gray-400 hover:text-gray-600 text-[11px]"
              >
                清除
              </button>
            )}
          </div>

          {violations.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-2">
              <span className="text-3xl">🛡️</span>
              <p className="font-medium">设定完美自洽</p>
              <p className="text-[11px]">未发现违反世界观公理或人设崩坏现象</p>
            </div>
          ) : (
            violations.map((v, idx) => (
              <div
                key={idx}
                className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-red-700 dark:text-red-400 font-bold">
                  <span>⚠️</span>
                  <span>{v.type === 'axiom' ? '公理越界' : '设定矛盾'}</span>
                </div>
                <p className="text-red-800 dark:text-red-300 font-medium text-[11px]">
                  {v.message}
                </p>
                <div className="text-[10px] text-gray-500 bg-white/60 dark:bg-gray-900/60 p-1.5 rounded">
                  <span className="font-semibold text-gray-700 dark:text-gray-300">
                    依据法则:
                  </span>{' '}
                  {v.rule}
                </div>
                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-1.5 rounded font-medium">
                  💡 修复建议: {v.suggestion}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
};
