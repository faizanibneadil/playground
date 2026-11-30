"use client";

import Editor, { type Monaco } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { useTheme } from "@/context/theme-context";
import { fontZoomStep, useFontZoom } from "@/hooks/use-font-zoom";
import { formatCode, prettierParserFor } from "@/lib/format-code";
import { monacoLanguageForPath, type ProjectFile } from "@/lib/languages";
import { registerAutoCloseTag } from "@/lib/monaco/auto-close-tag";
import { EDITOR_FONT_FAMILY, EDITOR_FONT_SIZE, lineHeightFor } from "@/lib/monaco/font";
import { registerTagRenameSync } from "@/lib/monaco/tag-rename-sync";
import { applyMonacoTheme } from "@/lib/monaco/theme";
import { cn } from "@/lib/utils";

export interface CodeEditorHandle {
  format: () => Promise<void>;
  focus: () => void;
}

interface CodeEditorProps {
  /** Every project file — each gets its own Monaco model (own undo stack),
   * which also lets the TypeScript service resolve imports between files. */
  files: ProjectFile[];
  activePath: string;
  onChange: (path: string, value: string) => void;
  readOnly?: boolean;
  className?: string;
}

const uriFor = (path: string) => `file:///${path}`;

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor({ files, activePath, onChange, readOnly = false, className }, ref) {
    const { theme } = useTheme();
    const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
    const monacoRef = useRef<Monaco | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const activeRef = useRef(activePath);
    activeRef.current = activePath;

    const { size: fontSize, zoom } = useFontZoom({
      storageKey: "playground:editor-font-size",
      defaultSize: EDITOR_FONT_SIZE,
    });
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;

    const active = files.find((f) => f.path === activePath);
    const language = monacoLanguageForPath(activePath);

    const format = useCallback(async () => {
      const ed = editorRef.current;
      const model = ed?.getModel();
      const path = activeRef.current;
      if (!ed || !model || !prettierParserFor(path)) return;
      try {
        const formatted = await formatCode(model.getValue(), path);
        ed.pushUndoStop();
        ed.executeEdits("format", [
          { range: model.getFullModelRange(), text: formatted },
        ]);
        ed.pushUndoStop();
        onChangeRef.current(path, formatted);
      } catch {
        // Invalid syntax can't be formatted — leave the editor content as-is.
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({ format, focus: () => editorRef.current?.focus() }),
      [format],
    );

    useEffect(() => {
      if (!monacoRef.current) return;
      applyMonacoTheme(monacoRef.current, theme);
    }, [theme]);

    useEffect(() => {
      editorRef.current?.updateOptions({
        readOnly,
        // The auto-close-tag on-type provider only matters for HTML.
        formatOnType: language === "html",
      });
    }, [readOnly, language]);

    // Keep a model per file in sync: create new ones, push external changes
    // (format, rename, reset, load) into background models, drop deleted ones.
    useEffect(() => {
      const monaco = monacoRef.current;
      if (!monaco) return;
      const wanted = new Set(files.map((f) => uriFor(f.path)));
      for (const file of files) {
        const uri = monaco.Uri.parse(uriFor(file.path));
        const model = monaco.editor.getModel(uri);
        if (!model) {
          monaco.editor.createModel(file.content, monacoLanguageForPath(file.path), uri);
        } else if (model.getValue() !== file.content && file.path !== activeRef.current) {
          model.setValue(file.content);
        }
      }
      for (const model of monaco.editor.getModels()) {
        if (model.uri.scheme === "file" && !wanted.has(model.uri.toString()))
          model.dispose();
      }
    }, [files]);

    return (
      <Editor
        className={cn("h-full w-full", className)}
        height="100%"
        width="100%"
        path={uriFor(activePath)}
        language={language}
        value={active?.content ?? ""}
        theme="app"
        loading={
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Loading editor…
          </div>
        }
        onChange={(v) => onChangeRef.current(activeRef.current, v ?? "")}
        options={{
          fontFamily: EDITOR_FONT_FAMILY,
          fontSize,
          lineHeight: lineHeightFor(fontSize),
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          // Follows its container via ResizeObserver: panel drags etc.
          automaticLayout: true,
          // Suggest/hover widgets render on <body>, so panel overflow can't clip them.
          fixedOverflowWidgets: true,
          tabSize: 2,
          insertSpaces: true,
          // wordWrap is left at Monaco's default ("off") and not set here —
          // these options are re-applied on re-render and would undo Alt+Z.
          readOnly,
          bracketPairColorization: { enabled: true },
          renderLineHighlight: "all",
          padding: { top: 10, bottom: 10 },
          smoothScrolling: true,
          cursorBlinking: "smooth",
          cursorSmoothCaretAnimation: "on",
          lineNumbersMinChars: 3,
          scrollbar: {
            verticalScrollbarSize: 10,
            horizontalScrollbarSize: 10,
            useShadows: false,
          },
          overviewRulerBorder: false,
          hideCursorInOverviewRuler: true,
          guides: { indentation: true, bracketPairs: false },
          autoClosingBrackets: "always",
          autoClosingQuotes: "always",
          autoIndent: "full",
          matchBrackets: "always",
          quickSuggestions: { other: true, comments: false, strings: true },
          suggestOnTriggerCharacters: true,
          folding: true,
          showFoldingControls: "mouseover",
          // Monaco's native "Auto Rename Tag" UI — the syncing logic comes
          // from the LinkedEditingRangeProvider registered in onMount.
          linkedEditing: true,
          formatOnType: language === "html",
        }}
        beforeMount={(monaco) => {
          applyMonacoTheme(monaco, theme);
          const ts = monaco.languages.typescript;
          const compilerOptions = {
            target: ts.ScriptTarget.ES2020,
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.NodeJs,
            jsx: ts.JsxEmit.ReactJSX,
            allowJs: true,
            allowNonTsExtensions: true,
            esModuleInterop: true,
            lib: ["es2020", "dom"],
          };
          ts.javascriptDefaults.setCompilerOptions(compilerOptions);
          ts.typescriptDefaults.setCompilerOptions(compilerOptions);
          // Bare npm imports (react, lodash, …) have no type definitions here;
          // don't flag "cannot find module" for them.
          ts.typescriptDefaults.setDiagnosticsOptions({
            diagnosticCodesToIgnore: [2307, 2792, 7016],
          });
          for (const file of files) {
            const uri = monaco.Uri.parse(uriFor(file.path));
            if (!monaco.editor.getModel(uri)) {
              monaco.editor.createModel(
                file.content,
                monacoLanguageForPath(file.path),
                uri,
              );
            }
          }
        }}
        onMount={(editorInstance, monaco) => {
          editorRef.current = editorInstance;
          monacoRef.current = monaco;

          // Re-registering this action id shadows Monaco's built-in formatter
          // with our Prettier-backed one, on the same Shift+Alt+F shortcut.
          editorInstance.addAction({
            id: "editor.action.formatDocument",
            label: "Format Document",
            keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF],
            run: () => {
              void format();
            },
          });

          // Font zoom while the editor has focus — see use-font-zoom.ts.
          editorInstance.onKeyDown((e) => {
            const step = fontZoomStep(e.browserEvent);
            if (step === null) return;
            e.preventDefault();
            e.stopPropagation();
            zoomRef.current(step);
          });

          // VS Code's "View: Toggle Word Wrap" (Alt+Z) — the standalone
          // Monaco build doesn't ship it.
          editorInstance.addAction({
            id: "editor.action.toggleWordWrap",
            label: "View: Toggle Word Wrap",
            keybindings: [monaco.KeyMod.Alt | monaco.KeyCode.KeyZ],
            run: (ed) => {
              const wrapped = ed.getOption(monaco.editor.EditorOption.wordWrap) !== "off";
              ed.updateOptions({ wordWrap: wrapped ? "off" : "on" });
            },
          });

          // The self-hosted fallback font may finish loading after Monaco
          // measured its glyphs — re-measure so the cursor lines up.
          void document.fonts?.ready.then(() => monaco.editor.remeasureFonts());

          registerAutoCloseTag(monaco, editorInstance, "html");
          registerTagRenameSync(monaco, "html");
        }}
      />
    );
  },
);
