import { useCloudLanguage, CloudLanguageSwitch } from "@/components/CloudLanguage";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Headphones, ChevronRight, Globe, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import cloudIcon from "@/assets/actes-cloud-black-wordmark.png.asset.json";
import solarHome from "@/assets/solar-home-login.webp.asset.json";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClientOnly, useNavigate } from "@tanstack/react-router";
import { SupportChat } from "@/components/CustomerSupportChat";
import { enterCustomer } from "@/lib/customer-link.functions";
import { cloudState, cloudVerify, cloudRequestVerification } from "@/lib/actes-cloud.functions";
import { cloudPasswordLogin, cloudSaveAccount } from "@/lib/cloud-account.functions";
import { cloudPhone } from "@/lib/actes-cloud";
import { useBackLayer } from "@/lib/use-back-layer";

type Mode = "login" | "register" | "reset";
export function ActesCloudWelcome() {
  const { tr, language, direction } = useCloudLanguage();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [method, setMethod] = useState<"password" | "code">("password");
  const [step, setStep] = useState<"entry" | "code" | "password">("entry");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [accountType, setAccountType] = useState<"owner" | "installer">("owner");
  const [code, setCode] = useState("");
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState("");
  const [help, setHelp] = useState(false);
  const [ready, setReady] = useState(false);
  const stateFn = useServerFn(cloudState),
    verifyFn = useServerFn(cloudVerify),
    requestFn = useServerFn(cloudRequestVerification),
    loginFn = useServerFn(cloudPasswordLogin),
    saveFn = useServerFn(cloudSaveAccount),
    enter = useServerFn(enterCustomer);
  const state = useQuery({
    queryKey: ["cloud:state"],
    queryFn: () => stateFn(),
    meta: { private: true },
    gcTime: 0,
  });
  const error = (e: Error) => setMessage(e.message);
  const request = useMutation({
    mutationFn: () => requestFn({ data: { phone } }),
    onError: error,
    onSuccess: (r) => {
      setMessage(r.message);
      if (r.ready) {
        setStep("code");
        setCode("");
      }
    },
  });
  const login = useMutation({
    mutationFn: () => loginFn({ data: { phone, password } }),
    onError: error,
    onSuccess: () => navigate({ to: "/cloud/home", replace: true }),
  });
  const verify = useMutation({
    mutationFn: () => verifyFn({ data: { code } }),
    onError: error,
    onSuccess: () => {
      setMessage("");
      if (mode === "login") void navigate({ to: "/cloud/home", replace: true });
      else setStep("password");
    },
  });
  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          mode: mode === "reset" ? "reset" : "register",
          password,
          username: username || tr("حساب العميل"),
          displayName: displayName || tr("عميل أكتس"),
          accountType,
        },
      }),
    onError: error,
    onSuccess: () => navigate({ to: "/cloud/home", replace: true }),
  });
  const openHelp = useMutation({
    mutationFn: () => enter({ data: {} }),
    onSuccess: () => setHelp(true),
    onError: error,
  });
  useBackLayer(help || mode !== "login", () => {
    setHelp(false);
    changeMode("login");
  });
  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (state.data?.signedIn && mode === "login" && step === "entry")
      void navigate({ to: "/cloud/home", replace: true });
  }, [state.data?.signedIn, mode, step, navigate]);
  function changeMode(next: Mode) {
    setMode(next);
    setStep("entry");
    setPassword("");
    setConfirm("");
    setCode("");
    setMessage("");
  }
  const busy = request.isPending || login.isPending || verify.isPending || save.isPending;
  const title =
    mode === "register"
      ? tr("إنشاء حساب")
      : mode === "reset"
        ? tr("استعادة كلمة المرور")
        : tr("تسجيل الدخول");
  return (
    <main
      dir={direction}
      className="actes-cloud cloud-auth"
      data-account-mode={mode}
      data-testid={ready ? "cloud-ready" : "cloud-loading"}
    >
      <img src={solarHome.url} alt="" aria-hidden="true" width={1792} height={1008} fetchPriority="high" className="cloud-auth-home-background" />
      <header className="cloud-auth-top">
        <img src={cloudIcon.url} alt="ACTES Cloud" width={120} height={49} fetchPriority="high" />
        <CloudLanguageSwitch />
      </header>
      <div className="cloud-auth-layout">
        <section className="cloud-auth-intro" aria-label="ACTES Cloud">
          <img
            src={cloudIcon.url}
            alt={tr("أيقونة ACTES Cloud")}
            width={240}
            height={98}
            fetchPriority="high"
          />
          <h1>{tr("طاقة متصلة. حياة أذكى.")}</h1>
          <p>ACTES Cloud</p>
        </section>
        <section className="cloud-auth-card" aria-labelledby="cloud-login-heading">
          <div className="cloud-auth-title">
            {mode !== "login" && (
              <Button
                size="icon"
                variant="ghost"
                aria-label={tr("العودة للدخول")}
                onClick={() => changeMode("login")}
              >
                <ChevronRight className="size-5" />
              </Button>
            )}
            <h2 id="cloud-login-heading">{title}</h2>
          </div>
          {mode === "login" && step === "entry" && (
            <div role="tablist" aria-label={tr("طريقة تسجيل الدخول")} className="cloud-auth-method">
              {[
                { id: "password" as const, text: tr("الحساب") },
                { id: "code" as const, text: tr("رمز التحقق") },
              ].map((m) => (
                <button
                  key={m.id}
                  role="tab"
                  aria-selected={method === m.id}
                  onClick={() => {
                    setMethod(m.id);
                    setMessage("");
                  }}
                >
                  {m.text}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMessage("");
              if (step === "code") {
                verify.mutate();
                return;
              }
              if (step === "password") {
                if (password !== confirm) {
                  setMessage(tr("كلمتا المرور غير متطابقتين"));
                  return;
                }
                save.mutate();
                return;
              }
              if (!cloudPhone(phone)) {
                setMessage(tr("رقم غير صحيح: اكتب رقم الجوال اليمني أو أضف +967."));
                return;
              }
              if (mode === "login" && method === "password") login.mutate();
              else request.mutate();
            }}
          >
            {step === "entry" && (
              <>
                {mode === "register" && (
                  <>
                    <label htmlFor="cloud-account-type">{tr("نوع الحساب")}</label>
                    <select
                      id="cloud-account-type"
                      value={accountType}
                      onChange={(e) =>
                        setAccountType(e.target.value === "installer" ? "installer" : "owner")
                      }
                    >
                      <option value="owner">{tr("مالك محطة")}</option>
                      <option value="installer">{tr("مهندس / فني")}</option>
                    </select>
                    <Input
                      aria-label={tr("اسم المستخدم")}
                      placeholder={tr("اسم المستخدم")}
                      required
                      minLength={2}
                      maxLength={50}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                    <Input
                      aria-label={tr("الاسم الظاهر")}
                      placeholder={tr("الاسم الظاهر")}
                      required
                      minLength={2}
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </>
                )}
                <label className="sr-only" htmlFor="cloud-phone">
                  {tr("رقم الجوال")}
                </label>
                <div className="cloud-auth-phone">
                  <span dir="ltr">+967</span>
                  <Input
                    id="cloud-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    dir="ltr"
                    placeholder={tr("رقم الجوال")}
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>
              </>
            )}
            {(step === "password" ||
              (mode === "login" && method === "password" && step === "entry")) && (
              <>
                <label className="sr-only" htmlFor="cloud-password">
                  {tr("كلمة المرور")}
                </label>
                <div className="cloud-password-wrap">
                  <Input
                    id="cloud-password"
                    type={show ? "text" : "password"}
                    autoComplete={step === "password" ? "new-password" : "current-password"}
                    placeholder={tr("كلمة المرور")}
                    minLength={step === "password" ? 8 : 1}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <Button
                    variant="ghost"
                    type="button"
                    size="icon"
                    aria-label={show ? tr("إخفاء كلمة المرور") : tr("إظهار كلمة المرور")}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
              </>
            )}
            {step === "password" && (
              <Input
                aria-label={tr("تأكيد كلمة المرور")}
                type={show ? "text" : "password"}
                autoComplete="new-password"
                placeholder={tr("تأكيد كلمة المرور")}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={8}
                maxLength={128}
              />
            )}
            {step === "code" && (
              <>
                <p className="cloud-auth-note">
                  {tr("أدخل الرمز المرسل إلى")}
                  <b dir="ltr">{phone}</b>
                </p>
                <Input
                  aria-label={tr("رمز التحقق")}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder={tr("رمز التحقق من 6 أرقام")}
                  value={code}
                  maxLength={6}
                  dir="ltr"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                  pattern="[0-9]{6}"
                />
              </>
            )}
            {mode === "login" && step === "entry" && method === "password" && (
              <button
                className="cloud-auth-forgot"
                type="button"
                onClick={() => changeMode("reset")}
              >
                {tr("نسيت كلمة المرور؟")}
              </button>
            )}
            <Button
              type="submit"
              className="cloud-auth-submit"
              disabled={busy || (step === "entry" && !phone.trim())}
            >
              {busy
                ? tr("جارٍ المتابعة…")
                : step === "code"
                  ? tr("تحقق من الرمز")
                  : step === "password"
                    ? mode === "reset"
                      ? tr("حفظ كلمة المرور")
                      : tr("إنشاء الحساب")
                    : mode === "login" && method === "password"
                      ? tr("تسجيل الدخول")
                      : tr("إرسال رمز التحقق")}
            </Button>
            {message && (
              <p className="cloud-form-message" role="alert">
                {tr(message)}
              </p>
            )}
          </form>
          {mode !== "login" && (
            <p className="cloud-auth-note">
              <ShieldCheck className="size-4" />{" "}
              {tr(
                "التسجيل والاستعادة للأرقام المرتبطة بمحطات أكتس، بعد التحقق برسالة. للأرقام الجديدة تواصل مع الدعم.",
              )}
            </p>
          )}
          {mode === "login" && (
            <p className="cloud-auth-signup">
              {tr("ليس لديك حساب؟")}{" "}
              <button type="button" onClick={() => changeMode("register")}>
                {tr("إنشاء حساب جديد")}
              </button>
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            className="cloud-auth-help"
            disabled={openHelp.isPending}
            onClick={() => openHelp.mutate()}
          >
            <Headphones className="size-4" /> {tr("مساعدة في الدخول")}
          </Button>
        </section>
      </div>
      <footer className="cloud-auth-footer">{tr("ACTES Cloud · أكتس لأنظمة الطاقة")}</footer>
      {help && (
        <ClientOnly>
          <div className="text-foreground">
            <SupportChat canChat onClose={() => setHelp(false)} />
          </div>
        </ClientOnly>
      )}
    </main>
  );
}
