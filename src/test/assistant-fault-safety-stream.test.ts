import { expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("@/lib/assistant-faults.server", () => ({ faultConversation: () => ({ brand: "Deye", model: "SUN-6K-SG04LP1-EU", code: "F18", hazard: true }), answerFault: mock.answer }));
import { streamAnswer } from "@/lib/catalog-assistant.server";
it("shows immediate hazard guidance before awaiting manufacturer research", async () => {
  let finish: (text: string) => void = () => {};
  mock.answer.mockImplementation(() => new Promise((ok) => { finish = ok; }));
  const stream = await streamAnswer([{ role: "user", content: "Deye SUN-6K-SG04LP1-EU F18 دخان" }], { admin: false, phone: null, teamId: null });
  const reader = stream.getReader();
  const first = await reader.read(); expect(new TextDecoder().decode(first.value)).toContain("ابتعد عن الجهاز");
  await vi.waitFor(() => expect(mock.answer).toHaveBeenCalledOnce());
  finish("لم يتأكد معنى العطل");
  const next = await reader.read(); expect(new TextDecoder().decode(next.value)).toContain("لم يتأكد");
  expect((await reader.read()).done).toBe(true);
});
