import dagre from "@dagrejs/dagre";
import type { ConceptNode, RelationEdge } from "./model";

export const NODE_WIDTH = 240;
export const NODE_HEIGHT = 140;

export function duplicatePosition(node: ConceptNode, nodes: ConceptNode[]) {
  const position = { x: node.position.x + 280, y: node.position.y };
  while (nodes.some((n) => Math.abs(n.position.x - position.x) < 260 && Math.abs(n.position.y - position.y) < (n.measured?.height ?? NODE_HEIGHT) + 20)) {
    position.x += 280;
  }
  return position;
}

export function arrangeMap(nodes: ConceptNode[], edges: RelationEdge[]) {
  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({ rankdir: "TB", nodesep: 100, ranksep: 150, edgesep: 50, marginx: 60, marginy: 60 });
  graph.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => graph.setNode(n.id, { width: NODE_WIDTH, height: n.measured?.height ?? NODE_HEIGHT }));
  edges.forEach((e) => {
    if (graph.hasNode(e.source) && graph.hasNode(e.target)) graph.setEdge(e.source, e.target, { width: 100, height: 30, labelpos: "c" }, e.id);
  });
  dagre.layout(graph);
  const arrangedNodes = nodes.map((n) => {
    const p = graph.node(n.id);
    return { ...n, position: { x: p.x - p.width / 2, y: p.y - p.height / 2 } };
  });
  const side = (point: { x: number; y: number }, n: { x: number; y: number; width: number; height: number }) =>
    Math.abs((point.x - n.x) / n.width) > Math.abs((point.y - n.y) / n.height)
      ? (point.x > n.x ? "right" : "left") : (point.y > n.y ? "bottom" : "top");
  const arrangedEdges = edges.map((e) => {
    const route = graph.edge({ v: e.source, w: e.target, name: e.id });
    const first = route?.points?.[0];
    const last = route?.points?.at(-1);
    const source = arrangedNodes.find((n) => n.id === e.source);
    const target = arrangedNodes.find((n) => n.id === e.target);
    if (!first || !last || !source || !target || !e.data) return e;
    return { ...e, sourceHandle: side(first, graph.node(e.source)), targetHandle: side(last, graph.node(e.target)),
      data: { ...e.data, route: { points: route.points.slice(1, -1), label: { x: route.x, y: route.y }, source: source.position, target: target.position } } };
  });
  return { nodes: arrangedNodes, edges: arrangedEdges };
}