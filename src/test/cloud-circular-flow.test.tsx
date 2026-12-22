import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CloudLanguageProvider } from "@/components/CloudLanguage";
import { CloudCircularFlow } from "@/components/monitoring/station/CloudCircularFlow";
import actesMark from "@/assets/actes-wordmark-only.png.asset.json";
import type { StationOverview } from "@/lib/telemetry/solis.server";
afterEach(cleanup);
const overview = {
  powerKw: 0,
  gridKw: 0,
  genKw: 0,
  batteryKw: -102.4,
  loadKw: 99.9,
  soc: 81,
} as StationOverview;
it("shows real battery discharge and load flow, but not idle or unknown grid-load flow", () => {
  const { container } = render(
    <CloudLanguageProvider>
      <CloudCircularFlow o={overview} paused={false} />
    </CloudLanguageProvider>,
  );
  expect(container.querySelector('[data-flow="battery"]')).toHaveAttribute("data-direction", "-1");
  expect(container.querySelector('[data-flow="load"]')).toHaveAttribute("data-direction", "1");
  expect(container.querySelector('[data-flow="solar"]')).toHaveAttribute("data-direction", "0");
  expect(container.querySelector('[data-flow="gridLoad"] .cloud-flow-dashes')).toBeNull();
  expect(screen.getByText("Total Load")).toBeInTheDocument();
  expect(screen.getByText("81 %")).toBeInTheDocument();
});
it("reverses battery flow for positive charging", () => {
  const { container } = render(
    <CloudLanguageProvider>
      <CloudCircularFlow o={{ ...overview, batteryKw: 24 }} paused={true} />
    </CloudLanguageProvider>,
  );
  expect(container.querySelector('[data-flow="battery"]')).toHaveAttribute("data-direction", "1");
  expect(container.querySelector("svg")).toHaveClass("is-paused");
});
it("shows the ACTES wordmark logo in the inverter circle, without the Arabic tagline", () => {
  const { container } = render(
    <CloudLanguageProvider>
      <CloudCircularFlow o={overview} paused={false} />
    </CloudLanguageProvider>,
  );
  const mark = container.querySelector<HTMLImageElement>(".cloud-circle-inverter-mark");
  expect(mark).not.toBeNull();
  expect(mark?.getAttribute("src")).toBe(actesMark.url);
  const inverter = container.querySelector(".cloud-circle-inverter");
  expect(inverter).not.toBeNull();
  const text = inverter?.textContent ?? "";
  expect(text).not.toContain("ACTES");
  expect(text).not.toContain("أكتس");
  expect(text).not.toContain("أنظمة الطاقة");
});
