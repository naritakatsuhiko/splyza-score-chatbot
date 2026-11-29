import { NextResponse } from "next/server";
import { checkRateLimit, clientKey, isSameOrigin, FEEDBACK_RATE_LIMIT } from "@/lib/query-guard";
import { feedbackEnabled, maskPersonalInfo, sendToSheet, MAX_COMMENT_LENGTH, UUID_PATTERN } from "@/lib/feedback-log";

export const dynamic = "force-dynamic";

// 回答への評価（👍👎）とコメントを、記録済みの行に書き足す
export async function POST(req: Request) {
  if (!feedbackEnabled()) return NextResponse.json({ ok: true });
  if (!isSameOrigin(req.headers)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!checkRateLimit(`feedback:${clientKey(req.headers)}`, Date.now(), FEEDBACK_RATE_LIMIT)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const logId = body?.logId;
  const rating = body?.rating;
  if (typeof logId !== "string" || !UUID_PATTERN.test(logId) || (rating !== "good" && rating !== "bad")) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const comment = typeof body?.comment === "string"
    ? maskPersonalInfo(body.comment.trim().slice(0, MAX_COMMENT_LENGTH))
    : undefined;

  // 質問の直後に押されると、記録の行がまだ無いことがある。少し待って送り直す
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await sendToSheet({ type: "feedback", logId, rating, comment });
    if (result.ok || result.error !== "not_found") break;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  // 記録に失敗しても利用者には成功と返す（失敗はサーバーのログに残る）
  return NextResponse.json({ ok: true });
}
