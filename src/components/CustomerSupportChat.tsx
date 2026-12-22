import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowUp, Bot, Headphones, LayoutGrid, MessagesSquare, X } from "lucide-react";
import { SupportChatWindow } from "@/components/SupportChatWindow";
import { Button } from "@/components/ui/button";
import { useBackLayer } from "@/lib/use-back-layer";
import { markSupportSeen } from "@/lib/support-notify";
import { enablePush, pushConfigured, PUSH_MESSAGES } from "@/lib/customer-push";
import { OPEN_ASSISTANT_EVENT } from "@/components/catalogs/CatalogAssistant";
import { isValidSupportPhone, SUPPORT_PHONE_ERROR, supportDeviceId } from "@/lib/support-phone";
import {
  supportList,
  supportRegisterPush,
  supportSend,
  supportStart,
  supportState,
} from "@/lib/customer-support.functions";
import logoAsset from "@/assets/actes-logo.png.local.json";
const logo = logoAsset.url;
import { MySystem, useMySystems } from "@/components/monitoring/MySystem";

/** First customer screen: pick a system, or reach the assistant / technical support. */
export function CustomerStart({
  onSystems,
  canChat,
  previewPw,
  openReq = 0,
  unseen = 0,
  onChatChange,
}: {
  onSystems: () => void;
  canChat: boolean;
  previewPw?: string | undefined;
  openReq?: number;
  unseen?: number;
  onChatChange?: (open: boolean) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [chat, setChat] = useState(false);
  const [mine, setMine] = useState(false);
  const linked = useMySystems(canChat && !previewPw);
  useEffect(() => {
    if (openReq > 0) {
      setMenu(true);
      setChat(true);
    }
  }, [openReq]);
  useEffect(() => {
    onChatChange?.(chat);
    if (chat) markSupportSeen();
  }, [chat, onChatChange]);
  const badge =
    unseen > 0 ? (
      <span
        aria-label={`${unseen} رسائل جديدة`}
        className="absolute -top-2 -start-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground"
      >
        {unseen}
      </span>
    ) : null;
  useBackLayer(menu, () => setMenu(false));
  useBackLayer(chat, () => setChat(false));
  const card =
    "flex w-full items-center gap-4 rounded-2xl border bg-card p-5 text-start shadow-sm transition hover:border-primary hover:shadow-md";
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 p-5">
      <div className="text-center text-sm text-muted-foreground">أهلاً بك في أكتس، كيف نخدمك؟</div>
      <button type="button" onClick={onSystems} className={card}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <LayoutGrid className="h-6 w-6" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold">اختر نوع النظام</span>
          <span className="block text-xs text-muted-foreground">احسب عرض سعر منظومتك</span>
        </span>
      </button>
      {(linked.data?.systems.length ?? 0) > 0 && (
        <button type="button" onClick={() => setMine(true)} className={card}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Activity className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block text-base font-bold">منظومتي</span>
            <span className="block text-xs text-muted-foreground">
              تابع إنتاج منظومتك وبطاريتها الآن
            </span>
          </span>
        </button>
      )}
      {mine && <MySystem onClose={() => setMine(false)} />}
      <button type="button" onClick={() => setMenu(true)} className={`relative ${card}`}>
        {badge}
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <MessagesSquare className="h-6 w-6" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold">المساعد الذكي والدعم الفني</span>
          <span className="block text-xs text-muted-foreground">
            اسأل المساعد أو تحدث مع فريقنا
          </span>
        </span>
      </button>
      {menu && !chat && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => setMenu(false)}
        >
          <div
            dir="rtl"
            className="w-full max-w-sm rounded-2xl bg-background p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-bold">المساعد الذكي والدعم الفني</span>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setMenu(false)}
                className="rounded-full p-1 hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setChat(true)}
                className="relative flex flex-col items-center gap-2 rounded-xl border p-4 font-bold hover:border-primary"
              >
                {badge}
                <Headphones className="h-7 w-7 text-primary" />
                الدعم الفني
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT));
                }}
                className="flex flex-col items-center gap-2 rounded-xl border p-4 font-bold hover:border-primary"
              >
                <Bot className="h-7 w-7 text-primary" />
                المساعد الذكي
              </button>
            </div>
          </div>
        </div>
      )}
      {chat && (
        <SupportChat
          canChat={canChat || Boolean(previewPw)}
          previewPw={previewPw}
          onClose={() => setChat(false)}
        />
      )}
    </div>
  );
}

