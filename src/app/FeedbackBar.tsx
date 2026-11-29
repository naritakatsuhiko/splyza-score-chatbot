"use client";

import { useState } from "react";

type Rating = "good" | "bad";

const MAX_COMMENT_LENGTH = 500;

const LABELS: Record<Rating, { heading: string; placeholder: string; thanks: string }> = {
  good: {
    heading: "よかった点があれば教えてください（任意）",
    placeholder: "例）手順どおりにできた／欲しい情報がすぐ見つかった",
    thanks: "ご意見ありがとうございました。",
  },
  bad: {
    heading: "どこが違った・分かりにくかったか教えてください（任意）",
    placeholder: "例）手順の画面がアプリと違う／聞きたいことに答えていない",
    thanks: "ご意見ありがとうございました。今後の改善に活用します。",
  },
};

async function sendFeedback(logId: string, rating: Rating, comment?: string) {
  try {
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logId, rating, ...(comment !== undefined ? { comment } : {}) }),
    });
  } catch (error) {
    // 評価が送れなくても利用者の操作は止めない
    console.error("feedback send failed", error);
  }
}

function ThumbIcon({ down }: { down?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={down ? { transform: "rotate(180deg)" } : undefined}>
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}

export default function FeedbackBar({ logId, accent = "#18A3F2" }: { logId: string; accent?: string }) {
  const [rating, setRating] = useState<Rating | null>(null);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);

  // 押した時点で評価だけ先に送る（コメントを書かずに閉じても評価は残る）
  const choose = (next: Rating) => {
    if (sent || next === rating) return;
    setRating(next);
    void sendFeedback(logId, next);
  };

  const submitComment = (e: React.FormEvent) => {
    e.preventDefault();
    const text = comment.trim();
    if (!rating || !text || sent) return;
    setSent(true);
    void sendFeedback(logId, rating, text);
  };

  const buttonStyle = (active: boolean, color: string): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "36px",
    padding: "6px 12px",
    borderRadius: "18px",
    border: `1px solid ${active ? color : "#e5e7eb"}`,
    backgroundColor: active ? `${color}14` : "#ffffff",
    color: active ? color : "#888888",
    fontSize: "12px",
    cursor: sent ? "default" : "pointer",
  });

  return (
    <div style={{ marginTop: "8px", maxWidth: "85%", fontSize: "12px", color: "#666666" }}>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <button type="button" onClick={() => choose("good")} disabled={sent} aria-pressed={rating === "good"}
          style={buttonStyle(rating === "good", accent)}>
          <ThumbIcon /> 役に立った
        </button>
        <button type="button" onClick={() => choose("bad")} disabled={sent} aria-pressed={rating === "bad"}
          style={buttonStyle(rating === "bad", "#666666")}>
          <ThumbIcon down /> 役に立たなかった
        </button>
      </div>

      {rating && !sent && (
        <form onSubmit={submitComment} style={{ marginTop: "10px" }}>
          <label style={{ display: "block", marginBottom: "6px", color: "#555555" }}>
            {LABELS[rating].heading}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
              placeholder={LABELS[rating].placeholder}
              rows={3}
              style={{ display: "block", width: "100%", marginTop: "6px", padding: "10px 12px", border: "1px solid #e5e7eb",
                borderRadius: "12px", fontSize: "14px", lineHeight: "1.6", boxSizing: "border-box", resize: "vertical", fontFamily: "inherit" }}
            />
          </label>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "11px", color: "#aaaaaa" }}>{comment.length}/{MAX_COMMENT_LENGTH}</span>
            <button type="submit" disabled={!comment.trim()}
              style={{ minHeight: "36px", padding: "6px 16px", borderRadius: "18px", border: "none", fontSize: "13px",
                backgroundColor: comment.trim() ? accent : "#e5e7eb", color: comment.trim() ? "#ffffff" : "#999999",
                cursor: comment.trim() ? "pointer" : "default" }}>
              送信
            </button>
          </div>
        </form>
      )}

      {sent && rating && (
        <p style={{ marginTop: "8px", color: "#666666" }}>{LABELS[rating].thanks}</p>
      )}
    </div>
  );
}
