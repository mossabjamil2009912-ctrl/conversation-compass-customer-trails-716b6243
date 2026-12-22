import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SystemEditor } from "@/components/SystemEditor";
import type { ReportLine } from "@/lib/report-spec";
vi.mock("@/lib/use-back-layer", () => ({ useBackLayer: vi.fn() }));
afterEach(cleanup);
const lines: ReportLine[] = [
  { key: "INV_DEYE_8K_1P", name: "إنفرتر دايا 8 كيلو", category: "inverters", qty: 1, price: 100 },
  { key: "PV_SUNTECH_720", name: "ألواح سنتك 720 وات", category: "panels", qty: 11, price: 10 },
  { key: "wire", name: "كابل", category: "ac_cables", qty: 4, price: 2 },
];
describe("system editor controls", () => {
  it("cancel leaves source quantities unchanged and applies nothing", () => {
    const apply = vi.fn(), close = vi.fn();
    render(<SystemEditor lines={lines} onClose={close} onApply={apply} />);
    fireEvent.change(screen.getByLabelText("كمية كابل"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "إلغاء" }));
    expect(close).toHaveBeenCalledOnce();
    expect(apply).not.toHaveBeenCalled();
    expect(lines[2]?.qty).toBe(4);
  });
  it("keeps independently edited strings and quantities on application", () => {
    const apply = vi.fn();
    render(<SystemEditor lines={lines} onClose={() => {}} onApply={apply} />);
    fireEvent.change(screen.getByLabelText("كمية كابل"), { target: { value: "7.5" } });
    fireEvent.click(screen.getByRole("button", { name: "توزيع الاسترنقات" }));
    fireEvent.click(screen.getByRole("button", { name: "توزيع مخصص" }));
    fireEvent.change(screen.getByLabelText("ألواح استرنق 1"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("ألواح استرنق 2"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("مدخل استرنق 2"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "تطبيق وتحديث الملف" }));
    expect(apply).toHaveBeenCalledOnce();
    const result = apply.mock.calls[0]?.[0] as ReportLine[];
    expect(result.find((l) => l.key === "wire")?.qty).toBe(7.5);
    expect(result[0]?.pvConnections?.map((c) => c.panels)).toEqual([5, 6]);
  });
});