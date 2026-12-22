import { describe, expect, it } from "vitest";
import { nocWorkingPages } from "@/lib/noc";

describe("nocWorkingPages", () => {
  it("preserves explicitly hidden cards regardless of station status", () => {
    const rows = [{ fresh: false, state: "offline", hidden: true }, { fresh: false, state: "offline" }];
    expect(nocWorkingPages(rows).flat()).toEqual([rows[1]]);
  });
  it.each([3, 4, 5, 6])("groups all working stations by the selected count %i", (count) => {
    const rows = Array.from({ length: 13 }, (_, id) => ({ id, fresh: false, state: "ok" }));
    const pages = nocWorkingPages(rows, count);
    expect(pages[0]).toHaveLength(count);
    expect(pages).toHaveLength(Math.ceil(rows.length / count));
    expect(pages.flat()).toEqual(rows);
    expect(pages.every((page) => page.length <= count)).toBe(true);
  });
  it("includes working, stopped, alert and missing-reading stations", () => {
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => ({ id: `w${i}`, fresh: true, state: "ok" })),
      { id: "stopped", fresh: true, state: "offline" },
      { id: "stale", fresh: false, state: "ok" },
      { id: "missing", fresh: false, state: "offline" },
      { id: "alert", fresh: true, state: "alert" },
    ];
    const pages = nocWorkingPages(rows);
    expect(pages.map((p) => p.length)).toEqual([4, 4, 2]);
    expect(pages.flat()).toEqual(rows);
  });
  it("splits every working station into groups of four without duplicates", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: i, fresh: true, state: "ok" }));
    const pages = nocWorkingPages(rows);
    expect(pages.map((p) => p.length)).toEqual([4, 4, 2]);
    expect(pages.flat()).toEqual(rows);
  });
});
