import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cloudPhone } from "./actes-cloud";
const System = z.object({ systemId: z.string().uuid() });

export const cloudRequestVerification = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ phone: z.string().max(30) }).parse(d))
  .handler(async ({ data }) => {
    const phone = cloudPhone(data.phone);
    if (!phone) throw new Error("رقم الجوال غير صحيح");
    const { requestCloudVerification } = await import("./cloud-verification.server");
    return requestCloudVerification(phone);
  });

/** Owner-only one-off delivery test; never available as an anonymous SMS relay. */
export const cloudTestVerification = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw: z.string().max(200), phone: z.string().max(30) }).parse(d))
  .handler(async ({ data }) => {
    const { validCustomerSettingsPassword } = await import("./customer-link.server");
    if (!validCustomerSettingsPassword(data.pw, process.env["DASHBOARD_PASSWORD"]))
      throw new Error("غير مصرح");
    const phone = cloudPhone(data.phone);
    if (!phone) throw new Error("رقم غير صحيح");
    const { requestCloudVerification } = await import("./cloud-verification.server");
    const result = await requestCloudVerification(phone);
    if (!result.ready) throw new Error(result.message);
    return { accepted: true, expiresIn: 300 };
  });

export const cloudVerify = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { cloudSession, verificationHash } = await import("./actes-cloud.server");
    const session = await cloudSession(),
      id = session.data.challengeId;
    const secret = process.env["ACTES_CLOUD_SESSION_SECRET"];
    if (!id || !secret) throw new Error("اطلب رمز تحقق جديداً");
    const { supabaseAdmin: db } = await import("./db.server");
    const { data: phone, error } = await db.rpc("consume_cloud_verification", {
      p_id: id,
      p_hash: verificationHash(id, data.code, secret),
    });
    if (error || !phone) throw new Error("رمز غير صحيح أو انتهت صلاحيته");
    await session.clear();
    await session.update({ phone: phone.replace(/\D/g, ""), verifiedAt: new Date().toISOString() });
    return { ok: true };
  });

export const cloudEnterInvitation = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { authorizedPortal } = await import("./station-portal.server");
    const { system } = await authorizedPortal(data.token);
    if (!system.customer_phone) throw new Error("المحطة غير مرتبطة برقم عميل");
    const { cloudSession } = await import("./actes-cloud.server");
    const s = await cloudSession();
    await s.clear();
    await s.update({
      phone: system.customer_phone,
      verifiedAt: new Date().toISOString(),
      portalToken: data.token,
      portalSystemId: system.id,
    });
    return { ok: true };
  });

export const cloudHome = createServerFn({ method: "GET" }).handler(async () => {
  const { cloudIdentity } = await import("./actes-cloud.server");
  const { phone, session } = await cloudIdentity();
  const { supabaseAdmin: db } = await import("./db.server");
  let query = db
    .from("monitored_systems")
    .select(
      "id,customer_name,station_id,brand,active,expected_daily_kwh,tariff_per_kwh,last_seen_at",
    )
    .eq("customer_phone", phone)
    .order("id")
    .limit(501);
  if (session.data.portalSystemId) query = query.eq("id", session.data.portalSystemId);
  const { data, error } = await query;
  if (error || (data?.length ?? 0) > 500) throw new Error("تعذر تحميل المحطات");
  const ids = (data ?? []).map((s) => s.id);
  const { data: metadata, error: metadataError } = ids.length
    ? await db.from("station_noc_metadata").select("system_id,city").in("system_id", ids).limit(500)
    : { data: [], error: null };
  if (metadataError) throw new Error("تعذر تحميل مواقع المحطات");
  const { data: profile, error: profileError } = await db
    .from("cloud_accounts")
    .select("username,display_name,account_type")
    .eq("phone", phone)
    .maybeSingle();
  if (profileError) throw new Error("تعذر تحميل الحساب");
  return {
    phone,
    profile,
    systems: (data ?? []).map((s) => ({
      ...s,
      defaultLocation: !metadata?.find((m) => m.system_id === s.id)?.city?.trim(),
    })),
  };
});
export const cloudLogout = createServerFn({ method: "POST" }).handler(async () => {
  const { cloudSession } = await import("./actes-cloud.server");
  const s = await cloudSession();
  await s.clear();
  return { ok: true };
});

export const cloudSupportList = createServerFn({ method: "POST" })
  .inputValidator((d) => System.parse(d))
  .handler(async ({ data }) => {
    const { cloudSystem } = await import("./actes-cloud.server");
    const { db, phone } = await cloudSystem(data.systemId);
    const { data: c, error: ce } = await db
      .from("customers")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();
    if (ce) throw new Error("تعذر تحميل المحادثة");
    if (!c) return [];
    const { data: rows, error } = await db
      .from("messages")
      .select("id,direction,text,created_at,cloud_system_id")
      .eq("customer_id", c.id)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(200);
    if (error) throw new Error("تعذر تحميل المحادثة");
    return (rows ?? [])
      .filter((r) => !r.cloud_system_id || r.cloud_system_id === data.systemId)
      .reverse();
  });
export const cloudSupportSend = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    System.extend({ requestId: z.string().uuid(), text: z.string().trim().min(1).max(2000) }).parse(
      d,
    ),
  )
  .handler(async ({ data }) => {
    const { cloudSystem } = await import("./actes-cloud.server");
    const { db, phone } = await cloudSystem(data.systemId);
    const { error } = await db.rpc("send_cloud_support", {
      p_id: data.requestId,
      p_phone: phone,
      p_system: data.systemId,
      p_text: data.text,
    });
    if (error) throw new Error("تعذر إرسال الرسالة؛ حاول مجدداً");
    return { ok: true };
  });
export const cloudState = createServerFn({ method: "GET" }).handler(async () => {
  const { cloudSession } = await import("./actes-cloud.server");
  const s = await cloudSession();
  return {
    challenge: Boolean(s.data.challengeId),
    signedIn: Boolean(s.data.phone && s.data.verifiedAt),
  };
});
