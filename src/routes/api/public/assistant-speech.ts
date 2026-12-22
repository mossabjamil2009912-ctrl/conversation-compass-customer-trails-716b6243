import { createFileRoute } from "@tanstack/react-router";

// Retired legacy endpoint: never silently fund speech with workspace credits.
export const Route = createFileRoute("/api/public/assistant-speech")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Retained URL, but the old workspace-funded generation is retired.
        return Response.json({ error: "مسار الصوت القديم متوقف؛ حدّث الصفحة لاستخدام الصوت الجديد." }, { status: 410, headers: { "cache-control": "no-store" } });
      },
    },
  },
});
