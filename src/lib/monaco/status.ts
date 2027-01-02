import type { editor } from "monaco-editor";
import { useSyncExternalStore } from "react";

/** What the status bar says about the open file, as the editor sees it. */
export interface EditorStatus {
  line: number;
  column: number;
  indentation: string;
  language: string;
}

let status: EditorStatus | null = null;
const listeners = new Set<() => void>();

function publish(next: EditorStatus | null) {
  status = next;
  for (const listener of listeners) listener();
}

/** Outside React: only the status bar should render on every cursor move. */
export function trackEditorStatus(
  ed: editor.IStandaloneCodeEditor,
  languageName: (id: string) => string,
) {
  const update = () => {
    const model = ed.getModel();
    const at = ed.getPosition();
    if (!model || !at) return publish(null);
    const { insertSpaces, tabSize, indentSize } = model.getOptions();
    publish({
      line: at.lineNumber,
      column: at.column,
      indentation: insertSpaces ? `Spaces: ${indentSize}` : `Tab Size: ${tabSize}`,
      language: languageName(model.getLanguageId()),
    });
  };
  ed.onDidChangeCursorPosition(update);
  ed.onDidChangeModel(update);
  ed.onDidChangeModelLanguage(update);
  ed.onDidChangeModelOptions(update);
  ed.onDidDispose(() => publish(null));
  update();
}

export function useEditorStatus(): EditorStatus | null {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => status,
    () => null,
  );
}
