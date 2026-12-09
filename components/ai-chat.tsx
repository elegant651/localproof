"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import type { Business } from "@/lib/types";
import { BusinessCard } from "@/components/business-card";
import { Button } from "@/components/ui/button";
import { fmt, type Lang } from "@/lib/i18n/dict";
import { useLang, useT } from "@/components/lang-provider";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  businesses?: Business[];
}

const HISTORY_KEY = "localproof:chat-history";
const HISTORY_LIMIT = 8;

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function renderReply(text: string) {
  // Minimal renderer: paragraphs, bullets, **bold**.
  const blocks = text.split(/\n\n+/);
  return blocks.map((block, i) => {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const isList = lines.every((l) => /^(\d+\.\s|•\s|-\s)/.test(l.trim()));
    const renderInline = (line: string, key: number) => {
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      return (
        <span key={key}>
          {parts.map((p, j) =>
            p.startsWith("**") && p.endsWith("**") ? (
              <strong key={j}>{p.slice(2, -2)}</strong>
            ) : (
              <span key={j}>{p}</span>
            ),
          )}
        </span>
      );
    };
    if (isList) {
      return (
        <ul key={i} className="list-disc space-y-1 pl-5">
          {lines.map((l, j) => (
            <li key={j}>
              {renderInline(l.trim().replace(/^(\d+\.\s|•\s|-\s)/, ""), j)}
            </li>
          ))}
        </ul>
      );
    }
    return (
      <p key={i}>
        {lines.map((l, j) => (
          <span key={j}>
            {renderInline(l, j)}
            {j < lines.length - 1 && <br />}
          </span>
        ))}
      </p>
    );
  });
}

function ChatBody({
  messages,
  loading,
  lang,
  onSend,
}: {
  messages: ChatMessage[];
  loading: boolean;
  lang: Lang;
  onSend: (text: string) => void;
}) {
  const t = useT();
  const [history, setHistory] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Client-only: localStorage is unavailable during SSR/prerender.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistory(loadHistory());
  }, [messages.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, loading]);

  return (
    <div className="max-h-[480px] space-y-4 overflow-y-auto p-4">
      {messages.length === 0 && !loading && (
        <div>
          <p className="text-sm text-slate-600">{t("chat.hint")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[t("chat.s1"), t("chat.s2"), t("chat.s3")].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSend(s)}
                className="rounded-full border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-700"
              >
                {s}
              </button>
            ))}
          </div>
          {history.length > 0 && (
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {t("chat.history")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem(HISTORY_KEY);
                    } catch {
                      // ignore
                    }
                    setHistory([]);
                  }}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600"
                >
                  {t("chat.clearHistory")}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {history.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onSend(h)}
                    className="max-w-full truncate rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 hover:bg-slate-200"
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {messages.map((m, i) => (
        <div key={i}>
          {m.role === "user" ? (
            <div className="ml-auto max-w-[85%] rounded-xl bg-teal-700 px-4 py-2 text-sm text-white">
              {m.content}
            </div>
          ) : (
            <div className="max-w-full space-y-3 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-800">
              <div className="space-y-2">{renderReply(m.content)}</div>
              {m.businesses && m.businesses.length > 0 && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                  {m.businesses.map((b) => (
                    <BusinessCard key={b.id} business={b} lang={lang} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      {loading && (
        <div className="max-w-[60%] animate-pulse rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-500">
          {t("chat.searching")}
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}

export function AiChat({ initialQuery }: { initialQuery: string }) {
  const t = useT();
  const lang = useLang();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sentInitial = useRef(false);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || loading) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const prior = loadHistory().filter((h) => h !== content);
      try {
        localStorage.setItem(
          HISTORY_KEY,
          JSON.stringify([content, ...prior].slice(0, HISTORY_LIMIT)),
        );
      } catch {
        // ignore
      }
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          sessionId: sessionId ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chat failed");
      setSessionId(data.sessionId);
      setMessages([
        ...next,
        {
          role: "assistant",
          content: data.reply,
          businesses: data.businesses ?? [],
        },
      ]);
    } catch (err) {
      setMessages([
        ...next,
        {
          role: "assistant",
          content: fmt(t("chat.failed"), {
            msg: err instanceof Error ? err.message : "request failed",
          }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && !sentInitial.current) {
      sentInitial.current = true;
      void send(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 bg-slate-50 px-4 py-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("chat.header")}
        </p>
      </div>
      <ChatBody
        messages={messages}
        loading={loading}
        lang={lang}
        onSend={(text) => void send(text)}
      />
      <form
        className="flex gap-2 border-t border-slate-100 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("chat.placeholder")}
          className="h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-teal-600 focus:outline-none"
        />
        <Button type="submit" disabled={loading} aria-label="Send">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
