import { describe, expect, it } from "vitest";
import { makeEdge, makeNode, type ConceptNode, type RelationEdge } from "@/atlas/model";
import {
  buildStudyCards,
  calculateStreak,
  emptyStudyStore,
  getDueCards,
  getStudyStats,
  isDueToday,
  localDayKey,
  presentationOrder,
  recordReview,
  REVIEW_INTERVALS_DAYS,
  sanitizeStudyStore,
} from "@/atlas/study";

const NOW = new Date(2026, 11, 7, 10, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

function graph() {
  const center = { ...makeNode({ title: "الحرية", description: "القدرة على الاختيار" }, { x: 0, y: 0 }), id: "center" };
  const choice = { ...makeNode({ title: "الاختيار" }, { x: -300, y: 0 }), id: "choice" };
  const responsibility = { ...makeNode({ title: "المسؤولية" }, { x: -300, y: 200 }), id: "responsibility" };
  const isolated = { ...makeNode({ title: "القيم", description: "مبادئ توجه الاختيار" }, { x: 400, y: 400 }), id: "isolated" };
  const nodes = [choice, center, responsibility, isolated];
  const edges = [
    { ...makeEdge(center.id, choice.id, "يؤدي إلى"), id: "edge-choice" },
    { ...makeEdge(center.id, responsibility.id, "تتطلب"), id: "edge-responsibility" },
  ];
  return { center, choice, responsibility, isolated, nodes, edges };
}

describe("توليد وضع الدراسة من بنية الخريطة", () => {
  it("يبدأ العرض بالعقدة المركزية ثم يتدرج عبر فروعها ولا يسقط العقد المنفصلة", () => {
    const { nodes, edges } = graph();

    expect(presentationOrder(nodes, edges)).toEqual(["center", "choice", "responsibility", "isolated"]);
  });

  it("ينشئ بطاقة لكل عقدة بإجابات مستمدة فقط من العلاقات والأوصاف", () => {
    const { nodes, edges } = graph();

    const cards = buildStudyCards(nodes, edges);

    expect(cards).toHaveLength(4);
    expect(cards.find((card) => card.nodeId === "center")).toMatchObject({
      question: "ما اسم المفهوم المتصل بـ«الحرية» بعلاقة «يؤدي إلى»؟",
      answer: "الاختيار",
    });
    expect(cards.find((card) => card.nodeId === "choice")).toMatchObject({
      question: "ما العلاقة بين «الحرية» و«الاختيار»؟",
      answer: "يؤدي إلى",
    });
    expect(cards.find((card) => card.nodeId === "isolated")?.answer).toBe("مبادئ توجه الاختيار");
  });

  it("يتجاهل العلاقات التي تشير إلى عقد غير موجودة", () => {
    const node = { ...makeNode({ title: "مفهوم", description: "وصف" }, { x: 0, y: 0 }), id: "node" };
    const broken = { ...makeEdge("node", "missing", "مكسورة"), id: "broken" };

    const cards = buildStudyCards([node], [broken]);

    expect(cards[0]?.answer).toBe("وصف");
  });
});

describe("جدول التكرار المتباعد", () => {
  it("يؤجل الإجابات الصحيحة بالتتابع: يوم ثم 3 أيام ثم أسبوع ثم أسبوعان", () => {
    let store = emptyStudyStore();
    let at = NOW;

    REVIEW_INTERVALS_DAYS.forEach((days) => {
      store = recordReview(store, "map", "node", true, at);
      expect(store.maps["map"]?.["node"]?.dueAt).toBe(at + days * DAY);
      at += DAY;
    });
    store = recordReview(store, "map", "node", true, at);
    expect(store.maps["map"]?.["node"]?.dueAt).toBe(at + 14 * DAY);
    expect(store.maps["map"]?.["node"]?.reviewCount).toBe(5);
  });

  it("يعيد «لم أعرف» البطاقة إلى الغد ويعيد التدرج من البداية", () => {
    let store = recordReview(emptyStudyStore(), "map", "node", true, NOW);
    store = recordReview(store, "map", "node", true, NOW + DAY);

    store = recordReview(store, "map", "node", false, NOW + 2 * DAY);

    expect(store.maps["map"]?.["node"]?.dueAt).toBe(NOW + 3 * DAY);
    expect(store.maps["map"]?.["node"]?.stage).toBe(0);
    store = recordReview(store, "map", "node", true, NOW + 3 * DAY);
    expect(store.maps["map"]?.["node"]?.dueAt).toBe(NOW + 4 * DAY);
  });

  it("يعتبر البطاقات الجديدة والمتأخرة مستحقة اليوم ويستبعد المواعيد المستقبلية", () => {
    const { nodes, edges } = graph();
    const cards = buildStudyCards(nodes, edges);
    let store = recordReview(emptyStudyStore(), "map", "center", true, NOW);
    store = recordReview(store, "map", "choice", false, NOW - 3 * DAY);

    expect(isDueToday(undefined, NOW)).toBe(true);
    expect(getDueCards(cards, store, "map", NOW).map((card) => card.nodeId)).toEqual(["choice", "responsibility", "isolated"]);
    const stats = getStudyStats(cards, store, "map", NOW);
    expect(stats.dueToday).toBe(3);
    expect(stats.reviewed).toBe(2);
    expect(stats.totalReviews).toBe(2);
  });

  it("يحسب أيام المراجعة المتتالية دون تكرار اليوم نفسه", () => {
    const today = localDayKey(NOW);
    const yesterday = localDayKey(NOW - DAY);

    expect(calculateStreak([today, today, yesterday], NOW)).toBe(2);
    expect(calculateStreak([yesterday], NOW)).toBe(1);
    expect(calculateStreak([localDayKey(NOW - 2 * DAY)], NOW)).toBe(0);
  });

  it("يحتفظ بسجل مراجعة كل خريطة بصورة مستقلة", () => {
    const store = recordReview(emptyStudyStore(), "first", "node", true, NOW);

    expect(store.maps["first"]?.["node"]?.reviewCount).toBe(1);
    expect(store.maps["second"]).toBeUndefined();
    expect(store.version).toBe(1);
  });

  it("يتجاهل بيانات المراجعة التالفة دون التأثير على فتح التطبيق", () => {
    const result = sanitizeStudyStore({ maps: { map: { node: { stage: 99, dueAt: "bad", reviewCount: 2, knownCount: 8 } } }, reviewDays: ["bad"] });

    expect(result.maps["map"]?.["node"]).toMatchObject({ stage: 4, dueAt: 0, reviewCount: 2, knownCount: 2 });
    expect(result.reviewDays).toEqual([]);
  });
});
