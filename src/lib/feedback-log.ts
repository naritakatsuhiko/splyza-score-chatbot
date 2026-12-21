// 質問・回答・評価をスプレッドシートに記録する（送り先は GAS のウェブアプリ）
// 送り先の URL と鍵は環境変数だけに置く。ブラウザからは直接呼ばない。

export const PRODUCT = process.env.CHATBOT_PRODUCT || "Score";
export const MODEL = "gemini-3.5-flash";
export const MAX_COMMENT_LENGTH = 500;

// 4つのチャットボットのシステムプロンプトで共通の「答えられない」ときの定型文
const UNANSWERED_MARK = "ヘルプ記事が見つかりませんでした";

// NEXT_PUBLIC_ はビルド時に埋め込まれるので、切り替えたら再デプロイが要る
export function feedbackEnabled(): boolean {
  return process.env.NEXT_PUBLIC_FEEDBACK_ENABLED === "true";
}

export function isUnanswered(answer: string): boolean {
  return answer.includes(UNANSWERED_MARK);
}

// 機械で見分けやすい個人情報だけを伏せる（氏名・病状は画面の注意書きで書かないよう頼む）
export function maskPersonalInfo(s: string): string {
  return s
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "［メール］")
    .replace(/(?<!\d)0\d{1,4}-\d{1,4}-\d{3,4}(?!\d)/g, "［電話番号］")
    .replace(/(?<!\d)0\d{9,10}(?!\d)/g, "［電話番号］")
    .replace(/\d{8,}/g, "［番号］");
}

// 社内利用の印。根拠（社内用URL／オフィスIP）をそのまま書く。IP そのものは記録しない
// OFFICE_IPS はカンマ区切り（例: "152.117.178.8,116.82.248.68"）。オフィスの回線が変わったら差し替える
export function internalMark(fromInternalUrl: boolean, headers: Headers, officeIps = process.env.OFFICE_IPS ?? ""): string {
  const reasons: string[] = [];
  if (fromInternalUrl) reasons.push("社内用URL");
  const ips = officeIps.split(",").map((s) => s.trim()).filter(Boolean);
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "";
  if (ip && ips.includes(ip)) reasons.push("オフィスIP");
  return reasons.length ? `社内：${reasons.join("・")}` : "";
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function knowledgeVersion(): string {
  return (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);
}

type SheetResult = { ok: boolean; error?: string };

export async function sendToSheet(payload: Record<string, unknown>): Promise<SheetResult> {
  const url = process.env.FEEDBACK_GAS_URL;
  const token = process.env.FEEDBACK_GAS_TOKEN;
  if (!url || !token) return { ok: false, error: "not_configured" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ...payload }),
      signal: AbortSignal.timeout(10_000),
    });
    const result = (await res.json()) as SheetResult;
    if (!result.ok && result.error !== "not_found") {
      console.error("feedback_log_failed", payload.type, result.error);
    }
    return result;
  } catch (e) {
    console.error("feedback_log_failed", payload.type, e instanceof Error ? e.message : e);
    return { ok: false, error: "fetch_failed" };
  }
}
