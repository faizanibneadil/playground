"use client";

import Editor, { type Monaco } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import { useTheme } from "@/context/theme-context";
import { fontZoomStep } from "@/hooks/use-font-zoom";
import { monacoLanguageForPath, type ProjectFile } from "@/lib/languages";
import { registerAutoCloseTag } from "@/lib/monaco/auto-close-tag";
import { EDITOR_FONT_FAMILY, lineHeightFor } from "@/lib/monaco/font";
import { registerGrammars, setGrammarTheme } from "@/lib/monaco/grammars";
import { trackEditorStatus } from "@/lib/monaco/status";
import { registerTagRenameSync } from "@/lib/monaco/tag-rename-sync";
import { applyMonacoTheme } from "@/lib/monaco/theme";
import { cn } from "@/lib/utils";

export interface CodeEditorHandle {
  /** Runs Monaco's built-in "Format Document" (same as Shift+Alt+F). */
  format: () => Promise<void>;
  focus: () => void;
}

interface CodeEditorProps {
  /** Every project file — each gets its own Monaco model (own undo stack),
   * which also lets the TypeScript service resolve imports between files. */
  files: ProjectFile[];
  /** Changes when file contents were replaced outside the editor (draft
   * restored, reset, a command in the terminal). */
  filesRevision: number;
  activePath: string;
  onChange: (path: string, value: string) => void;
  fontSize: number;
  onZoom: (step: 1 | -1 | 0) => void;
  wordWrap: boolean;
  onWordWrap: (on: boolean) => void;
  readOnly?: boolean;
  className?: string;
}

