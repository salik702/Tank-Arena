"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileCode,
  Info,
  RotateCcw,
  Save,
  X,
} from "lucide-react";

import { api, API_BASE, describeError } from "@/lib/api";
import { cn, formatBytes, formatDuration } from "@/lib/format";
import type { Health, Job, WorkspaceFile, WorkspaceFileContent } from "@/lib/types";
import { BottomPanel, type BottomTab } from "./BottomPanel";
import { EditorPane, type EditorHandle } from "./EditorPane";
import {
  EmulatorPanel,
  type EmulatorHandle,
  type EmulatorStatus,
} from "./EmulatorPanel";
import { FileExplorer } from "./FileExplorer";
import { TopBar } from "./TopBar";
import { Button, Chip, Dot, Kbd } from "./ui";

const GAME_ID = "ascii_tank_game.asm";

type Notice = { id: number; kind: "info" | "success" | "error"; text: string };

function sameSource(a: string, b: string): boolean {
  const normalize = (value: string) =>
    value.replace(/\r\n/g, "\n").replace(/\s+$/, "");
  return normalize(a) === normalize(b);
}

export default function IDEShell() {
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [activeId, setActiveId] = useState<string>(GAME_ID);
  const [file, setFile] = useState<WorkspaceFileContent | null>(null);
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [gameDraft, setGameDraft] = useState("");
  const [fileLoading, setFileLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [compiling, setCompiling] = useState(false);
  const [compileStartedAt, setCompileStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [liveJob, setLiveJob] = useState<Job | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [compiledContent, setCompiledContent] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<BottomTab>("problems");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });

  const [emulatorStatus, setEmulatorStatus] =
    useState<EmulatorStatus>("idle");
  const [image, setImage] = useState<{ jobId: string; buffer: ArrayBuffer } | null>(
    null,
  );

  const editorRef = useRef<EditorHandle>(null);
  const emulatorRef = useRef<EmulatorHandle>(null);
  const activeIdRef = useRef(activeId);
  const contentRef = useRef(content);
  const savedContentRef = useRef(savedContent);
  const cancelRequestedRef = useRef(false);
  const noticeIdRef = useRef(0);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  useEffect(() => {
    savedContentRef.current = savedContent;
  }, [savedContent]);

  const notify = useCallback((kind: Notice["kind"], text: string) => {
    noticeIdRef.current += 1;
    setNotice({ id: noticeIdRef.current, kind, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 9000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (compileStartedAt === null) return;
    const timer = setInterval(
      () => setElapsedMs(Date.now() - compileStartedAt),
      250,
    );
    return () => clearInterval(timer);
  }, [compileStartedAt]);

  const dirty = Boolean(file?.editable && content !== savedContent);
  const staleBuild = Boolean(
    job?.runnable &&
      compiledContent !== null &&
      gameDraft.length > 0 &&
      !sameSource(compiledContent, gameDraft),
  );

  const assemblerOk = Boolean(
    health?.assembler.detected && health.assembler.output_dir_ready,
  );
  const dosOk = Boolean(health?.dos.ready);
  const canCompile = assemblerOk && !compiling && gameDraft.length > 0;
  const canRun = Boolean(job?.runnable) && !staleBuild && dosOk;
  const machineActive =
    emulatorStatus === "starting" ||
    emulatorStatus === "booting" ||
    emulatorStatus === "running";

  const applyFile = useCallback((data: WorkspaceFileContent) => {
    setActiveId(data.id);
    setFile(data);
    setContent(data.content);
    setSavedContent(data.content);
    if (data.id === GAME_ID) setGameDraft(data.content);
    setBottomTab("problems");
  }, []);

  const initialise = useCallback(async () => {
    let state: Health;
    try {
      state = await api.health();
      setHealth(state);
      setHealthError(null);
      setFiles(state.workspace.files);
    } catch (error) {
      setHealthError(describeError(error));
      setFiles([]);
      setFileLoading(false);
      return;
    }
    try {
      const first =
        state.workspace.files.find((item) => item.id === GAME_ID) ??
        state.workspace.files[0];
      if (first) {
        const data = await api.file(first.id);
        applyFile(data);
      }
    } catch (error) {
      notify("error", describeError(error));
    } finally {
      setFileLoading(false);
    }
  }, [applyFile, notify]);

  useEffect(() => {
    // Initial fetch only. This is a data-loading effect, not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void initialise();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recheck = useCallback(async () => {
    setRechecking(true);
    try {
      await api.redetect();
      const state = await api.health();
      setHealth(state);
      setHealthError(null);
      setFiles(state.workspace.files);
      if (!file) {
        const first =
          state.workspace.files.find((item) => item.id === GAME_ID) ??
          state.workspace.files[0];
        if (first) applyFile(await api.file(first.id));
      }
    } catch (error) {
      setHealthError(describeError(error));
    } finally {
      setRechecking(false);
    }
  }, [file, applyFile]);

  const selectFile = useCallback(
    async (id: string) => {
      if (id === activeIdRef.current) return;
      if (
        dirty &&
        !window.confirm(
          "This file has unsaved changes. Discard them and open another file?",
        )
      ) {
        return;
      }
      setFileLoading(true);
      try {
        const data = await api.file(id);
        applyFile(data);
        setCursor({ line: 1, column: 1 });
      } catch (error) {
        notify("error", describeError(error));
      } finally {
        setFileLoading(false);
      }
    },
    [dirty, applyFile, notify],
  );

  const updateContent = useCallback((value: string) => {
    setContent(value);
    if (activeIdRef.current === GAME_ID) setGameDraft(value);
  }, []);

  const save = useCallback(async () => {
    const current = file;
    if (
      !current?.editable ||
      saving ||
      contentRef.current === savedContentRef.current
    ) {
      return;
    }
    setSaving(true);
    try {
      const data = await api.saveFile(current.id, contentRef.current);
      setFile(data);
      setContent(data.content);
      setSavedContent(data.content);
      if (data.id === GAME_ID) setGameDraft(data.content);
      notify("success", `Saved ${data.name} to the workspace.`);
    } catch (error) {
      notify("error", describeError(error));
    } finally {
      setSaving(false);
    }
  }, [file, saving, notify]);

  const restoreOriginal = useCallback(async () => {
    if (!file?.editable) return;
    if (
      !window.confirm(
        `Restore ${file.name} from the original game source? Workspace edits will be lost.`,
      )
    ) {
      return;
    }
    try {
      await emulatorRef.current?.stop();
      const data = await api.resetFile(file.id);
      setFile(data);
      setContent(data.content);
      setSavedContent(data.content);
      setGameDraft(data.content);
      setJob(null);
      setLiveJob(null);
      setCompiledContent(null);
      setImage(null);
      setBottomTab("problems");
      notify("info", `${data.name} restored from the read-only original.`);
    } catch (error) {
      notify("error", describeError(error));
    }
  }, [file, notify]);

  const compile = useCallback(async () => {
    if (compiling) return;
    const source = activeIdRef.current === GAME_ID ? contentRef.current : gameDraft;
    if (!source.trim()) {
      notify("error", "The game source is empty.");
      return;
    }

    cancelRequestedRef.current = false;
    setCompiling(true);
    setCompileStartedAt(Date.now());
    setElapsedMs(0);
    setLiveJob(null);
    setJob(null);
    setCompiledContent(null);
    setImage(null);
    setBottomTab("output");
    setNotice(null);
    void emulatorRef.current?.stop();

    const known = new Set<string>();
    try {
      const existing = await api.jobs();
      existing.jobs.forEach((entry) => known.add(entry.id));
    } catch {
      // Listing jobs is a progress aid only; compile still works without it.
    }

    let finished = false;
    const poll = async () => {
      if (finished) return;
      try {
        const { jobs } = await api.jobs();
        const fresh = jobs.find((entry) => !known.has(entry.id));
        if (fresh) {
          setLiveJob(fresh);
          if (cancelRequestedRef.current) {
            await api.cancelJob(fresh.id).catch(() => undefined);
          }
        }
      } catch {
        // Ignore transient poll failures.
      }
    };
    const pollTimer = setInterval(() => void poll(), 1500);
    void poll();

    try {
      const result = await api.compile(source, GAME_ID);
      setJob(result);
      setLiveJob(null);
      setCompiledContent(source);
      if (activeIdRef.current === GAME_ID) setGameDraft(source);
      if (result.status === "success") {
        setBottomTab("build");
        notify(
          "success",
          `Verified COM build · ${formatBytes(result.com_size)} in ${formatDuration(result.duration_ms)}.`,
        );
        void api
          .dosImage(result.id)
          .then((buffer) => setImage({ jobId: result.id, buffer }))
          .catch((error) =>
            notify(
              "error",
              `The build is ready, but the DOS floppy image failed: ${describeError(error)}`,
            ),
          );
      } else if (result.status === "cancelled") {
        setBottomTab("problems");
        notify("info", "Compilation cancelled.");
      } else {
        setBottomTab("problems");
        notify("error", result.error ?? "EMU8086 did not produce a valid COM file.");
      }
    } catch (error) {
      setBottomTab("problems");
      notify("error", describeError(error));
    } finally {
      finished = true;
      clearInterval(pollTimer);
      setCompiling(false);
      setCompileStartedAt(null);
    }
  }, [compiling, gameDraft, notify]);

  const cancelCompile = useCallback(async () => {
    cancelRequestedRef.current = true;
    if (!liveJob?.id) {
      notify("info", "Cancel requested; it will be sent as soon as the job registers.");
      return;
    }
    try {
      const result = await api.cancelJob(liveJob.id);
      notify("info", result.message);
    } catch (error) {
      notify("error", describeError(error));
    }
  }, [liveJob, notify]);

  const runBuild = useCallback(async () => {
    const build = job;
    if (!build?.runnable) {
      notify("info", "Compile successfully before running.");
      return;
    }
    if (staleBuild) {
      notify("info", "The source changed since the last build. Compile again first.");
      return;
    }
    try {
      let buffer =
        image && image.jobId === build.id ? image.buffer : null;
      if (!buffer) {
        notify("info", "Building the FreeDOS boot image…");
        buffer = await api.dosImage(build.id);
        setImage({ jobId: build.id, buffer });
      }
      await emulatorRef.current?.start(buffer);
    } catch (error) {
      notify("error", describeError(error));
    }
  }, [job, image, staleBuild, notify]);

  const stopEmulator = useCallback(async () => {
    await emulatorRef.current?.stop();
  }, []);

  const resetEmulator = useCallback(async () => {
    await emulatorRef.current?.reset();
  }, []);

  const downloadCom = useCallback(() => {
    if (!job?.runnable) return;
    const link = document.createElement("a");
    link.href = api.programUrl(job.id);
    link.download = "ascii_tank_game.com";
    link.click();
  }, [job]);

  const goToLine = useCallback(
    async (line: number) => {
      if (activeIdRef.current !== GAME_ID) {
        if (
          dirty &&
          !window.confirm(
            "This file has unsaved changes. Discard them and open the game source?",
          )
        ) {
          return;
        }
        try {
          const data = await api.file(GAME_ID);
          applyFile(data);
        } catch (error) {
          notify("error", describeError(error));
          return;
        }
        setTimeout(() => editorRef.current?.gotoLine(line), 120);
        return;
      }
      editorRef.current?.gotoLine(line);
    },
    [dirty, applyFile, notify],
  );

  const handleEmulatorStatus = useCallback((status: EmulatorStatus) => {
    setEmulatorStatus(status);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key;
      if (key === "F9" || (mod && key === "Enter")) {
        event.preventDefault();
        event.stopPropagation();
        void compile();
      } else if (key === "F5" && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        void runBuild();
      } else if (key === "F5" && event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        void stopEmulator();
      } else if (mod && key.toLowerCase() === "s") {
        event.preventDefault();
        event.stopPropagation();
        void save();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [compile, runBuild, stopEmulator, save]);

  const diagnostics = job?.diagnostics ?? [];
  const noticeTone = notice
    ? {
        info: "border-cyan-glow/25 bg-cyan-glow/[0.07] text-cyan-glow",
        success: "border-lime-glow/25 bg-lime-glow/[0.07] text-lime-glow",
        error: "border-red-glow/25 bg-red-glow/[0.07] text-red-glow",
      }[notice.kind]
    : "";
  const NoticeIcon =
    notice?.kind === "success"
      ? CheckCircle2
      : notice?.kind === "error"
        ? AlertTriangle
        : Info;

  return (
    <div className="flex h-screen min-h-0 flex-col overflow-hidden bg-ink-950 text-ink-100">
      <TopBar
        health={health}
        healthError={healthError}
        rechecking={rechecking}
        compiling={compiling}
        elapsedMs={elapsedMs}
        canCompile={canCompile}
        canRun={canRun}
        machineActive={machineActive}
        canDownload={Boolean(job?.runnable)}
        canCancel={compiling}
        onCompile={() => void compile()}
        onRun={() => void runBuild()}
        onStop={() => void stopEmulator()}
        onReset={() => void resetEmulator()}
        onDownload={downloadCom}
        onCancel={() => void cancelCompile()}
        onRecheck={() => void recheck()}
      />

      {healthError ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-red-glow/25 bg-red-glow/[0.07] px-4 py-2 text-[11.5px]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-glow" />
          <span className="font-medium text-red-glow">Backend offline.</span>
          <span className="min-w-0 truncate text-ink-300">{healthError}</span>
          <span className="ml-auto shrink-0">
            <Button variant="secondary" size="sm" onClick={() => void recheck()}>
              Recheck
            </Button>
          </span>
        </div>
      ) : health && (!assemblerOk || !dosOk) ? (
        <div className="flex shrink-0 items-start gap-2 border-b border-amber-glow/25 bg-amber-glow/[0.06] px-4 py-2 text-[11.5px]">
          <AlertTriangle className="mt-[1px] h-3.5 w-3.5 shrink-0 text-amber-glow" />
          <div className="min-w-0">
            <span className="font-medium text-amber-glow">Setup required.</span>{" "}
            <span className="text-ink-300">
              {!assemblerOk
                ? health.assembler.errors[0] ??
                  "EMU8086 was not detected. Set EMU8086_DIR or EMU8086_EXE in backend/.env."
                : null}
              {!assemblerOk && !dosOk ? " " : null}
              {!dosOk
                ? health.dos.error ??
                  "FreeDOS boot image is missing. Run backend/scripts/build_dos_image.py --download."
                : null}
            </span>
          </div>
          <span className="ml-auto shrink-0">
            <Button variant="secondary" size="sm" onClick={() => void recheck()}>
              Recheck
            </Button>
          </span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className={cn(
            "flex shrink-0 items-center gap-2 border-b px-4 py-1.5 text-[11.5px]",
            noticeTone,
          )}
        >
          <NoticeIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-ink-200">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 rounded p-0.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100"
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <FileExplorer
          files={files}
          activeId={activeId}
          dirty={dirty}
          onSelect={(id) => void selectFile(id)}
        />

        <main className="flex min-w-0 flex-1 flex-col bg-ink-950">
          <div className="flex h-9 shrink-0 items-center gap-2 border-b border-ink-700 bg-ink-850 px-3">
            <FileCode className="h-3.5 w-3.5 text-ink-400" />
            <span className="font-mono text-[11px] text-ink-200">
              {file?.name ?? "—"}
            </span>
            {dirty ? (
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-glow"
                title="Unsaved changes"
              />
            ) : null}
            {file && !file.editable ? (
              <Chip tone="neutral" title="This file is read-only in the web IDE">
                read-only
              </Chip>
            ) : null}
            {staleBuild ? (
              <span className="ml-2 inline-flex items-center gap-1 font-mono text-[10px] text-amber-glow">
                <AlertTriangle className="h-3 w-3" />
                source changed — rebuild to run
              </span>
            ) : null}
            <div className="ml-auto flex items-center gap-1">
              {file?.editable ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void save()}
                    busy={saving}
                    disabled={!dirty}
                    title="Save the workspace copy (Ctrl+S)"
                  >
                    {!saving ? <Save className="h-3 w-3" /> : null}
                    Save
                    <Kbd>Ctrl S</Kbd>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void restoreOriginal()}
                    title="Restore this file from the original source in tank-game/"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <EditorPane
              ref={editorRef}
              file={file}
              content={content}
              diagnostics={diagnostics}
              loading={fileLoading}
              onChange={updateContent}
              onCursor={(line, column) => setCursor({ line, column })}
            />
          </div>

          <BottomPanel
            tab={bottomTab}
            onTab={setBottomTab}
            diagnostics={diagnostics}
            job={job}
            liveJob={liveJob}
            compiling={compiling}
            elapsedMs={elapsedMs}
            sourceName={file?.name ?? GAME_ID}
            onSelectLine={(line) => void goToLine(line)}
          />
        </main>

        <EmulatorPanel
          ref={emulatorRef}
          job={job}
          canRun={canRun}
          compiling={compiling}
          onRun={() => void runBuild()}
          onCompile={() => void compile()}
          onStatusChange={handleEmulatorStatus}
        />
      </div>

      <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-ink-700 bg-ink-900 px-3 font-mono text-[10px] text-ink-400">
        <span className="flex items-center gap-1.5">
          <Dot
            tone={healthError ? "bad" : health?.status === "ok" ? "ok" : "warn"}
          />
          {healthError ? "API offline" : `${API_BASE.replace(/^https?:\/\//, "")}`}
        </span>
        <span className="text-ink-600">|</span>
        <span>8086 · DOS COM</span>
        <span className="text-ink-600">|</span>
        <span>ANSI / CP1252</span>
        <span className="text-ink-600">|</span>
        <span className="tabular-nums">
          Ln {cursor.line}, Col {cursor.column}
        </span>
        <span className="ml-auto flex items-center gap-3">
          {compiling ? (
            <span className="flex items-center gap-1.5 text-amber-glow">
              <span className="ta-spinner h-2.5 w-2.5 border" />
              EMU8086 assembling…
            </span>
          ) : emulatorStatus === "running" ? (
            <span className="text-lime-glow">emulator running</span>
          ) : staleBuild ? (
            <span className="text-amber-glow">build stale</span>
          ) : job?.runnable ? (
            <span className="text-lime-glow">build ready</span>
          ) : (
            <span>ready</span>
          )}
          <span className="text-ink-600">|</span>
          <span>{health?.assembler.detected ? `EMU8086 ${health.assembler.version}` : "EMU8086 —"}</span>
        </span>
      </footer>
    </div>
  );
}
