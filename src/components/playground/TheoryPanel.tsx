"use client";

import "@blocknote/shadcn/style.css";
// Theory fonts (see lib/theory-fonts), self-hosted.
import "@fontsource/oxanium/400.css";
import "@fontsource/instrument-sans/700.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/400-italic.css";
import "@fontsource/lora/600.css";
import "@fontsource/lora/700.css";
import "@fontsource/merriweather/400.css";
import "@fontsource/merriweather/400-italic.css";
import "@fontsource/merriweather/700.css";

import { syntaxHighlighter } from "@blocknote/code-block";
import { BlockNoteSchema, defaultBlockSpecs } from "@blocknote/core";
import { en } from "@blocknote/core/locales";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { type CSSProperties, useEffect, useRef, useState } from "react";

import { usePlayground } from "@/context/playground-context";
import { useTheme } from "@/context/theme-context";
import { useFontZoom } from "@/hooks/use-font-zoom";
import { parseTheory, serializeTheory, type TheoryBlock } from "@/lib/theory";
import { DEFAULT_THEORY_FONTS, type TheoryFonts, theoryFont } from "@/lib/theory-fonts";
import { cn } from "@/lib/utils";
import { createTheoryCodeBlockSpec } from "./TheoryCodeBlock";
import {
  FontPicker,
  loadTheoryWidth,
  saveTheoryWidth,
  TheoryToolbar,
  type TheoryWidth,
} from "./TheoryToolbar";

// Module-level so the schema keeps a stable identity across renders.
const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    codeBlock: createTheoryCodeBlockSpec(),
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

function fontsOf(theory: string): TheoryFonts {
  const fonts = parseTheory(theory)?.fonts;
  return {
    heading: theoryFont(fonts?.heading, "heading").id,
    text: theoryFont(fonts?.text, "text").id,
  };
}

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

  const [width, setWidth] = useState<TheoryWidth>(loadTheoryWidth);
  function changeWidth(next: TheoryWidth) {
    setWidth(next);
    saveTheoryWidth(next);
  }

  // Heading / text fonts travel with the notes (saved and shared).
  const [fonts, setFonts] = useState<TheoryFonts>(() => fontsOf(state.theory));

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
    setFonts(fontsOf(state.theory));
    editor.replaceBlocks(
      editor.document,
      blocksOf(state.theory) ?? [{ type: "paragraph" }],
    );
  }, [editor, state.theory]);

  function save(nextFonts: TheoryFonts) {
    const fontsToSave =
      nextFonts.heading === DEFAULT_THEORY_FONTS.heading &&
      nextFonts.text === DEFAULT_THEORY_FONTS.text
        ? undefined
        : nextFonts;
    const next = serializeTheory({
      blocks: editor.document as TheoryBlock[],
      fonts: fontsToSave,
    });
    if (next === written.current) return;
    written.current = next;
    actions.setTheory(next);
  }

  function changeFonts(next: TheoryFonts) {
    setFonts(next);
    save(next);
  }

  return (
    <div className="relative h-full">
      {/* Font zoom (Ctrl/Cmd + Shift + "+" / "-", Ctrl/Cmd + 0) works while
          focus is anywhere in the notes; tabIndex lets read-only notes take
          focus on click too. */}
      <div
        tabIndex={-1}
        onKeyDownCapture={(e) => handleKeyDown(e.nativeEvent)}
        style={
          {
            "--theory-font-size": `${fontSize}px`,
            "--theory-heading-font": theoryFont(fonts.heading, "heading").family,
            "--theory-text-font": theoryFont(fonts.text, "text").family,
          } as CSSProperties
        }
        className="theory-notes flex h-full flex-col overflow-y-auto bg-editor outline-none"
      >
        {/* Bottom padding keeps the last lines clear of the toolbar. */}
        <div
          className={cn(
            "mx-auto flex w-full flex-1 flex-col pt-6 pb-20 transition-[max-width] duration-200",
            width === "wide" ? "max-w-[72rem]" : "max-w-[44rem]",
          )}
        >
          <BlockNoteView
            editor={editor}
            editable={!isReadOnly}
            theme={theme}
            onChange={() => save(fonts)}
            className="flex flex-1 flex-col"
          />
        </div>
      </div>
      <TheoryToolbar width={width} onWidthChange={changeWidth}>
        {/* Fonts are part of the notes, so only editors can change them. */}
        {!isReadOnly && <FontPicker fonts={fonts} onChange={changeFonts} />}
      </TheoryToolbar>
    </div>
  );
}
