import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildChatPayload,
  buildResponsesPayload,
  DEFAULT_AI_BASE,
  DEFAULT_AI_MODEL,
  extractAssistantContent,
  getAiConfig,
  getDefaultAiSettings,
  getPublicAiStatus,
  loadDotEnvFiles,
  normalizeAiBase,
  parseDotEnv,
  resetDotEnvCacheForTests,
  shouldUseResponsesApi,
  toDisplayBase,
} from "./aiClient";

test("parseDotEnv parses key/value pairs, comments, and quoted values", () => {
  const parsed = parseDotEnv(`
    # AI Settings
    AI_API_KEY="sk-test-123"
    AI_BASE_URL='https://jarvisai.to/v1'
    export AI_MODEL=gpt-6-astra
  `);
  assert.equal(parsed.AI_API_KEY, "sk-test-123");
  assert.equal(parsed.AI_BASE_URL, "https://jarvisai.to/v1");
  assert.equal(parsed.AI_MODEL, "gpt-6-astra");
});

test("normalizeAiBase and toDisplayBase normalize /v1 consistently", () => {
  assert.equal(normalizeAiBase("https://jarvisai.to"), "https://jarvisai.to/v1");
  assert.equal(normalizeAiBase("https://jarvisai.to/"), "https://jarvisai.to/v1");
  assert.equal(normalizeAiBase("https://jarvisai.to/v1/"), "https://jarvisai.to/v1");
  assert.equal(normalizeAiBase(undefined), DEFAULT_AI_BASE);
  assert.equal(toDisplayBase("https://jarvisai.to/v1"), "https://jarvisai.to");
});

test("getDefaultAiSettings uses JarvisAI + gpt-6-astra defaults and env map overrides", () => {
  const d = getDefaultAiSettings({ AI_API_KEY: "sk-env-xyz" });
  assert.equal(d.key, "sk-env-xyz");
  assert.equal(d.base, "https://jarvisai.to/v1");
  assert.equal(d.displayBase, "https://jarvisai.to");
  assert.equal(d.model, DEFAULT_AI_MODEL);
  assert.equal(d.model, "gpt-6-astra");
});

test("loadDotEnvFiles loads temporary .env deterministically while respecting runtime env", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kian-env-test-"));
  fs.writeFileSync(
    path.join(tmpDir, ".env"),
    'AI_API_KEY=sk-temp-999\nAI_BASE_URL=https://jarvisai.to/v1\nAI_MODEL=gpt-6-astra\n',
    "utf8",
  );
  try {
    resetDotEnvCacheForTests();
    const loaded = loadDotEnvFiles(tmpDir);
    assert.equal(loaded.AI_BASE_URL, "https://jarvisai.to/v1");
    assert.equal(loaded.AI_MODEL, "gpt-6-astra");
    assert.equal(loaded.AI_API_KEY, "sk-temp-999");
  } finally {
    resetDotEnvCacheForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("shouldUseResponsesApi and buildResponsesPayload format Jarvis Responses requests", () => {
  assert.equal(shouldUseResponsesApi("https://jarvisai.to/v1"), true);
  assert.equal(shouldUseResponsesApi("https://api.openai.com/v1"), false);

  const payload = buildResponsesPayload("gpt-6-astra", [
    { role: "system", content: "You are a Persian news analyst." },
    { role: "user", content: "Summarize this headline." },
  ]);
  assert.equal(payload.model, "gpt-6-astra");
  assert.equal(payload.stream, true);
  assert.equal(payload.instructions, "You are a Persian news analyst.");
  assert.deepEqual(payload.input, [{ role: "user", content: "Summarize this headline." }]);
});

test("getAiConfig prefers user KV override when present, otherwise falls back cleanly to default", async () => {
  const envMap = {
    AI_API_KEY: "sk-server-default",
    AI_BASE_URL: "https://jarvisai.to/v1",
    AI_MODEL: "gpt-6-astra",
  };
  const kvStore = new Map<string, any>();
  kvStore.set("ai:config:user-custom", {
    apiKey: "sk-user-override",
    baseUrl: "https://custom.example.com",
    model: "custom-model",
    updatedAt: 12345,
  });

  const defCfg = await getAiConfig("user-default", async (k) => kvStore.get(k), envMap);
  assert.equal(defCfg.source, "default");
  assert.equal(defCfg.key, "sk-server-default");
  assert.equal(defCfg.base, "https://jarvisai.to/v1");
  assert.equal(defCfg.model, "gpt-6-astra");

  const usrCfg = await getAiConfig("user-custom", async (k) => kvStore.get(k), envMap);
  assert.equal(usrCfg.source, "user");
  assert.equal(usrCfg.key, "sk-user-override");
  assert.equal(usrCfg.base, "https://custom.example.com/v1");
  assert.equal(usrCfg.model, "custom-model");
});

test("getPublicAiStatus never leaks secret keys and accurately distinguishes custom vs default", async () => {
  const envMap = {
    AI_API_KEY: "sk-secret-never-leak",
    AI_BASE_URL: "https://jarvisai.to/v1",
    AI_MODEL: "gpt-6-astra",
  };
  const status = await getPublicAiStatus("anon", async () => null, envMap);
  assert.equal(status.hasKey, true);
  assert.equal(status.hasCustomKey, false);
  assert.equal(status.source, "default");
  assert.equal(status.model, "gpt-6-astra");
  assert.equal(status.baseUrl, "https://jarvisai.to");
  assert.equal(JSON.stringify(status).includes("sk-secret"), false);
});

test("extractAssistantContent parses Chat JSON, Chat SSE, and Jarvis Responses SSE streams", () => {
  const jsonReply = extractAssistantContent(
    JSON.stringify({ choices: [{ message: { content: "  سلام دنیا  " } }] }),
  );
  assert.equal(jsonReply, "سلام دنیا");

  const sseReply = extractAssistantContent(
    [
      'data: {"choices":[{"delta":{"content":"پاسخ "}}]}',
      'data: {"choices":[{"delta":{"content":"آزمایشی"}}]}',
      "data: [DONE]",
    ].join("\n"),
  );
  assert.equal(sseReply, "پاسخ آزمایشی");

  const responsesSseReply = extractAssistantContent(
    [
      'event: response.output_text.delta',
      'data: {"type":"response.output_text.delta","delta":"سلام "}',
      'event: response.output_text.delta',
      'data: {"type":"response.output_text.delta","delta":"ایران"}',
      'event: response.output_text.done',
      'data: {"type":"response.output_text.done","text":"سلام ایران"}',
    ].join("\n"),
  );
  assert.equal(responsesSseReply, "سلام ایران");

  assert.throws(() => extractAssistantContent("{}"), /empty content/);
});

test("buildChatPayload switches cleanly between max_tokens and max_completion_tokens", () => {
  const standard = buildChatPayload("gpt-6-astra", [{ role: "user", content: "hi" }], {
    maxTokens: 512,
    temperature: 0.4,
  });
  assert.equal(standard.model, "gpt-6-astra");
  assert.equal(standard.max_tokens, 512);
  assert.equal(standard.temperature, 0.4);

  const compat = buildChatPayload("gpt-6-astra", [{ role: "user", content: "hi" }], {
    maxTokens: 512,
    useMaxCompletionTokens: true,
  });
  assert.equal(compat.max_completion_tokens, 512);
  assert.equal("max_tokens" in compat, false);
});
