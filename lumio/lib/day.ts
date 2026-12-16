import type { Json, Tables } from "@/types/database";

// A child's day as an ordered list of moments: check-in, meals, naps, photos, check-out.
export type DayEventKind = "in" | "out" | "meal" | "nap" | "bathroom" | "photo" | "note" | "incident";

export type DayEvent = {
  id: string;
  kind: DayEventKind;
  at: string; // ISO time
  until: string | null; // naps only: null means still asleep
  title: string;
  note: string | null;
  photoUrl: string | null;
};

type Log = Pick<Tables<"attendance_logs">, "check_in_at" | "check_out_at">;
type Activity = Pick<Tables<"daily_activities">, "id" | "activity_type" | "details" | "notes" | "logged_at" | "media_urls">;

function text(details: Json, key: string): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const value = details[key];
  return typeof value === "string" ? value : null;
}

function title(a: Activity): string {
  switch (a.activity_type) {
    case "meal": {
      const meal = text(a.details, "meal") ?? "Meal";
      const amount = text(a.details, "amount");
      return amount ? `${meal}, ate ${amount.toLowerCase()}` : meal;
    }
    case "nap":
      return "Nap";
    case "bathroom": {
      if (text(a.details, "method") === "potty") return "Potty";
      const kind = text(a.details, "kind");
      return kind ? `Diaper, ${kind === "BM" ? "BM" : kind.toLowerCase()}` : "Diaper";
    }
    case "photo":
      return "Photo";
    case "incident":
      return "Incident";
    default:
      return "Note";
  }
}

export function buildDay(log: Log | undefined, activities: Activity[], photoUrls: Map<string, string> = new Map()): DayEvent[] {
  const events: DayEvent[] = activities.map((a) => ({
    id: a.id,
    kind: a.activity_type,
    at: (a.activity_type === "nap" && text(a.details, "start")) || a.logged_at,
    until: a.activity_type === "nap" ? text(a.details, "end") : null,
    title: title(a),
    note: a.notes,
    photoUrl: photoUrls.get(a.media_urls[0] ?? "") ?? null,
  }));
  const blank = { until: null, note: null, photoUrl: null };
  if (log?.check_in_at) events.push({ id: "in", kind: "in", at: log.check_in_at, title: "Checked in", ...blank });
  if (log?.check_out_at) events.push({ id: "out", kind: "out", at: log.check_out_at, title: "Checked out", ...blank });
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