const uriFor = (path: string) => `file:///${path}`;

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor(
    {
      files,
      filesRevision,
      activePath,
      onChange,
      fontSize,
      onZoom,
      wordWrap,
      onWordWrap,
      readOnly = false,
      className,
    },
    ref,
  ) {
    const { theme } = useTheme();
    const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
    const monacoRef = useRef<Monaco | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const activeRef = useRef(activePath);
    activeRef.current = activePath;
    const filesRef = useRef(files);
    filesRef.current = files;

    const zoomRef = useRef(onZoom);
    zoomRef.current = onZoom;
    const wrapRef = useRef({ wordWrap, onWordWrap });
    wrapRef.current = { wordWrap, onWordWrap };
    const themeRef = useRef(theme);
    themeRef.current = theme;

    const active = files.find((f) => f.path === activePath);
    const language = monacoLanguageForPath(activePath);

    const format = useCallback(async () => {
      const ed = editorRef.current;
      if (!ed) return;
      ed.focus();
      // Monaco's own formatter for the file's language; the edit goes through
      // the model, so onChange picks it up and it's one undo step.
      await ed.getAction("editor.action.formatDocument")?.run();
    }, []);

    useImperativeHandle(
      ref,
      () => ({ format, focus: () => editorRef.current?.focus() }),
      [format],
    );

    useEffect(() => {
      if (!monacoRef.current) return;
      applyMonacoTheme(monacoRef.current, theme);
      setGrammarTheme(monacoRef.current, theme);
    }, [theme]);

    useEffect(() => {
      editorRef.current?.updateOptions({
        readOnly,
        // The auto-close-tag on-type provider only matters for HTML.
        formatOnType: language === "html",
      });
    }, [readOnly, language]);

    // Keep one model per file: create new ones, drop deleted ones.
    useEffect(() => {
      const monaco = monacoRef.current;
      if (!monaco) return;
      const wanted = new Set(
        // Parsed, because Monaco encodes names like "[id].js" or "+page.svelte".
        files.map((f) => monaco.Uri.parse(uriFor(f.path)).toString()),
      );
      for (const file of files) {
        const uri = monaco.Uri.parse(uriFor(file.path));
        if (!monaco.editor.getModel(uri))
          monaco.editor.createModel(file.content, monacoLanguageForPath(file.path), uri);
      }
      for (const model of monaco.editor.getModels()) {
        if (model.uri.scheme === "file" && !wanted.has(model.uri.toString()))
          model.dispose();
      }
    }, [files]);

    // Push file contents into the models only when they were replaced from
    // outside. Typing must never come back this way: `files` can lag behind
    // the keyboard, and writing it back drops letters and moves the cursor
    // to the end of the file. A layout effect, so no key press fits between
    // the render and this.
    // biome-ignore lint/correctness/useExhaustiveDependencies: the revision is the trigger; files are read through a ref.
    useLayoutEffect(() => {
      const monaco = monacoRef.current;
      if (!monaco) return;
      for (const file of filesRef.current) {
        const model = monaco.editor.getModel(monaco.Uri.parse(uriFor(file.path)));
        if (!model || model.getValue() === file.content) continue;
        if (file.path !== activeRef.current) model.setValue(file.content);
        else {
          // One undoable edit for the open file.
          model.pushEditOperations(
            [],
            [{ range: model.getFullModelRange(), text: file.content }],
            () => null,
          );
        }
      }
    }, [filesRevision]);

    return (
      <Editor
        className={cn("h-full w-full", className)}
        height="100%"
        width="100%"
        path={uriFor(activePath)}
        language={language}
        // Not `value`: the wrapper writes it back into the editor whenever it
        // differs, which while typing fast is an older version of the text.
        defaultValue={active?.content ?? ""}
        theme="app"
        loading={
          <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">
            Loading editor…
          </div>
        }
        onChange={(v) => {
          onChangeRef.current(activeRef.current, v ?? "");
        }}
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
          tabSize: language === "python" ? 4 : 2,
          insertSpaces: true,
          wordWrap: wordWrap ? "on" : "off",
          readOnly,
          bracketPairColorization: { enabled: true },
          renderLineHighlight: "line",
          padding: { bottom: 10 },
          smoothScrolling: true,
          cursorBlinking: "smooth",
          cursorSmoothCaretAnimation: "on",
          // With these the code starts where it does in VS Code.
          glyphMargin: true,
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
          // Don't pin the enclosing function's line to the top while scrolling.
          stickyScroll: { enabled: false },
          showFoldingControls: "mouseover",
          // Monaco's native "Auto Rename Tag" UI — the syncing logic comes
          // from the LinkedEditingRangeProvider registered in onMount.
          linkedEditing: true,
          formatOnType: language === "html",
        }}
        beforeMount={(monaco) => {
          // The theme may have changed while Monaco was loading.
          applyMonacoTheme(monaco, themeRef.current);
          setGrammarTheme(monaco, themeRef.current);
          registerGrammars(monaco, () => activeRef.current);
          const ts = monaco.languages.typescript;
          const compilerOptions = {
            target: ts.ScriptTarget.ESNext,
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.NodeJs,
            jsx: ts.JsxEmit.ReactJSX,
            allowJs: true,
            allowNonTsExtensions: true,
            esModuleInterop: true,
            allowImportingTsExtensions: true,
            experimentalDecorators: true,
            lib: ["esnext", "dom", "dom.iterable"],
          };
          ts.javascriptDefaults.setCompilerOptions(compilerOptions);
          ts.typescriptDefaults.setCompilerOptions(compilerOptions);
          // node_modules isn't loaded here, so packages (react, next, lodash, …)
          // and Node have no type definitions: don't flag what is only missing
          // because of that (modules, "react/jsx-runtime", type references,
          // namespaces like NodeJS or JSX).
          ts.typescriptDefaults.setDiagnosticsOptions({
            diagnosticCodesToIgnore: [2307, 2503, 2688, 2792, 2875, 7016],
          });
          ts.typescriptDefaults.addExtraLib(
            `declare var process: any, Bun: any, Buffer: any, require: any, global: any;
declare var __dirname: string, __filename: string;
interface ImportMeta { [key: string]: any }`,
            "ts:node-globals.d.ts",
          );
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

          // Models were created from the files of an earlier render; the
          // project may have changed since (a restored draft, npm install)
          // before Monaco finished loading.
          for (const file of filesRef.current) {
            const model = monaco.editor.getModel(monaco.Uri.parse(uriFor(file.path)));
            if (model && model.getValue() !== file.content) model.setValue(file.content);
          }

          // Shift+Alt+F on every OS (Monaco binds Ctrl+Shift+I on Linux) —
          // still Monaco's own built-in formatter.
          editorInstance.addCommand(
            monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF,
            () => void editorInstance.getAction("editor.action.formatDocument")?.run(),
          );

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
            run: () => wrapRef.current.onWordWrap(!wrapRef.current.wordWrap),
          });

          // The self-hosted fallback font may finish loading after Monaco
          // measured its glyphs — re-measure so the cursor lines up.
          void document.fonts?.ready.then(() => monaco.editor.remeasureFonts());

          trackEditorStatus(editorInstance, (id) => {
            const language = monaco.languages
              .getLanguages()
              .find((l: { id: string }) => l.id === id);
            return language?.aliases?.[0] ?? id;
          });
          registerAutoCloseTag(monaco, editorInstance, "html");
          registerTagRenameSync(monaco, "html");
        }}
      />
    );
  },
);
