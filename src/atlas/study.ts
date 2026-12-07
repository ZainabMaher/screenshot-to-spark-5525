import { DEFAULT_RELATION, typeLabel, type ConceptNode, type RelationEdge } from "./model";

export const STUDY_STORAGE_KEY = "concept-atlas:study:v1";
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewEntry = {
  stage: number;
  dueAt: number;
  reviewCount: number;
  knownCount: number;
  lastReviewedAt: number | null;
};

export type StudyStore = {
  version: 1;
  maps: Record<string, Record<string, ReviewEntry>>;
  reviewDays: string[];
};

export type StudyCard = {
  id: string;
  nodeId: string;
  nodeTitle: string;
  question: string;
  answer: string;
};

export type StudyStats = {
  dueToday: number;
  reviewed: number;
  totalReviews: number;
  knownReviews: number;
  streak: number;
};

export const emptyStudyStore = (): StudyStore => ({ version: 1, maps: {}, reviewDays: [] });

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const nonNegativeInteger = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

function sanitizeReview(value: unknown): ReviewEntry | null {
  if (!isObject(value)) return null;
  const reviewCount = nonNegativeInteger(value["reviewCount"]);
  const rawLastReviewedAt = value["lastReviewedAt"];
  const lastReviewedAt = typeof rawLastReviewedAt === "number" && Number.isFinite(rawLastReviewedAt)
    ? rawLastReviewedAt
    : null;
  return {
    stage: Math.min(nonNegativeInteger(value["stage"]), REVIEW_INTERVALS_DAYS.length),
    dueAt: nonNegativeInteger(value["dueAt"]),
    reviewCount,
    knownCount: Math.min(nonNegativeInteger(value["knownCount"]), reviewCount),
    lastReviewedAt,
  };
}

export function sanitizeStudyStore(value: unknown): StudyStore {
  if (!isObject(value)) return emptyStudyStore();
  const maps: Record<string, Record<string, ReviewEntry>> = Object.create(null) as Record<string, Record<string, ReviewEntry>>;
  const rawMaps = value["maps"];
  if (isObject(rawMaps)) {
    for (const [mapId, rawCards] of Object.entries(rawMaps)) {
      if (!isObject(rawCards)) continue;
      const cards: Record<string, ReviewEntry> = Object.create(null) as Record<string, ReviewEntry>;
      for (const [nodeId, rawReview] of Object.entries(rawCards)) {
        const review = sanitizeReview(rawReview);
        if (review) cards[nodeId] = review;
      }
      maps[mapId] = cards;
    }
  }
  const rawReviewDays = value["reviewDays"];
  const reviewDays = Array.isArray(rawReviewDays)
    ? [...new Set(rawReviewDays.filter((day): day is string => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)))].sort()
    : [];
  return { version: 1, maps, reviewDays };
}

export function loadStudyStore(): StudyStore {
  try {
    const raw = localStorage.getItem(STUDY_STORAGE_KEY);
    return raw ? sanitizeStudyStore(JSON.parse(raw)) : emptyStudyStore();
  } catch {
    return emptyStudyStore();
  }
}

