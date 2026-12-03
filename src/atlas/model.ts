import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { arrangeMap } from "./layout";

export const NODE_TYPES = [
  { value: "idea", label: "فكرة" },
  { value: "concept", label: "مفهوم" },
  { value: "question", label: "سؤال" },
  { value: "book", label: "كتاب" },
  { value: "person", label: "شخص" },
  { value: "project", label: "مشروع" },
  { value: "goal", label: "هدف" },
  { value: "quote", label: "اقتباس" },
  { value: "problem", label: "مشكلة" },
  { value: "resource", label: "مصدر" },
  { value: "custom", label: "مخصص" },
] as const;
export type ConceptType = (typeof NODE_TYPES)[number]["value"];

export const NODE_COLORS = [
  "#1e3a8a", "#2563eb", "#0f766e", "#15803d", "#b45309", "#b91c1c", "#9d174d", "#475569",
];

export const RELATION_PRESETS = [
  "يؤدي إلى", "يسبب", "يناقض", "يدعم", "جزء من", "مستوحى من", "يعتمد على", "مرتبط بـ",
];
export const DEFAULT_RELATION = "مرتبط بـ";
export const EDGE_COLORS = ["#64748b", "#2563eb", "#15803d", "#b91c1c", "#b45309"];

export type ConceptData = {
  title: string;
  description: string;
  type: ConceptType;
  customType: string;
  color: string;
  url: string;
  createdAt: number;
  updatedAt: number;
};
export type RelationData = { label: string; color: string; route?: { points: { x: number; y: number }[]; label: { x: number; y: number }; source: { x: number; y: number }; target: { x: number; y: number } } };
export type ConceptNode = Node<ConceptData, "concept">;
export type RelationEdge = Edge<RelationData, "relation">;

export type AtlasMap = {
  id: string;
  title: string;
  nodes: ConceptNode[];
  edges: RelationEdge[];
  createdAt: number;
  updatedAt: number;
};
export type AtlasStore = { version: 1; currentId: string; maps: AtlasMap[] };

export const STORAGE_KEY = "concept-atlas:v1";
export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 36);

export const typeLabel = (d: ConceptData) =>
  d.type === "custom" && d.customType.trim()
    ? d.customType.trim()
    : NODE_TYPES.find((t) => t.value === d.type)?.label ?? "فكرة";

const str = (v: unknown, fb = "") => (typeof v === "string" ? v : fb);
const num = (v: unknown, fb = 0) => (typeof v === "number" && isFinite(v) ? v : fb);
const isObj = (v: unknown): v is any => !!v && typeof v === "object";

export function makeNode(partial: Partial<ConceptData>, position: { x: number; y: number }, id = uid()): ConceptNode {
  const now = Date.now();
  return {
    id,
    type: "concept",
    position,
    data: {
      title: "", description: "", type: "idea", customType: "", color: NODE_COLORS[0]!, url: "",
      createdAt: now, updatedAt: now, ...partial,
    },
  };
}

export function makeEdge(source: string, target: string, label = DEFAULT_RELATION, color = EDGE_COLORS[0]!, extra: Partial<RelationEdge> = {}): RelationEdge {
  return {
    id: uid(),
    type: "relation",
    source,
    target,
    sourceHandle: extra.sourceHandle ?? null,
    targetHandle: extra.targetHandle ?? null,
    data: { label, color },
    markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
    ...(extra.id ? { id: extra.id } : {}),
  };
}

export function withMarker(e: RelationEdge): RelationEdge {
  const color = e.data?.color ?? EDGE_COLORS[0]!;
  return { ...e, markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 } };
}

function sanitizeNode(raw: unknown): ConceptNode | null {
  if (!isObj(raw) || typeof raw.id !== "string" || !raw.id) return null;
  const d = isObj(raw.data) ? raw.data : {};
  const t = NODE_TYPES.some((x) => x.value === d.type) ? (d.type as ConceptType) : "idea";
  const p = isObj(raw.position) ? raw.position : {};
  return makeNode(
    {
      title: str(d.title, "بدون عنوان").slice(0, 300),
      description: str(d.description).slice(0, 5000),
      type: t,
      customType: str(d.customType).slice(0, 60),
      color: /^#[0-9a-f]{6}$/i.test(str(d.color)) ? d.color : NODE_COLORS[0]!,
      url: str(d.url).slice(0, 2000),
      createdAt: num(d.createdAt, Date.now()),
      updatedAt: num(d.updatedAt, Date.now()),
    },
    { x: num(p.x), y: num(p.y) },
    raw.id,
  );
}

