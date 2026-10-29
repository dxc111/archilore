// ============================================================================
// Archilore — 世界观与实体关系图谱画布 (World & Character Graph Canvas)
// 基于 reactflow 构建，直观呈现人物阵营羁绊、世界观法则公理约束与视觉锚点
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  Node,
  Edge,
  MarkerType,
  Position,
  Handle,
  BackgroundVariant,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { motion, AnimatePresence } from 'motion/react';
import {
  Network,
  X,
  User,
  Scroll,
  Sparkles,
  ArrowDownToLine,
  Maximize2,
  ShieldAlert,
  MapPin,
  Building,
  TreePine,
  Castle,
  Layers,
  Edit3,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useLocationStore } from '../../stores/location.store';
import { useUIStore } from '../../stores/ui.store';
import { useEditorStore } from '../../stores/editor.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
import type { Character, Axiom, Location } from '@shared/types/index.js';

// 自定义人物节点组件
const CharacterNodeComponent: React.FC<{
  data: {
    character: Character;
    onCite: (name: string) => void;
    onEdit: (character: Character) => void;
  };
}> = ({ data }) => {
  const { character, onCite, onEdit } = data;
  const isProtagonist = character.role === 'protagonist';

  return (
    <div className="bg-white dark:bg-[#18181B] border-2 rounded-2xl shadow-xl p-3 w-64 text-xs select-none transition-all duration-200 border-[#5671CB]/40 dark:border-[#5671CB]/50 hover:shadow-2xl">
      <Handle type="target" position={Position.Top} className="!w-2 !h-2 !bg-[#5671CB]" />
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
              isProtagonist
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/20 dark:text-[#9cb1f7]'
            }`}
          >
            <User className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
              {character.name}
            </div>
            <div className="text-[10px] text-zinc-400">出场人物</div>
          </div>
        </div>
        <span
          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
            isProtagonist
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/20 dark:text-[#9cb1f7]'
          }`}
        >
          {isProtagonist ? '主角' : '配角'}
        </span>
      </div>

      <p className="text-zinc-600 dark:text-zinc-300 text-[11px] leading-relaxed line-clamp-3 mb-2">
        {character.summary || character.appearance || '暂无详细背景'}
      </p>

      {character.visualAnchorPrompt && (
        <div className="p-1.5 bg-purple-50/60 dark:bg-purple-950/30 rounded-lg border border-purple-200/50 dark:border-purple-800/50 mb-2">
          <div className="text-[10px] font-semibold text-purple-700 dark:text-purple-300 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>生图锚点:</span>
          </div>
          <div className="text-[9px] font-mono text-purple-600 dark:text-purple-400 truncate mt-0.5">
            {character.visualAnchorPrompt}
          </div>
        </div>
      )}

      <div className="flex justify-between items-center pt-1 border-t border-zinc-100 dark:border-zinc-800 text-[10px]">
        <button
          onClick={() => onEdit(character)}
          className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
        >
          <Edit3 className="w-2.5 h-2.5" />
          <span>编辑档案</span>
        </button>
        <button
          onClick={() => onCite(character.name)}
          className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium flex items-center gap-1 cursor-pointer"
        >
          <ArrowDownToLine className="w-3 h-3" />
          <span>引用角色</span>
        </button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!w-2 !h-2 !bg-[#5671CB]" />
    </div>
  );
};

