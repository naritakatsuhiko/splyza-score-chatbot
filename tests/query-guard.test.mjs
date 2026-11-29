// node --test tests/query-guard.test.mjs （Node 24 の型除去で .ts を読み込む）
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateMessage, isSameOrigin, checkRateLimit, MAX_MESSAGE_LENGTH, RATE_LIMIT } from "../src/lib/query-guard.ts";

test("質問の長さを制限する", () => {
  assert.equal(validateMessage("スコアの入力方法"), "スコアの入力方法");
  assert.equal(validateMessage("   "), null);
  assert.equal(validateMessage(123), null);
  assert.equal(validateMessage("a".repeat(MAX_MESSAGE_LENGTH + 1)), null);
});

test("同一オリジン以外を拒否する", () => {
  const h = (o) => new Headers({ host: "score.chat.splyza.com", ...(o ? { origin: o } : {}) });
  assert.equal(isSameOrigin(h("https://score.chat.splyza.com")), true);
  assert.equal(isSameOrigin(h("https://evil.example")), false);
  assert.equal(isSameOrigin(h(null)), false);
  assert.equal(isSameOrigin(h("not a url")), false);
});

test("同じ送信元からの連続リクエストを制限する", () => {
  const now = 1_000_000;
  for (let i = 0; i < RATE_LIMIT.max; i++) assert.equal(checkRateLimit("203.0.113.1", now), true);
  assert.equal(checkRateLimit("203.0.113.1", now), false);
  assert.equal(checkRateLimit("203.0.113.2", now), true);
  assert.equal(checkRateLimit("203.0.113.1", now + RATE_LIMIT.windowMs), true);
});
