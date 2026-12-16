import { fromZonedTime } from "date-fns-tz";
import { TIMEZONE } from "@/lib/utils";

// Today's date in Toronto as YYYY-MM-DD (matches the database default).
export function torontoToday(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(d);
}

export function torontoHour(d = new Date()) {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, hour: "numeric", hourCycle: "h23" }).format(d));
}

// "8:42 AM" in Toronto time.
export function formatTime(iso: string | null | undefined) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function initials(first: string, last: string) {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

// Midnight today in Toronto, as an ISO time. Handles daylight saving.
export function torontoDayStart(d = new Date()) {
  return fromZonedTime(`${torontoToday(d)}T00:00:00`, TIMEZONE).toISOString();
}

// "Wednesday, December 16" in Toronto.
export function formatToday(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, weekday: "long", month: "long", day: "numeric" }).format(d);
}

// Plain dates like a birthday have no time or time zone, so they are read and shown as UTC.
const plain = (date: string) => new Date(`${date}T00:00:00Z`);

// "Apr 1, 2024"
export function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(plain(date));
}

// "8 months", "2 years", "2 years 8 months"
export function formatAge(dob: string, today = torontoToday()) {
  const [a, b] = [plain(dob), plain(today)];
  const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
  if (months < 0) return "Not born yet";
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const years = Math.floor(months / 12);
  if (!years) return unit(months, "month");
  return months % 12 ? `${unit(years, "year")} ${unit(months % 12, "month")}` : unit(years, "year");
}
