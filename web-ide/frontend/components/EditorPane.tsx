"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import { BookOpen, Code2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/format";
import { ASM_LANGUAGE_ID, configureMonaco } from "@/lib/monaco";
import type { Diagnostic, WorkspaceFileContent } from "@/lib/types";

export interface EditorHandle {
  gotoLine: (line: number) => void;
  focus: () => void;
}

interface EditorPaneProps {
  file: WorkspaceFileContent | null;
  content: string;
  diagnostics: Diagnostic[];
  loading: boolean;
  onChange: (value: string) => void;
  onCursor: (line: number, column: number) => void;
}

export const EditorPane = forwardRef<EditorHandle, EditorPaneProps>(
  function EditorPane(
    { file, content, diagnostics, loading, onChange, onCursor },
    ref,
  ) {
    const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
    const monacoRef = useRef<typeof Monaco | null>(null);
    const [markdownPreview, setMarkdownPreview] = useState(true);

    const isMarkdown = file?.language === "markdown";

    useImperativeHandle(ref, () => ({
      gotoLine(line: number) {
        const editor = editorRef.current;
        if (!editor) return;
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
      focus() {
        editorRef.current?.focus();
      },
    }));

    useEffect(() => {
      setMarkdownPreview(true);
    }, [file?.id]);

    const applyMarkers = () => {
      const monaco = monacoRef.current;
      const model = editorRef.current?.getModel();
      if (!monaco || !model) return;
      monaco.editor.setModelMarkers(
        model,
        "emu8086",
        diagnostics
          .filter((item) => item.line !== null)
          .map((item) => ({
            severity:
              item.severity === "error"
                ? monaco.MarkerSeverity.Error
                : monaco.MarkerSeverity.Warning,
            message: `${item.message} [EMU8086]`,
            startLineNumber: item.line as number,
            startColumn: 1,
            endLineNumber: item.line as number,
            endColumn: 1,
          })),
      );
    };

    useEffect(() => {
      applyMarkers();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [diagnostics, file?.id, content.length > 0]);

    const handleMount: OnMount = (editor, monaco) => {
      editorRef.current = editor;
      monacoRef.current = monaco;
      applyMarkers();
      editor.onDidChangeCursorPosition((event) => {
        onCursor(event.position.lineNumber, event.position.column);
      });
    };

    if (loading) {
      return (
        <div className="flex h-full flex-col gap-2 bg-ink-950 p-5">
          <div className="h-3 w-1/3 animate-pulse rounded bg-ink-800" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-ink-850" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-ink-850" />
          <div className="h-3 w-3/5 animate-pulse rounded bg-ink-850" />
          <div className="mt-3 font-mono text-[11px] text-ink-500">
            Loading workspace…
          </div>
        </div>
      );
    }

    if (!file) {
      return (
        <div className="grid h-full place-items-center bg-ink-950">
          <div className="text-center">
            <Code2 className="mx-auto h-8 w-8 text-ink-600" />
            <p className="mt-3 text-sm text-ink-300">No file open</p>
            <p className="mt-1 text-xs text-ink-500">
              Pick a file from the explorer.
            </p>
          </div>
        </div>
      );
    }

    if (isMarkdown && markdownPreview) {
      return (
        <div className="relative h-full overflow-y-auto bg-ink-950">
          <button
            type="button"
            onClick={() => setMarkdownPreview(false)}
            className="sticky top-3 z-10 float-right mr-4 inline-flex h-7 items-center gap-1.5 rounded-md border border-ink-650 bg-ink-850/95 px-2.5 text-[10.5px] font-medium text-ink-300 backdrop-blur hover:text-ink-100"
            title="Show the raw Markdown source"
          >
            <Code2 className="h-3 w-3" />
            Source
          </button>
          <article className="doc-preview px-7 py-6">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {content}
            </ReactMarkdown>
          </article>
        </div>
      );
    }

    return (
      <div className="relative h-full bg-ink-950">
        {isMarkdown ? (
          <button
            type="button"
            onClick={() => setMarkdownPreview(true)}
            className="absolute right-4 top-2 z-10 inline-flex h-7 items-center gap-1.5 rounded-md border border-ink-650 bg-ink-850/95 px-2.5 text-[10.5px] font-medium text-ink-300 backdrop-blur hover:text-ink-100"
            title="Show the rendered document"
          >
            <BookOpen className="h-3 w-3" />
            Preview
          </button>
        ) : null}
        <Editor
          height="100%"
          path={file.id}
          language={isMarkdown ? "markdown" : ASM_LANGUAGE_ID}
          value={content}
          theme="tank-arena"
          beforeMount={configureMonaco}
          onMount={handleMount}
          onChange={(value) => onChange(value ?? "")}
          loading={<div className="p-5 text-xs text-ink-400">Loading editor…</div>}
          options={{
            readOnly: !file.editable,
            domReadOnly: !file.editable,
            fontFamily:
              '"Cascadia Code", "Cascadia Mono", "JetBrains Mono", Consolas, monospace',
            fontSize: 13.5,
            lineHeight: 21,
            fontLigatures: false,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            cursorBlinking: "smooth",
            cursorSmoothCaretAnimation: "on",
            renderLineHighlight: "all",
            renderWhitespace: "selection",
            tabSize: 4,
            insertSpaces: true,
            glyphMargin: true,
            folding: true,
            bracketPairColorization: { enabled: true },
            guides: { indentation: true, bracketPairs: false },
            stickyScroll: { enabled: false },
            padding: { top: 14, bottom: 24 },
            automaticLayout: true,
            overviewRulerBorder: false,
            scrollbar: {
              verticalScrollbarSize: 10,
              horizontalScrollbarSize: 10,
              useShadows: false,
            },
            fixedOverflowWidgets: true,
          }}
          className={cn(!file.editable && "opacity-[0.94]")}
        />
      </div>
    );
  },
);
