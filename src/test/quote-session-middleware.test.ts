import { beforeEach, expect, it, vi } from "vitest";
import { QUOTE_SESSION_HEADER, fetchWithQuoteSession } from "@/lib/quote-session-transport";

type Next = (options?: { fetch?: typeof fetchWithQuoteSession }) => Promise<{ result: string }>;
const state = vi.hoisted(() => ({
  client: null as null | ((options: { next: Next }) => Promise<{ result: string }>),
  server: null as null | ((options: { next: Next }) => Promise<{ result: string }>),
  sealed: "verified-test-seal",
  header: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({
    client: (handler: typeof state.client) => {
      state.client = handler;
      return { server: (handler: typeof state.server) => { state.server = handler; return {}; } };
    },
  }),
}));
vi.mock("@/lib/quote-access.server", () => ({ sealQuoteUserSession: async () => state.sealed }));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: state.header }));
import "@/lib/quote-session-middleware";

beforeEach(() => { state.header.mockClear(); state.sealed = "verified-test-seal"; });
it("uses encrypted-session transport for browser RPCs", async () => {
  const next = vi.fn(async () => ({ result: "ok" }));
  await state.client!({ next });
  expect(next).toHaveBeenCalledWith({ fetch: fetchWithQuoteSession });
});
it("refreshes the verified session after the handler has updated quote ownership", async () => {
  const next = async () => { state.sealed = "updated-ownership-seal"; return { result: "saved" }; };
  expect(await state.server!({ next })).toEqual({ result: "saved" });
  expect(state.header).toHaveBeenCalledWith(QUOTE_SESSION_HEADER, "updated-ownership-seal");
  expect(state.header).toHaveBeenCalledWith("Cache-Control", "private, no-store");
});
it("clears the transport when the server no longer exports a user session", async () => {
  state.sealed = "";
  await state.server!({ next: async () => ({ result: "signed out" }) });
  expect(state.header).toHaveBeenCalledWith(QUOTE_SESSION_HEADER, "");
});
