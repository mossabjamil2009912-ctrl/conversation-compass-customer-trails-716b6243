export type VerifiedIdentity = { id: string; email?: string | undefined; email_confirmed_at?: string | undefined };
export function verifiedIdentityEmail(user: VerifiedIdentity | null): string | null {
  if (!user?.id || !user.email_confirmed_at || !user.email) return null;
  return user.email.trim().toLowerCase();
}