import { createServerFn } from "@tanstack/react-start";
import { GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { translateToHindi } from "./translate.server";

export type TranslateResult = { hindi: string; error: null | "credits" | "busy" | "failed" };

export const translateChunk = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ text: z.string().min(1).max(1200) }).parse(d))
  .handler(async ({ data }): Promise<TranslateResult> => {
    try {
      return { hindi: await translateToHindi(data.text), error: null };
    } catch (err) {
      console.error("translateChunk failed", err);
      if (err instanceof PaymentRequiredError) return { hindi: "", error: "credits" };
      if (err instanceof RateLimitError) return { hindi: "", error: "busy" };
      if (err instanceof GatewayError) return { hindi: "", error: "failed" };
      return { hindi: "", error: "failed" };
    }
  });

export type TranscriptResult =
  | { status: "ready"; segments: { text: string; start: number }[]; timed: boolean; lang: string }
  | { status: "pending"; jobId: string }
  | { status: "error"; code: "key" | "limit" | "none" | "failed" };

const SUPADATA = "https://api.supadata.ai/v1/transcript";

function readContent(body: Record<string, unknown>): TranscriptResult {
  const content = body["content"];
  const lang = typeof body["lang"] === "string" ? body["lang"] : "";
  if (typeof content === "string" && content.trim()) {
    return { status: "ready", segments: [{ text: content, start: 0 }], timed: false, lang };
  }
  if (Array.isArray(content)) {
    const segments = content.flatMap((c: unknown) => {
      if (!c || typeof c !== "object") return [];
      const item = c as Record<string, unknown>;
      const text = typeof item["text"] === "string" ? item["text"] : "";
      const offset = typeof item["offset"] === "number" ? item["offset"] : 0;
      return text.trim() ? [{ text, start: offset / 1000 }] : [];
    });
    if (segments.length) return { status: "ready", segments, timed: true, lang };
  }
  return { status: "error", code: "none" };
}

export const fetchTranscript = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        apiKey: z.string().min(1).max(300),
        url: z.string().url().max(500),
        jobId: z
          .string()
          .regex(/^[A-Za-z0-9_-]{1,100}$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<TranscriptResult> => {
    try {
      const target = data.jobId
        ? `${SUPADATA}/${data.jobId}`
        : `${SUPADATA}?url=${encodeURIComponent(data.url)}&text=false&mode=auto`;
      const res = await fetch(target, {
        method: "GET",
        headers: { "x-api-key": data.apiKey },
        signal: AbortSignal.timeout(25_000),
      });
      if (res.status === 401 || res.status === 403) return { status: "error", code: "key" };
      if (res.status === 402 || res.status === 429) return { status: "error", code: "limit" };
      if (res.status === 404 || res.status === 206) return { status: "error", code: "none" };
      if (!res.ok) {
        console.error("Supadata error", res.status, (await res.text()).slice(0, 300));
        return { status: "error", code: "failed" };
      }
      const body = (await res.json()) as Record<string, unknown>;
      if (!data.jobId && typeof body["jobId"] === "string") {
        return { status: "pending", jobId: body["jobId"] };
      }
      if (data.jobId) {
        const status = body["status"];
        if (status === "failed") return { status: "error", code: "none" };
        if (status !== "completed") return { status: "pending", jobId: data.jobId };
      }
      return readContent(body);
    } catch (err) {
      console.error("fetchTranscript failed", err);
      return { status: "error", code: "failed" };
    }
  });
