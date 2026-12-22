import { createFileRoute } from "@tanstack/react-router";

// Public header image for WhatsApp bot messages (non-private brand image). Falls back to the bundled /media/imported/f4effca3-501c-45a6-9e61-a8052e67d2a7/quote-header.jpg.
export const Route = createFileRoute("/api/public/header-image")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { supabaseAdmin } = await import("@/lib/db.server");
        const { data: r } = await supabaseAdmin
          .from("app_settings")
          .select("text_value")
          .eq("key", "header_image")
          .maybeSingle();
        let s: { path?: string; mime?: string } = {};
        try {
          s = JSON.parse(r?.text_value ?? "{}");
        } catch {
          s = {};
        }
        if (s.path?.startsWith("header-image/")) {
          const f = await supabaseAdmin.storage.from("crm-attachments").download(s.path);
          if (f.data)
            return new Response(f.data, {
              headers: {
                "content-type": s.mime || "image/jpeg",
                "cache-control": "public, max-age=31536000, immutable",
              },
            });
        }
        return Response.redirect(new URL("/media/imported/dda57a9c-9979-4a52-aeef-a9976c36e325/quote-header.jpg", request.url).toString(), 302);
      },
    },
  },
});
