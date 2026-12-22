const KEY = "actes_user_ident";
export type UserIdentity = { name?: string; phone: string };

// Client effects/events only. Stored identity is never authorization.
export function rememberedUser(): UserIdentity | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!value || typeof value !== "object" || !("phone" in value))
      return null;
    if (
      typeof value.phone !== "string" ||
      !value.phone.trim()
    )
      return null;
    return { phone: value.phone, ...("name" in value && typeof value.name === "string" ? { name: value.name } : {}) };
  } catch {
    return null;
  }
}

export function rememberUser(identity: UserIdentity): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(identity));
  } catch {
    /* Storage can be unavailable. */
  }
}

export function forgetUser(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Storage can be unavailable. */
  }
}

export async function enterRememberedUser(
  login: (identity: UserIdentity) => Promise<{ mode: "user" | "admin" }>,
): Promise<boolean> {
  const identity = rememberedUser();
  if (!identity) return false;
  try {
    return (await login(identity)).mode === "user";
  } catch (error) {
    if (error instanceof Error && error.message.includes("NOT_ALLOWED")) {
      forgetUser();
      return false;
    }
    throw error;
  }
}