export function saveStudyStore(store: StudyStore): boolean {
  try {
    localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function localDayKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function endOfToday(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export function startOfToday(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function recordReview(
  store: StudyStore,
  mapId: string,
  nodeId: string,
  known: boolean,
  now = Date.now(),
): StudyStore {
  const previous = store.maps[mapId]?.[nodeId];
  const previousStage = previous?.stage ?? 0;
  const intervalIndex = known ? Math.min(previousStage, REVIEW_INTERVALS_DAYS.length - 1) : 0;
  const interval = REVIEW_INTERVALS_DAYS[intervalIndex]!;
  const review: ReviewEntry = {
    stage: known ? Math.min(previousStage + 1, REVIEW_INTERVALS_DAYS.length) : 0,
    dueAt: now + interval * DAY_MS,
    reviewCount: (previous?.reviewCount ?? 0) + 1,
    knownCount: (previous?.knownCount ?? 0) + (known ? 1 : 0),
    lastReviewedAt: now,
  };
  const today = localDayKey(now);
  return {
    version: 1,
    maps: {
      ...store.maps,
      [mapId]: { ...store.maps[mapId], [nodeId]: review },
    },
    reviewDays: store.reviewDays.includes(today) ? store.reviewDays : [...store.reviewDays, today].sort(),
  };
}

export function isDueToday(review: ReviewEntry | undefined, now = Date.now()): boolean {
  return !review || review.dueAt <= endOfToday(now);
}

export function calculateStreak(reviewDays: string[], now = Date.now()): number {
  const days = new Set(reviewDays);
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  if (!days.has(localDayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(localDayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getStudyStats(
  cards: StudyCard[],
  store: StudyStore,
  mapId: string,
  now = Date.now(),
): StudyStats {
  const reviews = store.maps[mapId] ?? {};
  const entries = cards.map((card) => reviews[card.nodeId]).filter((entry): entry is ReviewEntry => !!entry);
  return {
    dueToday: cards.filter((card) => isDueToday(reviews[card.nodeId], now)).length,
    reviewed: entries.filter((entry) => entry.reviewCount > 0).length,
    totalReviews: entries.reduce((total, entry) => total + entry.reviewCount, 0),
    knownReviews: entries.reduce((total, entry) => total + entry.knownCount, 0),
    streak: calculateStreak(store.reviewDays, now),
  };
}

export function getDueCards(cards: StudyCard[], store: StudyStore, mapId: string, now = Date.now()): StudyCard[] {
  const reviews = store.maps[mapId] ?? {};
  return cards.filter((card) => isDueToday(reviews[card.nodeId], now));
}

export function presentationOrder(nodes: ConceptNode[], edges: RelationEdge[]): string[] {
  const ids = new Set(nodes.map((node) => node.id));
  const adjacency = new Map<string, string[]>(nodes.map((node) => [node.id, []]));
  const incoming = new Map<string, number>(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, number>(nodes.map((node) => [node.id, 0]));
  for (const edge of edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) continue;
    adjacency.get(edge.source)!.push(edge.target);
    adjacency.get(edge.target)!.push(edge.source);
    outgoing.set(edge.source, (outgoing.get(edge.source) ?? 0) + 1);
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
  }
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const centrality = (a: string, b: string) => {
    const nodeA = byId.get(a)!;
    const nodeB = byId.get(b)!;
    const degreeA = adjacency.get(a)?.length ?? 0;
    const degreeB = adjacency.get(b)?.length ?? 0;
    if (degreeA !== degreeB) return degreeB - degreeA;
    const rootA = (incoming.get(a) ?? 0) === 0 ? 1 : 0;
    const rootB = (incoming.get(b) ?? 0) === 0 ? 1 : 0;
    if (rootA !== rootB) return rootB - rootA;
    if (nodeA.data.createdAt !== nodeB.data.createdAt) return nodeA.data.createdAt - nodeB.data.createdAt;
    return nodeB.position.x - nodeA.position.x;
  };
  const visited = new Set<string>();
  const result: string[] = [];
  const remaining = [...ids];
  while (remaining.length) {
    remaining.sort(centrality);
    const start = remaining.shift()!;
    if (visited.has(start)) continue;
    const queue = [start];
    visited.add(start);
    while (queue.length) {
      const id = queue.shift()!;
      result.push(id);
      const neighbors = [...new Set(adjacency.get(id) ?? [])].filter((neighbor) => !visited.has(neighbor));
      neighbors.sort((a, b) => {
        const directionA = edges.some((edge) => edge.source === id && edge.target === a) ? 0 : 1;
        const directionB = edges.some((edge) => edge.source === id && edge.target === b) ? 0 : 1;
        if (directionA !== directionB) return directionA - directionB;
        const nodeA = byId.get(a)!;
        const nodeB = byId.get(b)!;
        if (nodeA.position.x !== nodeB.position.x) return nodeB.position.x - nodeA.position.x;
        return nodeA.position.y - nodeB.position.y;
      });
      for (const neighbor of neighbors) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }
  return result;
}

export function buildStudyCards(nodes: ConceptNode[], edges: RelationEdge[]): StudyCard[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return presentationOrder(nodes, edges).map((nodeId) => {
    const node = byId.get(nodeId)!;
    const title = node.data.title.trim() || "بدون عنوان";
    const outgoing = edges.find((edge) => edge.source === nodeId && byId.has(edge.target));
    const incoming = edges.find((edge) => edge.target === nodeId && byId.has(edge.source));
    let question: string;
    let answer: string;
    if (outgoing) {
      const target = byId.get(outgoing.target)!;
      question = `ما اسم المفهوم المتصل بـ«${title}» بعلاقة «${outgoing.data?.label || DEFAULT_RELATION}»؟`;
      answer = target.data.title.trim() || "بدون عنوان";
    } else if (incoming) {
      const source = byId.get(incoming.source)!;
      question = `ما العلاقة بين «${source.data.title.trim() || "بدون عنوان"}» و«${title}»؟`;
      answer = incoming.data?.label || DEFAULT_RELATION;
    } else if (node.data.description.trim()) {
      question = `ما وصف «${title}»؟`;
      answer = node.data.description.trim();
    } else {
      question = `ما نوع «${title}»؟`;
      answer = typeLabel(node.data);
    }
    return { id: nodeId, nodeId, nodeTitle: title, question, answer };
  });
}
