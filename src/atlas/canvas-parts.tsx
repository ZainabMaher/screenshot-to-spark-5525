import { memo } from "react";
import {
  BaseEdge, EdgeLabelRenderer, useReactFlow, Handle, Position, getBezierPath,
  type EdgeProps, type NodeProps,
} from "@xyflow/react";
import {
  Lightbulb, Shapes, HelpCircle, BookOpen, User, FolderKanban, Target, Quote,
  AlertTriangle, Link2, Sparkles, ExternalLink, type LucideIcon,
} from "lucide-react";
import { typeLabel, type ConceptNode, type ConceptType, type RelationEdge } from "./model";

export const TYPE_ICONS: Record<ConceptType, LucideIcon> = {
  idea: Lightbulb, concept: Shapes, question: HelpCircle, book: BookOpen, person: User,
  project: FolderKanban, goal: Target, quote: Quote, problem: AlertTriangle, resource: Link2, custom: Sparkles,
};

const sides = [Position.Top, Position.Right, Position.Bottom, Position.Left];

export const ConceptNodeView = memo(function ConceptNodeView({ data, selected }: NodeProps<ConceptNode>) {
  const Icon = TYPE_ICONS[data.type] ?? Sparkles;
  return (
    <div
      dir="rtl"
      className={`w-60 rounded-lg border bg-card text-card-foreground shadow-soft transition-shadow ${selected ? "ring-2 ring-highlight shadow-lift" : ""}`}
      style={{ borderTop: `4px solid ${data.color}` }}
    >
      {sides.map((p) => (
        <Handle key={p} id={p} type="source" position={p} />
      ))}
      <div className="px-4 py-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium" style={{ color: data.color }}>
          <Icon className="h-3.5 w-3.5" />
          <span>{typeLabel(data)}</span>
          {data.url && (
            <a href={data.url} target="_blank" rel="noreferrer" className="nodrag ms-auto text-muted-foreground hover:text-foreground" title="فتح الرابط">
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
        <div className="font-semibold leading-snug break-words">{data.title || "بدون عنوان"}</div>
        {data.description && (
          <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{data.description}</p>
        )}
      </div>
    </div>
  );
});

export function RelationEdgeView(props: EdgeProps<RelationEdge>) {
  const { setEdges, setNodes } = useReactFlow();
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, markerEnd } = props;
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const color = data?.color ?? "#64748b";
  return (
    <>
      <BaseEdge path={path} markerEnd={markerEnd ?? ""} style={{ stroke: color, strokeWidth: selected ? 2.5 : 1.6 }} interactionWidth={22} />
      <EdgeLabelRenderer>
        <div
          className={`nodrag nopan pointer-events-auto absolute rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium shadow-soft ${selected ? "ring-2 ring-highlight" : ""}`}
          onClick={() => {
            setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
            setEdges((es) => es.map((e) => ({ ...e, selected: e.id === id })));
          }}
          style={{ cursor: "pointer", transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, color, borderColor: color }}
        >
          {data?.label || "—"}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export const nodeTypes = { concept: ConceptNodeView };
export const edgeTypes = { relation: RelationEdgeView };
