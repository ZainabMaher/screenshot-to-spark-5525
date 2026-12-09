import { describe, expect, it } from "vitest";
import { MAP_TEMPLATES, mapFromTemplate } from "@/atlas/templates";
import { NODE_TYPES } from "@/atlas/model";

describe("map templates", () => {
  it("offers five templates", () => expect(MAP_TEMPLATES).toHaveLength(5));
  it("creates a new map with the expected node and edge counts", () => {
    const research = MAP_TEMPLATES.find((t) => t.id === "research")!;
    const map = mapFromTemplate(research);
    expect(map.title).toBe("خريطة بحث علمي");
    expect(map.nodes).toHaveLength(6);
    expect(map.edges).toHaveLength(6);
    expect(mapFromTemplate(research).id).not.toBe(map.id);
  });
  it("uses only the eight node types and valid edge endpoints", () => {
    for (const t of MAP_TEMPLATES) {
      const map = mapFromTemplate(t);
      expect(map.edges).toHaveLength(t.edges.length);
      const ids = new Set(map.nodes.map((n) => n.id));
      for (const n of map.nodes) expect(NODE_TYPES.some((x) => x.value === n.data.type)).toBe(true);
      for (const e of map.edges) expect(ids.has(e.source) && ids.has(e.target)).toBe(true);
    }
  });
});
