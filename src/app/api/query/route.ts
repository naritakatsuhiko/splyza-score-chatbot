import { NextResponse, after } from "next/server";
import fs from "fs";
import path from "path";
import { checkRateLimit, clientKey, isSameOrigin, validateMessage, MAX_MESSAGE_LENGTH } from "@/lib/query-guard";
import { feedbackEnabled, internalMark, isUnanswered, knowledgeVersion, maskPersonalInfo, sendToSheet, MODEL, PRODUCT } from "@/lib/feedback-log";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req.headers)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!checkRateLimit(clientKey(req.headers))) {
    return NextResponse.json({ error: "リクエストが多すぎます。少し時間をおいてお試しください。" }, { status: 429 });
  }

  const logId = crypto.randomUUID();
  const askedAt = Date.now();
  let message: string | null = null;
  let sessionId = "";
  let turn: number | "" = "";
  let fromInternalUrl = false;
  let logged = false;

  // 回答を返したあとに1行記録する（記録の失敗や遅れで回答を止めない）
  const logToSheet = (answer: string, error = "") => {
    if (!feedbackEnabled() || !message || logged) return;
    logged = true;
    const question = maskPersonalInfo(message);
    after(() => sendToSheet({
      type: "log",
      logId,
      askedAt,
      product: PRODUCT,
      sessionId,
      turn,
      question,
      answer,
      unanswered: !error && isUnanswered(answer),
      error,
      elapsedSec: Math.round((Date.now() - askedAt) / 100) / 10,
      knowledgeVersion: knowledgeVersion(),
      model: MODEL,
      internal: internalMark(fromInternalUrl, req.headers),
    }));
  };

  try {
    const body = await req.json().catch(() => null);
    if (typeof body?.sessionId === "string") sessionId = body.sessionId.slice(0, 64);
    fromInternalUrl = body?.internal === true;
    if (Number.isInteger(body?.turn) && body.turn > 0 && body.turn < 1000) turn = body.turn;
    message = validateMessage(body?.message);
    if (!message) {
      return NextResponse.json({ error: `質問は1〜${MAX_MESSAGE_LENGTH}文字で入力してください。` }, { status: 400 });
    }
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) throw new Error("API Key is missing");

    // 1. Scoreナレッジの読み込み
    const knowledgeDir = path.join(process.cwd(), "src/data/knowledge");
    const files = fs.readdirSync(knowledgeDir);
    let systemPrompt = "";
    let knowledgeBase = "";

    files.forEach((file) => {
      if (file.endsWith(".md")) {
        const content = fs.readFileSync(path.join(knowledgeDir, file), "utf-8");
        if (file.includes("System_Prompt")) systemPrompt = content;
        else knowledgeBase += `\n--- FILE: ${file} ---\n${content}\n`;
      }
    });

    // 2. APIエンドポイントの設定（キーは URL ではなくヘッダで渡す）
    const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent";

    const payload = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: `以下のナレッジベースのみを根拠として回答してください。\n\n【ナレッジベース】\n${knowledgeBase}\n\n【ユーザーの質問】\n${message}` }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 4096 }
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      logToSheet("", response.status === 429 ? "gemini_429" : `gemini_${response.status}`);
      // 画面側は "resource_exhausted" を見て「アクセスが集中しています」の案内に切り替える
      if (response.status === 429) {
        return NextResponse.json({ error: "resource_exhausted" }, { status: 503 });
      }
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string" || !text) {
      logToSheet("", "gemini_empty");
      throw new Error("Gemini API returned no text");
    }
    logToSheet(text);
    return NextResponse.json({ text, logId: feedbackEnabled() ? logId : undefined });

  } catch (error: unknown) {
    console.error("❌ Score API Error:", error instanceof Error ? error.message : error);
    logToSheet("", "server_error");
    // 内部のエラー内容は利用者に返さない
    return NextResponse.json({ error: "回答の生成に失敗しました。時間をおいて再度お試しください。" }, { status: 500 });
  }
}
