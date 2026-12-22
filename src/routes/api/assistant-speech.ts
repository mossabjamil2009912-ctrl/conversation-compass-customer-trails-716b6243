import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/assistant-speech")({ server: { handlers: {
  POST: async ({ request }) => { const { handleAssistantAudio } = await import("@/lib/assistant-audio-handler.server"); return handleAssistantAudio(request, "speech"); },
} } });
