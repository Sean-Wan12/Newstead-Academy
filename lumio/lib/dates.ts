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
