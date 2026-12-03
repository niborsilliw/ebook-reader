// A daily question allowance per reader keeps AI costs bounded during the free beta.
// The day runs midnight to midnight, London time. Set DAILY_QUESTIONS to change it.

export const DAILY_QUESTIONS = Math.max(1, Number(process.env.DAILY_QUESTIONS) || 30);

/** The last midnight in London, as an instant. */
export function startOfLondonDay(now: Date = new Date()): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  );
  const sinceMidnight = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + now.getMilliseconds();
  return new Date(now.getTime() - sinceMidnight);
}
