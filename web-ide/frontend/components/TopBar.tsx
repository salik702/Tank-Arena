"use client";

import {
  Crosshair,
  Download,
  Hammer,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  X,
} from "lucide-react";

import type { Health } from "@/lib/types";
import { formatElapsed } from "@/lib/format";
import { Button, Chip, Dot, Kbd } from "./ui";

interface TopBarProps {
  health: Health | null;
  healthError: string | null;
  rechecking: boolean;
  compiling: boolean;
  elapsedMs: number;
  canCompile: boolean;
  canRun: boolean;
  machineActive: boolean;
  canDownload: boolean;
  canCancel: boolean;
  onCompile: () => void;
  onRun: () => void;
  onStop: () => void;
  onReset: () => void;
  onDownload: () => void;
  onCancel: () => void;
  onRecheck: () => void;
}

export function TopBar({
  health,
  healthError,
  rechecking,
  compiling,
  elapsedMs,
  canCompile,
  canRun,
  machineActive,
  canDownload,
  canCancel,
  onCompile,
  onRun,
  onStop,
  onReset,
  onDownload,
  onCancel,
  onRecheck,
}: TopBarProps) {
  const assembler = health?.assembler;
  const dos = health?.dos;
  const assemblerOk = Boolean(assembler?.detected && assembler.output_dir_ready);
  const dosOk = Boolean(dos?.ready);

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-ink-700 bg-ink-900 px-4">
      <div className="flex items-center gap-3 pr-1">
        <div className="grid h-8 w-8 place-items-center rounded-md border border-lime-glow/25 bg-lime-glow/10">
          <Crosshair className="h-4 w-4 text-lime-glow" strokeWidth={2.2} />
        </div>
        <div className="leading-none">
          <div className="font-mono text-[12.5px] font-semibold tracking-[0.18em] text-ink-100">
            TANK ARENA
          </div>
          <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.26em] text-ink-400">
            8086 Studio
          </div>
        </div>
      </div>

      <span className="h-7 w-px bg-ink-700" />

      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          onClick={onCompile}
          disabled={!canCompile}
          busy={false}
          title={
            canCompile
              ? "Assemble the editor source with EMU8086 (F9)"
              : "EMU8086 is not available. Check backend health."
          }
          className="min-w-[104px]"
        >
          {compiling ? (
            <>
              <span className="ta-spinner" />
              <span className="font-mono tabular-nums">
                {formatElapsed(elapsedMs)}
              </span>
            </>
          ) : (
            <>
              <Hammer className="h-3.5 w-3.5" />
              Compile
            </>
          )}
        </Button>

        {compiling && canCancel ? (
          <Button
            variant="danger"
            size="icon"
            onClick={onCancel}
            title="Cancel assembly (stops EMU8086)"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}

        <Button
          variant="primary"
          onClick={onRun}
          disabled={!canRun}
          title={
            canRun
              ? "Boot the verified COM build in FreeDOS under v86 (F5)"
              : "Compile successfully first. Only a verified COM can run."
          }
        >
          <Play className="h-3.5 w-3.5" fill="currentColor" />
          Run
          <Kbd>F5</Kbd>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onStop}
          disabled={!machineActive}
          title="Stop and unload the emulated PC (Shift+F5)"
        >
          <Square className="h-3.5 w-3.5" fill="currentColor" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onReset}
          disabled={!machineActive}
          title="Reboot the emulated PC from the floppy image"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onDownload}
          disabled={!canDownload}
          title="Download the verified COM program"
        >
          <Download className="h-4 w-4" />
        </Button>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-2">
        {healthError ? (
          <Chip tone="bad" title={healthError}>
            <Dot tone="bad" />
            Backend offline
          </Chip>
        ) : (
          <>
            <Chip
              tone={assemblerOk ? "ok" : health ? "bad" : "neutral"}
              title={
                assembler?.errors.length
                  ? assembler.errors.join(" ")
                  : `EMU8086 ${assembler?.version ?? ""} · ${assembler?.executable ?? "not detected"}`
              }
            >
              <Dot tone={assemblerOk ? "ok" : health ? "bad" : "idle"} />
              EMU8086
              {assembler?.detected ? (
                <span className="text-ink-300">v{assembler.version}</span>
              ) : null}
            </Chip>

            <Chip
              tone={dosOk ? "ok" : health ? "warn" : "neutral"}
              title={dos?.error ?? dos?.path ?? "FreeDOS boot image"}
            >
              <Dot tone={dosOk ? "ok" : health ? "warn" : "idle"} />
              FreeDOS
            </Chip>
          </>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={onRecheck}
          busy={rechecking}
          title="Re-detect EMU8086 and the FreeDOS image"
        >
          {rechecking ? null : <RefreshCw className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}
