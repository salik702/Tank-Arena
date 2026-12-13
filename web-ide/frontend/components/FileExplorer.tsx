"use client";

import {
  FileCode,
  FileText,
  FolderTree,
  Lock,
  ShieldCheck,
} from "lucide-react";

import { cn, formatBytes } from "@/lib/format";
import type { WorkspaceFile } from "@/lib/types";
import { SectionLabel } from "./ui";

interface FileExplorerProps {
  files: WorkspaceFile[];
  activeId: string | null;
  dirty: boolean;
  onSelect: (id: string) => void;
}

const GROUP_LABELS: Record<string, string> = {
  game: "Project",
  reference: "Reference",
  docs: "Documentation",
};

const GROUP_ORDER = ["game", "reference", "docs"];

function fileIcon(file: WorkspaceFile) {
  if (file.language === "markdown") {
    return <FileText className="h-3.5 w-3.5 text-amber-glow" />;
  }
  if (file.group === "reference") {
    return <FileCode className="h-3.5 w-3.5 text-cyan-glow" />;
  }
  return <FileCode className="h-3.5 w-3.5 text-lime-glow" />;
}

export function FileExplorer({
  files,
  activeId,
  dirty,
  onSelect,
}: FileExplorerProps) {
  const groups = GROUP_ORDER.map((group) => ({
    group,
    label: GROUP_LABELS[group] ?? group,
    files: files.filter((file) => file.group === group),
  })).filter((group) => group.files.length > 0);

  return (
    <aside className="flex w-[228px] shrink-0 flex-col border-r border-ink-700 bg-ink-900">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-ink-700 px-3">
        <FolderTree className="h-3.5 w-3.5 text-ink-400" />
        <SectionLabel>Explorer</SectionLabel>
        <span className="ml-auto font-mono text-[10px] text-ink-500">
          {files.length}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        {groups.map((group) => (
          <section key={group.group} className="mb-3">
            <div className="px-3 pb-1.5 pt-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-500">
              {group.label}
            </div>
            <ul>
              {group.files.map((file) => {
                const active = file.id === activeId;
                return (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(file.id)}
                      title={`${file.name} · ${formatBytes(file.size)}`}
                      className={cn(
                        "group relative flex w-full items-center gap-2 py-[7px] pl-4 pr-1.5 text-left transition-colors",
                        active
                          ? "bg-ink-750 text-ink-100"
                          : "text-ink-300 hover:bg-ink-850 hover:text-ink-100",
                      )}
                    >
                      {active ? (
                        <span className="absolute inset-y-0 left-0 w-[2px] bg-lime-glow" />
                      ) : null}
                      {fileIcon(file)}
                      <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">
                        {file.name}
                      </span>
                      {file.id === activeId && dirty ? (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-amber-glow"
                          title="Unsaved changes"
                        />
                      ) : null}
                      {!file.editable ? (
                        <Lock className="h-3 w-3 shrink-0 text-ink-500" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {files.length === 0 ? (
          <p className="px-3 text-xs text-ink-400">
            No workspace files. Is the backend running?
          </p>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-ink-700 p-3">
        <div className="flex items-start gap-2 rounded-md border border-ink-700 bg-ink-850 px-2.5 py-2">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-glow" />
          <p className="text-[10.5px] leading-relaxed text-ink-400">
            Edits are saved to{" "}
            <span className="font-mono text-ink-300">web-ide/workspace</span>.
            The original game source stays untouched.
          </p>
        </div>
      </div>
    </aside>
  );
}
