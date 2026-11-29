// Runs once a day on Vercel (see site/vercel.json) to make one small request to Supabase.
// Supabase's free plan pauses a project after 7 days without use, which would stop sign-in,
// online saving, and shared notes; a daily visit keeps it awake. Uses only the publishable
// key, which is public anyway (it's in the app's code).
const SUPABASE_URL = "https://uksdwlpddssxodyddyal.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_e_VLlyAY1px4mqT1ek7WWQ_2Z8YxHKt";

module.exports = async (request, response) => {
  try {
    // Looks up a shared note that doesn't exist: a real database query, and returns nothing.
    const answer = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_shared_note`, {
      method: "POST",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ share_id: "00000000-0000-4000-8000-000000000000" }),
    });
    response.status(answer.ok ? 200 : 502).json({ supabase: answer.status });
  } catch {
    response.status(502).json({ supabase: "unreachable" });
  }
};
