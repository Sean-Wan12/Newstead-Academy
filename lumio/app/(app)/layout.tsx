import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { createClient, getProfile } from "@/utils/supabase/server";
import { getActiveLocation } from "@/lib/location";

// Shared shell for every signed-in screen.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  if (!profile) redirect("/login");

  const supabase = await createClient();
  // RLS limits this to the locations the user may see.
  const { data: locations } = await supabase.from("locations").select("id, name").order("name");
  const activeLocation = await getActiveLocation(profile);

  return (
    <div className="min-h-dvh">
      <AppHeader
        name={profile.full_name}
        role={profile.role}
        locations={locations ?? []}
        activeLocation={activeLocation}
      />
      <main className="container py-8">{children}</main>
    </div>
  );
}
