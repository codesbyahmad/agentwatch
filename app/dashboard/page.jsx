import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import DashboardClient from "@/components/DashboardClient";
import { getCurrentUser } from "@/lib/auth.js";

export const metadata = { title: "Dashboard — AgentWatch" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <DashboardClient user={user} />
    </AppShell>
  );
}
