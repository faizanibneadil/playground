"use client";

import {
  ArrowUp,
  Bot,
  Bug,
  Check,
  Clock,
  FileSearch,
  LoaderCircle,
  MessageSquareText,
  Paperclip,
  RotateCw,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent, CodeBlockLine } from "@/components/ui/code-block";
import { usePlayground } from "@/context/playground-context";
import {
  AssistantError,
  askAssistant,
  COOLDOWN_SECONDS,
  diffLines,
  sameText,
} from "@/lib/assistant";
import { iconForPath } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";
import { PanelClose } from "./PanelClose";
import { PanelMaximize } from "./PanelMaximize";

/** A file change the assistant proposed; the student applies or undoes it. */
interface FileChange {
  path: string;
  before: string;
  after: string;
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** The file sent with a user message. */
  file?: string;
  change?: FileChange;
  error?: boolean;
}

const SUGGESTIONS = [
  {
    icon: FileSearch,
    label: "Review this file",
    prompt: "Review this file and suggest improvements. Don't change it.",
  },
  { icon: Bug, label: "Fix bugs", prompt: "Find and fix the bugs in this file." },
  {
    icon: MessageSquareText,
    label: "Explain the code",
    prompt: "Explain what this code does, step by step.",
  },
];

/** When the free service takes this browser's next request (a timestamp).
 * Stored, so a page refresh doesn't lead straight into its rate limit. */
const READY_AT_KEY = "playground:agent-ready-at";

function storeReadyAt(seconds: number) {
  try {
    localStorage.setItem(READY_AT_KEY, String(Date.now() + seconds * 1000));
  } catch {
    // Storage is blocked: the timer just won't survive a refresh.
  }
}

function storedCooldown(): number {
  try {
    const left = Number(localStorage.getItem(READY_AT_KEY)) - Date.now();
    return Math.max(0, Math.ceil(left / 1000));
  } catch {
    return 0;
  }
}

export type AgentChat = ReturnType<typeof useAgentChat>;

/** The Agent's chat. It lives in Playground, not in the panel: a closed panel
 * unmounts, and the chat and a reply on its way must outlive that. */
