import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FRONTEND_URL, FRONTEND_ALIAS_HOSTS, deploymentFrontendUrl, outboundAppOrigin, resolveFrontendUrl } from "../lib/server-url-rules";
import { DEFAULT_SERVICE_URL, getServiceUrl, SERVICE_URL_KEY } from "../lib/manual-update";

const destination = "https://new-actes.example.com";
describe("Independent deployment addresses", () => {
  beforeEach(() => { localStorage.clear(); vi.stubGlobal("location", new URL(destination)); });
  afterEach(() => vi.unstubAllGlobals());
  it("has no old-project default and uses the current web deployment", () => {
    expect(DEFAULT_FRONTEND_URL).toBe("");
    expect(DEFAULT_SERVICE_URL).toBe("");
    expect(getServiceUrl()).toBe(destination);
    const currentPublished = "https://conversation-compass-customer-trails.lovable.app";
    vi.stubGlobal("location", new URL(currentPublished));
    expect(getServiceUrl()).toBe(currentPublished);
    expect(resolveFrontendUrl(null, currentPublished)).toBe(currentPublished);
  });
  it("repairs every saved source address to the destination", () => {
    for (const host of FRONTEND_ALIAS_HOSTS) {
      localStorage.setItem(SERVICE_URL_KEY, `https://${host}`);
      expect(getServiceUrl()).toBe(destination);
      expect(localStorage.getItem(SERVICE_URL_KEY)).toBe(destination);
      expect(resolveFrontendUrl(`https://${host}`, destination)).toBe(destination);
    }
  });
  it("preserves an explicitly configured independent service", () => {
    localStorage.setItem(SERVICE_URL_KEY, "https://custom.example.org");
    expect(getServiceUrl()).toBe("https://custom.example.org");
    expect(resolveFrontendUrl("https://custom.example.org", destination)).toBe("https://custom.example.org");
  });
  it("requires a configured destination instead of silently returning the old project", () => {
    expect(resolveFrontendUrl(null)).toBe("");
    expect(deploymentFrontendUrl("capacitor://localhost")).toBe("");
    vi.stubGlobal("location", new URL("capacitor://localhost"));
    expect(() => getServiceUrl()).toThrow("حدد رابط الخدمة");
    localStorage.setItem(SERVICE_URL_KEY, "https://custom.example.org");
    expect(getServiceUrl()).toBe("https://custom.example.org");
  });
  it("keeps previews local and resolves outbound links from the verified request or configuration", () => {
    const preview = "https://id-preview--example.lovable.app";
    expect(deploymentFrontendUrl(preview)).toBe(preview);
    expect(outboundAppOrigin(`${destination}/api/public/document`)).toBe(destination);
    expect(outboundAppOrigin(`${destination}/api/public/document`, "https://custom.example.org")).toBe("https://custom.example.org");
    expect(() => outboundAppOrigin(`${destination}/api/public/document`, "https://127.0.0.1")).toThrow("PUBLIC_APP_URL");
  });
});
