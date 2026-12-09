import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Admin · Lumio" };

// Placeholder until its phase is built.
export default function AdminPage() {
  return (
    <Card className="mx-auto max-w-md text-center">
      <CardHeader>
        <CardTitle>Admin</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">Overview, rooms, children and staff come in Phase 5.</CardContent>
    </Card>
  );
}