export function useAgentChat() {
  const { state } = usePlayground();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  /** The file picked for the next prompt; null follows the open file. */
  const [picked, setPicked] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  /** Seconds until the free service takes another request. */
  const [cooldown, setCooldown] = useState(0);
  const nextId = useRef(1);

  const attached =
    state.files.find((f) => f.path === picked) ??
    state.files.find((f) => f.path === state.activePath);
  const canSend = !!attached && !sending && cooldown === 0;

  useEffect(() => setCooldown(storedCooldown()), []);

  useEffect(() => {
    if (cooldown === 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function addMessage(message: Omit<ChatMessage, "id">) {
    const id = nextId.current++;
    setMessages((m) => [...m, { ...message, id }]);
  }

  async function send(text: string) {
    const prompt = text.trim();
    if (!canSend || !prompt) return;
    const { path, content } = attached;
    let wait = COOLDOWN_SECONDS;
    setInput("");
    addMessage({ role: "user", text: prompt, file: path });
    setSending(true);
    storeReadyAt(wait);
    try {
      const reply = await askAssistant(prompt, { path, content }, setCooldown);
      addMessage({
        role: "assistant",
        text: reply.text,
        change:
          reply.updated === null
            ? undefined
            : { path, before: content, after: reply.updated },
      });
    } catch (err) {
      addMessage({
        role: "assistant",
        text: err instanceof Error ? err.message : "Something went wrong.",
        error: true,
      });
      // Nothing to retype on a retry, unless the next prompt is already typed.
      setInput((typed) => typed || prompt);
      if (err instanceof AssistantError) wait = Math.ceil(err.retryAfter);
    }
    storeReadyAt(wait);
    setCooldown(wait);
    setSending(false);
  }

  return {
    messages,
    input,
    setInput,
    attached,
    setPicked,
    sending,
    cooldown,
    canSend,
    send,
  };
}

/** Agent (beta): one prompt with one file. The reply can carry an updated
 * file, which only replaces the student's code when they press Apply. */
export function AiChatPanel({ chat }: { chat: AgentChat }) {
  const { state } = usePlayground();
  const {
    messages,
    input,
    setInput,
    attached,
    setPicked,
    sending,
    cooldown,
    canSend,
    send,
  } = chat;
  const listRef = useRef<HTMLDivElement | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: follow new messages.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, sending]);

  return (
    <section className="flex h-full flex-col" aria-label="Agent">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border pr-2 pl-3">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary/12 text-primary">
          <Bot className="size-3.5" />
        </span>
        <span className="text-xs font-semibold text-foreground">Agent</span>
        <span className="ml-1 rounded-4xl border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
          Beta
        </span>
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
              <h2 className="text-sm font-semibold text-foreground">How can I help?</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Attach one file and say what you need. If the file should change, you'll
                see the changes first and choose whether to apply them.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              {SUGGESTIONS.map(({ icon: Icon, label, prompt }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => void send(prompt)}
                  disabled={!canSend}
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
                    "min-w-0 max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed",
                    m.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md border border-border bg-editor text-foreground",
                  )}
                >
                  {m.role === "assistant" && (
                    <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                      <Bot className="size-3.5 text-primary" /> Agent
                    </p>
                  )}
                  <p
                    className={cn(
                      "break-words whitespace-pre-wrap",
                      m.error && "text-destructive",
                    )}
                  >
                    {m.text}
                  </p>
                  {m.file && (
                    <span className="mt-1.5 inline-block rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px]">
                      {m.file}
                    </span>
                  )}
                  {m.change && <ChangeReview change={m.change} />}
                </div>
              </li>
            ))}
            {sending && (
              <li
                role="status"
                className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-border bg-editor px-3 py-2 text-xs text-foreground"
              >
                <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
                {cooldown > 0
                  ? `The free AI service is busy. Trying again in ${cooldown} seconds, no need to resend.`
                  : "Working on your file. The free service can take up to a minute and a half."}
              </li>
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
          {attached && (
            <span className="flex min-w-0 items-center gap-1 rounded-md border border-border bg-panel py-0.5 pr-1.5 pl-1.5 font-mono text-[10px] text-foreground">
              <LanguageIcon
                {...iconForPath(attached.path)}
                className="size-3 text-[7px]"
              />
              <span className="truncate">{basename(attached.path)}</span>
              {attached.path !== state.activePath && (
                <button
                  type="button"
                  aria-label={`Remove ${attached.path}`}
                  onClick={() => setPicked(null)}
                  className="-mr-1 flex size-4 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="size-2.5" />
                </button>
              )}
            </span>
          )}
          <label className="relative flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground">
            <Paperclip className="size-3" />
            {attached ? "Change file" : "Attach"}
            <select
              aria-label="Attach one file"
              value={attached?.path ?? ""}
              onChange={(e) => setPicked(e.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {!attached && <option value="">Attach a file…</option>}
              {state.files.map((f) => (
                <option key={f.path} value={f.path}>
                  {f.path}
                </option>
              ))}
            </select>
          </label>
        </div>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          placeholder={
            cooldown > 0 && !sending
              ? "Type your next message now, and send it when the timer ends…"
              : "Fix the error in this file…"
          }
          aria-label="Message the AI assistant"
          className="block w-full resize-none bg-transparent px-3 py-2 text-xs leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
        />
        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          {cooldown > 0 && !sending && (
            <span
              role="timer"
              title={`The free AI takes one message every ${COOLDOWN_SECONDS} seconds`}
              className="flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary tabular-nums"
            >
              <Clock className="size-3" />
              Next message in {Math.floor(cooldown / 60)}:
              {String(cooldown % 60).padStart(2, "0")}
            </span>
          )}
          <button
            type="submit"
            aria-label="Send"
            disabled={!canSend || !input.trim()}
            className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm outline-none transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>
      <p className="mx-auto w-full max-w-[37em] shrink-0 px-3 pb-2 text-[10px] text-muted-foreground">
        Your code goes to Pollinations AI. Don't share passwords.
      </p>
    </section>
  );
}

/** The proposed change as a diff, with Apply, or Undo once it is applied. */
function ChangeReview({ change }: { change: FileChange }) {
  const { state, actions } = usePlayground();
  const { path, before, after } = change;
  const current = state.files.find((f) => f.path === path)?.content;
  const applied = current !== undefined && sameText(current, after);
  const canApply = current !== undefined && sameText(current, before);

  function replace(content: string) {
    actions.replaceFile(path, content);
    actions.openFile(path);
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <CodeBlock size="sm">
        <CodeBlockContent
          className="max-h-72 text-[11px]"
          aria-label={`Changes to ${path}`}
        >
          {diffLines(before, after).map((line, index) => (
            <CodeBlockLine
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of lines.
              key={index}
              variant={line.type === "same" ? "default" : line.type}
              className={cn("pl-5!", line.type === "added" && "bg-success/12")}
            >
              {line.text}
            </CodeBlockLine>
          ))}
        </CodeBlockContent>
      </CodeBlock>
      <div className="flex flex-wrap items-center gap-2">
        {applied ? (
          <>
            <span className="flex items-center gap-1 text-[11px] font-medium text-success">
              <Check className="size-3.5" /> Applied to {basename(path)}
            </span>
            <Button size="xs" variant="outline" onClick={() => replace(before)}>
              <Undo2 /> Undo
            </Button>
          </>
        ) : canApply ? (
          <Button size="xs" onClick={() => replace(after)}>
            <Check /> Apply to {basename(path)}
          </Button>
        ) : (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <RotateCw className="size-3 shrink-0" />
            {current === undefined
              ? "This file was renamed or deleted."
              : "You changed this file after asking. Send your prompt again to use the latest code."}
          </span>
        )}
      </div>
    </div>
  );
}
