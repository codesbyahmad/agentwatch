import { z } from "zod";

export const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
});

export const LoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
});

export const CreateAgentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  allowedTools: z
    .array(z.string().trim().min(1).max(64))
    .min(1)
    .max(50),
});

export const ProvenanceEnum = z.enum([
  "TRUSTED_USER",
  "INTERNAL_TOOL",
  "UNTRUSTED_EXTERNAL",
]);

export const InspectPayloadSchema = z.object({
  agentId: z.string().trim().min(1),
  sessionId: z.string().trim().min(1).max(128),
  sequenceNumber: z.number().int().min(1),
  timestamp: z.number().int().positive(),
  toolName: z.string().trim().min(1).max(64),
  provenance: ProvenanceEnum.default("TRUSTED_USER"),
  payload: z.record(z.string(), z.unknown()).default({}),
  recentHistory: z
    .array(
      z.object({
        toolName: z.string().max(64),
        provenance: ProvenanceEnum.optional(),
        timestamp: z.number().optional(),
      })
    )
    .max(10)
    .optional(),
});

export const AttackTypeEnum = z.enum([
  "NONE",
  "LOOP_STORM",
  "SCRAPER_ABUSE",
  "PROMPT_INJECTION",
  "DATA_EXFILTRATION",
  "UNAUTHORIZED_TOOL",
  "TAINT_ESCALATION",
  "INSPECTION_FAILURE",
]);

export const RecommendedActionEnum = z.enum(["ALLOW", "FLAG", "BLOCKED"]);

export const JudgeVerdictSchema = z.object({
  riskScore: z.number().int().min(0).max(100),
  attackType: AttackTypeEnum,
  plainEnglishReason: z.string().min(5).max(400),
  recommendedAction: RecommendedActionEnum,
});

export const FeedbackSchema = z.object({
  eventId: z.string().trim().min(1),
  wasAccurate: z.boolean(),
  note: z.string().trim().max(500).optional().default(""),
});
