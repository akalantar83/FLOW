import fs from "node:fs";
import path from "node:path";
import * as kv from "./kv_store.tsx";

export const DEFAULT_AI_BASE = "https://jarvisai.to/v1";
export const DEFAULT_AI_MODEL = "gpt-6-astra";

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

export type ResolvedAiConfig = {
  key: string;
  base: string;
  displayBase: string;
  model: string;
  source: "user" | "default";
};

export type PublicAiStatus = {
  hasKey: boolean;
  hasCustomKey: boolean;
  source: "user" | "default";
  baseUrl: string;
  model: string;
  updatedAt: number;
  defaultBase: string;
  defaultModel: string;
};

const aiConfigKey = (u: string) => `ai:config:${u}`;

export function parseDotEnv(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of String(raw || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim().replace(/^export\s+/, "");
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

let cachedDotEnv: Record<string, string> | null = null;
let cachedDotEnvCwd: string | null = null;

export function resetDotEnvCacheForTests(): void {
  cachedDotEnv = null;
  cachedDotEnvCwd = null;
}

export function loadDotEnvFiles(cwd = process.cwd()): Record<string, string> {
  if (cachedDotEnv && cachedDotEnvCwd === cwd) return cachedDotEnv;
  const merged: Record<string, string> = {};
  for (const filename of [".env", ".env.local"]) {
    try {
      const fullPath = path.resolve(cwd, filename);
      if (fs.existsSync(fullPath)) {
        const parsed = parseDotEnv(fs.readFileSync(fullPath, "utf8"));
        Object.assign(merged, parsed);
      }
    } catch {
      // Ignore file read errors in restricted serverless runtimes
    }
  }
  cachedDotEnv = merged;
  cachedDotEnvCwd = cwd;
  return merged;
}

export function getServerEnv(name: string, envMap?: Record<string, string | undefined>): string {
  if (envMap) {
    const mockVal = envMap[name];
    return typeof mockVal === "string" ? mockVal.trim() : "";
  }
  const fileEnv = loadDotEnvFiles();
  const fileVal = fileEnv[name];
  if (typeof fileVal === "string" && fileVal.trim()) return fileVal.trim();
  const runtimeVal = process.env[name];
  return typeof runtimeVal === "string" ? runtimeVal.trim() : "";
}

export function normalizeAiBase(raw?: string, fallbackBase = DEFAULT_AI_BASE): string {
  const b = String(raw || fallbackBase).trim().replace(/\/+$/, "");
  if (!b) return fallbackBase;
  if (/\/v\d+$/i.test(b)) return b;
  return `${b}/v1`;
}

export function toDisplayBase(raw?: string): string {
  return normalizeAiBase(raw).replace(/\/v\d+\/?$/, "");
}

export function shouldUseResponsesApi(baseUrl: string): boolean {
  const normalized = String(baseUrl || "").toLowerCase();
  return normalized.includes("jarvisai.to") || normalized.includes("/responses");
}

export function getDefaultAiSettings(envMap?: Record<string, string | undefined>): {
  key: string;
  base: string;
  displayBase: string;
  model: string;
} {
  const key =
    getServerEnv("AI_API_KEY", envMap) ||
    getServerEnv("AINATIVE_API_KEY", envMap) ||
    "";
  const base = normalizeAiBase(getServerEnv("AI_BASE_URL", envMap) || DEFAULT_AI_BASE);
  const displayBase = toDisplayBase(base);
  const model = getServerEnv("AI_MODEL", envMap) || DEFAULT_AI_MODEL;
  return { key, base, displayBase, model };
}

export async function getAiConfig(
  userId?: string,
  kvGetFn: (key: string) => Promise<any> = kv.get,
  envMap?: Record<string, string | undefined>,
): Promise<ResolvedAiConfig> {
  const defaults = getDefaultAiSettings(envMap);
  if (userId) {
    try {
      const cfg: any = await kvGetFn(aiConfigKey(userId));
      if (cfg?.apiKey && String(cfg.apiKey).trim()) {
        const base = normalizeAiBase(cfg.baseUrl, defaults.base);
        return {
          key: String(cfg.apiKey).trim(),
          base,
          displayBase: toDisplayBase(base),
          model: String(cfg.model || defaults.model).trim() || defaults.model,
          source: "user",
        };
      }
    } catch (e) {
      console.log("getAiConfig error:", String(e));
    }
  }
  return {
    key: defaults.key,
    base: defaults.base,
    displayBase: defaults.displayBase,
    model: defaults.model,
    source: "default",
  };
}

export async function getPublicAiStatus(
  userId?: string,
  kvGetFn: (key: string) => Promise<any> = kv.get,
  envMap?: Record<string, string | undefined>,
): Promise<PublicAiStatus> {
  const defaults = getDefaultAiSettings(envMap);
  let cfg: any = null;
  if (userId) {
    try {
      cfg = (await kvGetFn(aiConfigKey(userId))) || null;
    } catch {
      cfg = null;
    }
  }
  const hasCustomKey = !!(cfg?.apiKey && String(cfg.apiKey).trim());
  const effectiveBase = hasCustomKey ? toDisplayBase(cfg?.baseUrl || defaults.base) : defaults.displayBase;
  const effectiveModel = hasCustomKey
    ? String(cfg?.model || defaults.model).trim() || defaults.model
    : defaults.model;

  return {
    hasKey: hasCustomKey || !!defaults.key,
    hasCustomKey,
    source: hasCustomKey ? "user" : "default",
    baseUrl: effectiveBase,
    model: effectiveModel,
    updatedAt: Number(cfg?.updatedAt) || Date.now(),
    defaultBase: defaults.displayBase,
    defaultModel: defaults.model,
  };
}

function extractTextFromResponseObject(obj: any): string {
  if (!obj || typeof obj !== "object") return "";
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (Array.isArray(obj.output)) {
    const parts: string[] = [];
    for (const item of obj.output) {
      if (item?.type === "message" && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (typeof c?.text === "string") parts.push(c.text);
        }
      } else if (typeof item?.text === "string") {
        parts.push(item.text);
      }
    }
    const joined = parts.join("").trim();
    if (joined) return joined;
  }
  return "";
}

export function extractAssistantContent(rawText: string): string {
  const raw = String(rawText || "").trim();
  if (!raw) throw new Error("AI upstream returned empty body");

  // Support SSE streamed responses ("data: {...}") for both Chat Completions and Responses APIs.
  if (raw.startsWith("data:") || raw.startsWith("event:") || raw.includes("\ndata:")) {
    let assembledDelta = "";
    let doneText = "";
    let completedText = "";

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const chunk = JSON.parse(payload);
        // Responses API events
        if (chunk?.type === "response.output_text.delta" && typeof chunk?.delta === "string") {
          assembledDelta += chunk.delta;
        } else if (chunk?.type === "response.output_text.done" && typeof chunk?.text === "string" && chunk.text.trim()) {
          doneText = chunk.text.trim();
        } else if (chunk?.type === "response.completed" && chunk?.response) {
          const fromCompleted = extractTextFromResponseObject(chunk.response);
          if (fromCompleted) completedText = fromCompleted;
        } else {
          // Standard Chat Completions SSE
          const delta = chunk?.choices?.[0]?.delta?.content ?? chunk?.choices?.[0]?.message?.content;
          if (typeof delta === "string") assembledDelta += delta;
        }
      } catch {
        // Ignore malformed partial SSE frames
      }
    }

    const best = doneText || completedText || assembledDelta.trim();
    if (best) return best;
  }

  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`AI upstream returned non-JSON: ${raw.slice(0, 200)}`);
  }

  const fromResp = extractTextFromResponseObject(data);
  if (fromResp) return fromResp;

  const msgContent = data?.choices?.[0]?.message?.content;
  if (typeof msgContent === "string" && msgContent.trim()) {
    return msgContent.trim();
  }
  if (Array.isArray(msgContent)) {
    const joined = msgContent
      .map((part: any) => (typeof part === "string" ? part : part?.text || ""))
      .join("")
      .trim();
    if (joined) return joined;
  }

  throw new Error(`AI upstream returned empty content: ${raw.slice(0, 200)}`);
}

