// Edge Function: يرسل Web Push للطالب عند تغيّر حالة طلبه (حتى لو الموقع مقفول)
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT")!,   // مثال: mailto:you@example.com
  Deno.env.get("VAPID_PUBLIC")!,
  Deno.env.get("VAPID_PRIVATE")!,
);

Deno.serve(async (req) => {
  const { record, old_record } = await req.json();
  if (!record || record.status === old_record?.status || !record.student_id) return new Response("skip");
  const q = "Q-" + String(record.queue_no ?? record.num ?? 0).padStart(3, "0");
  const msgs: Record<string, string> = {
    confirmed: `👍 تم تأكيد طلبك ${q}`,
    preparing: `👨‍🍳 طلبك ${q} قيد التحضير`,
    ready: `✅ طلبك ${q} جاهز للاستلام من ${record.cafe_name}`,
  };
  const body = msgs[record.status];
  if (!body) return new Response("skip");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data } = await sb.from("push_subs").select("id,sub").eq("user_id", record.student_id);
  await Promise.all((data ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ title: "Quick Queue", body, tag: record.id }));
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await sb.from("push_subs").delete().eq("id", s.id);
    }
  }));
  return new Response("ok");
});
