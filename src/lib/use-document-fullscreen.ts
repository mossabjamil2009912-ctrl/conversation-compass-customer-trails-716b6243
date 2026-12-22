import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";
import { useBackLayer } from "./use-back-layer";

// Keep the same viewer mounted: its document, zoom and scroll survive the switch.
export function useDocumentFullscreen(target: RefObject<HTMLDivElement | null>) {
  const [fullscreen, setFullscreen] = useState(false);
  const active = useRef(false);
  const exit = useCallback(() => {
    active.current = false;
    setFullscreen(false);
    if (document.fullscreenElement === target.current && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [target]);
  const toggle = useCallback(() => {
    if (active.current) { exit(); return; }
    const element = target.current;
    if (!element) return;
    active.current = true;
    setFullscreen(true);
    // The fixed layout also works when an embedded preview or phone refuses native fullscreen.
    if (element.requestFullscreen) {
      void element.requestFullscreen().then(() => {
        if (!active.current && document.fullscreenElement === element) {
          void document.exitFullscreen().catch(() => {});
        }
      }).catch(() => {});
    }
  }, [target, exit]);
  useBackLayer(fullscreen, exit);
  useEffect(() => {
    const element = target.current;
    const changed = () => {
      const ownsFullscreen = document.fullscreenElement === element;
      active.current = ownsFullscreen;
      setFullscreen(ownsFullscreen);
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      active.current = false;
      document.removeEventListener("fullscreenchange", changed);
      if (document.fullscreenElement === element && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, [target]);
  useEffect(() => {
    if (!fullscreen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      exit();
    };
    document.addEventListener("keydown", keydown, true);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", keydown, true);
    };
  }, [fullscreen, exit]);
  const fullscreenStyle: CSSProperties = fullscreen
    ? { position: "fixed", inset: 0, width: "100%", height: "100dvh", maxWidth: "none", maxHeight: "none", zIndex: 1000, borderRadius: 0 }
    : {};
  return { fullscreen, toggle, exit, fullscreenStyle };
}