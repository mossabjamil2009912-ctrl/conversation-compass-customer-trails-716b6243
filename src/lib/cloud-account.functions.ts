import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cloudPhone } from "./actes-cloud";
const password = z.string().min(8, "كلمة المرور 8 أحرف على الأقل").max(128);
export const cloudPasswordLogin = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ phone: z.string().max(30), password: z.string().min(1).max(128) }).parse(d),
  )
  .handler(async ({ data }) => {
    const phone = cloudPhone(data.phone)?.replace(/\D/g, "");
    if (!phone) throw new Error("رقم الجوال غير صحيح");
    const { cloudSession } = await import("./actes-cloud.server");
    const { supabaseAdmin: db } = await import("./db.server");
    const { createHmac } = await import("node:crypto");
    const session = await cloudSession();
    const secret = process.env["ACTES_CLOUD_SESSION_SECRET"]!;
    const digest = (s: string) => createHmac("sha256", secret).update(s).digest("hex");
    const { data: allowed, error: rateError } = await db.rpc("reserve_cloud_login", {
      p_phone: digest(`phone:${phone}`),
      p_requester: digest(`requester:${session.id}`),
    });
    if (rateError || !allowed) throw new Error("محاولات كثيرة، حاول بعد 15 دقيقة");
    const { data: account, error } = await db
      .from("cloud_accounts")
      .select("password_hash,session_version")
      .eq("phone", phone)
      .maybeSingle();
    const { verifyCloudPassword } = await import("./cloud-password.server");
    const valid = await verifyCloudPassword(
      data.password,
      account?.password_hash ?? `pbkdf2:${"0".repeat(32)}:${"0".repeat(64)}`,
    );
    if (error || !account || !valid) throw new Error("رقم الجوال أو كلمة المرور غير صحيحة");
    await session.clear();
    await session.update({
      phone,
      verifiedAt: new Date().toISOString(),
      accountVersion: account.session_version,
    });
    return { ok: true };
  });
export const cloudSaveAccount = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        password,
        mode: z.enum(["register", "reset"]),
        username: z.string().trim().min(2).max(50),
        displayName: z.string().trim().min(2).max(80),
        accountType: z.enum(["owner", "installer"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { cloudSession } = await import("./actes-cloud.server");
    const session = await cloudSession();
    const { freshCloudVerification, hashCloudPassword } = await import("./cloud-password.server");
    if (!freshCloudVerification(session.data))
      throw new Error("تحقق من رقم الجوال برمز جديد أولاً");
    const { supabaseAdmin: db } = await import("./db.server");
    const { data: version, error } = await db.rpc("save_cloud_account", {
      p_phone: session.data.phone!,
      p_hash: await hashCloudPassword(data.password),
      p_username: data.username,
      p_name: data.displayName,
      p_type: data.accountType,
      p_mode: data.mode,
    });
    if (error || version == null)
      throw new Error(
        data.mode === "register"
          ? "تعذر إنشاء الحساب؛ إذا سبق تسجيلك استخدم استعادة كلمة المرور"
          : "تعذر استعادة الحساب؛ تأكد من وجود حساب مسجل",
      );
    await session.update({ accountVersion: version });
    return { ok: true };
  });
