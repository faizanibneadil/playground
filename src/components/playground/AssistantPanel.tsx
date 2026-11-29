"use client";

import {
  ArrowUp,
  BookOpen,
  Bot,
  Bug,
  FileSearch,
  MessageSquareText,
  Paperclip,
  Plug,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { usePlayground } from "@/context/playground-context";
import { iconForPath } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";

// Tiptap only loads once someone opens the Theory tab.
const TheoryPanel = dynamic(
  () => import("./TheoryPanel").then((mod) => mod.TheoryPanel),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Loading editor…
      </div>
    ),
  },
);

const TAB =
  "flex h-full shrink-0 items-center gap-1.5 border-r border-border px-3 text-xs outline-none transition-colors focus-visible:bg-accent";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  files: string[];
}

const SUGGESTIONS = [
  {
    icon: FileSearch,
    label: "Review this file",
    prompt: "Review this file and suggest improvements.",
  },
  { icon: Bug, label: "Find bugs", prompt: "Find bugs or edge cases in this code." },
  {
    icon: MessageSquareText,
    label: "Explain the code",
    prompt: "Explain what this code does, step by step.",
  },
];

/**
 * AI chat — UI only for now. The backend (Cloudflare Workers AI) isn't
 * connected yet, so sending a message shows a "not connected" reply.
 * `sendToAssistant` is the single place to wire the real call in.
 */
async function sendToAssistant(
  _message: string,
  _files: { path: string; content: string }[],
) {
  return "The AI assistant isn't connected yet. Once the Workers AI backend is set up, it will answer here — reviewing the files you attach, explaining code and finding bugs.";
}

function AiChat() {
  const { state } = usePlayground();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [attached, setAttached] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const nextId = useRef(1);

  // The active file is attached by default; drop attachments that no longer exist.
  const context = [
    ...new Set([...(state.activePath ? [state.activePath] : []), ...attached]),
  ].filter((p) => state.files.some((f) => f.path === p));

  // biome-ignore lint/correctness/useExhaustiveDependencies: follow new messages.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setInput("");
    setMessages((m) => [
      ...m,
      { id: nextId.current++, role: "user", text: message, files: context },
    ]);
    setSending(true);
    const reply = await sendToAssistant(
      message,
      state.files.filter((f) => context.includes(f.path)),
    );
    setMessages((m) => [
      ...m,
      { id: nextId.current++, role: "assistant", text: reply, files: [] },
    ]);
    setSending(false);
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={listRef} className="min-h-0 flex-1 overflow-auto">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col justify-end gap-4 p-4">
            <div>
              <span className="mb-3 flex size-9 items-center justify-center border border-border bg-editor text-primary">
                <Bot className="size-4.5" />
              </span>
              <h2 className="text-sm font-semibold text-foreground">AI assistant</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Ask about your code. Attach files and get a review, explanations or bug
                hunting.
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 border border-warning/40 bg-warning/10 px-2 py-1 text-[11px] text-warning">
                <Plug className="size-3" /> Backend not connected yet
              </p>
            </div>
            <div className="flex flex-col border border-border">
              {SUGGESTIONS.map(({ icon: Icon, label, prompt }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => void send(prompt)}
                  className="flex items-center gap-2.5 border-b border-border bg-editor px-3 py-2 text-left text-xs text-foreground outline-none last:border-b-0 hover:bg-accent focus-visible:bg-accent"
                >
                  <Icon className="size-3.5 text-muted-foreground" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="flex flex-col">
            {messages.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "border-b border-border px-3 py-3 text-xs leading-relaxed",
                  m.role === "user" ? "bg-editor" : "bg-panel",
                )}
              >
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  {m.role === "user" ? (
                    "You"
                  ) : (
                    <>
                      <Bot className="size-3.5 text-primary" /> Assistant
                    </>
                  )}
                </p>
                <p className="whitespace-pre-wrap text-foreground">{m.text}</p>
                {m.files.length > 0 && (
                  <p className="mt-1.5 flex flex-wrap gap-1">
                    {m.files.map((f) => (
                      <span
                        key={f}
                        className="border border-border px-1.5 font-mono text-[10px] text-muted-foreground"
                      >
                        {f}
                      </span>
                    ))}
                  </p>
                )}
              </li>
            ))}
            {sending && (
              <li className="px-3 py-3 text-xs text-muted-foreground">
                Assistant is thinking…
              </li>
            )}
          </ul>
        )}
      </div>

      <form
        className="shrink-0 border-t border-border bg-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1.5">
          {context.map((path) => (
            <span
              key={path}
              className="flex items-center gap-1 border border-border bg-panel py-0.5 pr-0.5 pl-1.5 font-mono text-[10px] text-foreground"
            >
              <LanguageIcon {...iconForPath(path)} className="size-3 text-[7px]" />
              {basename(path)}
              <button
                type="button"
                aria-label={`Remove ${path}`}
                onClick={() => setAttached((a) => a.filter((p) => p !== path))}
                disabled={path === state.activePath}
                className="flex size-4 items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-0"
              >
                <X className="size-2.5" />
              </button>
            </span>
          ))}
          <label className="relative flex items-center gap-1 px-1 text-[10px] text-muted-foreground hover:text-foreground">
            <Paperclip className="size-3" />
            Attach
            <select
              aria-label="Attach a file"
              value=""
              onChange={(e) => {
                const value = e.target.value;
                if (value) setAttached((a) => [...new Set([...a, value])]);
              }}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="">Attach a file…</option>
              {state.files
                .filter((f) => !context.includes(f.path))
                .map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <div className="flex items-end">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={3}
            placeholder="Ask about your code…"
            aria-label="Message the AI assistant"
            className="min-h-0 flex-1 resize-none bg-transparent px-3 py-2 text-xs leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!input.trim() || sending}
            className="m-2 flex size-7 shrink-0 items-center justify-center bg-primary text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}

export function AssistantPanel() {
  const [tab, setTab] = useState<"ai" | "theory">("ai");
  return (
    <section className="flex h-full min-w-0 flex-col bg-panel" aria-label="Assistant">
      <div
        role="tablist"
        className="flex h-9 shrink-0 items-stretch border-b border-border"
      >
        {(
          [
            { id: "ai", label: "AI Chat", icon: Bot },
            { id: "theory", label: "Theory", icon: BookOpen },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              TAB,
              tab === id
                ? "bg-editor text-foreground shadow-[inset_0_2px_0_var(--color-primary)]"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{tab === "ai" ? <AiChat /> : <TheoryPanel />}</div>
    </section>
  );
}
