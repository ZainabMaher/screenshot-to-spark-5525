import { describe, expect, it } from "vitest";
import {
  blankMap,
  loadStore,
  makeNode,
  moveMapToTrash,
  purgeMapFromTrash,
  restoreMapFromTrash,
  serializeStore,
  STORAGE_KEY,
  type AtlasMap,
  type AtlasStore,
} from "@/atlas/model";

function storeWithTwoMaps() {
  const first = { ...blankMap("الخريطة الأولى"), id: "first" };
  first.nodes = [makeNode({ title: "فكرة محفوظة" }, { x: 10, y: 20 })];
  const second = { ...blankMap("الخريطة الثانية"), id: "second" };
  const store: AtlasStore = { version: 2, currentId: first.id, maps: [first, second], trash: [] };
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

    expect(parsed.version).toBe(2);
    expect(parsed.trash[0]?.id).toBe(first.id);
    expect(parsed.trash[0]?.nodes).toHaveLength(1);
  });

  it("يفتح بيانات الإصدار السابق ويضيف سلة فارغة دون حذف الخرائط", () => {
    const { first, second, store } = storeWithTwoMaps();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, currentId: store.currentId, maps: store.maps }));

    const result = loadStore();

    expect(result.version).toBe(2);
    expect(result.currentId).toBe(first.id);
    expect(result.maps.map((m) => m.id)).toEqual([first.id, second.id]);
    expect(result.trash).toEqual([]);
    localStorage.removeItem(STORAGE_KEY);
  });
});
