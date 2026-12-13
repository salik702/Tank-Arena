import { loader } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";

export const ASM_LANGUAGE_ID = "asm8086";

/**
 * The editor loads Monaco from our own /public/monaco copy so the IDE works
 * fully offline (no CDN). `npm run setup` refreshes that copy.
 */
loader.config({ paths: { vs: "/monaco/vs" } });

const INSTRUCTIONS = [
  "aaa", "aad", "aam", "aas", "adc", "add", "and", "call", "cbw", "clc",
  "cld", "cli", "cmc", "cmp", "cmpsb", "cmpsw", "cwd", "daa", "das", "dec",
  "div", "esc", "hlt", "idiv", "imul", "in", "inc", "int", "into", "iret",
  "ja", "jae", "jb", "jbe", "jc", "jcxz", "je", "jg", "jge", "jl", "jle",
  "jmp", "jna", "jnae", "jnb", "jnbe", "jnc", "jne", "jng", "jnge", "jnl",
  "jnle", "jno", "jnp", "jns", "jnz", "jo", "jp", "jpe", "jpo", "js", "jz",
  "lahf", "lds", "lea", "les", "lodsb", "lodsw", "loop", "loope", "loopne",
  "loopnz", "loopz", "mov", "movsb", "movsw", "mul", "neg", "nop", "not",
  "or", "out", "pop", "popf", "push", "pushf", "rcl", "rcr", "rep", "repe",
  "repne", "repnz", "repz", "ret", "retf", "rol", "ror", "sahf", "sal",
  "sar", "sbb", "scasb", "scasw", "shl", "shr", "stc", "std", "sti",
  "stosb", "stosw", "sub", "test", "wait", "xchg", "xlat", "xor",
];

const REGISTERS = [
  "ax", "bx", "cx", "dx", "si", "di", "bp", "sp", "ip", "flags",
  "al", "bl", "cl", "dl", "ah", "bh", "ch", "dh",
  "cs", "ds", "es", "ss",
];

const DIRECTIVES = [
  "org", "db", "dw", "dd", "equ", "proc", "endp", "end", "segment", "ends",
  "assume", "include", "macro", "endm", "local", "public", "extrn",
  "ptr", "offset", "dup", "byte", "word", "dword", "qword", "short",
  "near", "far", "even", "align", "title", "page",
  "model", "stack", "data", "code", "const", "if", "else", "endif",
];

export function configureMonaco(monaco: typeof Monaco): void {
  if (!monaco.languages.getLanguages().some((item) => item.id === ASM_LANGUAGE_ID)) {
    monaco.languages.register({
      id: ASM_LANGUAGE_ID,
      aliases: ["8086 Assembly", "asm8086", "ASM"],
      extensions: [".asm"],
    });

    monaco.languages.setLanguageConfiguration(ASM_LANGUAGE_ID, {
      comments: { lineComment: ";" },
      brackets: [
        ["[", "]"],
        ["(", ")"],
      ],
      autoClosingPairs: [
        { open: "[", close: "]" },
        { open: "(", close: ")" },
        { open: "'", close: "'" },
        { open: '"', close: '"' },
      ],
      surroundingPairs: [
        { open: "[", close: "]" },
        { open: "(", close: ")" },
        { open: "'", close: "'" },
        { open: '"', close: '"' },
      ],
    });

    monaco.languages.setMonarchTokensProvider(ASM_LANGUAGE_ID, {
      ignoreCase: true,
      defaultToken: "",
      tokenPostfix: ".asm",
      instructions: INSTRUCTIONS,
      registers: REGISTERS,
      directives: DIRECTIVES,
      tokenizer: {
        root: [
          [/;.*$/, "comment"],
          [/#\s*make_com\s*#/, "predefined"],
          [/^[ \t]*[A-Za-z_@?$][\w@?$]*(?=\s*:)/, "type.identifier"],
          [/'([^'\\]|\\.)*'/, "string"],
          [/"([^"\\]|\\.)*"/, "string"],
          [/\b(0x[0-9a-f]+|[0-9][0-9a-f]*h|[01]+b|\d+)\b/, "number"],
          [/[A-Za-z_.@?$][\w.@?$]*/, {
            cases: {
              "@instructions": "keyword",
              "@registers": "variable.predefined",
              "@directives": "annotation",
              "@default": "identifier",
            },
          }],
          [/[\[\](){}]/, "@brackets"],
          [/[,:.]/, "delimiter"],
          [/[+\-*/%&|^~<>=!]/, "operator"],
          [/\s+/, "white"],
          [/./, "invalid"],
        ],
      },
    });
  }

  monaco.editor.defineTheme("tank-arena", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "5f7265", fontStyle: "italic" },
      { token: "keyword", foreground: "a8e05f" },
      { token: "variable.predefined", foreground: "e8b45c" },
      { token: "annotation", foreground: "6fc3cb" },
      { token: "type.identifier", foreground: "dbe5dd", fontStyle: "bold" },
      { token: "number", foreground: "e2705f" },
      { token: "string", foreground: "c9b2e6" },
      { token: "predefined", foreground: "e8b45c", fontStyle: "bold" },
      { token: "identifier", foreground: "b3c3b7" },
      { token: "operator", foreground: "84988a" },
      { token: "delimiter", foreground: "84988a" },
      { token: "invalid", foreground: "e2705f", fontStyle: "underline" },
    ],
    colors: {
      "editor.background": "#0a0f0b",
      "editor.foreground": "#dbe5dd",
      "editorLineNumber.foreground": "#33443a",
      "editorLineNumber.activeForeground": "#a8e05f",
      "editorCursor.foreground": "#a8e05f",
      "editor.selectionBackground": "#2c4423",
      "editor.inactiveSelectionBackground": "#1e2a21",
      "editor.lineHighlightBackground": "#101811",
      "editor.lineHighlightBorder": "#00000000",
      "editorIndentGuide.background1": "#1e2a21",
      "editorIndentGuide.activeBackground1": "#3f5445",
      "editorWidget.background": "#0e1410",
      "editorWidget.border": "#263429",
      "editorSuggestWidget.background": "#0e1410",
      "editorSuggestWidget.border": "#263429",
      "editorSuggestWidget.selectedBackground": "#1e2a21",
      "editorHoverWidget.background": "#0e1410",
      "editorHoverWidget.border": "#263429",
      "editorError.foreground": "#e2705f",
      "editorWarning.foreground": "#e8b45c",
      "editorOverviewRuler.border": "#00000000",
      "scrollbarSlider.background": "#2e3f3280",
      "scrollbarSlider.hoverBackground": "#3f544580",
      "scrollbarSlider.activeBackground": "#5e766580",
      "minimap.background": "#0a0f0b",
    },
  });

  monaco.editor.setTheme("tank-arena");
}
