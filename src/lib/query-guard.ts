// /api/query の入口チェック（入力長・送信元・簡易レート制限）
// レート制限はサーバーレスのインスタンスごとの目安。厳密な制限は Vercel WAF 側で行う。

export const MAX_MESSAGE_LENGTH = 2000;
export const RATE_LIMIT = { windowMs: 60_000, max: 10 };
export const FEEDBACK_RATE_LIMIT = { windowMs: 60_000, max: 20 };

export function validateMessage(message: unknown): string | null {
  if (typeof message !== "string") return null;
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) return null;
  return trimmed;
}

// ブラウザからの同一オリジン呼び出しだけを受け付ける（他サイトへの埋め込み・流用を防ぐ）
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const hits = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, now = Date.now(), limit = RATE_LIMIT): boolean {
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + limit.windowMs });
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    return true;
  }
  entry.count += 1;
  return entry.count <= limit.max;
}

export function clientKey(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
