import { z } from "zod";

export const MintTokenSchema = z.object({
  sessionId: z.string().trim().min(1).max(128).optional(),
  ttlSeconds: z.number().int().min(60).max(3600).optional().default(600),
  allowedTools: z
    .array(z.string().trim().min(1).max(64))
    .max(50)
    .optional(),
});

export const RevokeTokenSchema = z.object({
  jti: z.string().trim().min(8).max(200),
  sessionId: z.string().trim().min(1).max(128).optional(),
});

export const SimulateSchema = z.object({
  scenario: z.enum(["normal_task", "scraper_loop", "indirect_injection_leak"]),
});

export const EventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  decision: z.enum(["ALLOW", "FLAG", "BLOCKED"]).optional(),
  attackType: z
    .enum([
      "NONE",
      "LOOP_STORM",
      "SCRAPER_ABUSE",
      "PROMPT_INJECTION",
      "DATA_EXFILTRATION",
      "UNAUTHORIZED_TOOL",
      "TAINT_ESCALATION",
      "INSPECTION_FAILURE",
    ])
    .optional(),
  agentId: z
    .string()
    .regex(/^[a-f0-9]{24}$/i, "Invalid agent id")
    .optional(),
  search: z.string().trim().max(120).optional(),
});