export function buildChatPayload(
  model: string,
  messages: ChatMsg[],
  opts: { maxTokens?: number; temperature?: number; useMaxCompletionTokens?: boolean } = {},
): Record<string, any> {
  const body: Record<string, any> = {
    model,
    messages,
  };
  const limit = opts.maxTokens ?? 1024;
  if (opts.useMaxCompletionTokens) {
    body.max_completion_tokens = limit;
  } else {
    body.max_tokens = limit;
    if (typeof opts.temperature === "number") {
      body.temperature = opts.temperature;
    } else {
      body.temperature = 0.3;
    }
  }
  return body;
}

export function buildResponsesPayload(
  model: string,
  messages: ChatMsg[],
  opts: { stream?: boolean; maxOutputTokens?: number } = {},
): Record<string, any> {
  const sysParts: string[] = [];
  const inputTurns: Array<{ role: "user" | "assistant"; content: string }> = [];

  for (const m of messages) {
    const txt = String(m?.content || "").trim();
    if (!txt) continue;
    if (m.role === "system") {
      sysParts.push(txt);
    } else {
      inputTurns.push({
        role: m.role === "assistant" ? "assistant" : "user",
        content: txt,
      });
    }
  }

  if (inputTurns.length === 0) {
    inputTurns.push({ role: "user", content: sysParts.join("\n\n") || "سلام" });
  }

  const payload: Record<string, any> = {
    model,
    stream: opts.stream ?? true,
    input: inputTurns,
  };
  if (sysParts.length > 0) {
    payload.instructions = sysParts.join("\n\n");
  }
  if (typeof opts.maxOutputTokens === "number" && opts.maxOutputTokens > 0) {
    payload.max_output_tokens = opts.maxOutputTokens;
  }
  return payload;
}

