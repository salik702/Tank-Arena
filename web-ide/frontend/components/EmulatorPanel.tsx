"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { V86 } from "v86";
import {
  AlertTriangle,
  Camera,
  Keyboard,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Play,
  RotateCcw,
  Square,
} from "lucide-react";

import { cn, formatBytes, formatElapsed } from "@/lib/format";
import type { Job } from "@/lib/types";
import { Button, Chip, Dot, SectionLabel } from "./ui";

export type EmulatorStatus =
  | "idle"
  | "starting"
  | "booting"
  | "running"
  | "stopped"
  | "error";

export interface EmulatorHandle {
  start: (image: ArrayBuffer) => Promise<void>;
  stop: () => Promise<void>;
  reset: () => Promise<void>;
  isActive: () => boolean;
}

interface EmulatorPanelProps {
  job: Job | null;
  canRun: boolean;
  compiling: boolean;
  onRun: () => void;
  onCompile: () => void;
  onStatusChange: (status: EmulatorStatus, detail: string) => void;
}

let loaderPromise: Promise<void> | null = null;

function loadV86(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("v86 can only load in the browser."));
  }
  if (window.V86) return Promise.resolve();
  if (loaderPromise) return loaderPromise;
  loaderPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-v86-engine="true"]',
    );
    const script = existing ?? document.createElement("script");
    if (!existing) {
      script.src = "/v86/libv86.js";
      script.async = true;
      script.dataset.v86Engine = "true";
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => {
      if (window.V86) resolve();
      else reject(new Error("libv86.js loaded but did not expose V86."));
    });
    script.addEventListener("error", () => {
      loaderPromise = null;
      reject(
        new Error(
          "Could not load /v86/libv86.js. Run `npm run setup` in web-ide/frontend.",
        ),
      );
    });
  });
  return loaderPromise;
}

const STATUS_LABEL: Record<EmulatorStatus, string> = {
  idle: "Idle",
  starting: "Starting",
  booting: "Booting FreeDOS",
  running: "Running",
  stopped: "Stopped",
  error: "Error",
};

