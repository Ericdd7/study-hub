// A calendar subscription for Study Hub deadlines, served by Vercel at /api/calendar?code=<secret>.
// Apple Calendar and Google Calendar check this address every few hours. The code is the
// person's secret calendar code (supabase/calendar_feeds.sql); it only ever reveals deadlines.
// The calendar format matches src/calendarExport.ts (src/calendarExport.test.ts compares them).
const SUPABASE_URL = "https://uksdwlpddssxodyddyal.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_e_VLlyAY1px4mqT1ek7WWQ_2Z8YxHKt";
const EVENT_MINUTES = 30;

function icsTime(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(text) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function foldLine(line) {
  const bytes = new TextEncoder();
  const parts = [];
  let current = "";
  for (const ch of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes.encode(current + ch).length > limit) {
      parts.push(current);
      current = ch;
    } else current += ch;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function buildCalendar(deadlines, name, stamp) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Study Hub//Deadlines//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${icsText(name)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT4H",
    "X-PUBLISHED-TTL:PT4H",
  ];
  for (const deadline of deadlines) {
    if (deadline.done) continue;
    const summary = icsText(`${deadline.course} ${deadline.title}`);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${deadline.id}@study-hub`,
      `DTSTAMP:${icsTime(stamp)}`,
      `DTSTART:${icsTime(deadline.dueAt - EVENT_MINUTES * 60_000)}`,
      `DTEND:${icsTime(deadline.dueAt)}`,
      `SUMMARY:${summary}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${summary}`,
      "TRIGGER;RELATED=END:-P1D",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${summary}`,
      "TRIGGER;RELATED=END:-PT2H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Only well-formed deadlines from the saved list (it comes from the person's own browser). */
function parseDeadlines(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.filter(
    (d) =>
      d &&
      typeof d.id === "string" &&
      typeof d.course === "string" &&
      typeof d.title === "string" &&
      typeof d.dueAt === "number" &&
      Number.isFinite(d.dueAt),
  );
}

async function handler(request, response) {
  const code = String((request.query && request.query.code) || "");
  if (!/^[0-9a-f]{64}$/.test(code)) return response.status(404).send("Not found");
  try {
    const answer = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_calendar_feed`, {
      method: "POST",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ feed_token: code }),
    });
    if (!answer.ok) return response.status(502).send("Calendar unavailable");
    const saved = await answer.json();
    if (saved === null) return response.status(404).send("Not found");
    response.setHeader("Content-Type", "text/calendar; charset=utf-8");
    response.setHeader("Cache-Control", "private, max-age=900");
    return response.status(200).send(buildCalendar(parseDeadlines(saved), "Study Hub", Date.now()));
  } catch {
    return response.status(502).send("Calendar unavailable");
  }
}

module.exports = handler;
module.exports.buildCalendar = buildCalendar;
module.exports.parseDeadlines = parseDeadlines;