async function consumeStreamingSse(
  res: Response,
  callbacks?: {
    onDelta?: (delta: string) => void;
    onStatus?: (phase: "thinking" | "writing") => void;
  },
): Promise<string> {
  if (!res.body) {
    const raw = await res.text();
    return extractAssistantContent(raw);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let assembledDelta = "";
  let doneText = "";
  let completedText = "";
  let writingSignaled = false;
  let thinkingSignaled = false;

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const chunk = JSON.parse(payload);
      if (chunk?.type === "response.reasoning_summary_text.delta" || chunk?.type === "response.reasoning_text.delta") {
        if (!thinkingSignaled && !writingSignaled) {
          thinkingSignaled = true;
          callbacks?.onStatus?.("thinking");
        }
        return;
      }
      if (chunk?.type === "response.output_text.delta" && typeof chunk?.delta === "string") {
        if (!writingSignaled) {
          writingSignaled = true;
          callbacks?.onStatus?.("writing");
        }
        assembledDelta += chunk.delta;
        callbacks?.onDelta?.(chunk.delta);
        return;
      }
      if (chunk?.type === "response.output_text.done" && typeof chunk?.text === "string" && chunk.text.trim()) {
        doneText = chunk.text.trim();
        return;
      }
      if (chunk?.type === "response.completed" && chunk?.response) {
        const txt = extractTextFromResponseObject(chunk.response);
        if (txt) completedText = txt;
        return;
      }
      const chatDelta = chunk?.choices?.[0]?.delta?.content;
      if (typeof chatDelta === "string" && chatDelta) {
        if (!writingSignaled) {
          writingSignaled = true;
          callbacks?.onStatus?.("writing");
        }
        assembledDelta += chatDelta;
        callbacks?.onDelta?.(chatDelta);
      }
    } catch {
      // Ignore partial or non-JSON SSE lines
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nlIdx: number;
    while ((nlIdx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nlIdx);
      buffer = buffer.slice(nlIdx + 1);
      processLine(line);
    }
  }
  if (buffer.trim()) {
    for (const line of buffer.split(/\r?\n/)) processLine(line);
  }

  const finalText = doneText || completedText || assembledDelta.trim();
  if (!finalText) {
    throw new Error("AI stream completed without assistant text");
  }
  return finalText;
}

