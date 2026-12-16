import type { Role } from "@/types/database";

// Which roles may open which section.
export const ROUTE_ROLES: Record<string, Role[]> = {
  "/admin": ["admin", "director"],
  "/children": ["teacher", "director", "admin"],
  "/classroom": ["teacher", "director", "admin"],
  "/family": ["parent"],
};

// Who may add, edit or remove children and their contacts.
export const canManage = (role: Role) => role === "admin" || role === "director";

// Where each role lands after sign-in.
export const HOME_FOR_ROLE: Record<Role, string> = {
  admin: "/admin",
  director: "/admin",
  teacher: "/classroom",
  parent: "/family",
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  director: "Director",
  teacher: "Teacher",
  parent: "Parent",
};