export const EmulatorPanel = forwardRef<EmulatorHandle, EmulatorPanelProps>(
  function EmulatorPanel(
    { job, canRun, compiling, onRun, onCompile, onStatusChange },
    ref,
  ) {
    const viewportRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<V86 | null>(null);
    const generationRef = useRef(0);
    const lastImageRef = useRef<ArrayBuffer | null>(null);
    const focusedRef = useRef(false);
    const reachedGraphicsRef = useRef(false);

    const [status, setStatus] = useState<EmulatorStatus>("idle");
    const [detail, setDetail] = useState("No machine running");
    const [mode, setMode] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [focused, setFocused] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const fallbackFullscreenRef = useRef(false);
    const [bootStartedAt, setBootStartedAt] = useState<number | null>(null);
    const [, setTick] = useState(0);

    const update = useCallback(
      (next: EmulatorStatus, message: string) => {
        setStatus(next);
        setDetail(message);
        onStatusChange(next, message);
        if (next === "starting" || next === "booting") {
          setBootStartedAt((current) => current ?? Date.now());
        } else {
          setBootStartedAt(null);
        }
      },
      [onStatusChange],
    );

    useEffect(() => {
      if (bootStartedAt === null) return;
      const timer = setInterval(() => setTick((value) => value + 1), 1000);
      return () => clearInterval(timer);
    }, [bootStartedAt]);

    const teardown = useCallback(async () => {
      const engine = engineRef.current;
      engineRef.current = null;
      if (engine) {
        try {
          await engine.destroy();
        } catch {
          // A half-initialised engine can throw during destroy; the DOM is
          // cleared below either way.
        }
      }
      if (containerRef.current) containerRef.current.innerHTML = "";
    }, []);

    const start = useCallback(
      async (image: ArrayBuffer) => {
        const generation = ++generationRef.current;
        await teardown();
        lastImageRef.current = image;
        reachedGraphicsRef.current = false;
        setError(null);
        setMode(null);
        update("starting", "Loading v86 engine…");

        try {
          await loadV86();
        } catch (cause) {
          if (generation !== generationRef.current) return;
          const message = cause instanceof Error ? cause.message : String(cause);
          setError(message);
          update("error", "v86 engine failed to load");
          return;
        }
        if (generation !== generationRef.current) return;
        const container = containerRef.current;
        if (!container) return;

        update("booting", "Powering on · SeaBIOS");
        let engine: V86;
        try {
          engine = new window.V86({
            wasm_path: "/v86/v86.wasm",
            bios: { url: "/v86/seabios.bin" },
            vga_bios: { url: "/v86/vgabios.bin" },
            fda: { buffer: image },
            memory_size: 32 * 1024 * 1024,
            vga_memory_size: 2 * 1024 * 1024,
            screen_container: container,
            screen: { scaling: 1, use_graphical_text: true },
            boot_order: 0x321,
            // v86 0.5.494: calling run() right after construction races the
            // WASM bootstrapping and throws inside the engine ("reading 'run'
            // of undefined"). autostart uses v86's own ready handshake instead.
            autostart: true,
            disable_speaker: false,
            disable_mouse: true,
          });
        } catch (cause) {
          if (generation !== generationRef.current) return;
          const message = cause instanceof Error ? cause.message : String(cause);
          setError(message);
          update("error", "The v86 machine could not be created");
          return;
        }

        engineRef.current = engine;
        engine.add_listener("emulator-ready", () => {
          if (engineRef.current !== engine) return;
          update("booting", "SeaBIOS ready · booting FreeDOS");
        });
        engine.add_listener("emulator-started", () => {
          if (engineRef.current !== engine) return;
          update("booting", "FreeDOS booting from floppy…");
        });
        engine.add_listener("screen-set-size", ([width, height, bpp]) => {
          if (engineRef.current !== engine) return;
          setMode(`${width}×${height}${bpp ? ` · ${bpp} bpp` : ""}`);
          // The guest is executing as soon as it programs a video mode. The
          // text-mode menu is interactive, so keep the screen usable there and
          // refine the detail line when the game switches to Mode 13h.
          if (width === 320 && height === 200) {
            reachedGraphicsRef.current = true;
            update("running", "VGA Mode 13h · 320×200 · 256 colors");
          } else if (!reachedGraphicsRef.current) {
            update(
              "running",
              width === 80 && height === 25
                ? "Guest text mode · click the screen, then press 1 or Enter"
                : `Guest video mode ${width}×${height}`,
            );
          }
        });
        engine.add_listener("download-error", (event) => {
          if (engineRef.current !== engine) return;
          const name =
            typeof event === "object" && event && "file_name" in event
              ? String((event as { file_name: unknown }).file_name)
              : "BIOS asset";
          setError(`Could not download ${name}. Check /v86 assets.`);
          update("error", "Emulator asset download failed");
        });
        engine.keyboard_set_enabled(focusedRef.current);

        // autostart: true above hands startup to v86's ready handshake; calling
        // run() here would race WASM initialisation.
      },
      [teardown, update],
    );

    const stop = useCallback(async () => {
      ++generationRef.current;
      lastImageRef.current = null;
      fallbackFullscreenRef.current = false;
      setExpanded(false);
      if (document.fullscreenElement === viewportRef.current) {
        await document.exitFullscreen().catch(() => undefined);
      }
      await teardown();
      setMode(null);
      setError(null);
      update("stopped", "Machine stopped and unloaded");
    }, [teardown, update]);

    const exitExpanded = useCallback(async () => {
      fallbackFullscreenRef.current = false;
      setExpanded(false);
      if (document.fullscreenElement === viewportRef.current) {
        await document.exitFullscreen().catch(() => undefined);
      }
    }, []);

    const toggleFullscreen = useCallback(async () => {
      const element = viewportRef.current;
      if (!element) return;
      if (document.fullscreenElement === element) {
        await document.exitFullscreen().catch(() => undefined);
        return;
      }
      if (fallbackFullscreenRef.current) {
        await exitExpanded();
        return;
      }
      try {
        await element.requestFullscreen();
      } catch {
        // The Fullscreen API can be blocked (embedded frame, policy, older
        // browser). Fall back to a CSS overlay that fills the browser window.
        fallbackFullscreenRef.current = true;
        setExpanded(true);
        element.focus({ preventScroll: true });
      }
    }, [exitExpanded]);

    // Keep `expanded` in sync with the real Fullscreen API. Browsers exit
    // fullscreen on Esc (or when the window closes) without telling React.
    useEffect(() => {
      const sync = () => {
        const native = document.fullscreenElement === viewportRef.current;
        if (native) {
          fallbackFullscreenRef.current = false;
          setExpanded(true);
          // Fullscreen moves focus to the document; restore it so the guest
          // keeps receiving keys without an extra click.
          viewportRef.current?.focus({ preventScroll: true });
          return;
        }
        if (fallbackFullscreenRef.current) {
          setExpanded(true);
          return;
        }
        setExpanded(false);
        if (focusedRef.current) viewportRef.current?.blur();
      };
      document.addEventListener("fullscreenchange", sync);
      return () => document.removeEventListener("fullscreenchange", sync);
    }, []);

    const reset = useCallback(async () => {
      const image = lastImageRef.current;
      if (!image) {
        update("idle", "No machine running");
        return;
      }
      await start(image);
    }, [start, update]);

    useImperativeHandle(
      ref,
      () => ({
        start,
        stop,
        reset,
        isActive: () =>
          status === "starting" || status === "booting" || status === "running",
      }),
      [start, stop, reset, status],
    );

    useEffect(() => {
      return () => {
        const engine = engineRef.current;
        engineRef.current = null;
        engine?.destroy().catch(() => undefined);
      };
    }, []);

    const handleFocus = () => {
      focusedRef.current = true;
      setFocused(true);
      engineRef.current?.keyboard_set_enabled(true);
    };

    const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
      if (
        event.relatedTarget &&
        event.currentTarget.contains(event.relatedTarget as Node)
      ) {
        return;
      }
      focusedRef.current = false;
      setFocused(false);
      engineRef.current?.keyboard_set_enabled(false);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (fallbackFullscreenRef.current) {
          void exitExpanded();
          return;
        }
        event.currentTarget.blur();
      }
    };

    const takeScreenshot = () => {
      const engine = engineRef.current;
      const screenshot = engine?.screen_make_screenshot();
      if (!screenshot) return;
      const canvas = screenshot as HTMLCanvasElement;
      if (typeof canvas.toBlob !== "function") return;
      canvas.toBlob((blob: Blob | null) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "tank-arena.png";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }, "image/png");
    };

    const bootElapsed =
      bootStartedAt === null ? null : Date.now() - bootStartedAt;
    const active = status === "starting" || status === "booting" || status === "running";
    const tone =
      status === "running"
        ? "ok"
        : status === "error"
          ? "bad"
          : active
            ? "warn"
            : "idle";

    return (
      <aside
        data-testid="emulator-panel"
        className="flex w-[452px] shrink-0 flex-col border-l border-ink-700 bg-ink-900 2xl:w-[520px]"
      >
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-ink-700 px-3">
          <MonitorPlay className="h-3.5 w-3.5 text-ink-400" />
          <SectionLabel>Emulator</SectionLabel>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void toggleFullscreen()}
            disabled={!active}
            title={expanded ? "Exit full screen" : "View game full screen"}
            aria-label={expanded ? "Exit full screen" : "View game full screen"}
            data-testid="emulator-fullscreen"
          >
            {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            {expanded ? "Exit full screen" : "Full screen"}
          </Button>
          <span className="ml-auto">
            <Chip tone={tone === "bad" ? "bad" : "neutral"}>
              <Dot tone={tone} />
              v86
            </Chip>
          </span>
        </div>

        <div className="shrink-0 p-3">
          <div
            ref={viewportRef}
            data-testid="emulator-viewport"
            tabIndex={0}
            role="application"
            aria-label="Tank Arena emulator screen. Click to capture the keyboard; Escape releases it."
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onMouseDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              viewportRef.current?.focus({ preventScroll: true });
            }}
            onDoubleClick={() => {
              if (active) void toggleFullscreen();
            }}
            className={cn(
              "crt relative aspect-[4/3] w-full overflow-hidden rounded-md border bg-black transition-shadow",
              expanded && "ta-fullscreen",
              !expanded && focused && active
                ? "border-lime-glow/50 shadow-[0_0_0_1px_rgba(168,224,95,0.25),0_0_40px_-12px_rgba(168,224,95,0.35)]"
                : !expanded && "border-ink-650",
            )}
          >
            <div ref={containerRef} className="v86-screen absolute inset-0 z-0" />

            {status === "idle" || status === "stopped" ? (
              <div className="absolute inset-0 z-20 grid place-items-center bg-ink-950/95 px-6 text-center">
                <div>
                  <div className="mx-auto grid h-11 w-11 place-items-center rounded-lg border border-ink-700 bg-ink-850">
                    <MonitorPlay className="h-5 w-5 text-ink-400" />
                  </div>
                  <p className="mt-3 font-mono text-[12px] font-medium uppercase tracking-[0.16em] text-ink-200">
                    {status === "stopped" ? "Machine stopped" : "No machine running"}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-[30ch] text-[11.5px] leading-relaxed text-ink-400">
                    {canRun
                      ? "Boot the verified COM image from the floppy. First boot reaches the menu in about 20 seconds."
                      : "Compile first. Only a verified EMU8086 COM build can be booted here."}
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    {canRun ? (
                      <Button variant="primary" size="sm" onClick={onRun}>
                        <Play className="h-3 w-3" fill="currentColor" />
                        Run build
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={onCompile}
                        disabled={compiling}
                      >
                        {compiling ? <span className="ta-spinner" /> : null}
                        Compile source
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {status === "starting" || status === "booting" ? (
              <div className="absolute inset-0 z-20 grid place-items-center bg-ink-950/85 px-6 text-center backdrop-blur-[1px]">
                <div>
                  <span className="ta-spinner inline-block h-6 w-6 border-[3px]" />
                  <p className="mt-3 font-mono text-[12px] uppercase tracking-[0.16em] text-ink-200">
                    {STATUS_LABEL[status]}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-ink-400">{detail}</p>
                  {bootElapsed !== null ? (
                    <p className="mt-2 font-mono text-[11px] tabular-nums text-amber-glow">
                      {formatElapsed(bootElapsed)}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {status === "error" ? (
              <div className="absolute inset-0 z-20 grid place-items-center bg-ink-950/95 px-6 text-center">
                <div>
                  <AlertTriangle className="mx-auto h-6 w-6 text-red-glow" />
                  <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.14em] text-red-glow">
                    Emulator error
                  </p>
                  <p className="mx-auto mt-1.5 max-w-[38ch] text-[11.5px] leading-relaxed text-ink-300">
                    {error ?? detail}
                  </p>
                  {canRun ? (
                    <Button variant="secondary" size="sm" className="mt-4" onClick={onRun}>
                      <RotateCcw className="h-3 w-3" />
                      Try again
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {status === "running" ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center pb-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[9.5px] backdrop-blur-sm transition-opacity",
                    focused
                      ? "border-lime-glow/30 bg-ink-950/75 text-lime-glow opacity-70"
                      : "border-ink-600 bg-ink-950/85 text-ink-200",
                  )}
                >
                  <Keyboard className="h-3 w-3" />
                  {focused
                    ? "Keyboard captured · Esc releases"
                    : "Click screen to capture keyboard"}
                </span>
              </div>
            ) : null}

            {expanded ? (
              <div className="absolute right-3 top-3 z-30 flex items-center gap-2">
                <span className="rounded-full border border-ink-600 bg-ink-950/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-200">
                  {mode ?? "Guest"} · {STATUS_LABEL[status]}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void toggleFullscreen()}
                  data-testid="emulator-exit-fullscreen"
                >
                  <Minimize2 className="h-3 w-3" />
                  Exit full screen
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 border-y border-ink-700 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Dot tone={tone} />
            <span
              data-testid="emulator-status"
              className="font-mono text-[11px] font-medium text-ink-100"
            >
              {STATUS_LABEL[status]}
            </span>
            {bootElapsed !== null ? (
              <span className="font-mono text-[10px] tabular-nums text-ink-400">
                {formatElapsed(bootElapsed)}
              </span>
            ) : null}
            <span className="ml-auto font-mono text-[10px] text-ink-400">
              {mode ?? "VIDEO —"}
            </span>
          </div>
          <p className="mt-1 min-h-[16px] text-[11px] leading-snug text-ink-400">
            {detail}
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void stop()}
              disabled={!active}
              title="Stop and unload the machine"
            >
              <Square className="h-3 w-3" fill="currentColor" />
              Stop
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void reset()}
              disabled={!active}
              title="Cold reboot from the current floppy image"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={takeScreenshot}
              disabled={status !== "running"}
              title="Save a PNG screenshot of the emulator canvas"
            >
              <Camera className="h-3 w-3" />
              Capture
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="rounded-md border border-ink-700 bg-ink-850/70 p-3">
            <SectionLabel>Guest</SectionLabel>
            <dl className="mt-2 space-y-1.5 font-mono text-[10.5px]">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">OS</dt>
                <dd className="text-ink-200">FreeDOS 7.22</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Media</dt>
                <dd className="text-ink-200">720 KiB floppy · FAT12</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Boot order</dt>
                <dd className="text-ink-200">Floppy → HDD → CD</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Program</dt>
                <dd className="text-ink-200">
                  {job?.com_size ? `GAME.COM · ${formatBytes(job.com_size)}` : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Display</dt>
                <dd className="text-ink-200">VGA · Mode 13h</dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 rounded-md border border-ink-700 bg-ink-850/70 p-3">
            <SectionLabel>Controls</SectionLabel>
            <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10.5px] text-ink-300">
              <li className="flex justify-between gap-2">
                <span>Move</span>
                <span className="font-mono text-ink-400">Arrows</span>
              </li>
              <li className="flex justify-between gap-2">
                <span>Fire</span>
                <span className="font-mono text-ink-400">Space</span>
              </li>
              <li className="flex justify-between gap-2">
                <span>Pause</span>
                <span className="font-mono text-ink-400">P</span>
              </li>
              <li className="flex justify-between gap-2">
                <span>Menu / Quit</span>
                <span className="font-mono text-ink-400">Q</span>
              </li>
            </ul>
            <p className="mt-2.5 border-t border-ink-700 pt-2 text-[10px] leading-relaxed text-ink-500">
              Keys only reach the guest while the screen is focused. Clicking the
              editor or a toolbar button releases the keyboard.
            </p>
          </div>
        </div>
      </aside>
    );
  },
);
