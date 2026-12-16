import { cookies } from "next/headers";
import type { Role } from "@/types/database";

export const LOCATION_COOKIE = "lumio_location";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isLocationId(value: string) {
  return UUID.test(value);
}

// The location the current screen should show. Staff are fixed to their own.
// Admins can pick one, or null = all locations.
export async function getActiveLocation(profile: { role: Role; location_id: string | null }) {
  if (profile.role !== "admin") return profile.location_id;
  const value = (await cookies()).get(LOCATION_COOKIE)?.value;
  return value && isLocationId(value) ? value : null;
}
