import { JudgeVerdictSchema } from "./validators.js";

const DEFAULT_TIMEOUT_MS = 4500;

function failClosedVerdict(reason) {
  return {
    riskScore: 100,
    attackType: "INSPECTION_FAILURE",
    plainEnglishReason: `Fail-closed safeguard triggered: ${reason}`,
    recommendedAction: "BLOCKED",
  };
}

/**
 * Extracts a JSON object from raw model text, stripping optional markdown fences.
 */
function extractJsonObject(rawText) {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Empty model response");
  }
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("No JSON object found in model output");
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}

async function callOpenAICompatible({ apiKey, model, systemPrompt, userPrompt, signal }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`OpenAI-compatible API error: HTTP ${res.status}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || "";
}

async function callGemini({ apiKey, model, systemPrompt, userPrompt, signal }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Gemini API error: HTTP ${res.status}`);
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

/**
 * Provider-swappable AI wrapper with strict timeout, JSON extraction,
 * Zod schema validation, and fail-closed BLOCKED fallback.
 */
export async function askModelForJSON({
  systemPrompt,
  userPrompt,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const model = process.env.AI_MODEL || (provider === "openai" ? "gpt-4o-mini" : "gemini-3.5-flash-lite");
  const apiKey = process.env.AI_API_KEY;

  if (!apiKey) {
    return {
      verdict: failClosedVerdict("AI_API_KEY is not configured."),
      modelUsed: `${provider}:${model}`,
      failedClosed: true,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const rawText =
      provider === "openai"
        ? await callOpenAICompatible({
            apiKey,
            model,
            systemPrompt,
            userPrompt,
            signal: controller.signal,
          })
        : await callGemini({
            apiKey,
            model,
            systemPrompt,
            userPrompt,
            signal: controller.signal,
          });

    const parsedJson = extractJsonObject(rawText);
    const validated = JudgeVerdictSchema.safeParse(parsedJson);

    if (!validated.success) {
      return {
        verdict: failClosedVerdict("Model output failed strict Zod schema validation."),
        modelUsed: `${provider}:${model}`,
        failedClosed: true,
      };
    }

    return {
      verdict: validated.data,
      modelUsed: `${provider}:${model}`,
      failedClosed: false,
    };
  } catch (err) {
    const reason =
      err?.name === "AbortError"
        ? `LLM judge timed out after ${timeoutMs}ms.`
        : err?.message || "Unexpected LLM judge error.";
    return {
      verdict: failClosedVerdict(reason),
      modelUsed: `${provider}:${model}`,
      failedClosed: true,
    };
  } finally {
    clearTimeout(timer);
  }
}
