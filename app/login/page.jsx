import Link from "next/link";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import LoginForm from "@/components/LoginForm";
import { getCurrentUser } from "@/lib/auth.js";

export const metadata = { title: "Log in — AgentWatch" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to inspect agents, mint capability tokens, and review verdicts."
      footer={
        <>
          New to AgentWatch?{" "}
          <Link href="/register" className="aw-link">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
