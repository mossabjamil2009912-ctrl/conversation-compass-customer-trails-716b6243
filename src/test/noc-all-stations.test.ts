import { expect, it, vi } from "vitest";
import { loadNoc } from "@/lib/noc.server";

const state = vi.hoisted(() => ({ activeFiltered: false }));
vi.mock("@/lib/db.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: (column: string) => { if (column === "active") state.activeFiltered = true; return q; },
        order: () => q,
        in: () => q,
        is: () => q,
        limit: () => table === "monitored_systems" ? Promise.resolve({ data: [
          { id: "inactive", customer_name: "Stopped", station_id: "one", brand: "deye", last_seen_at: null },
        ], error: null }) : table === "system_readings" ? q : Promise.resolve({ data: [], error: null }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
      };
      return q;
    },
  },
}));

it("loads stations without an active-only filter and retains stations with no readings", async () => {
  const snapshot = await loadNoc();
  expect(state.activeFiltered).toBe(false);
  expect(snapshot.stations).toHaveLength(1);
  expect(snapshot.stations[0]?.id).toBe("inactive");
  expect(snapshot.stations[0]?.reading).toBeNull();
});