// 自定义场景地点节点组件
const LocationNodeComponent: React.FC<{
  data: {
    location: Location;
    onCite: (name: string) => void;
    onEdit: (location: Location) => void;
  };
}> = ({ data }) => {
  const { location, onCite, onEdit } = data;

  const typeMap: Record<string, { label: string; color: string; icon: any }> = {
    landmark: { label: '地标据点', color: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300', icon: Castle },
    interior: { label: '室内空间', color: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300', icon: Building },
    exterior: { label: '旷野险境', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300', icon: TreePine },
    realm: { label: '秘境位面', color: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300', icon: Layers },
  };

  const typeInfo = typeMap[location.type] || typeMap.landmark;
  const TypeIcon = typeInfo.icon;

  return (
    <div className="bg-white dark:bg-gray-900 border-2 rounded-2xl shadow-xl p-3 w-64 text-xs select-none transition-all duration-200 border-emerald-400/60 dark:border-emerald-500/60 hover:shadow-2xl">
      <Handle type="target" position={Position.Top} className="!w-2 !h-2 !bg-emerald-500" />
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${typeInfo.color}`}>
            <TypeIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-gray-900 dark:text-gray-100 text-sm">
              {location.name}
            </div>
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
              地理空间
            </div>
          </div>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${typeInfo.color}`}>
          {typeInfo.label}
        </span>
      </div>

      <p className="text-gray-600 dark:text-gray-300 text-[11px] leading-relaxed line-clamp-3 mb-2">
        {location.summary || location.description || '暂无详细环境风貌'}
      </p>

      {location.visualAnchorPrompt && (
        <div className="p-1.5 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-lg border border-emerald-200/50 dark:border-emerald-800/50 mb-2">
          <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>生图锚点:</span>
          </div>
          <div className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
            {location.visualAnchorPrompt}
          </div>
        </div>
      )}

      <div className="flex justify-between items-center pt-1 border-t border-gray-100 dark:border-gray-800 text-[10px]">
        <button
          onClick={() => onEdit(location)}
          className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
        >
          <Edit3 className="w-2.5 h-2.5" />
          <span>编辑场景</span>
        </button>
        <button
          onClick={() => onCite(location.name)}
          className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium flex items-center gap-1 cursor-pointer"
        >
          <ArrowDownToLine className="w-3 h-3" />
          <span>引用场景</span>
        </button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!w-2 !h-2 !bg-emerald-500" />
    </div>
  );
};

// 自定义世界观公理节点组件
const AxiomNodeComponent: React.FC<{
  data: {
    axiom: Axiom;
    onCite: (title: string, content: string) => void;
  };
}> = ({ data }) => {
  const { axiom, onCite } = data;

  return (
    <div className="bg-white dark:bg-[#18181B] border-2 rounded-2xl shadow-xl p-3 w-64 text-xs select-none transition-all duration-200 border-amber-400/60 dark:border-amber-500/60 hover:shadow-2xl">
      <Handle type="target" position={Position.Top} className="!w-2 !h-2 !bg-amber-500" />
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 flex items-center justify-center font-bold text-xs">
            <Scroll className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
              {axiom.title}
            </div>
            <div className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">
              世界观法则
            </div>
          </div>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          {axiom.category}
        </span>
      </div>

      <p className="text-zinc-600 dark:text-zinc-300 text-[11px] leading-relaxed line-clamp-3 mb-2">
        {axiom.content}
      </p>

      <div className="flex justify-end pt-1 border-t border-zinc-100 dark:border-zinc-800">
        <button
          onClick={() => onCite(axiom.title, axiom.content)}
          className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline font-medium flex items-center gap-1 cursor-pointer"
        >
          <ArrowDownToLine className="w-3 h-3" />
          <span>引用法则</span>
        </button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!w-2 !h-2 !bg-amber-500" />
    </div>
  );
};

const nodeTypes = {
  characterNode: CharacterNodeComponent,
  locationNode: LocationNodeComponent,
  axiomNode: AxiomNodeComponent,
};

interface ProjectRelation {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  description?: string;
  affinity?: number;
  strength?: number;
}

export const WorldGraphModal: React.FC = () => {
  const { isGraphModalOpen, setIsGraphModalOpen } = useUIStore();
  const { currentProject, characters, openEditCharacterModal } = useProjectStore();
  const { locations, openEditLocationModal } = useLocationStore();
  const { insertTextToEditor } = useEditorStore();

  const [relations, setRelations] = useState<ProjectRelation[]>([]);

  // 加载项目真实人物关系与知识图谱连线
  useEffect(() => {
    if (!isGraphModalOpen || !currentProject?.id) return;
    let isMounted = true;

    window.api?.relationship
      ?.list(currentProject.id)
      .then((data) => {
        if (isMounted && Array.isArray(data)) {
          setRelations(data);
        }
      })
      .catch((err) => {
        console.warn('[WorldGraphModal] Failed to load project relations:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [isGraphModalOpen, currentProject?.id]);

  const closeGraph = () => setIsGraphModalOpen(false);
  const dialogRef = useDialog(isGraphModalOpen, closeGraph);

  const handleCiteCharacter = (name: string) => {
    insertTextToEditor(` @${name} `);
    showToast(`已在当前章节光标处插入角色【@${name}】`, 'success');
  };

  const handleCiteLocation = (name: string) => {
    insertTextToEditor(`【场景：${name}】`);
    showToast(`已在当前章节光标处引用场景【${name}】`, 'success');
  };

  const handleCiteAxiom = (title: string, content: string) => {
    insertTextToEditor(`\n【世界观法则：${title}】${content}\n`);
    showToast(`已引用世界观法则【${title}】至正文`, 'success');
  };

  // 生成真实节点与连线拓扑
  const { initialNodes, initialEdges } = useMemo(() => {
    const nodes: Node[] = [];
    const edges: Edge[] = [];

    const axioms = currentProject?.axioms || [];

    // 1. 角色节点布局 (左右环绕分布)
    characters.forEach((char, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      nodes.push({
        id: `char-${char.id}`,
        type: 'characterNode',
        position: { x: 80 + col * 310, y: 80 + row * 240 },
        data: {
          character: char,
          onCite: handleCiteCharacter,
          onEdit: openEditCharacterModal,
        },
      });
    });

    // 2. 场景空间节点布局 (中间层级展开)
    const charRowCount = Math.ceil(characters.length / 3) || (characters.length > 0 ? 1 : 0);
    const locStartY = 80 + charRowCount * 240 + 40;

    locations.forEach((loc, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      nodes.push({
        id: `loc-${loc.id}`,
        type: 'locationNode',
        position: { x: 80 + col * 310, y: locStartY + row * 240 },
        data: {
          location: loc,
          onCite: handleCiteLocation,
          onEdit: openEditLocationModal,
        },
      });
    });

    // 3. 世界观法则节点布局 (下方横向展开)
    const locRowCount = Math.ceil(locations.length / 3) || (locations.length > 0 ? 1 : 0);
    const axiomStartY = locStartY + locRowCount * 240 + 40;

    axioms.forEach((ax, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      nodes.push({
        id: `axiom-${ax.id}`,
        type: 'axiomNode',
        position: {
          x: 80 + col * 310,
          y: axiomStartY + row * 220,
        },
        data: {
          axiom: ax,
          onCite: handleCiteAxiom,
        },
      });
    });

    // 4. 构建语义关联连线（基于实际存储的关系与角色公理约束，拒绝假数据）
    const characterMap = new Map(characters.map((c) => [c.id, c]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));
    const axiomMap = new Map(axioms.map((a) => [a.id, a]));

    // (1) 来自数据库存储的真实关系 (relationships / knowledge_relations)
    relations.forEach((rel) => {
      const sourceIsChar = characterMap.has(rel.sourceId);
      const targetIsChar = characterMap.has(rel.targetId);
      const sourceIsLoc = locationMap.has(rel.sourceId);
      const targetIsLoc = locationMap.has(rel.targetId);
      const sourceIsAxiom = axiomMap.has(rel.sourceId);
      const targetIsAxiom = axiomMap.has(rel.targetId);

      const sourceNodeId = sourceIsChar
        ? `char-${rel.sourceId}`
        : sourceIsLoc
        ? `loc-${rel.sourceId}`
        : sourceIsAxiom
        ? `axiom-${rel.sourceId}`
        : null;
      const targetNodeId = targetIsChar
        ? `char-${rel.targetId}`
        : targetIsLoc
        ? `loc-${rel.targetId}`
        : targetIsAxiom
        ? `axiom-${rel.targetId}`
        : null;

      if (sourceNodeId && targetNodeId) {
        const isCharToChar = sourceIsChar && targetIsChar;
        const edgeLabel =
          rel.description?.trim() ||
          rel.type ||
          (isCharToChar ? '人物关系' : '空间/法则绑定');

        edges.push({
          id: `rel-${rel.id}`,
          source: sourceNodeId,
          target: targetNodeId,
          label: edgeLabel,
          animated: isCharToChar,
          style: isCharToChar
            ? { stroke: '#5671CB', strokeWidth: 2 }
            : sourceIsLoc || targetIsLoc
            ? { stroke: '#10b981', strokeWidth: 1.5 }
            : { stroke: '#d97706', strokeDasharray: '5,5', strokeWidth: 1.5 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isCharToChar ? '#5671CB' : sourceIsLoc || targetIsLoc ? '#10b981' : '#d97706',
          },
        });
      }
    });

    // (2) 角色与场景空间的语义联结 (按人物生平与出场场景关联)
    locations.forEach((loc) => {
      characters.forEach((char) => {
        const mentionsLoc =
          (char.summary && char.summary.includes(loc.name)) ||
          (char.backstory && char.backstory.includes(loc.name)) ||
          (char.appearance && char.appearance.includes(loc.name));

        if (mentionsLoc) {
          const edgeId = `char-loc-${char.id}-${loc.id}`;
          if (!edges.some((e) => e.id === edgeId)) {
            edges.push({
              id: edgeId,
              source: `char-${char.id}`,
              target: `loc-${loc.id}`,
              label: '驻留/羁绊',
              style: { stroke: '#10b981', strokeDasharray: '4,4', strokeWidth: 1.5 },
              markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' },
            });
          }
        }
      });
    });

    // (3) 来自角色的真实世界观法则约束绑定 (character.constraints)
    characters.forEach((char) => {
      if (Array.isArray(char.constraints)) {
        char.constraints.forEach((constraint) => {
          if (!constraint) return;
          const matchedAxiom = axioms.find(
            (ax) =>
              ax.id === constraint ||
              ax.title === constraint ||
              (constraint.length >= 2 && ax.title.includes(constraint))
          );
          if (matchedAxiom) {
            const edgeId = `char-axiom-${char.id}-${matchedAxiom.id}`;
            if (
              !edges.some(
                (e) =>
                  e.id === edgeId ||
                  (e.source === `char-${char.id}` && e.target === `axiom-${matchedAxiom.id}`)
              )
            ) {
              edges.push({
                id: edgeId,
                source: `char-${char.id}`,
                target: `axiom-${matchedAxiom.id}`,
                label: '遵循法则',
                style: { stroke: '#d97706', strokeDasharray: '5,5', strokeWidth: 1.5 },
                markerEnd: { type: MarkerType.ArrowClosed, color: '#d97706' },
              });
            }
          }
        });
      }
    });

    return { initialNodes: nodes, initialEdges: edges };
  }, [characters, locations, currentProject?.axioms, relations, openEditCharacterModal, openEditLocationModal]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // 确保数据异步载入或变更后画布及时刷新
  useEffect(() => {
    setNodes(initialNodes);
  }, [initialNodes, setNodes]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

  return (
    <AnimatePresence>
      {isGraphModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeGraph}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6 select-none"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="graph-dialog-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', duration: 0.25, bounce: 0.1 }}
            onClick={(event) => event.stopPropagation()}
            className="w-full h-full bg-zinc-50 dark:bg-[#121214] rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden relative overscroll-contain outline-none"
          >
            {/* 顶栏控制条 */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-[#18181B]/80 backdrop-blur-md flex justify-between items-center z-10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#5671CB]/10 text-[#5671CB] flex items-center justify-center font-bold">
                  <Network className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="graph-dialog-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <span>人物与故事</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-300 font-mono">
                      人物与势力图谱
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/20 dark:text-[#9cb1f7] font-mono">
                      {characters.length} 人物
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300 font-mono">
                      {locations.length} 场景
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300 font-mono">
                      {currentProject?.axioms?.length || 0} 法则
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300 font-mono">
                      {edges.length} 条关联
                    </span>
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    可视化查看【{currentProject?.name || '当前作品'}】的人物羁绊、地理空间与世界观法则网络
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {edges.length === 0 && (characters.length > 0 || locations.length > 0) && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800 flex items-center gap-1.5">
                    <span>提示：当前作品尚未录入角色关系或场景空间绑定</span>
                  </div>
                )}
                <div className="text-[11px] text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center gap-2">
                  <span>拖拽节点移动位置</span>
                  <span>·</span>
                  <span>滚轮缩放画布</span>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={closeGraph}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="关闭"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* ReactFlow 画布主区域 */}
            <div className="flex-1 w-full h-full relative">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                fitView
                fitViewOptions={{ padding: 0.3 }}
                attributionPosition="bottom-left"
              >
                <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#94a3b8" />
                <Controls className="!bg-white dark:!bg-[#18181B] !border !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-lg !overflow-hidden" />
                <MiniMap
                  nodeColor={(node) => {
                    if (node.type === 'characterNode') return '#5671CB';
                    if (node.type === 'locationNode') return '#10b981';
                    return '#d97706';
                  }}
                  maskColor="rgba(0, 0, 0, 0.4)"
                  className="!bg-white dark:!bg-[#18181B] !border !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-xl !overflow-hidden"
                />
              </ReactFlow>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
