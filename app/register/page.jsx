import Link from "next/link";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import RegisterForm from "@/components/RegisterForm";
import { getCurrentUser } from "@/lib/auth.js";

export const metadata = { title: "Create account — AgentWatch" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start blocking rogue agents in minutes. No credit card, no setup call."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="aw-link">
            Log in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
