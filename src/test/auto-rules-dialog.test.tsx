import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AutoRulesDialog } from "@/components/AutoRulesDialog";
import { emptyRule, type CatItem } from "@/lib/auto-rules";
const fake = vi.hoisted(() => ({ save: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("@/lib/crm.functions", () => ({ saveAutoRules: fake.save }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
afterEach(() => { cleanup(); fake.save.mockClear(); });
const base = { unit: "حبة", price: 1, specs: [], kind: "item", active: true };
const items: CatItem[] = [
  { ...base, key: "BAT_UF5000", name: "UF5000 5.12 كيلو", category: "batteries" },
  { ...base, key: "BAT_FIDUS_PRO_5_12K", name: "فيدوس برو 5.12 كيلو", category: "batteries" },
];
function mount() {
  const item = { ...base, key: "EXTRA", name: "استند", category: "other", auto_rules: [{ ...emptyRule(), scope: "custom", bat_kwh: [5.12] }] };
  render(<AutoRulesDialog item={item} items={items} pw="test-only" onClose={() => {}} onSaved={() => {}} />);
}
it("saves only the selected battery model alongside the existing capacity", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "UF5000 5.12 كيلو — BAT_UF5000" }));
  expect(screen.getByRole("button", { name: "أي موديل" })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: "فيدوس برو 5.12 كيلو — BAT_FIDUS_PRO_5_12K" })).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(screen.getByRole("button", { name: "حفظ القاعدة" }));
  await waitFor(() => expect(fake.save).toHaveBeenCalledWith({ data: { pw: "test-only", key: "EXTRA", rules: [expect.objectContaining({ battery_keys: ["BAT_UF5000"], bat_kwh: [5.12] })] } }));
});
it("resets selected models to any model without clearing capacity", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "فيدوس برو 5.12 كيلو — BAT_FIDUS_PRO_5_12K" }));
  fireEvent.click(screen.getByRole("button", { name: "أي موديل" }));
  expect(screen.getByRole("button", { name: "أي موديل" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "حفظ القاعدة" }));
  await waitFor(() => expect(fake.save).toHaveBeenCalledWith({ data: { pw: "test-only", key: "EXTRA", rules: [expect.objectContaining({ battery_keys: [], bat_kwh: [5.12] })] } }));
});