function sanitizeEdge(raw: unknown, ids: Set<string>): RelationEdge | null {
  if (!isObj(raw) || typeof raw.id !== "string") return null;
  if (!ids.has(raw.source) || !ids.has(raw.target) || raw.source === raw.target) return null;
  const d = isObj(raw.data) ? raw.data : {};
  const color = /^#[0-9a-f]{6}$/i.test(str(d.color)) ? d.color : EDGE_COLORS[0]!;
  return makeEdge(raw.source, raw.target, str(d.label ?? raw.label, DEFAULT_RELATION).slice(0, 80), color, {
    id: raw.id,
    sourceHandle: typeof raw.sourceHandle === "string" ? raw.sourceHandle : null,
    targetHandle: typeof raw.targetHandle === "string" ? raw.targetHandle : null,
  });
}

export function sanitizeMap(raw: unknown): AtlasMap | null {
  if (!isObj(raw) || !Array.isArray(raw.nodes)) return null;
  const nodes = raw.nodes.map(sanitizeNode).filter(Boolean) as ConceptNode[];
  const uniq = new Map(nodes.map((n) => [n.id, n]));
  const ids = new Set(uniq.keys());
  const seen = new Set<string>();
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .map((e: unknown) => sanitizeEdge(e, ids))
    .filter((e: RelationEdge | null): e is RelationEdge => {
      if (!e || seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    title: str(raw.title, "خريطة بدون عنوان").slice(0, 120) || "خريطة بدون عنوان",
    nodes: [...uniq.values()],
    edges,
    createdAt: num(raw.createdAt, Date.now()),
    updatedAt: num(raw.updatedAt, Date.now()),
  };
}

export const cleanNodes = (nodes: ConceptNode[]) =>
  nodes.map(({ id, type, position, data }) => ({ id, type, position: { x: Math.round(position.x), y: Math.round(position.y) }, data }));
export const cleanEdges = (edges: RelationEdge[]) =>
  edges.map(({ id, type, source, target, sourceHandle, targetHandle, data }) => ({ id, type, source, target, sourceHandle, targetHandle, data }));

export function blankMap(title = "خريطة جديدة"): AtlasMap {
  const now = Date.now();
  return { id: uid(), title, nodes: [], edges: [], createdAt: now, updatedAt: now };
}

export function demoMap(): AtlasMap {
  const m = blankMap("مثال: الحرية والمسؤولية");
  const freedom = makeNode({ title: "الحرية", type: "concept", color: "#1e3a8a", description: "القدرة على التصرف والاختيار دون إكراه." }, { x: 0, y: 0 });
  const resp = makeNode({ title: "المسؤولية", type: "concept", color: "#0f766e", description: "تحمّل نتائج الأفعال والقرارات." }, { x: 420, y: 40 });
  const choice = makeNode({ title: "الاختيار", type: "idea", color: "#2563eb", description: "اللحظة التي تتحول فيها الحرية إلى فعل." }, { x: 200, y: -230 });
  const society = makeNode({ title: "المجتمع", type: "concept", color: "#b45309", description: "الإطار الذي تتقاطع فيه حريات الأفراد." }, { x: 200, y: 280 });
  const values = makeNode({ title: "القيم الشخصية", type: "goal", color: "#9d174d", description: "المبادئ التي توجه اختياراتنا." }, { x: -360, y: 120 });
  const q = makeNode({ title: "هل الحرية المطلقة ممكنة؟", type: "question", color: "#475569" }, { x: -340, y: -200 });
  m.nodes = [freedom, resp, choice, society, values, q];
  m.edges = [
    makeEdge(freedom.id, choice.id, "يؤدي إلى", "#2563eb"),
    makeEdge(choice.id, resp.id, "يسبب", "#15803d"),
    makeEdge(resp.id, freedom.id, "يدعم", "#15803d"),
    makeEdge(society.id, freedom.id, "يقيّد", "#b91c1c"),
    makeEdge(society.id, resp.id, "يعتمد على"),
    makeEdge(values.id, choice.id, "يوجّه", "#2563eb"),
    makeEdge(values.id, society.id, "مستوحى من"),
    makeEdge(q.id, freedom.id, "يتساءل عن", "#b45309"),
  ];
  return { ...m, ...arrangeMap(m.nodes, m.edges) };
}

export function loadStore(): AtlasStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const maps = (Array.isArray(parsed?.maps) ? parsed.maps : []).map(sanitizeMap).filter(Boolean) as AtlasMap[];
      if (maps.length) {
        const currentId = maps.some((m) => m.id === parsed.currentId) ? parsed.currentId : maps[0]!.id;
        return { version: 1, currentId, maps };
      }
    }
  } catch {
    /* corrupted storage: fall through to a fresh store */
  }
  const d = demoMap();
  return { version: 1, currentId: d.id, maps: [d] };
}

export function serializeStore(store: AtlasStore) {
  return JSON.stringify({
    version: 1,
    currentId: store.currentId,
    maps: store.maps.map((m) => ({ ...m, nodes: cleanNodes(m.nodes), edges: cleanEdges(m.edges) })),
  });
}
