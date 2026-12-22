import { normalizeYemeniPhone } from "./study-sms";

/** Validation never grants access or discloses whether a station belongs to a phone. */
export function cloudPhone(raw: string): string | null {
  return normalizeYemeniPhone(raw);
}
export function isCloudPath(path: string): boolean {
  return path === "/cloud" || path.startsWith("/cloud/");
}
/** Cloud queries must never be persisted, including shared station/chart query keys. */
export function isCloudQuery(key: readonly unknown[]): boolean {
  return key.some((part) => typeof part === "string" && part.startsWith("cloud:"));
}
