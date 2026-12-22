import { getRequest } from "@tanstack/react-start/server";
import { verifiedIdentityEmail } from "./migration-identity";

export async function requireMigratedTeamIdentity(): Promise<string> {
  const token = /^Bearer (\S+)$/.exec(getRequest().headers.get("authorization") ?? "")?.[1];
  if (!token) throw new Error("NOT_ALLOWED: verified sign-in required");
  const { supabaseAdmin } = await import("./db.server");
  const { data: auth, error: authError } = await supabaseAdmin.auth.getUser(token);
  const email = verifiedIdentityEmail(auth.user);
  if (authError || !email || !auth.user) throw new Error("NOT_ALLOWED: verified sign-in required");
  const { data: identity, error } = await supabaseAdmin.from("migration_user_identities")
    .select("original_user_id,auth_user_id").eq("email", email).maybeSingle();
  if (error || !identity || (identity.auth_user_id && identity.auth_user_id !== auth.user.id))
    throw new Error("NOT_ALLOWED: account migration pending");
  if (!identity.auth_user_id) {
    const { data: linked, error: linkError } = await supabaseAdmin.from("migration_user_identities")
      .update({ auth_user_id: auth.user.id, linked_at: new Date().toISOString() })
      .eq("original_user_id", identity.original_user_id).is("auth_user_id", null)
      .select("auth_user_id").maybeSingle();
    if (linkError || linked?.auth_user_id !== auth.user.id) throw new Error("NOT_ALLOWED");
  }
  const { teamMemberActive } = await import("./user-team.server");
  if (!(await teamMemberActive(identity.original_user_id))) throw new Error("NOT_ALLOWED");
  return identity.original_user_id;
}