export function SupportChat({
  onClose,
  canChat,
  previewPw,
}: {
  onClose: () => void;
  canChat: boolean;
  previewPw?: string | undefined;
}) {
  const qc = useQueryClient();
  const state = useServerFn(supportState),
    start = useServerFn(supportStart),
    list = useServerFn(supportList),
    send = useServerFn(supportSend);
  // CRM preview: staff type a phone; the dashboard password authorizes it and only messages from now on show.
  const [pv, setPv] = useState<{ phone: string; since: string } | null>(null);
  const preview = previewPw && pv ? { pw: previewPw, ...pv } : undefined;
  const [deviceId] = useState(() => (typeof window === "undefined" ? "" : supportDeviceId()));
  const who = useQuery({
    queryKey: ["support-who", deviceId],
    queryFn: () => state({ data: { deviceId } }),
    enabled: canChat && !previewPw,
  });
  const phone = previewPw ? (pv?.phone ?? null) : (who.data?.phone ?? null);
  const msgs = useQuery({
    queryKey: ["support-msgs", phone, Boolean(previewPw)],
    queryFn: () => list({ data: preview ? { preview } : {} }),
    enabled: Boolean(phone),
    refetchInterval: 4000,
  });
  const [text, setText] = useState(""),
    [name, setName] = useState(""),
    [ph, setPh] = useState(""),
    [err, setErr] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
    if (!previewPw) markSupportSeen();
  }, [msgs.data, previewPw]);
  const startM = useMutation({
    mutationFn: async () => {
      if (!isValidSupportPhone(ph)) throw new Error(SUPPORT_PHONE_ERROR);
      if (previewPw) {
        setPv({ phone: ph, since: new Date().toISOString() });
        return;
      }
      if (!name.trim()) throw new Error("اكتب اسمك");
      await start({ data: { deviceId, name: name.trim(), phone: ph } });
    },
    onSuccess: () => {
      setErr("");
      void qc.invalidateQueries({ queryKey: ["support-who"] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "تعذر"),
  });
  const sendM = useMutation({
    mutationFn: (t: string) =>
      send({
        data: {
          text: t,
          ...(previewPw && name.trim() ? { name: name.trim() } : {}),
          ...(preview ? { preview } : {}),
        },
      }),
    onSuccess: () => {
      setText("");
      setErr("");
      void qc.invalidateQueries({ queryKey: ["support-msgs"] });
    },
    onError: (e) =>
      setErr(e instanceof Error && e.message ? e.message : "تعذر الإرسال، تحقق من الاتصال"),
  });
  return (
    <SupportChatWindow
      onClose={onClose}
      subtitle={
        !previewPw && who.data?.phone
          ? `${who.data.name ?? ""} · ${who.data.phone.replace(/^\+967/, "")}`
          : "نرد عليك هنا"
      }
    >
      {!canChat ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          المحادثة متاحة للعملاء من رابط خدمة العملاء.
        </p>
      ) : !previewPw && !who.data ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          {who.isError
            ? who.error instanceof Error
              ? who.error.message
              : "تعذر الفتح"
            : "جارٍ الفتح..."}
        </p>
      ) : !phone ? (
        <form
          className="flex flex-col gap-3 overflow-y-auto p-5"
          onSubmit={(e) => {
            e.preventDefault();
            startM.mutate();
          }}
        >
          <p className="text-sm">اكتب اسمك ورقم جوالك ليتواصل معك فريق الدعم.</p>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="الاسم"
            className="h-11 rounded-lg border bg-background px-3 text-sm"
          />
          <input
            value={ph}
            onChange={(e) => setPh(e.target.value)}
            inputMode="tel"
            placeholder="رقم الجوال 77xxxxxxx"
            className="h-11 rounded-lg border bg-background px-3 text-sm"
          />
          {err && (
            <p role="alert" className="text-xs text-destructive">
              {err}
            </p>
          )}
          <Button
            type="submit"
            disabled={startM.isPending || !ph.trim() || (!previewPw && !name.trim())}
          >
            بدء المحادثة
          </Button>
        </form>
      ) : (
        <>
          {!previewPw && <PushBar />}
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/40 p-3">
            {(msgs.data ?? []).length === 0 && (
              <p className="mt-8 text-center text-xs text-muted-foreground">
                اكتب رسالتك وسيرد عليك فريق الدعم الفني.
              </p>
            )}
            {(msgs.data ?? []).map((m) => (
              <div
                key={m.id}
                className={`flex ${m.direction === "customer" ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm shadow-sm ${m.direction === "customer" ? "bg-primary text-primary-foreground" : "bg-card"}`}
                >
                  {m.text}
                  <div className="mt-1 text-[10px] opacity-70">
                    {new Date(m.created_at).toLocaleTimeString("ar", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {err && (
            <p role="alert" className="px-3 text-xs text-destructive">
              {err}
            </p>
          )}
          <form
            className="flex items-center gap-2 border-t p-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (t) sendM.mutate(t);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="اكتب رسالتك..."
              aria-label="رسالة"
              className="h-11 min-w-0 flex-1 rounded-full border bg-background px-4 text-sm"
            />
            <Button
              type="submit"
              size="icon"
              aria-label="إرسال"
              disabled={sendM.isPending || !text.trim()}
              className="shrink-0 rounded-full"
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          </form>
        </>
      )}
    </SupportChatWindow>
  );
}

/** Offer phone notifications once; a device that already allowed them re-registers silently. */
function PushBar() {
  const register = useServerFn(supportRegisterPush);
  const [state, setState] = useState<"idle" | "on" | "busy">("idle"),
    [msg, setMsg] = useState("");
  const run = async () => {
    setState("busy");
    try {
      const r = await enablePush();
      if (r.status === "registered") {
        await register({ data: { token: r.token } });
        setState("on");
        setMsg("");
      } else {
        setState("idle");
        setMsg(PUSH_MESSAGES[r.status]);
      }
    } catch {
      setState("idle");
      setMsg("تعذر تفعيل الإشعارات، حاول لاحقاً");
    }
  };
  useEffect(() => {
    if (
      pushConfigured() &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    )
      void run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (
    !pushConfigured() ||
    state === "on" ||
    (typeof Notification !== "undefined" && Notification.permission === "granted" && !msg)
  )
    return null;
  return (
    <div className="flex items-center gap-2 border-b bg-primary/5 px-3 py-2 text-xs">
      <span className="min-w-0 flex-1">
        {msg || "فعّل الإشعارات ليصلك رد الدعم الفني على هاتفك."}
      </span>
      {!msg && (
        <Button type="button" size="sm" onClick={() => void run()} disabled={state === "busy"}>
          تفعيل الإشعارات
        </Button>
      )}
    </div>
  );
}
