import { describe, expect, it } from "vitest";
import {
  blankMap,
  loadStore,
  makeNode,
  moveMapToTrash,
  purgeMapFromTrash,
  restoreMapFromTrash,
  serializeStore,
  sanitizeMap,
  STORAGE_KEY,
  NODE_TYPES,
  TYPE_COLORS,
  type AtlasMap,
  type AtlasStore,
} from "@/atlas/model";

function storeWithTwoMaps() {
  const first = { ...blankMap("الخريطة الأولى"), id: "first" };
  first.nodes = [makeNode({ title: "فكرة محفوظة" }, { x: 10, y: 20 })];
  const second = { ...blankMap("الخريطة الثانية"), id: "second" };
  const store: AtlasStore = { version: 3, currentId: first.id, maps: [first, second], trash: [] };
  return { first, second, store };
}

describe("سلة محذوفات أطلس المفاهيم", () => {
  it("ينقل الخريطة المحذوفة بمحتواها إلى السلة ويفتح خريطة أخرى", () => {
    const { first, second, store } = storeWithTwoMaps();

    const result = moveMapToTrash(store, first);

    expect(result.currentId).toBe(second.id);
    expect(result.maps.map((m) => m.id)).toEqual([second.id]);
    expect(result.trash).toHaveLength(1);
    expect(result.trash[0]?.nodes[0]?.data.title).toBe("فكرة محفوظة");
  });

  it("يعيد الخريطة من السلة إلى قائمة الخرائط دون فقدان محتواها", () => {
    const { first, store } = storeWithTwoMaps();
    const trashed = moveMapToTrash(store, first);

    const result = restoreMapFromTrash(trashed, first.id);

    expect(result).not.toBeNull();
    if (!result) throw new Error("Expected a restorable map");
    expect(result.store.currentId).toBe(first.id);
    expect(result.store.trash).toHaveLength(0);
    expect(result.store.maps.map((m) => m.id)).toEqual(["second", "first"]);
    expect(result.map.nodes[0]?.data.title).toBe("فكرة محفوظة");
  });

  it("يزيل الخريطة نهائيًا من السلة فقط ولا يحذف الخرائط النشطة", () => {
    const { first, second, store } = storeWithTwoMaps();
    const trashed = moveMapToTrash(store, first);

    const result = purgeMapFromTrash(trashed, first.id);

    expect(result.trash).toHaveLength(0);
    expect(result.maps.map((m) => m.id)).toEqual([second.id]);
  });

  it("يحفظ محتوى السلة داخل بيانات التخزين المحلي", () => {
    const { first, store } = storeWithTwoMaps();
    const trashed = moveMapToTrash(store, first);

    const parsed = JSON.parse(serializeStore(trashed)) as { version: number; trash: AtlasMap[] };

    expect(parsed.version).toBe(3);
    expect(parsed.trash[0]?.id).toBe(first.id);
    expect(parsed.trash[0]?.nodes).toHaveLength(1);
  });

  it("يفتح بيانات الإصدار السابق ويضيف سلة فارغة دون حذف الخرائط", () => {
    const { first, second, store } = storeWithTwoMaps();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, currentId: store.currentId, maps: store.maps }));

    const result = loadStore();

    expect(result.version).toBe(3);
    expect(result.currentId).toBe(first.id);
    expect(result.maps.map((m) => m.id)).toEqual([first.id, second.id]);
    expect(result.trash).toEqual([]);
    localStorage.removeItem(STORAGE_KEY);
  });
});

describe("ترحيل أنواع العقد إلى الإصدار الثالث", () => {
  const legacyNode = (id: string, type: string, color: string) => ({
    id,
    type: "concept",
    position: { x: 10, y: 20 },
    data: { title: `عقدة ${id}`, description: "وصف محفوظ", type, customType: "", color, url: "", createdAt: 1, updatedAt: 2 },
  });

  it.each([
    ["idea", "concept", "#2563eb", "#1e3a8a"],
    ["book", "resource", "#b45309", "#2563eb"],
    ["quote", "resource", "#b45309", "#2563eb"],
  ])("يرحّل النوع القديم %s إلى %s مع لونه الافتراضي الجديد", (oldType, newType, oldColor, newColor) => {
    const result = sanitizeMap({ id: "legacy", nodes: [legacyNode("node", oldType, oldColor)], edges: [] });

    expect(result?.nodes[0]?.data.type).toBe(newType);
    expect(result?.nodes[0]?.data.color).toBe(newColor);
  });

  it("يحمّل خريطة v2 كاملة بعقدها وعلاقاتها ويحفظ البيانات النصية", () => {
    const legacyMap = {
      id: "legacy-map",
      title: "خريطة قديمة",
      createdAt: 10,
      updatedAt: 20,
      nodes: [
        legacyNode("idea-node", "idea", "#2563eb"),
        legacyNode("book-node", "book", "#b45309"),
        legacyNode("person-node", "person", "#0f766e"),
      ],
      edges: [
        { id: "edge-1", type: "relation", source: "idea-node", target: "book-node", data: { label: "مستوحى من", color: "#64748b" } },
        { id: "edge-2", type: "relation", source: "person-node", target: "idea-node", data: { label: "يدعم", color: "#15803d" } },
      ],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, currentId: legacyMap.id, maps: [legacyMap], trash: [] }));

    try {
      const result = loadStore();

      expect(result.version).toBe(3);
      expect(result.currentId).toBe("legacy-map");
      expect(result.maps).toHaveLength(1);
      expect(result.maps[0]?.title).toBe("خريطة قديمة");
      expect(result.maps[0]?.nodes.map((node) => node.data.type)).toEqual(["concept", "resource", "person"]);
      expect(result.maps[0]?.nodes.map((node) => node.data.description)).toEqual(["وصف محفوظ", "وصف محفوظ", "وصف محفوظ"]);
      expect(result.maps[0]?.edges.map((edge) => edge.id)).toEqual(["edge-1", "edge-2"]);
      expect(result.maps[0]?.edges[0]?.data?.label).toBe("مستوحى من");
    } finally {
      localStorage.removeItem(STORAGE_KEY);
    }
  });

  it("يحصر الأنواع في ثمانية ويمنح كل نوع لونًا افتراضيًا فريدًا", () => {
    expect(NODE_TYPES).toHaveLength(8);
    expect(new Set(NODE_TYPES.map((type) => TYPE_COLORS[type.value])).size).toBe(8);
  });
});
