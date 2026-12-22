// Prepare a bounded request only for the quote branch; leave all other bot services unchanged.
const session = $("Get Session").first().json || {};
const incoming = $("Parse Message").first().json || {};
let text = String(incoming.text || "")
  .trim()
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
if (text === "00") text = "back_step";
const step = String(session.step || "start");
let saved = { state: { answers: [] }, draft: {} };
try {
  if (String(session.pump_capacity || "").startsWith("CQ1:"))
    saved = JSON.parse(String(session.pump_capacity).slice(4));
} catch (e) {}
const entry =
  text === "quote_start" ||
  step === "menu_sys3" ||
  (["quote_menu", "main_menu"].includes(step) && text === "1");
const resume =
  String(session.pump_capacity || "").startsWith("CQ1:") &&
  ["qnext_ask", "rep_next", "buy_ask"].includes(step) &&
  !/^aq_|^buy_|^study_|^sld_/.test(text);
const use_customer_step = text !== "0" && (entry || step.startsWith("cq_") || resume);
if (entry && step !== "menu_sys3") saved = { state: { answers: [] }, draft: {} };
let normalizedInput = cqFlowInput(incoming, saved);
if (normalizedInput.trim() === "رجوع") normalizedInput = "back_step";
// Keep combination selections compatible with the already-published quote endpoint.
const bundle = normalizedInput.match(/^cq:extras:bundle:((?:lp|grid|mount)(?:\+(?:lp|grid|mount))*)$/);
if (bundle) {
  saved.draft = Object.fromEntries(bundle[1].split("+").map(id => [id, 1]));
  normalizedInput = "cq:extras:continue";
} else if (normalizedInput === "cq:extras:none") {
  saved.draft = {};
  normalizedInput = "cq:extras:continue";
}
const validName = step === "cq_name" && normalizedInput.trim().length >= 2 && normalizedInput.trim().length <= 120 && !/^(?:cq:|back_step|__invalid)/.test(normalizedInput);
const input = step === "cq_name" ? validName ? "quote" : "" : (entry && step !== "menu_sys3") ? "" : normalizedInput;
return [
  {
    json: {
      ...$input.first().json,
      use_customer_step,
      customer_flow_input: normalizedInput,
      customer_step_request: {
        phone: incoming.phone,
        name: step === "cq_name" ? validName ? normalizedInput.slice(0,120) : "" : String(session.customer_name || "").slice(0,120),
        inboundId: incoming.message_id,
        state: saved.state,
        draft: saved.draft || {},
        input,
      },
    },
  },
];
