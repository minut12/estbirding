// redeploy-marker: P219 2026-12-24 (the summary push opens the list of finds)
// redeploy-marker: P210b 2026-12-24 (items[] for the alert groups, avatar icon)
// redeploy-marker: P104b broadcast 2026-10-08
// Web Push via npm:web-push (battle-tested, handles aes128gcm + VAPID).
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { avatarKeys, bellSpecies, itemsForDevice, parseItems, type PushItem } from "../_shared/rarityGroups.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type Device = { endpoint: string; key_p256dh: string; key_auth: string; subscribed_species?: string[] | null; groups?: string[] | null };
type Message = { species: string; title?: string; body?: string; url?: string; tag?: string };

function adminClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}
type Admin = ReturnType<typeof adminClient>;

// P210b: species avatar for the notification. Without one the app icon is shown; a failure never stops a push.
async function loadIcons(sb: Admin, names: string[]): Promise<Map<string, string>> {
  const icons = new Map<string, string>();
  try {
    const all = [...new Set(names)];
    for (let i = 0; i < all.length; i += 20) {
      const part = all.slice(i, i + 20);
      const { data, error } = await sb.from("bird_avatar_map").select("species_key, public_url").in("species_key", part.flatMap(avatarKeys));
      if (error) throw new Error(error.message);
      const byKey = new Map((data ?? []).map((r) => [String(r.species_key), String(r.public_url ?? "")]));
      for (const n of part) {
        const url = avatarKeys(n).map((k) => byKey.get(k)).find((u) => u?.startsWith("https://"));
        if (url) icons.set(n, url);
      }
    }
  } catch (e) {
    console.warn("[push] avatars failed:", errorMessage(e));
  }
  return icons;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const expectedSecret = Deno.env.get('VAATLUSTE_WEBHOOK_SECRET');
  if (req.headers.get('x-webhook-secret') !== expectedSecret) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const {
      species,
      notification_title,
      notification_body,
      notification_url,
      notification_tag,
      broadcast,
      items: rawItems,
      covered,
    } = await req.json();
    // P210b: items go to the devices whose Premium user has one of the item's groups on.
    const items: PushItem[] | null = rawItems === undefined ? null : parseItems(rawItems);
    if (rawItems !== undefined ? items === null : !Array.isArray(species) || species.length === 0) {
      return new Response(JSON.stringify({ error: rawItems !== undefined ? "bad items" : "species array required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@estbirding.ee";
    if (!vapidPublic || !vapidPrivate) {
      return new Response(JSON.stringify({ error: "VAPID keys not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    try {
      webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    } catch (e) {
      return new Response(JSON.stringify({
        error: "VAPID setup failed",
        detail: errorMessage(e),
        vapidPublicLen: vapidPublic.length,
        vapidPrivateLen: vapidPrivate.length,
      }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = adminClient();

    // P104: broadcast=true sends species[0] to every subscription (a brand-new species nobody is subscribed to yet).
    const isBroadcast = broadcast === true;
    const { data, error } = items
      ? await supabase.rpc("get_alert_group_devices")
      : isBroadcast
      ? await supabase.from("push_subscriptions").select("endpoint, key_p256dh, key_auth, subscribed_species")
      : await supabase.rpc("get_subscriptions_for_species", { species_list: species });
    if (error) throw error;
    const subscriptions = data as Device[] | null;

    if (!subscriptions || subscriptions.length === 0) {
      return new Response(
        JSON.stringify({ sent: 0, expired: 0, errors: 0, note: "no matching subscriptions" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    console.log("[push] Found", subscriptions.length, "subscriptions");

    // P210b: a bell is skipped on a device whose own group already covers the species. If the groups
    // cannot be read, every bell goes out.
    const coveredBy: Record<string, string[]> = !items && !isBroadcast && covered && typeof covered === "object" ? covered : {};
    const groupsOf = new Map<string, string[]>();
    if (Object.keys(coveredBy).length > 0) {
      const g = await supabase.rpc("get_alert_group_devices");
      if (g.error) console.warn("[push] groups failed, all bells go out:", g.error.message);
      for (const d of (g.data ?? []) as Device[]) groupsOf.set(d.endpoint, d.groups ?? []);
    }
    const icons = await loadIcons(supabase, items ? items.map((i) => i.species) : species.map(String));

    let sent = 0;
    let expired = 0;
    let errors = 0;
    const errorDetails: Array<Record<string, string | number | null>> = [];

    for (const sub of subscriptions) {
      const messages: Message[] = items
        ? itemsForDevice(items, sub.groups ?? [])
        : (isBroadcast ? [String(species[0])] : bellSpecies(species, sub.subscribed_species ?? [], groupsOf.get(sub.endpoint) ?? [], coveredBy))
          .map((sp) => ({ species: sp, title: notification_title, body: notification_body, url: notification_url, tag: notification_tag }));
      let dead = false;
      for (const { species: sp, title, body, url, tag } of messages) {
        if (dead) break;
        try {
          const pushSub = {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.key_p256dh, auth: sub.key_auth },
          };
          const pushPayload: Record<string, string> = { species: sp };
          if (title) pushPayload.title = title;
          if (body) pushPayload.body = body;
          if (url) pushPayload.url = url;
          if (tag) pushPayload.tag = tag;
          const icon = icons.get(sp);
          if (icon) pushPayload.icon = icon;
          const result = await webpush.sendNotification(
            pushSub,
            JSON.stringify(pushPayload),
            { TTL: 86400, urgency: "high" },
          );
          sent++;
          console.log(
            "[push] Sent:",
            sp,
            "→",
            sub.endpoint.slice(0, 60),
            "status:",
            result?.statusCode,
          );
        } catch (err: unknown) {
          const e = err as { statusCode?: number; body?: string; message?: string };
          const status = e?.statusCode;
          if (status === 404 || status === 410) {
            await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
            expired++;
            dead = true;
            console.log("[push] Removed expired:", sub.endpoint.slice(0, 60));
          } else {
            errors++;
            const detail = {
              species: sp,
              status: status ?? null,
              body: String(e?.body || "").slice(0, 300),
              error: errorMessage(err),
            };
            errorDetails.push(detail);
            console.error("[push] Send failed:", JSON.stringify(detail));
          }
        }
      }
    }

    const result = { sent, expired, errors, errorDetails };
    console.log("[push] Done:", JSON.stringify(result));
    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: unknown) {
    console.error("[push] Unhandled:", e);
    return new Response(JSON.stringify({ error: errorMessage(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
