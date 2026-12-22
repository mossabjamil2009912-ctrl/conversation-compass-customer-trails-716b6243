import { createMiddleware } from "@tanstack/react-start";
import { fetchWithQuoteSession, QUOTE_SESSION_HEADER } from "./quote-session-transport";

// Keep the server-verified user session usable when preview/mobile cookies are blocked.
// The existing session reader verifies the encrypted header; no client identity is trusted.
export const attachQuoteSession = createMiddleware({ type: "function" })
  .client(({ next }) => next({
    ...(typeof window !== "undefined" ? { fetch: fetchWithQuoteSession } : {}),
  }))
  .server(async ({ next }) => {
    const result = await next();
    const { sealQuoteUserSession } = await import("./quote-access.server");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    setResponseHeader(QUOTE_SESSION_HEADER, await sealQuoteUserSession(process.env["QUOTE_SESSION_SECRET"]));
    return result;
  });