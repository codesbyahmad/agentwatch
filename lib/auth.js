import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { connectDB } from "./db.js";
import User from "../models/User.js";

const SESSION_COOKIE = "aw_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const BCRYPT_ROUNDS = 12;

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("Missing AUTH_SECRET environment variable");
  }
  return new TextEncoder().encode(secret);
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

/**
 * Removes every sensitive field before a user object leaves the server.
 */
export function sanitizeUser(user) {
  if (!user) return null;
  const id = user.id || user._id;
  return {
    id: String(id),
    name: user.name,
    email: user.email,
    role: user.role || "USER",
    createdAt: user.createdAt || null,
  };
}

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password, passwordHash) {
  if (!passwordHash) return false;
  return bcrypt.compare(password, passwordHash);
}

/**
 * Signs an HS256 session JWT and stores it in an HTTP-only secure cookie.
 * Only callable from Route Handlers or Server Actions.
 */
export async function createSessionCookie(user) {
  const userId = String(user.id || user._id);
  const token = await new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role || "USER",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getAuthSecret());

  const store = await cookies();
  store.set(SESSION_COOKIE, token, cookieOptions(SESSION_TTL_SECONDS));
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", cookieOptions(0));
}

/**
 * Reads the session cookie, verifies the JWT, and loads a sanitized user.
 * Returns null for any invalid, expired, or missing session.
 */
export async function getCurrentUser() {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getAuthSecret(), {
      algorithms: ["HS256"],
    });
    if (!payload.sub) return null;

    await connectDB();
    const user = await User.findById(payload.sub)
      .select("name email role createdAt")
      .lean();

    return sanitizeUser(user);
  } catch {
    return null;
  }
}
