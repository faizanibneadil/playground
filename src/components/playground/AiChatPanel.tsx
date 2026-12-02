"use client";

import {
  ArrowUp,
  Bot,
  Bug,
  FileSearch,
  MessageSquareText,
  Paperclip,
  Plug,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { usePlayground } from "@/context/playground-context";
import { iconForPath } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";
import { PanelClose } from "./PanelClose";
import { PanelMaximize } from "./PanelMaximize";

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

/** The assistant backend (Workers AI) isn't live yet: the panel says so and
 * takes no messages, rather than answering with placeholder replies. */
const AI_AVAILABLE = false;

export function AiChatPanel() {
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
    if (!AI_AVAILABLE || !message || sending) return;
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
    <section className="flex h-full flex-col" aria-label="AI Chat">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border pr-2 pl-3">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary/12 text-primary">
          <Bot className="size-3.5" />
        </span>
        <span className="text-xs font-semibold text-foreground">AI Chat</span>
        {!AI_AVAILABLE && (
          <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            <Plug className="size-2.5" />
            Coming soon
          </span>
        )}
        <span className="flex-1" />
        <PanelMaximize id="ai" />
        <PanelClose id="ai" />
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-auto">
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full w-full max-w-[37em] flex-col justify-end gap-4 p-4">
            <div>
              <span className="mb-3 flex size-10 items-center justify-center rounded-xl border border-border bg-editor text-primary shadow-xs">
                <Bot className="size-5" />
              </span>
              <h2 className="text-sm font-semibold text-foreground">
                {AI_AVAILABLE ? "How can I help?" : "AI Chat is coming soon"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {AI_AVAILABLE
                  ? "Ask about your code. Attach files to get a review, an explanation or a bug hunt."
                  : "Soon you'll be able to ask about your code here and get a review, an explanation or a bug hunt. It isn't connected yet, so messages can't be sent."}
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              {SUGGESTIONS.map(({ icon: Icon, label, prompt }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => void send(prompt)}
                  disabled={!AI_AVAILABLE}
                  className="flex items-center gap-2.5 rounded-lg border border-border bg-editor px-3 py-2 text-left text-xs text-foreground outline-none transition-colors hover:border-primary/40 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <Icon className="size-3.5 text-muted-foreground" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="mx-auto flex w-full max-w-[37em] flex-col gap-3 p-3">
            {messages.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "flex",
                  m.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed",
                    m.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md border border-border bg-editor text-foreground",
                  )}
                >
                  {m.role === "assistant" && (
                    <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                      <Bot className="size-3.5 text-primary" /> Assistant
                    </p>
                  )}
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.files.length > 0 && (
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {m.files.map((f) => (
                        <span
                          key={f}
                          className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px]"
                        >
                          {f}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            ))}
            {sending && (
              <li className="text-xs text-muted-foreground">Assistant is thinking…</li>
            )}
          </ul>
        )}
      </div>

      <form
        // Same centred column as the messages (and the Theory notes).
        className="mx-auto my-2 w-[calc(100%-1rem)] max-w-[calc(37em-1rem)] shrink-0 rounded-xl border border-border bg-editor shadow-xs focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/30"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <div className="flex flex-wrap items-center gap-1 px-2 pt-2">
          {context.map((path) => (
            <span
              key={path}
              className="flex items-center gap-1 rounded-md border border-border bg-panel py-0.5 pr-0.5 pl-1.5 font-mono text-[10px] text-foreground"
            >
              <LanguageIcon {...iconForPath(path)} className="size-3 text-[7px]" />
              {basename(path)}
              <button
                type="button"
                aria-label={`Remove ${path}`}
                onClick={() => setAttached((a) => a.filter((p) => p !== path))}
                disabled={path === state.activePath}
                className="flex size-4 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:hidden"
              >
                <X className="size-2.5" />
              </button>
            </span>
          ))}
          <label className="relative flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground">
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
            disabled={!AI_AVAILABLE}
            placeholder={AI_AVAILABLE ? "Ask about your code…" : "AI Chat is coming soon"}
            aria-label="Message the AI assistant"
            className="min-h-0 flex-1 resize-none bg-transparent px-3 py-2 text-xs leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!AI_AVAILABLE || !input.trim() || sending}
            className="m-2 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm outline-none transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
