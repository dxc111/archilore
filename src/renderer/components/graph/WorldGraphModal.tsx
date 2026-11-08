// ============================================================================
// Archilore — 人物关系图 (WorldGraphModal.tsx)
// 基于 reactflow，呈现人物关系、地点与规则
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
import {
  User,
  Scroll,
  ArrowDownToLine,
  Building,
  TreePine,
  Castle,
  Layers,
  Edit3,
  type LucideIcon,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useLocationStore } from '../../stores/location.store';
import { useUIStore } from '../../stores/ui.store';
import { useEditorStore } from '../../stores/editor.store';
import { showToast } from '../../stores/toast.store';
import { Button, Dialog, Tag } from '../ui';
import type { Character, Axiom, Location, LocationType } from '@shared/types/index.js';
import { LOCATION_TYPE_LABELS } from '@shared/types/location';

// 节点卡片共用样式：白底卡片 + 柔和阴影，类别靠头像底色、标签与连接点颜色区分
const NODE_CARD = 'ui-card w-64 select-none text-[12px] transition-shadow duration-150 hover:shadow-overlay';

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
    <div className={NODE_CARD}>
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-0 !bg-[var(--character-ink)]" />
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--character-tint)] text-[var(--character-ink)]">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-[var(--label)]">
              {character.name}
            </div>
            <div className="text-[11px] text-[var(--label-tertiary)]">人物</div>
          </div>
        </div>
        <Tag tone={isProtagonist ? 'character' : 'neutral'}>
          {isProtagonist ? '主角' : '配角'}
        </Tag>
      </div>

      <p className="mb-3 line-clamp-3 text-[12px] leading-relaxed text-[var(--label-secondary)]">
        {character.summary || character.appearance || '还没有简介'}
      </p>

      {character.visualAnchorPrompt && (
        <div className="mb-3 rounded-md bg-[var(--fill-quaternary)] px-2.5 py-2">
          <div className="text-[11px] font-medium text-[var(--label-secondary)]">外观描述</div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--label-tertiary)]">
            {character.visualAnchorPrompt}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <Button variant="link" size="sm" onClick={() => onEdit(character)}>
          <Edit3 />
          <span>编辑</span>
        </Button>
        <Button variant="link" size="sm" onClick={() => onCite(character.name)}>
          <ArrowDownToLine />
          <span>插入正文</span>
        </Button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-[var(--character-ink)]" />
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

  const typeIcons: Record<LocationType, LucideIcon> = {
    landmark: Castle,
    interior: Building,
    exterior: TreePine,
    realm: Layers,
  };

  const TypeIcon = typeIcons[location.type] || typeIcons.landmark;
  const typeLabel = LOCATION_TYPE_LABELS[location.type] || LOCATION_TYPE_LABELS.landmark;

  return (
    <div className={NODE_CARD}>
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-0 !bg-[var(--world-ink)]" />
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--world-tint)] text-[var(--world-ink)]">
            <TypeIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-[var(--label)]">
              {location.name}
            </div>
            <div className="text-[11px] text-[var(--label-tertiary)]">地点</div>
          </div>
        </div>
        <Tag>{typeLabel}</Tag>
      </div>

      <p className="mb-3 line-clamp-3 text-[12px] leading-relaxed text-[var(--label-secondary)]">
        {location.summary || location.description || '还没有简介'}
      </p>

      {location.visualAnchorPrompt && (
        <div className="mb-3 rounded-md bg-[var(--fill-quaternary)] px-2.5 py-2">
          <div className="text-[11px] font-medium text-[var(--label-secondary)]">外观描述</div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--label-tertiary)]">
            {location.visualAnchorPrompt}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <Button variant="link" size="sm" onClick={() => onEdit(location)}>
          <Edit3 />
          <span>编辑</span>
        </Button>
        <Button variant="link" size="sm" onClick={() => onCite(location.name)}>
          <ArrowDownToLine />
          <span>插入正文</span>
        </Button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-[var(--world-ink)]" />
    </div>
  );
};

// 规则节点组件
const AxiomNodeComponent: React.FC<{
  data: {
    axiom: Axiom;
    onCite: (title: string, content: string) => void;
  };
}> = ({ data }) => {
  const { axiom, onCite } = data;

  return (
    <div className={NODE_CARD}>
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-0 !bg-[var(--story-ink)]" />
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--story-tint)] text-[var(--story-ink)]">
            <Scroll className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-[var(--label)]">
              {axiom.title}
            </div>
            <div className="text-[11px] text-[var(--label-tertiary)]">规则</div>
          </div>
        </div>
        <Tag tone="story">{axiom.category}</Tag>
      </div>

      <p className="mb-3 line-clamp-3 text-[12px] leading-relaxed text-[var(--label-secondary)]">
        {axiom.content}
      </p>

      <div className="flex justify-end">
        <Button variant="link" size="sm" onClick={() => onCite(axiom.title, axiom.content)}>
          <ArrowDownToLine />
          <span>插入正文</span>
        </Button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-[var(--story-ink)]" />
    </div>
  );
};

