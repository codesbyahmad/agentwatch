import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import EventsExplorer from "@/components/EventsExplorer";
import { getCurrentUser } from "@/lib/auth.js";

export const metadata = { title: "Events — AgentWatch" };
export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <EventsExplorer />
    </AppShell>
  );
}
