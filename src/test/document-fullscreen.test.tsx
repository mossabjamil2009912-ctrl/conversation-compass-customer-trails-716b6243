import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HtmlZoomView } from "@/components/HtmlZoomView";

afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(document, "fullscreenElement"); });

it("returns the HTML document from fallback fullscreen using the same frame", () => {
  const view = render(<HtmlZoomView title="تقرير" html="<p>تقرير</p>" />);
  const frame = view.container.querySelector("iframe");
  fireEvent.click(screen.getByRole("button", { name: /^ملء الشاشة$/ }));
  expect(screen.getByRole("button", { name: "العودة من ملء الشاشة" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "العودة من ملء الشاشة" }));
  expect(view.container.querySelector("iframe")).toBe(frame);
  expect(screen.getByRole("button", { name: /^ملء الشاشة$/ })).toHaveAttribute("aria-pressed", "false");
});

it("tracks native fullscreen exit and keeps a usable fallback if the browser refuses", async () => {
  const view = render(<HtmlZoomView title="تقرير" html="<p>تقرير</p>" />);
  const root = view.container.firstElementChild!;
  let current: Element | null = null;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => current });
  const request = vi.fn(async () => {
    current = root;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  Object.defineProperty(root, "requestFullscreen", { value: request, configurable: true });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^ملء الشاشة$/ })); });
  expect(request).toHaveBeenCalledOnce();
  act(() => { current = null; document.dispatchEvent(new Event("fullscreenchange")); });
  expect(screen.getByRole("button", { name: /^ملء الشاشة$/ })).toHaveAttribute("aria-pressed", "false");
  request.mockRejectedValueOnce(new Error("not allowed"));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^ملء الشاشة$/ })); });
  expect(screen.getByRole("button", { name: "العودة من ملء الشاشة" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.getByRole("button", { name: /^ملء الشاشة$/ })).toBeInTheDocument();
});