/** 连线配色与节点类别一致：人物、地点、规则各用语义变量（行内样式，暗色主题自动跟随） */
const EDGE_COLOR = {
  character: 'var(--character-ink)',
  location: 'var(--world-ink)',
  axiom: 'var(--story-ink)',
} as const;

const EDGE_LABEL = {
  labelStyle: { fill: 'var(--label-secondary)', fontSize: 11 },
  labelBgStyle: { fill: 'var(--surface)' },
  labelBgPadding: [6, 3] as [number, number],
  labelBgBorderRadius: 6,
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

  const handleCiteCharacter = (name: string) => {
    insertTextToEditor(` @${name} `);
    showToast(`已插入「${name}」`, 'success');
  };

  const handleCiteLocation = (name: string) => {
    insertTextToEditor(`【场景：${name}】`);
    showToast(`已插入地点「${name}」`, 'success');
  };

  const handleCiteAxiom = (title: string, content: string) => {
    insertTextToEditor(`\n【规则：${title}】${content}\n`);
    showToast(`已插入规则「${title}」`, 'success');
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

    // 3. 规则节点布局（下方横向展开）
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

    // 4. 构建关联连线（只用已保存的关系与人物约束）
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
          (isCharToChar ? '人物关系' : '相关');

        edges.push({
          id: `rel-${rel.id}`,
          source: sourceNodeId,
          target: targetNodeId,
          label: edgeLabel,
          ...EDGE_LABEL,
          style: isCharToChar
            ? { stroke: EDGE_COLOR.character, strokeWidth: 2 }
            : sourceIsLoc || targetIsLoc
            ? { stroke: EDGE_COLOR.location, strokeWidth: 1.5 }
            : { stroke: EDGE_COLOR.axiom, strokeDasharray: '5,5', strokeWidth: 1.5 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isCharToChar ? EDGE_COLOR.character : sourceIsLoc || targetIsLoc ? EDGE_COLOR.location : EDGE_COLOR.axiom,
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
              label: '相关地点',
              style: { stroke: EDGE_COLOR.location, strokeDasharray: '4,4', strokeWidth: 1.5 },
              markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR.location },
              ...EDGE_LABEL,
            });
          }
        }
      });
    });

    // (3) 来自人物约束的规则关联 (character.constraints)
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
                label: '遵循规则',
                style: { stroke: EDGE_COLOR.axiom, strokeDasharray: '5,5', strokeWidth: 1.5 },
                markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR.axiom },
                ...EDGE_LABEL,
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
    <Dialog
      open={isGraphModalOpen}
      onClose={closeGraph}
      size="full"
      padded={false}
      className="select-none overscroll-contain"
      title="人物关系图"
      description={
        <span className="tabular-nums">
          《{currentProject?.name || '当前作品'}》 · {characters.length} 个人物 · {locations.length} 个地点 · {currentProject?.axioms?.length || 0} 条规则 · {edges.length} 条关联
        </span>
      }
      headerExtra={
        <div className="mr-2 flex items-center gap-3 text-[11px]">
          {edges.length === 0 && (characters.length > 0 || locations.length > 0) && (
            <span className="rounded-md bg-[var(--warning-soft)] px-3 py-1.5 text-[var(--warning-ink)]">
              这本书还没有记录人物关系
            </span>
          )}
          <span className="flex items-center gap-2 text-[var(--label-tertiary)]">
            <span>拖动卡片调整位置</span>
            <span aria-hidden="true">·</span>
            <span>滚轮缩放</span>
          </span>
        </div>
      }
    >
      {/* ReactFlow 画布主区域 */}
      <div className="relative mx-8 mb-8 mt-6 min-h-0 flex-1 overflow-hidden rounded-lg bg-[var(--fill-quaternary)]">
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
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            className="[&_circle]:fill-[var(--label-tertiary)] [&_circle]:opacity-40"
          />
          <Controls />
          <MiniMap
            nodeClassName={(node) => {
              if (node.type === 'characterNode') return 'fill-[var(--character-ink)]';
              if (node.type === 'locationNode') return 'fill-[var(--world-ink)]';
              return 'fill-[var(--story-ink)]';
            }}
            className="!overflow-hidden !rounded-lg !border-0 !bg-[var(--surface)] !shadow-overlay [&_path]:fill-[var(--scrim)]"
          />
        </ReactFlow>
      </div>
    </Dialog>
  );
};
