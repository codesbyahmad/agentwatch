import { ok, requireUser, withRoute } from "@/lib/api.js";

export const dynamic = "force-dynamic";

export const GET = withRoute(async () => {
  const user = await requireUser();
  return ok({ user });
});
