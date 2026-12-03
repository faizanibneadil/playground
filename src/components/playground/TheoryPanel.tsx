"use client";

import "@blocknote/shadcn/style.css";

import { codeBlockOptions, syntaxHighlighter } from "@blocknote/code-block";
import { BlockNoteSchema, createCodeBlockSpec, defaultBlockSpecs } from "@blocknote/core";
import { en } from "@blocknote/core/locales";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { type CSSProperties, useEffect, useRef } from "react";

import { usePlayground } from "@/context/playground-context";
import { useTheme } from "@/context/theme-context";
import { useFontZoom } from "@/hooks/use-font-zoom";
import { parseTheory, serializeTheory, type TheoryBlock } from "@/lib/theory";

// Module-level so the schema keeps a stable identity across renders.
const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    codeBlock: createCodeBlockSpec(codeBlockOptions),
  },
});

const dictionary = {
  ...en,
  placeholders: {
    ...en.placeholders,
    emptyDocument:
      "Write your lesson notes here — type “/” for headings, lists, code blocks…",
  },
};

type Blocks = (typeof schema.PartialBlock)[] | undefined;

function blocksOf(theory: string): Blocks {
  const blocks = parseTheory(theory)?.blocks;
  return blocks && blocks.length > 0 ? (blocks as Blocks) : undefined;
}

export function TheoryPanel() {
  const { state, actions, isReadOnly } = usePlayground();
  const { theme } = useTheme();

  const { size: fontSize, handleKeyDown } = useFontZoom({
    storageKey: "playground:theory-font-size",
    defaultSize: 16,
  });

  const editor = useCreateBlockNote({
    schema,
    dictionary,
    extensions: [syntaxHighlighter],
    initialContent: blocksOf(state.theory),
  });

  // The notes the editor last wrote into context. When state.theory differs
  // from it, the change came from outside (a saved project loaded, Reset…)
  // and the editor is brought in line.
  const written = useRef(state.theory);
  useEffect(() => {
    if (state.theory === written.current) return;
    written.current = state.theory;
    editor.replaceBlocks(
      editor.document,
      blocksOf(state.theory) ?? [{ type: "paragraph" }],
    );
  }, [editor, state.theory]);

  function handleChange() {
    const next = serializeTheory({ blocks: editor.document as TheoryBlock[] });
    if (next === written.current) return;
    written.current = next;
    actions.setTheory(next);
  }

  return (
    // Font zoom (Ctrl/Cmd + Shift + "+" / "-", Ctrl/Cmd + 0) works while
    // focus is anywhere in the notes; tabIndex lets read-only notes take
    // focus on click too.
    <div
      tabIndex={-1}
      onKeyDownCapture={(e) => handleKeyDown(e.nativeEvent)}
      style={{ "--theory-font-size": `${fontSize}px` } as CSSProperties}
      className="theory-notes flex h-full flex-col overflow-y-auto bg-editor outline-none"
    >
      <div className="mx-auto flex w-full max-w-[44rem] flex-1 flex-col py-6">
        <BlockNoteView
          editor={editor}
          editable={!isReadOnly}
          theme={theme}
          onChange={handleChange}
          className="flex flex-1 flex-col"
        />
      </div>
    </div>
  );
}