export async function aiChatStream(
  messages: ChatMsg[],
  opts: {
    model?: string;
    maxTokens?: number;
    temperature?: number;
    userId?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
    onDelta?: (delta: string) => void;
    onStatus?: (phase: "thinking" | "writing") => void;
  } = {},
): Promise<string> {
  const cfg = await getAiConfig(opts.userId);
  if (!cfg.key) {
    throw new Error("کلید هوش مصنوعی تنظیم نشده است (نه کلید کاربر، نه کلید پیش‌فرض سرور)");
  }

  const targetModel = String(opts.model || cfg.model).trim() || cfg.model;
  const timeoutMs = opts.timeoutMs ?? 90000;
  const useResponses = shouldUseResponsesApi(cfg.base);

  const sendResponses = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    opts.signal?.addEventListener("abort", onExtAbort, { once: true });

    try {
      opts.onStatus?.("thinking");
      const res = await fetch(`${cfg.base}/responses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.key}`,
        },
        body: JSON.stringify(
          buildResponsesPayload(targetModel, messages, {
            stream: true,
            maxOutputTokens: opts.maxTokens,
          }),
        ),
        signal: ctrl.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new Error(`AI upstream error ${res.status}: ${errBody.slice(0, 400)}`);
      }
      return await consumeStreamingSse(res, {
        onDelta: opts.onDelta,
        onStatus: opts.onStatus,
      });
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onExtAbort);
    }
  };

  if (useResponses) {
    return await sendResponses();
  }

  const sendChatCompletions = async (useMaxCompletionTokens: boolean) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    opts.signal?.addEventListener("abort", onExtAbort, { once: true });

    try {
      const payload = buildChatPayload(targetModel, messages, {
        maxTokens: opts.maxTokens,
        temperature: opts.temperature,
        useMaxCompletionTokens,
      });
      if (opts.onDelta) payload.stream = true;

      const res = await fetch(`${cfg.base}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.key}`,
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });

      if (res.ok && opts.onDelta && res.headers.get("content-type")?.includes("text/event-stream")) {
        return { res, raw: "", streamedText: await consumeStreamingSse(res, opts) };
      }

      const raw = await res.text();
      return { res, raw, streamedText: null as string | null };
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onExtAbort);
    }
  };

  let result = await sendChatCompletions(false);

  if (
    result.res.status === 404 &&
    /responses|wire_api|unsupported_endpoint/i.test(result.raw)
  ) {
    return await sendResponses();
  }

  if (
    result.res.status === 400 &&
    /max_completion_tokens|unsupported.*parameter|temperature/i.test(result.raw)
  ) {
    result = await sendChatCompletions(true);
  }

  if (!result.res.ok) {
    throw new Error(`AI upstream error ${result.res.status}: ${result.raw.slice(0, 400)}`);
  }

  if (result.streamedText !== null) {
    return result.streamedText;
  }

  const text = extractAssistantContent(result.raw);
  opts.onDelta?.(text);
  return text;
}

export async function aiChat(
  messages: ChatMsg[],
  opts: { model?: string; maxTokens?: number; temperature?: number; userId?: string; timeoutMs?: number } = {},
): Promise<string> {
  return await aiChatStream(messages, opts);
}

export async function verifyAiCredentials(params: {
  apiKey: string;
  baseUrl?: string;
  model?: string;
}): Promise<{ ok: boolean; detail?: string; base: string; displayBase: string; model: string }> {
  const defaults = getDefaultAiSettings();
  const base = normalizeAiBase(params.baseUrl, defaults.base);
  const displayBase = toDisplayBase(base);
  const model = String(params.model || defaults.model).trim() || defaults.model;
  const key = String(params.apiKey || "").trim();

  if (shouldUseResponsesApi(base)) {
    try {
      const r = await fetch(`${base}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(
          buildResponsesPayload(model, [{ role: "user", content: "ping" }], { stream: true }),
        ),
        signal: AbortSignal.timeout(30000),
      });
      if (r.ok) {
        await r.body?.cancel().catch(() => {});
        return { ok: true, base, displayBase, model };
      }
      const raw = await r.text().catch(() => "");
      return { ok: false, detail: `${r.status}: ${raw.slice(0, 200)}`, base, displayBase, model };
    } catch (e) {
      return { ok: false, detail: String(e), base, displayBase, model };
    }
  }

  let detail = "";
  try {
    const r = await fetch(`${base}/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) {
      return { ok: true, base, displayBase, model };
    }
    if (r.status === 401 || r.status === 403) {
      const body = await r.text().catch(() => "");
      return { ok: false, detail: `${r.status}: ${body.slice(0, 200)}`, base, displayBase, model };
    }
    detail = `models ${r.status}`;
  } catch (e) {
    detail = String(e);
  }

  try {
    const r = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }),
      signal: AbortSignal.timeout(20000),
    });
    const raw = await r.text();
    if (r.ok) return { ok: true, base, displayBase, model };
    detail = `${r.status}: ${raw.slice(0, 200)}`;
  } catch (e) {
    detail = String(e);
  }

  return { ok: false, detail, base, displayBase, model };
}
