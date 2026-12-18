import { connectDB } from "@/lib/db.js";
import {
  HttpError,
  ok,
  parseWith,
  readJson,
  withRoute,
} from "@/lib/api.js";
import {
  createSessionCookie,
  hashPassword,
  sanitizeUser,
} from "@/lib/auth.js";
import { RegisterSchema } from "@/lib/validators.js";
import User from "@/models/User.js";

export const POST = withRoute(async (request) => {
  const body = parseWith(RegisterSchema, await readJson(request));

  await connectDB();

  const existing = await User.findOne({ email: body.email }).select("_id").lean();
  if (existing) {
    throw new HttpError(409, "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(body.password);

  let user;
  try {
    user = await User.create({
      name: body.name,
      email: body.email,
      passwordHash,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new HttpError(409, "An account with this email already exists.");
    }
    throw error;
  }

  await createSessionCookie(user);

  return ok({ user: sanitizeUser(user) }, 201);
});
