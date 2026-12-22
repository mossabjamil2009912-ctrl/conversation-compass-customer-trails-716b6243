import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppFullscreen } from "@/components/AppFullscreen";
import { toast } from "sonner";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(document, "fullscreenElement"); Reflect.deleteProperty(document.documentElement, "requestFullscreen"); });

it("hides the application fullscreen button on Android phones", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36");
  render(<AppFullscreen />);
  expect(screen.queryByRole("button", { name: "ملء شاشة التطبيق" })).not.toBeInTheDocument();
});

it("keeps the application fullscreen button on desktop", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36");
  render(<AppFullscreen />);
  expect(screen.getByRole("button", { name: "ملء شاشة التطبيق" })).toBeInTheDocument();
});

it("fills the whole application and returns without replacing page content", async () => {
  let current: Element | null = null;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => current });
  const request = vi.fn(async () => { current = document.documentElement; document.dispatchEvent(new Event("fullscreenchange")); });
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: request });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: vi.fn(async () => { current = null; document.dispatchEvent(new Event("fullscreenchange")); }) });
  const view = render(<><input aria-label="محتوى الصفحة" defaultValue="عرض محفوظ" /><AppFullscreen /></>);
  const input = screen.getByLabelText("محتوى الصفحة");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "ملء شاشة التطبيق" })); });
  expect(request).toHaveBeenCalledOnce();
  expect(current).toBe(document.documentElement);
  expect(screen.getByRole("button", { name: "العودة من ملء شاشة التطبيق" })).toHaveAttribute("aria-pressed", "true");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "العودة من ملء شاشة التطبيق" })); });
  expect(current).toBeNull();
  expect(view.container.querySelector("input")).toBe(input);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "ملء شاشة التطبيق" })); });
  act(() => { current = null; document.dispatchEvent(new Event("fullscreenchange")); });
  expect(screen.getByRole("button", { name: "ملء شاشة التطبيق" })).toHaveAttribute("aria-pressed", "false");
});

it("does not pretend to be fullscreen when the browser refuses", async () => {
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: vi.fn().mockRejectedValue(new Error("denied")) });
  render(<AppFullscreen />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "ملء شاشة التطبيق" })); });
  expect(screen.getByRole("button", { name: "ملء شاشة التطبيق" })).toHaveAttribute("aria-pressed", "false");
  expect(toast.error).toHaveBeenCalled();
});