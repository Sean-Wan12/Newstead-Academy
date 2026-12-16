import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { centreName, inCentreOrder } from "@/components/centre-name";
import { Sidebar } from "@/components/sidebar";
import { SiteFooter } from "@/components/site-footer";
import { createClient, getProfile } from "@/utils/supabase/server";
import { getRooms } from "@/lib/rooms";
import { SIDEBAR_COOKIE } from "@/lib/shell";

// Shared shell for every signed-in screen.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  const isStaff = profile.role !== "parent";

  const supabase = await createClient();
  // RLS limits both to what this person may see.
  const [{ data: locations }, rooms] = await Promise.all([
    supabase.from("locations").select("id, name"),
    isStaff ? getRooms() : [],
  ]);
  const centres = inCentreOrder(locations ?? []).map((l) => ({
    id: l.id,
    name: centreName(l.name),
    rooms: rooms.filter((r) => r.location_id === l.id).map((r) => ({ id: r.id, name: r.name })),
  }));
  const shell = { name: profile.full_name, role: profile.role, centres };
  const startFolded = (await cookies()).get(SIDEBAR_COOKIE)?.value === "folded";

  return (
    <div className="flex min-h-dvh">
      <a href="#content" className="sr-only z-50 rounded-control bg-primary px-4 py-3 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      {isStaff && <Sidebar {...shell} startFolded={startFolded} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader {...shell} />
        <main id="content" tabIndex={-1} className="container flex-1 scroll-mt-header py-8 focus-visible:ring-0 sm:py-10">{children}</main>
        <SiteFooter />
      </div>
    </div>
  );
}
