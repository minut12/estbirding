// redeploy-marker: P226g 2026-12-27 (pushes of Ideed ja vead)
// supabase/functions/board-push/index.ts
//
// POST {} -> sends what waits in board_pushes. Called by public.board_notify through m7_call_ef.
// Who gets a push is decided in the database; board_push_take() marks the rows as sent, so nothing goes out twice.
// Auth: x-webhook-secret must equal env VAATLUSTE_WEBHOOK_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { boardMessage, type BoardPush } from "../_shared/boardPush.ts";

type Row = BoardPush & { endpoint: string; key_p256dh: string; key_auth: string };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("VAATLUSTE_WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-webhook-secret") !== secret) return json(401, { error: "unauthorized" });
  try {
    webpush.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT") || "mailto:admin@estbirding.ee",
      Deno.env.get("VAPID_PUBLIC_KEY") ?? "",
      Deno.env.get("VAPID_PRIVATE_KEY") ?? "",
    ); // throws without the keys, before anything is marked as sent
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await sb.rpc("board_push_take");
    if (error) throw new Error(error.message);

    const out = { sent: 0, expired: 0, errors: 0 };
    await Promise.all(((data ?? []) as Row[]).map(async (r) => {
      try {
        await webpush.sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.key_p256dh, auth: r.key_auth } },
          JSON.stringify(boardMessage(r)),
          { TTL: 86400, urgency: "high", timeout: 10_000 },
        );
        out.sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          const del = await sb.from("push_subscriptions").delete().eq("endpoint", r.endpoint);
          if (del.error) console.warn("[board-push] expired device stays:", del.error.message);
          out.expired++;
        } else {
          out.errors++;
          console.error("[board-push] failed:", status ?? null, e instanceof Error ? e.message : String(e));
        }
      }
    }));
    console.log("[board-push]", JSON.stringify(out));
    return json(200, out);
  } catch (e) {
    console.error("[board-push]", e instanceof Error ? e.message : String(e));
    return json(500, { error: "failed" });
  }
});
