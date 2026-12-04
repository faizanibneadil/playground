"use client";

import { Menu } from "@base-ui/react/menu";
import { createCodeBlockSpec } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import {
  Check,
  ChevronDown,
  DownloadIcon,
  FileCodeIcon,
  Sparkles,
  WrapTextIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { canFormatCode, formatCode, loadFormatter } from "@/lib/monaco/format-code";
import { cn } from "@/lib/utils";

/**
 * The Theory code block: BlockNote's own code block (editing, keyboard
 * shortcuts, "```" input rule, HTML import / export) drawn with the shadcn/ui
 * Code Block and highlighted by its `useHighlightedCode` hook.
 *
 * The highlighted lines are drawn by `CodeBlockLine`; the editable text sits
 * on top of them in the same grid cell with transparent glyphs, so the caret
 * and the selection belong to the editor while the colors come from Shiki.
 */

/** The playground's languages, offered in the picker. Ids match
 * `lib/highlighter.tsx`; `icon` / `monogram` / `color` feed `LanguageIcon`. */
const LANGUAGES: {
  id: string;
  name: string;
  ext: string;
  aliases?: string[];
  icon: string;
  monogram: string;
  color: string;
}[] = [
  {
    id: "html",
    name: "HTML",
    ext: "html",
    icon: "Html5",
    monogram: "<>",
    color: "#E34F26",
  },
  { id: "css", name: "CSS", ext: "css", icon: "Css", monogram: "#", color: "#663399" },
  {
    id: "javascript",
    name: "JavaScript",
    ext: "js",
    aliases: ["js"],
    icon: "Javascript",
    monogram: "JS",
    color: "#F7DF1E",
  },
  {
    id: "typescript",
    name: "TypeScript",
    ext: "ts",
    aliases: ["ts"],
    icon: "Typescript",
    monogram: "TS",
    color: "#3178C6",
  },
  {
    id: "jsx",
    name: "React (JSX)",
    ext: "jsx",
    icon: "React",
    monogram: "Re",
    color: "#61DAFB",
  },
  {
    id: "tsx",
    name: "React (TSX)",
    ext: "tsx",
    icon: "React",
    monogram: "Re",
    color: "#61DAFB",
  },
  {
    id: "python",
    name: "Python",
    ext: "py",
    aliases: ["py"],
    icon: "Python",
    monogram: "Py",
    color: "#3776AB",
  },
  {
    id: "sql",
    name: "SQL",
    ext: "sql",
    icon: "Sqlite",
    monogram: "SQL",
    color: "#003B57",
  },
];

function languageOf(id: string) {
  return LANGUAGES.find((language) => language.id === id);
}

// BlockNote's stock spec supplies everything but the drawing.
const base = createCodeBlockSpec({
  defaultLanguage: "javascript",
  supportedLanguages: Object.fromEntries(
    LANGUAGES.map(({ id, name, aliases }) => [id, { name, aliases }]),
  ),
});

// Plus an optional file name shown in the header.
const config = {
  ...base.config,
  propSchema: {
    ...base.config.propSchema,
    filename: { default: "" },
  },
};

function download(value: string, filename: string) {
  const url = URL.createObjectURL(new Blob([value], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const POPUP_CLASS = cn(
  "max-h-72 min-w-40 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none",
  "transition-[opacity,transform] duration-150",
  "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
  "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
);

const ITEM_CLASS = cn(
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 font-sans text-sm outline-none select-none",
  "data-[highlighted]:bg-accent",
);

function LanguagePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (language: string) => void;
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        render={
          <Button
            variant="ghost"
            size="xs"
            aria-label="Code language"
            className="font-sans text-muted-foreground"
          />
        }
      >
        {languageOf(value)?.name ?? value}
        <ChevronDown data-icon="inline-end" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Menu.Popup className={POPUP_CLASS}>
            <Menu.RadioGroup
              value={value}
              onValueChange={(next: string) => onChange(next)}
            >
              {LANGUAGES.map((language) => (
                <Menu.RadioItem
                  key={language.id}
                  value={language.id}
                  closeOnClick
                  className={ITEM_CLASS}
                >
                  <span className="flex size-4 items-center justify-center">
                    <Menu.RadioItemIndicator>
                      <Check className="size-3.5" />
                    </Menu.RadioItemIndicator>
                  </span>
                  {language.name}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** The file name, edited in place; saved on blur or Enter. */
function FilenameField({
  value,
  onChange,
}: {
  value: string;
  onChange: (filename: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  function commit() {
    const next = draft.trim();
    if (next !== value) onChange(next);
  }

  return (
    <input
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          setDraft(value);
          event.currentTarget.blur();
        }
      }}
      placeholder="File name"
      aria-label="File name"
      spellCheck={false}
      className="min-w-0 flex-1 truncate bg-transparent outline-none placeholder:font-normal placeholder:text-muted-foreground"
    />
  );
}

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((item: { type?: string; text?: string }) =>
      item.type === "text" ? item.text : "",
    )
    .join("");
}

export const createTheoryCodeBlockSpec = createReactBlockSpec(
  config as typeof base.config,
  {
    meta: base.implementation.meta,
    parse: (element) => {
      const props = base.implementation.parse?.(element);
      if (!props) return props;
      const filename =
        element.dataset.filename ??
        element.querySelector("[data-filename]")?.getAttribute("data-filename");
      return filename ? { ...props, filename } : props;
    },
    parseContent: base.implementation.parseContent,
    render: function Render({ block, editor, contentRef }) {
      const [wrap, setWrap] = useState(false);
      const [formatting, setFormatting] = useState(false);
      const language = block.props.language;
      const filename = (block.props as { filename?: string }).filename ?? "";
      const code = textOf(block.content);
      const highlighted = useHighlightedCode(code, language);

      // One row per line of the text, a trailing empty line included.
      const count = code.split("\n").length;
      const lines = Array.from({ length: count }, (_, index) => highlighted[index] ?? "");

      const editable = editor.isEditable;
      const lang = languageOf(language);
      const ext = lang?.ext ?? "txt";
      const downloadName = filename.split("/").at(-1) || `snippet.${ext}`;
      const canFormat = canFormatCode(language);

      // The Format button stays disabled until this language's formatter has
      // loaded (Monaco loads in the background when an editable block shows).
      const [readyFor, setReadyFor] = useState<string | null>(null);
      const formatterReady = readyFor === language;
      useEffect(() => {
        if (!editable || !canFormat) return;
        let cancelled = false;
        void loadFormatter(language).then((ok) => {
          if (!cancelled && ok) setReadyFor(language);
        });
        return () => {
          cancelled = true;
        };
      }, [editable, canFormat, language]);

      async function format() {
        setFormatting(true);
        try {
          const formatted = await formatCode(code, language);
          if (formatted !== code) editor.updateBlock(block.id, { content: formatted });
        } catch {
          // Leave the code as it is when the formatter fails.
        } finally {
          setFormatting(false);
        }
      }

      return (
        <CodeBlock className="theory-code-block my-1">
          <CodeBlockHeader contentEditable={false} className="select-none">
            <CodeBlockTitle className="flex flex-1 items-center">
              {lang ? (
                <LanguageIcon
                  icon={lang.icon}
                  monogram={lang.monogram}
                  color={lang.color}
                  className="size-3.5"
                />
              ) : (
                <FileCodeIcon />
              )}
              {editable ? (
                <FilenameField
                  value={filename}
                  onChange={(next) =>
                    editor.updateBlock(block.id, { props: { filename: next } as never })
                  }
                />
              ) : (
                filename || lang?.name || language
              )}
            </CodeBlockTitle>
            <CodeBlockActions>
              {editable && (
                <LanguagePicker
                  value={language}
                  onChange={(next) =>
                    editor.updateBlock(block.id, { props: { language: next } })
                  }
                />
              )}
              {editable && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Format code"
                  title={
                    !canFormat
                      ? "No built-in formatter for this language"
                      : formatterReady
                        ? "Format code"
                        : "Loading formatter…"
                  }
                  disabled={!formatterReady || formatting}
                  onClick={() => void format()}
                >
                  <Sparkles />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Wrap lines"
                title="Wrap lines"
                aria-pressed={wrap}
                className="aria-pressed:text-foreground"
                onClick={() => setWrap(!wrap)}
              >
                <WrapTextIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Download"
                title="Download"
                onClick={() => download(code, downloadName)}
              >
                <DownloadIcon />
              </Button>
              <CodeBlockCopyButton value={code} />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent wrap={wrap} lineNumbers tabIndex={-1}>
            {lines.map((line, index) => (
              <CodeBlockLine
                // biome-ignore lint/suspicious/noArrayIndexKey: lines have no other identity
                key={index}
                aria-hidden
                contentEditable={false}
                // White space is kept by a rule in globals.css (ProseMirror resets it).
                className="pointer-events-none select-none"
                // Placed explicitly, so the editable text can share the cells.
                style={{ gridRow: index + 1, gridColumn: "1 / -1" }}
              >
                {line}
              </CodeBlockLine>
            ))}
            {/* The editable text, laid over the highlighted lines. It sits in
                a line of its own (number hidden) so it lines up exactly. */}
            <CodeBlockLine
              style={{ gridRow: `1 / span ${count}`, gridColumn: "1 / -1" }}
              className="z-10 [counter-increment:none] before:invisible"
            >
              <div
                ref={contentRef}
                className="theory-code-input min-w-0 text-transparent caret-foreground in-data-wrap:wrap-break-word in-data-wrap:whitespace-pre-wrap not-in-data-wrap:whitespace-pre"
              />
            </CodeBlockLine>
          </CodeBlockContent>
        </CodeBlock>
      );
    },
    toExternalHTML: ({ block, contentRef }) => {
      const filename = (block.props as { filename?: string }).filename;
      return (
        <pre data-filename={filename || undefined}>
          <code
            ref={contentRef}
            className={`language-${block.props.language}`}
            data-language={block.props.language}
          />
        </pre>
      );
    },
  },
  base.extensions ?? [],
);
