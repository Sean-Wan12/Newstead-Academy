import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Family · Lumio" };

// Placeholder until its phase is built.
export default function FamilyPage() {
  return (
    <Card className="mx-auto max-w-md text-center">
      <CardHeader>
        <CardTitle>Family</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">Your child's day comes in Phase 4.</CardContent>
    </Card>
  );
}
