import { ok, withRoute } from "@/lib/api.js";
import { clearSessionCookie } from "@/lib/auth.js";

export const POST = withRoute(async () => {
  await clearSessionCookie();
  return ok({ success: true });
});
