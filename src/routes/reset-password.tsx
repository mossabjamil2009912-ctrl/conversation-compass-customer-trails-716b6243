import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "ACTES — استعادة كلمة المرور" },
    { name: "description", content: "عيّن كلمة مرور جديدة لحساب أكتس عبر رابط البريد الآمن." },
    { property: "og:title", content: "ACTES — استعادة كلمة المرور" },
    { property: "og:description", content: "استعادة الوصول الآمن إلى حساب أكتس." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: ResetPassword,
});
function ResetPassword() {
  const [ready, setReady] = useState(false), [password, setPassword] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    const recovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (recovery && session)) setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  return <main dir="rtl" className="flex min-h-screen items-center justify-center bg-background p-6"><form className="w-full max-w-sm space-y-4" onSubmit={async e => {
    e.preventDefault(); if (!ready) return; setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setMessage(error ? "تعذر تغيير كلمة المرور" : "تم تغيير كلمة المرور"); setBusy(false);
  }}><h1 className="text-xl font-bold">استعادة كلمة المرور</h1>
    {!ready && <p role="status">افتح رابط استعادة كلمة المرور من بريدك الإلكتروني.</p>}
    <label className="block">كلمة المرور الجديدة<input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    <Button disabled={!ready || busy} className="w-full" type="submit">حفظ كلمة المرور</Button>
    {message && <p role="status">{message}</p>}<Link to="/user">العودة إلى تسجيل الدخول</Link>
  </form></main>;
}