"use client";

import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileDown,
  Info,
  Terminal,
  XCircle,
} from "lucide-react";

import { api } from "@/lib/api";
import { cn, formatBytes, formatDuration, formatElapsed, shortHash } from "@/lib/format";
import type { Diagnostic, Job } from "@/lib/types";
import { Dot } from "./ui";

export type BottomTab = "problems" | "output" | "build";

interface BottomPanelProps {
  tab: BottomTab;
  onTab: (tab: BottomTab) => void;
  diagnostics: Diagnostic[];
  job: Job | null;
  liveJob: Job | null;
  compiling: boolean;
  elapsedMs: number;
  sourceName: string;
  onSelectLine: (line: number) => void;
}

const STATUS_TONE: Record<Job["status"], "ok" | "warn" | "bad" | "idle"> = {
  queued: "idle",
  running: "warn",
  success: "ok",
  error: "bad",
  timeout: "bad",
  cancelled: "idle",
};

export function BottomPanel({
  tab,
  onTab,
  diagnostics,
  job,
  liveJob,
  compiling,
  elapsedMs,
  sourceName,
  onSelectLine,
}: BottomPanelProps) {
  const outputRef = useRef<HTMLPreElement>(null);
  const errors = diagnostics.filter((item) => item.severity === "error");
  const warnings = diagnostics.filter((item) => item.severity === "warning");
  const active = job ?? liveJob;
  const outputText = active?.output?.trim() ?? "";

  useEffect(() => {
    if (tab === "output" && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [tab, outputText, compiling]);

  const tabs: Array<{ id: BottomTab; label: string; badge?: string }> = [
    {
      id: "problems",
      label: "Problems",
      badge:
        errors.length + warnings.length > 0
          ? String(errors.length + warnings.length)
          : undefined,
    },
    { id: "output", label: "Build Log" },
    { id: "build", label: "Build Info" },
  ];

  return (
    <section className="flex h-[232px] shrink-0 flex-col border-t border-ink-700 bg-ink-900">
      <div className="flex h-9 shrink-0 items-center border-b border-ink-700 px-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTab(item.id)}
            className={cn(
              "relative flex h-9 items-center gap-1.5 px-3 text-[11px] font-medium transition-colors",
              tab === item.id
                ? "text-ink-100"
                : "text-ink-400 hover:text-ink-200",
            )}
          >
            {item.label}
            {item.badge ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-[1px] font-mono text-[9px]",
                  errors.length > 0
                    ? "bg-red-glow/15 text-red-glow"
                    : "bg-amber-glow/15 text-amber-glow",
                )}
              >
                {item.badge}
              </span>
            ) : null}
            {tab === item.id ? (
              <span className="absolute inset-x-2 bottom-0 h-[1.5px] bg-lime-glow" />
            ) : null}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2 pr-1">
          {compiling ? (
            <span className="flex items-center gap-2 font-mono text-[10px] text-amber-glow">
              <span className="ta-spinner" />
              EMU8086 · {formatElapsed(elapsedMs)}
            </span>
          ) : active ? (
            <span className="flex items-center gap-1.5 font-mono text-[10px] text-ink-400">
              <Dot tone={STATUS_TONE[active.status]} />
              {active.status}
              {active.duration_ms !== null
                ? ` · ${formatDuration(active.duration_ms)}`
                : ""}
            </span>
          ) : (
            <span className="font-mono text-[10px] text-ink-500">no builds yet</span>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === "problems" ? (
          <div className="h-full overflow-y-auto">
            {diagnostics.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
                <CheckCircle2 className="h-5 w-5 text-ink-600" />
                <p className="text-[11.5px] text-ink-400">
                  {compiling
                    ? "Assembling — diagnostics appear when EMU8086 finishes."
                    : "No diagnostics. Compile to check the source with EMU8086."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-ink-800">
                {diagnostics.map((item, index) => (
                  <li key={`${item.line}-${index}`}>
                    <button
                      type="button"
                      onClick={() => item.line && onSelectLine(item.line)}
                      disabled={!item.line}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-ink-850 disabled:cursor-default"
                    >
                      {item.severity === "error" ? (
                        <XCircle className="mt-[1px] h-3.5 w-3.5 shrink-0 text-red-glow" />
                      ) : (
                        <AlertTriangle className="mt-[1px] h-3.5 w-3.5 shrink-0 text-amber-glow" />
                      )}
                      <span className="w-14 shrink-0 pt-[1px] font-mono text-[10px] text-ink-400">
                        {item.line ? `line ${item.line}` : "assembler"}
                      </span>
                      <span className="min-w-0 flex-1 font-mono text-[11px] leading-relaxed text-ink-200">
                        {item.message}
                      </span>
                      <span className="shrink-0 pt-[1px] font-mono text-[9px] uppercase tracking-wider text-ink-500">
                        {item.source}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {tab === "output" ? (
          <div className="h-full overflow-hidden">
            <pre
              ref={outputRef}
              className="h-full overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-[10.5px] leading-[1.65] text-ink-300"
            >
              {compiling
                ? `[webide] Assembling ${sourceName} with EMU8086…\n[webide] The integrated assembler runs in batch mode. Large sources commonly take 60–90 seconds.\n[webide] Elapsed: ${formatElapsed(elapsedMs)}\n\n${outputText}`
                : outputText ||
                  "[webide] No build output yet. Press Compile to assemble the editor source."}
            </pre>
          </div>
        ) : null}

        {tab === "build" ? (
          <div className="h-full overflow-y-auto p-3">
            {job ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider",
                      job.status === "success"
                        ? "border-lime-glow/25 bg-lime-glow/10 text-lime-glow"
                        : "border-red-glow/25 bg-red-glow/10 text-red-glow",
                    )}
                  >
                    <Dot tone={STATUS_TONE[job.status]} />
                    {job.status}
                  </span>
                  {job.assembler ? (
                    <span className="font-mono text-[10.5px] text-ink-300">
                      {job.assembler}
                    </span>
                  ) : null}
                  <span className="font-mono text-[10.5px] text-ink-400">
                    job {job.id.slice(0, 12)}
                  </span>
                  <span className="ml-auto font-mono text-[10.5px] text-ink-400">
                    {formatDuration(job.duration_ms)}
                  </span>
                </div>

                {job.error ? (
                  <div className="rounded-md border border-red-glow/25 bg-red-glow/[0.06] px-3 py-2">
                    <p className="text-[11.5px] font-medium text-red-glow">
                      {job.error}
                    </p>
                    {job.hint ? (
                      <p className="mt-1 text-[10.5px] leading-relaxed text-ink-300">
                        {job.hint}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 font-mono text-[10.5px] lg:grid-cols-4">
                  <div>
                    <dt className="text-ink-500">Source</dt>
                    <dd className="truncate text-ink-200">{job.source_name}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">Source lines</dt>
                    <dd className="text-ink-200">{job.line_count.toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">COM size</dt>
                    <dd className="text-ink-200">{formatBytes(job.com_size)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">Exit code</dt>
                    <dd className="text-ink-200">
                      {job.exit_code === null ? "—" : job.exit_code}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-ink-500">Source SHA-256</dt>
                    <dd className="truncate text-ink-300">{shortHash(job.source_sha256)}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-ink-500">COM SHA-256</dt>
                    <dd className="truncate text-ink-300">{shortHash(job.com_sha256)}</dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href={api.programUrl(job.id)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[10.5px] font-medium transition-colors",
                      job.runnable
                        ? "border-ink-650 bg-ink-800 text-ink-100 hover:border-ink-600"
                        : "pointer-events-none border-ink-700 text-ink-500",
                    )}
                  >
                    <Download className="h-3 w-3" />
                    program.com
                  </a>
                  <a
                    href={api.imageUrl(job.id)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md border border-ink-650 bg-ink-800 px-2.5 text-[10.5px] font-medium text-ink-100 transition-colors hover:border-ink-600",
                      !job.runnable && "pointer-events-none opacity-40",
                    )}
                  >
                    <FileDown className="h-3 w-3" />
                    DOS floppy image
                  </a>
                  <a
                    href={api.listingUrl(job.id)}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-ink-650 bg-ink-800 px-2.5 text-[10.5px] font-medium text-ink-100 transition-colors hover:border-ink-600"
                  >
                    <Terminal className="h-3 w-3" />
                    Listing
                  </a>
                  <span className="ml-auto flex items-center gap-1.5 text-[10px] text-ink-500">
                    <Info className="h-3 w-3" />
                    Only verified builds can run.
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
                <Terminal className="h-5 w-5 text-ink-600" />
                <p className="text-[11.5px] text-ink-400">
                  Build metadata, hashes, and artifacts appear here after a compile.
                </p>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
