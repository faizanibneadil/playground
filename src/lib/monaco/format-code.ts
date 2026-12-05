import { loader, type Monaco } from "@monaco-editor/react";

/**
 * Formats a snippet with Monaco's built-in formatter — the same one the code
 * editor's Format button (Shift+Alt+F) runs. Monaco loads on first use.
 */

/** Code-block languages Monaco can format: its language id, the file
 * extension that tells its TypeScript worker whether JSX is allowed, and a
 * snippet the formatter is sure to change (used to tell when it's loaded). */
const FORMATTERS: Record<string, { language: string; ext: string; probe: string }> = {
  html: { language: "html", ext: "html", probe: "<div>\n<p>a</p>\n</div>" },
  css: { language: "css", ext: "css", probe: "a{color:red}" },
  javascript: { language: "javascript", ext: "js", probe: "a=1" },
  jsx: { language: "javascript", ext: "jsx", probe: "a=1" },
  typescript: { language: "typescript", ext: "ts", probe: "a=1" },
  tsx: { language: "typescript", ext: "tsx", probe: "a=1" },
};

export function canFormatCode(language: string): boolean {
  return language in FORMATTERS;
}

let counter = 0;

/** Runs Monaco's "Format Document" on `code`; `attempts` > 1 retries while the
 * result is unchanged (a formatter that is still loading does nothing). */
async function runFormat(
  monaco: Monaco,
  code: string,
  language: string,
  attempts: number,
): Promise<string> {
  const formatter = FORMATTERS[language];
  counter += 1;
  const uri = monaco.Uri.parse(
    `inmemory://code-block/snippet-${counter}.${formatter.ext}`,
  );
  const model = monaco.editor.createModel(code, formatter.language, uri);
  model.updateOptions({ tabSize: 2, insertSpaces: true });

  // The format action runs on an editor, so a hidden one is made for it.
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:400px;";
  document.body.appendChild(host);
  const ed = monaco.editor.create(host, { model });

  try {
    const action = ed.getAction("editor.action.formatDocument");
    for (let i = 0; i < attempts; i += 1) {
      await action?.run();
      if (model.getValue() !== code) break;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 200));
    }
    return model.getValue();
  } finally {
    ed.dispose();
    model.dispose();
    host.remove();
  }
}

const loading = new Map<string, Promise<boolean>>();

/**
 * Loads Monaco and the formatter for `language`; resolves true once it
 * formats. Monaco registers a language's formatter only after loading that
 * language, so a probe snippet is formatted until it changes.
 */
export function loadFormatter(language: string): Promise<boolean> {
  const formatter = FORMATTERS[language];
  if (!formatter) return Promise.resolve(false);
  let promise = loading.get(language);
  if (!promise) {
    promise = loader
      .init()
      .then((monaco) => runFormat(monaco, formatter.probe, language, 50))
      .then((result) => result !== formatter.probe)
      .catch(() => false);
    loading.set(language, promise);
    // A failed load may be retried next time.
    promise.then((ok) => {
      if (!ok) loading.delete(language);
    });
  }
  return promise;
}

/** Returns the formatted code; the code unchanged when it can't be formatted. */
export async function formatCode(code: string, language: string): Promise<string> {
  if (!(await loadFormatter(language))) return code;
  const monaco = await loader.init();
  const formatted = await runFormat(monaco, code, language, 1);
  return formatted.replace(/\n+$/, "");
}
