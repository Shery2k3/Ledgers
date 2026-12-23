const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const monthName =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const namedDate = new RegExp(
  "\\b(?:on\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th)?\\s*(" +
    monthName +
    ")|(" +
    monthName +
    ")\\s+(\\d{1,2})(?:st|nd|rd|th)?)(?:,?\\s+((?:19|20)\\d{2}))?\\b(?:\\s+ko\\b)?",
  "gi",
);
const clock =
  /\b(?:at\s+)?(?:(subah|shaam|sham|raat|dopahar|dopehar)(?:\s+(?:ko|ke))?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje|bajay|bje|bjay)\b|\b(?:at\s+)?(\d{1,2}):(\d{2})\b|\bat\s+(\d{1,2})(?=\s*$)/gi;
const pad = (n: number) => String(n).padStart(2, "0");

// Strip calendar and clock spans before money extraction, keeping local wall time.
export function extractWhen(input: string, now: string) {
  const dates = [...input.matchAll(namedDate)];
  if (dates.length > 1) return { error: "Use one date." };
  const day = dates[0];
  let date = "";
  if (day) {
    const month =
      months.indexOf((day[2] ?? day[3]).slice(0, 3).toLowerCase()) + 1;
    const md = pad(month) + "-" + pad(Number(day[1] ?? day[4]));
    const year = day[5]
      ? Number(day[5])
      : Number(now.slice(0, 4)) - Number(md > now.slice(5, 10));
    date = year + "-" + md;
    const d = new Date(date + "T00:00:00Z");
    if (
      !Number.isFinite(+d) ||
      d.toISOString().slice(0, 10) !== date ||
      date > now.slice(0, 10)
    )
      return { error: "Check the transaction date." };
  }
  const times = [...input.matchAll(clock)];
  if (times.length > 1) return { error: "Use one time." };
  const match = times[0];
  let time = now.slice(11, 16);
  if (match) {
    const [, part, h, m, unit = "", h24, m24, bare] = match;
    let hour = Number(h ?? h24 ?? bare);
    const minutes = Number(m ?? m24 ?? 0);
    const dayPart = part?.toLowerCase();
    const bareClock = bare !== undefined || unit.toLowerCase().startsWith("b");
    const twelveHour = !bareClock && !!unit;
    if (
      minutes > 59 ||
      hour > 23 ||
      ((twelveHour || dayPart || bare !== undefined) &&
        (hour < 1 || hour > 12)) ||
      (bareClock && hour === 0)
    )
      return { error: "Check the time. Try 10 pm or 22:30." };
    const implied =
      dayPart &&
      (dayPart === "subah" || (dayPart === "raat" && (hour === 12 || hour < 5))
        ? "am"
        : "pm");
    if (twelveHour && implied && implied !== unit.toLowerCase())
      return { error: "Check the time. The time of day and AM/PM disagree." };
    if ((twelveHour || bareClock) && hour <= 12) {
      const period = twelveHour ? unit.toLowerCase() : implied;
      if (!period)
        return {
          error: "Morning or evening?",
          times: ["AM", "PM"].map((p) => ({
            label: hour + ":" + pad(minutes) + " " + p,
            value:
              input.slice(0, match.index) +
              hour +
              ":" +
              pad(minutes) +
              " " +
              p +
              input.slice(match.index + match[0].length),
          })),
        };
      hour = (hour % 12) + (period === "pm" ? 12 : 0);
    }
    time = pad(hour) + ":" + pad(minutes);
  }
  const text = input
    .replace(namedDate, " ")
    .replace(clock, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/\d:|:\d|\b(?:baje|bajay|bje|bjay|am|pm)\b/i.test(text))
    return { error: "Check the time. Try 10 pm or 22:30." };
  return { text, date, time };
}
