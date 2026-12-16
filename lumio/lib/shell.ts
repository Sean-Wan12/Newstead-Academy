import type { Role } from "@/types/database";
import type { NavCentre } from "@/components/side-nav";

// What the menus need to know about the signed-in person.
export type ShellProps = { name: string | null; role: Role; centres: NavCentre[] };

export const SIDEBAR_COOKIE = "lumio_sidebar";
