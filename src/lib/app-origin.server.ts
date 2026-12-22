import { getRequest } from "@tanstack/react-start/server";
import { outboundAppOrigin } from "./server-url-rules";

/** Call only inside a request; PUBLIC_APP_URL handles internal cron/proxy addresses. */
export function publicAppOrigin(): string {
  return outboundAppOrigin(getRequest().url, process.env["PUBLIC_APP_URL"]);
}