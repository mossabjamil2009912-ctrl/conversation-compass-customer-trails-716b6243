import { afterEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/lib/import-cron-auth.server", () => ({ authenticateCronRequest: auth.verify }));
import { Route } from "@/routes/api/public/jobs/github-backup";
const handler = (Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } }).server.handlers.POST;
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });
it("authenticates before inspecting configuration or exporting data", async () => {
  auth.verify.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
  const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
  expect((await handler({ request: new Request("https://new-actes.example.com/api/public/jobs/github-backup", { method: "POST" }) })).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
});
it("does not contact the old repository when the destination is missing", async () => {
  auth.verify.mockResolvedValue(null); vi.stubEnv("GITHUB_BACKUP_REPO", "");
  const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
  expect((await handler({ request: new Request("https://new-actes.example.com/api/public/jobs/github-backup", { method: "POST" }) })).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});
it("refuses a public repository before reading or sending private application data", async () => {
  auth.verify.mockResolvedValue(null);
  vi.stubEnv("GITHUB_BACKUP_REPO", "approved-owner/approved-backup");
  vi.stubEnv("GITHUB_API_KEY", "test-only-not-real"); vi.stubEnv("LOVABLE_API_KEY", "test-only-not-real");
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ private: false }), { status: 200 })); vi.stubGlobal("fetch", fetch);
  expect((await handler({ request: new Request("https://new-actes.example.com/api/public/jobs/github-backup", { method: "POST" }) })).status).toBe(503);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0]?.[0]).toBe("https://connector-gateway.lovable.dev/github/repos/approved-owner/approved-backup");
});
