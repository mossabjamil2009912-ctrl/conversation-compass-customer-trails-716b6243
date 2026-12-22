import { createHmac } from "node:crypto";
import { setResponseHeader, useSession } from "@tanstack/react-start/server";
import { storedPhone } from "./support-channel";

export async function cloudSession() {
  setResponseHeader("Cache-Control", "no-store");
  const password = process.env["ACTES_CLOUD_SESSION_SECRET"];
  if (!password) throw new Error("تعذر الدخول الآن");
  return useSession<{
    accountVersion?: number;
    phone?: string;
    verifiedAt?: string;
    challengeId?: string;
    portalToken?: string;
    portalSystemId?: string;
  }>({
    name: "actes-cloud-access",
    password,
    maxAge: 7 * 86400,
    cookie: { httpOnly: true, secure: true, sameSite: "none", path: "/" },
  });
}
export function verificationHash(id: string, code: string, secret: string) {
  return createHmac("sha256", secret).update(`cloud:${id}:${code}`).digest("hex");
}
export async function cloudIdentity() {
  const session = await cloudSession();
  if (!session.data.phone || !session.data.verifiedAt) throw new Error("تحقق من رقم الجوال أولاً");
  if (session.data.accountVersion != null) {
    const { supabaseAdmin: db } = await import("./db.server");
    const { data: account, error } = await db
      .from("cloud_accounts")
      .select("session_version")
      .eq("phone", session.data.phone)
      .maybeSingle();
    if (error || account?.session_version !== session.data.accountVersion)
      throw new Error("انتهت جلسة الحساب؛ سجل الدخول مجدداً");
  }
  if (session.data.portalToken) {
    const { authorizedPortal } = await import("./station-portal.server");
    const { system } = await authorizedPortal(session.data.portalToken);
    if (system.customer_phone !== session.data.phone || system.id !== session.data.portalSystemId)
      throw new Error("غير مصرح");
  }
  return { session, phone: storedPhone(session.data.phone) };
}
export async function cloudSystem(id: string) {
  const { session, phone } = await cloudIdentity();
  if (session.data.portalSystemId && session.data.portalSystemId !== id)
    throw new Error("غير مصرح");
  const { supabaseAdmin: db } = await import("./db.server");
  const { data: system, error } = await db
    .from("monitored_systems")
    .select(
      "id,customer_name,customer_phone,station_id,brand,expected_daily_kwh,tariff_per_kwh,active",
    )
    .eq("id", id)
    .eq("customer_phone", phone)
    .maybeSingle();
  if (error || !system) throw new Error("المحطة غير مرتبطة بحسابك الآن");
  return { db, system, phone };
}
