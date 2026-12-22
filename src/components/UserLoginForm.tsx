import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { loginAccess } from "@/lib/quote-access.functions";
import { supabase } from "@/integrations/supabase/client";

export function UserLoginForm({ onOk }: { onOk: () => void }) {
  const login = useServerFn(loginAccess);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstVisit, setFirstVisit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <form className="space-y-3" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      if (firstVisit) {
        const { error } = await supabase.auth.signUp({ email, password,
          options: { emailRedirectTo: window.location.origin + "/user" } });
        if (error) throw error;
        setMessage("تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول. يتطلب الوصول استيراد حسابك الأصلي بواسطة الإدارة.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await login({ data: { mode: "user", password: "" } }); onOk();
      }
    } catch { setMessage("تعذر الدخول. تحقق من البريد وكلمة المرور وتأكيد الحساب؛ قد يكون استيراد حسابك الأصلي قيد الانتظار."); }
    finally { setBusy(false); }
  }}>
    <p className="text-xs text-muted-foreground">في أول زيارة، استخدم بريد حسابك الأصلي واختر كلمة مرور جديدة.</p>
    <label className="block text-sm font-semibold">البريد الإلكتروني
      <input type="email" dir="ltr" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" />
    </label>
    <label className="block text-sm font-semibold">كلمة المرور
      <input type="password" autoComplete={firstVisit ? "new-password" : "current-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" />
    </label>
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    <Button type="submit" className="w-full" disabled={busy}>{busy ? "جاري الدخول..." : firstVisit ? "إنشاء الحساب وتأكيد البريد" : "دخول"}</Button>
    <Button type="button" variant="ghost" className="w-full" onClick={() => { setFirstVisit(!firstVisit); setMessage(""); }}>{firstVisit ? "لدي حساب مؤكد" : "الزيارة الأولى"}</Button>
    <Button type="button" variant="ghost" className="w-full" disabled={busy || !email} onClick={async () => {
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/reset-password" });
      setMessage(error ? "تعذر إرسال رابط استعادة كلمة المرور" : "تحقق من بريدك الإلكتروني لاستعادة كلمة المرور"); setBusy(false);
    }}>نسيت كلمة المرور</Button>
  </form>;
}