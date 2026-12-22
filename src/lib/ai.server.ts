import { streamGemini } from "./gemini.server";
export { AiError } from "./gemini.server";

export async function askAI(opts: {
  instructions: string;
  input: string;
  schema?: { name: string; schema: Record<string, unknown> };
}): Promise<string> {
  let out = "";
  for await (const text of streamGemini({
    instructions: opts.instructions,
    messages: [{ role: "user", content: opts.input }],
    ...(opts.schema ? { schema: opts.schema } : {}),
  })) out += text;
  return out.trim();
}
