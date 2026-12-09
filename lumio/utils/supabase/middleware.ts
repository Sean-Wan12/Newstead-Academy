// Refreshes the session cookie on every request and enforces role-based routes.
// This is a convenience layer for navigation; the real data protection is RLS in the database.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { HOME_FOR_ROLE, ROUTE_ROLES } from "@/lib/roles";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getUser() checks the token with Supabase; never trust getSession() alone on the server.
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const section = Object.keys(ROUTE_ROLES).find((p) => path === p || path.startsWith(p + "/"));
  const isEntry = path === "/" || path === "/login";

  const redirectTo = (to: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!section && !isEntry) return response;

  if (!user) return path === "/login" ? response : redirectTo("/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const role = profile?.role;
  if (!role) return path === "/login" ? response : redirectTo("/login");

  const home = HOME_FOR_ROLE[role];
  if (isEntry) return redirectTo(home);
  if (section && !ROUTE_ROLES[section].includes(role)) return redirectTo(home);

  return response;
}
