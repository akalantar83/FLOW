import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeVisitorId, visitorStateKeys } from "./visitor";

test("sanitizeVisitorId accepts valid visitor tokens and rejects unsafe inputs", () => {
  assert.equal(sanitizeVisitorId("d_abc123_xyz"), "d_abc123_xyz");
  assert.equal(sanitizeVisitorId("u_42"), "u_42");
  assert.equal(sanitizeVisitorId("  v_test-01  "), "v_test-01");
  assert.equal(sanitizeVisitorId(""), "anon");
  assert.equal(sanitizeVisitorId("ab"), "anon");
  assert.equal(sanitizeVisitorId(null), "anon");
  assert.equal(sanitizeVisitorId("../etc/passwd"), "etcpasswd");
  assert.equal(sanitizeVisitorId("!@#"), "anon");
});

test("visitorStateKeys isolates read/starred/tags per visitor while falling back cleanly to anon", () => {
  const a = visitorStateKeys("v_alice_01");
  const b = visitorStateKeys("v_bob_02");
  assert.notEqual(a.readKey, b.readKey);
  assert.notEqual(a.starredKey, b.starredKey);
  assert.notEqual(a.tagsKey, b.tagsKey);
  assert.equal(a.readKey, "state:read:v_alice_01");
  assert.equal(a.starredKey, "state:starred:v_alice_01");
  assert.equal(a.tagsKey, "state:tags:v_alice_01");

  const fallback = visitorStateKeys(undefined);
  assert.equal(fallback.visitorId, "anon");
  assert.equal(fallback.readKey, "state:read:anon");
});
