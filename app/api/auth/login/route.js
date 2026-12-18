import { connectDB } from "@/lib/db.js";
import { HttpError, ok, parseWith, readJson, withRoute } from "@/lib/api.js";
import {
  createSessionCookie,
  sanitizeUser,
  verifyPassword,
} from "@/lib/auth.js";
import { LoginSchema } from "@/lib/validators.js";
import User from "@/models/User.js";

export const POST = withRoute(async (request) => {
  const body = parseWith(LoginSchema, await readJson(request));

  await connectDB();

  const user = await User.findOne({ email: body.email }).lean();
  const valid = user
    ? await verifyPassword(body.password, user.passwordHash)
    : false;

  if (!user || !valid) {
    throw new HttpError(401, "Invalid email or password.");
  }

  await createSessionCookie(user);

  return ok({ user: sanitizeUser(user) });
});
