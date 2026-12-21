// node --test tests/feedback-log.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { isUnanswered, maskPersonalInfo, UUID_PATTERN } from "../src/lib/feedback-log.ts";

test("答えられなかった回答を見分ける", () => {
  assert.equal(isUnanswered("申し訳ございませんが、ご質問いただいた内容に関するヘルプ記事が見つかりませんでした。"), true);
  assert.equal(isUnanswered("スコアは試合画面から入力します。"), false);
});

test("メール・電話番号・長い番号を伏せる", () => {
  assert.equal(maskPersonalInfo("連絡は taro@example.com まで"), "連絡は ［メール］ まで");
  assert.equal(maskPersonalInfo("電話 03-1234-5678 / 090-1234-5678 / 09012345678"), "電話 ［電話番号］ / ［電話番号］ / ［電話番号］");
  assert.equal(maskPersonalInfo("会員番号 12345678 の件"), "会員番号 ［番号］ の件");
});

test("伏せてはいけないものは残す", () => {
  assert.equal(maskPersonalInfo("2026-11-29 に v1.51.2 で 120 点"), "2026-11-29 に v1.51.2 で 120 点");
  assert.equal(maskPersonalInfo("第4Qの残り2分で3点差"), "第4Qの残り2分で3点差");
});

test("記録ID の形を確かめる", () => {
  assert.equal(UUID_PATTERN.test(crypto.randomUUID()), true);
  assert.equal(UUID_PATTERN.test("test-1"), false);
});

test("社内利用の印を根拠つきで付ける", async () => {
  const { internalMark } = await import("../src/lib/feedback-log.ts");
  const office = "152.117.178.8, 116.82.248.68";
  const h = (ip) => new Headers(ip ? { "x-forwarded-for": ip } : {});
  assert.equal(internalMark(false, h("203.0.113.5"), office), "");
  assert.equal(internalMark(true, h("203.0.113.5"), office), "社内：社内用URL");
  assert.equal(internalMark(false, h("116.82.248.68"), office), "社内：オフィスIP");
  assert.equal(internalMark(true, h("152.117.178.8, 10.0.0.1"), office), "社内：社内用URL・オフィスIP");
  assert.equal(internalMark(false, h("152.117.178.8"), ""), "");
  assert.equal(internalMark(false, h(""), office), "");
});
