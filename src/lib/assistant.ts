/**
 * The Agent panel's AI: Pollinations' free "Classic" API, called straight from
 * the visitor's browser. No key and no bill, and its limits count per visitor
 * IP (https://github.com/pollinations/pollinations/blob/master/APIDOCS.md).
 */
const ENDPOINT = "https://text.pollinations.ai/openai";

/** The service's limit on one request, counting every message. */
const MAX_REQUEST_CHARS = 16_000;
const TIMEOUT_MS = 90_000;
/** The free service often fails a valid request, then takes the same one. */
const MAX_ATTEMPTS = 3;
/** The service accepts one request per IP in this window. */
export const COOLDOWN_SECONDS = 45;

const SYSTEM_PROMPT = `You are a coding assistant for students. You get one file and a request.
The file belongs to a project that runs inside the student's browser on Vivari, which provides Node.js with npm, Python, and a terminal. Web projects run on a real dev server and show in a live preview; other programs print to the terminal and can read input there.
You cannot run anything or see the other files. If the change needs a package or a command, tell the student what to type in the terminal, for example: npm install lodash.
If the request needs the file changed, first say in one or two short sentences what you changed, then give the COMPLETE updated file, never a fragment, exactly like this:
<updated_file>
...the whole file...
</updated_file>
Change only what the request needs and keep everything else as it is.
If the request is only a question, answer it briefly and leave <updated_file> out.
Write plain text outside the tags, without Markdown.`;

export interface AssistantReply {
  text: string;
  /** The whole new file, or null when the reply changes nothing. */
  updated: string | null;
}

/** An error whose message is written for the student. */
export class AssistantError extends Error {
  /** Seconds to wait before asking again. A request the service received
   * uses up the slot, even when its answer is no good. */
  retryAfter: number;

  constructor(message: string, retryAfter = COOLDOWN_SECONDS) {
    super(message);
    this.retryAfter = retryAfter;
  }
}

export async function askAssistant(
  prompt: string,
  file: { path: string; content: string },
  /** Called before waiting this many seconds to try again. */
  onWait: (seconds: number) => void,
): Promise<AssistantReply> {
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Request: ${prompt}\n\nFile: ${file.path}\n<file>\n${file.content}\n</file>`,
    },
  ];
  if (messages.reduce((n, m) => n + m.content.length, 0) > MAX_REQUEST_CHARS) {
    throw new AssistantError(
      "This file is too long for the free Agent. Try a smaller file, or move part of the code into a new one.",
      0,
    );
  }

  let limited = false;
  for (let attempt = 1; ; attempt++) {
    const res = await post(messages);
    if (res.ok) {
      const choice = (await res.json().catch(() => null))?.choices?.[0];
      const content = choice?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new AssistantError("The Agent sent an empty reply. Please try again.");
      }
      return parseReply(content, file.content, choice.finish_reason === "length");
    }

    if (res.status === 413) {
      throw new AssistantError(
        "This file is too long for the free Agent. Try a smaller file.",
        0,
      );
    }
    // The browser hides Retry-After unless the service exposes it.
    const wait = Number(res.headers.get("Retry-After")) || COOLDOWN_SECONDS;
    const wasLimited = limited;
    limited = res.status === 402 || res.status === 429;
    if (limited && wait > 10 * 60) {
      throw new AssistantError(
        "Today's free Agent limit is used up. Please try again tomorrow.",
        0,
      );
    }
    // Limited again after a full wait: more waiting won't help.
    if (limited && wasLimited) {
      throw new AssistantError(
        "The free Agent is still busy on your internet connection. Today's free limit may be used up. Your prompt is still in the box, so you can try again later.",
        wait,
      );
    }
    if (attempt === MAX_ATTEMPTS) {
      throw new AssistantError(
        `The free AI service isn't working right now (error ${res.status}). Your prompt is still in the box, so you can try again later.`,
        wait,
      );
    }
    onWait(wait);
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  }
}

async function post(messages: { role: string; content: string }[]): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    return await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "openai-fast", messages }),
      signal: timeout,
    });
  } catch {
    if (timeout.aborted) {
      throw new AssistantError("The Agent took too long to answer. Please try again.");
    }
    throw new AssistantError(
      "Couldn't reach the Agent. Check your internet connection, or try again later.",
      0,
    );
  }
}

/** Splits a reply into its text and the updated file. `cutOff`: the service
 * stopped at its reply limit, so the file may be incomplete. */
export function parseReply(
  reply: string,
  original: string,
  cutOff = false,
): AssistantReply {
  const open = reply.indexOf("<updated_file>");
  if (open === -1) return { text: reply.trim(), updated: null };

  const close = reply.lastIndexOf("</updated_file>");
  // Never offer half a file: applying it would delete the student's code.
  if (cutOff || close < open) {
    throw new AssistantError(
      "The updated file was too long for the free Agent to finish. Try a smaller file, or ask it to explain the fix instead.",
    );
  }

  let updated = reply.slice(open + "<updated_file>".length, close);
  // Models often add a Markdown fence inside the tags.
  updated = updated.replace(/^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/, "$1");
  updated = updated.replace(/^\r?\n/, "").trimEnd();
  if (!updated) {
    throw new AssistantError("The Agent sent an empty file. Please try again.");
  }
  if (original.endsWith("\n")) updated += "\n";

  const text = (
    reply.slice(0, open) + reply.slice(close + "</updated_file>".length)
  ).trim();
  return sameText(updated, original)
    ? { text: text || "No changes needed.", updated: null }
    : { text: text || "Here is the updated file.", updated };
}

/** Compares file contents, ignoring Windows vs Unix line endings. */
export function sameText(a: string, b: string): boolean {
  return a.replaceAll("\r\n", "\n") === b.replaceAll("\r\n", "\n");
}

export interface DiffLine {
  type: "same" | "added" | "removed";
  text: string;
}

/** Line diff (longest common subsequence) for the review before applying. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.trimEnd().split(/\r?\n/);
  const b = after.trimEnd().split(/\r?\n/);
  // lcs[i][j]: common lines left in a[i..] and b[j..].
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] =
        a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push({ type: "same", text: a[i++] });
      j++;
    } else if (j === b.length || (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1])) {
      lines.push({ type: "removed", text: a[i++] });
    } else {
      lines.push({ type: "added", text: b[j++] });
    }
  }
  return lines;
}
