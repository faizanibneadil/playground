"use client";

import { Menu } from "@base-ui/react/menu";
import { codeBlockOptions } from "@blocknote/code-block";
import { createCodeBlockSpec } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { Check, ChevronDown } from "lucide-react";

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
} from "@/components/ui/code-block";
import { cn } from "@/lib/utils";

/**
 * The Theory code block: BlockNote's own code block (editing, keyboard
 * shortcuts, "```" input rule, Shiki highlighting via `syntaxHighlighter`,
 * HTML import / export) drawn with the shadcn/ui Code Block, plus a language
 * dropdown and a copy button in its header.
 */

const LANGUAGES = Object.entries(codeBlockOptions.supportedLanguages).map(
  ([id, { name }]) => ({ id, name }),
);

function languageName(id: string) {
  return LANGUAGES.find((language) => language.id === id)?.name ?? id;
}

// BlockNote's stock spec supplies everything but the drawing.
const base = createCodeBlockSpec(codeBlockOptions);

type CodeBlockConfig = typeof base.config;

const POPUP_CLASS = cn(
  "max-h-72 min-w-44 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl outline-none",
  "transition-[opacity,transform] duration-150",
  "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
  "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
);

const ITEM_CLASS = cn(
  "flex cursor-default items-center gap-2 rounded-lg px-2.5 py-1.5 font-sans text-sm outline-none select-none",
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
        aria-label="Code language"
        title="Change language"
        className={cn(
          "-ms-1.5 flex h-6 items-center gap-1 rounded-sm px-1.5 font-sans text-xs font-medium text-foreground outline-none transition-colors",
          "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:bg-accent",
        )}
      >
        {languageName(value)}
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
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

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((item: { type?: string; text?: string }) =>
      item.type === "text" ? item.text : "",
    )
    .join("");
}

export const createTheoryCodeBlockSpec = createReactBlockSpec(
  base.config as CodeBlockConfig,
  {
    meta: base.implementation.meta,
    parse: base.implementation.parse,
    parseContent: base.implementation.parseContent,
    render: ({ block, editor, contentRef }) => {
      const language = block.props.language;
      return (
        <CodeBlock className="theory-code-block my-1 rounded-lg">
          <CodeBlockHeader contentEditable={false} className="select-none">
            {editor.isEditable ? (
              <LanguagePicker
                value={language}
                onChange={(next) =>
                  editor.updateBlock(block.id, { props: { language: next } })
                }
              />
            ) : (
              <span className="font-sans text-xs font-medium text-foreground">
                {languageName(language)}
              </span>
            )}
            <CodeBlockActions>
              <CodeBlockCopyButton value={textOf(block.content)} />
            </CodeBlockActions>
          </CodeBlockHeader>
          {/* The editable text lives in <code>; Shiki tokens are decorations,
              so the line grid of the display-only block is not used here. */}
          <CodeBlockContent
            tabIndex={-1}
            codeRef={contentRef}
            codeClassName="block min-w-0 whitespace-pre"
            className="text-[0.875em]"
          />
        </CodeBlock>
      );
    },
    toExternalHTML: ({ block, contentRef }) => (
      <pre>
        <code
          ref={contentRef}
          className={`language-${block.props.language}`}
          data-language={block.props.language}
        />
      </pre>
    ),
  },
  base.extensions ?? [],
);
