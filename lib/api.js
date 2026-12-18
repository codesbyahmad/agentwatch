import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth.js";

export class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

export function ok(data, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message, status = 400, details = null) {
  const payload = { error: message };
  if (details) payload.details = details;
  return NextResponse.json(payload, { status });
}

/**
 * Wraps a route handler so expected HttpErrors become clean JSON responses and
 * unexpected errors never leak stack traces to the client.
 */
export function withRoute(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof HttpError) {
        return fail(error.message, error.status, error.details);
      }
      console.error("[agentwatch:api]", error);
      return fail("Something went wrong on our side. Please try again.", 500);
    }
  };
}

export async function readJson(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  return body;
}

export function validationError(error) {
  return new HttpError(
    422,
    "Please check the highlighted fields.",
    error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }))
  );
}

export function parseWith(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw validationError(result.error);
  return result.data;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new HttpError(401, "You need to sign in to continue.");
  }
  return user;
}

export function assertObjectId(value, label = "id") {
  if (!/^[a-f0-9]{24}$/i.test(String(value || ""))) {
    throw new HttpError(400, `Invalid ${label}.`);
  }
  return String(value);
}
