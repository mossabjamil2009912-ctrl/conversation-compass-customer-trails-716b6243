import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Managed five-minute polling; manual requests share the same in-flight reservation.
export const Route = createFileRoute("/api/public/jobs/telemetry-poll")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { pollAll } = await import("@/lib/telemetry/poll.server");
        return Response.json(await pollAll());
      },
    },
  },
});
