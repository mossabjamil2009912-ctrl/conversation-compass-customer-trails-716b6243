import { useCloudLanguage } from "@/components/CloudLanguage";
import { useEffect, useState, type ReactNode } from "react";
import { Maximize2, Minus, X } from "lucide-react";
import { clampBox, loadBox, saveBox, type ChatBox } from "@/lib/support-window";
import { useBackLayer } from "@/lib/use-back-layer";
import logoAsset from "@/assets/actes-logo.png.local.json";
const logo = logoAsset.url;

/** Shared customer/Cloud window; render behind ClientOnly because geometry is device-specific. */
export function SupportChatWindow({
  onClose,
  subtitle,
  children,
}: {
  onClose: () => void;
  subtitle?: string;
  children: ReactNode;
}) {
  const { tr, language, direction } = useCloudLanguage();
  // Movable, resizable window; position and size are remembered on this device.
  const [box, setBox] = useState<ChatBox>(() => loadBox());
  const [mini, setMini] = useState(false);
  useBackLayer(mini, () => setMini(false));
  useEffect(() => {
    saveBox(box);
  }, [box]);
  useEffect(() => {
    const r = () => setBox((b) => clampBox(b));
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, []);
  const drag = (e: React.PointerEvent, mode: "move" | "size") => {
    if ((e.target as HTMLElement).closest("button") && mode === "move") return;
    e.preventDefault();
    const sx = e.clientX,
      sy = e.clientY,
      b0 = box;
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx,
        dy = ev.clientY - sy;
      setBox(
        clampBox(
          mode === "move"
            ? { ...b0, x: b0.x + dx, y: b0.y + dy }
            : { ...b0, w: b0.w - dx, x: b0.x + dx, h: b0.h + dy },
        ),
      );
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };
  const big = () => {
    const W = window.innerWidth,
      H = window.innerHeight;
    setMini(false);
    setBox((b) => (b.w >= W - 20 ? clampBox({ ...b, w: 0, h: 0 }) : { x: 0, y: 0, w: W, h: H }));
  };
  return (
    <div
      dir={direction}
      style={{ left: box.x, top: box.y, width: box.w, height: mini ? undefined : box.h }}
      data-testid="support-window"
      className="fixed z-50 flex flex-col overflow-hidden rounded-[1.5rem] border-[6px] border-foreground bg-background shadow-2xl"
    >
      <div
        onPointerDown={(e) => drag(e, "move")}
        className="flex cursor-move touch-none select-none items-center gap-2 border-b bg-card px-2 py-2"
      >
        <img src={logo} alt="ACTES" className="h-7 w-auto" draggable={false} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{tr("الدعم الفني — أكتس")}</div>
          <div className="truncate text-[11px] text-muted-foreground">
            {subtitle ?? tr("نرد عليك هنا")}
          </div>
        </div>
        <button
          type="button"
          aria-label={mini ? tr("إظهار النافذة") : tr("تصغير النافذة")}
          onClick={() => setMini((m) => !m)}
          className="rounded-full p-1 hover:bg-muted"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={tr("تكبير النافذة")}
          onClick={big}
          className="rounded-full p-1 hover:bg-muted"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={tr("إغلاق الدعم الفني")}
          onClick={onClose}
          className="rounded-full p-1 hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className={mini ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
        {children}
        {!mini && (
          <div
            onPointerDown={(e) => drag(e, "size")}
            aria-label={tr("تغيير حجم النافذة")}
            className="absolute bottom-0 left-0 h-5 w-5 cursor-nesw-resize touch-none rounded-tr-md bg-foreground/30"
          />
        )}
      </div>
    </div>
  );
}
