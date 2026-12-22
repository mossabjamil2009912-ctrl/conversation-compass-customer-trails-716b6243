import { useEffect, useState } from "react";
import { Maximize, Minimize } from "lucide-react";
import { toast } from "sonner";

// Fullscreen the document itself so dialogs, portals and navigation remain visible.
export function AppFullscreen() {
  const [fullscreen, setFullscreen] = useState(false);
  const [pending, setPending] = useState(false);
  const [showButton, setShowButton] = useState(false);
  useEffect(() => {
    setShowButton(!/Android/i.test(navigator.userAgent));
    const changed = () => setFullscreen(document.fullscreenElement === document.documentElement);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
    changed();
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const toggle = async () => {
    if (pending) return;
    setPending(true);
    try {
      if (document.fullscreenElement === document.documentElement) {
        await document.exitFullscreen();
      } else {
        if (!document.documentElement.requestFullscreen) throw new Error("unsupported");
        await document.documentElement.requestFullscreen();
      }
      setFullscreen(document.fullscreenElement === document.documentElement);
    } catch {
      toast.error("تعذر تغيير ملء الشاشة؛ قد لا يسمح به هذا المتصفح أو داخل المعاينة. جرّب فتح التطبيق مباشرة.");
    } finally {
      setPending(false);
    }
  };
  const label = fullscreen ? "العودة من ملء شاشة التطبيق" : "ملء شاشة التطبيق";
  if (!showButton) return null;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={fullscreen}
      disabled={pending}
      onClick={() => void toggle()}
      className="fixed bottom-4 left-4 z-40 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-foreground shadow-md disabled:opacity-50 print:hidden"
    >
      {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
    </button>
  );
}