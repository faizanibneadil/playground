// sucrase's tokenizer isn't part of its typed public API; only what
// loop-protect.ts uses is declared here.
declare module "sucrase/dist/esm/parser" {
  export function parse(
    input: string,
    isJSXEnabled: boolean,
    isTypeScriptEnabled: boolean,
    isFlowEnabled: boolean,
  ): { tokens: { type: number; start: number; end: number }[] };
}

declare module "sucrase/dist/esm/parser/tokenizer/types" {
  export const TokenType: Record<string, number>;
}
