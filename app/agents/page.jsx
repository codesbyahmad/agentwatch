import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import AgentsManager from "@/components/AgentsManager";
import { getCurrentUser } from "@/lib/auth.js";

export const metadata = { title: "Agents — AgentWatch" };
export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <AgentsManager />
    </AppShell>
  );
}
