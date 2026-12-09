import { redirect } from "next/navigation";

// Middleware sends signed-in users to their home and everyone else to /login.
export default function Home() {
  redirect("/login");
}
