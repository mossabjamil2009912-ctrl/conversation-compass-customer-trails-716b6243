import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Public: rewrites a spoken (dialect, misspelled) question into clean Arabic for display only.
export const Route = createFileRoute("/api/public/catalog-fix-question")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("origin") !== new URL(request.url).origin)
          return new Response("Forbidden", { status: 403 });
        let q = "";
        try {
          q = z.object({ q: z.string().max(300) }).parse(await request.json()).q.trim();
        } catch {
          /* empty */
        }
        if (!q) return Response.json({ q: "" }, { status: 400 });
        try {
          const { streamGemini } = await import("@/lib/gemini.server");
          const stream = streamGemini({
              instructions: "صحّح إملاء سؤال عن منتجات طاقة شمسية نُسخ من الصوت باللهجة اليمنية. اكتبه بالعربية الفصحى المختصرة، الأرقام بالأرقام (16 لا ستة عشر)، والماركات: فيدوس، سوليس، دِيِه، لونجي، سانتك، بايلونتك، هايثيوم. لا تغيّر المعنى ولا تجب عن السؤال. أعد السؤال المصحح فقط بلا علامات تنصيص.",
              messages: [{ role: "user", content: q }],
          });
          let corrected = "";
          for await (const part of stream) corrected += part;
          const out = corrected.trim().replace(/^["«]|["»]$/g, "");
          return Response.json({ q: out && out.length < 400 ? out : q });
        } catch {
          return Response.json({ q });
        }
      },
    },
  },
});
