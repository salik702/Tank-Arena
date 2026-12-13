export type JobStatus =
  | "queued"
  | "running"
  | "success"
  | "error"
  | "timeout"
  | "cancelled";

export interface Diagnostic {
  severity: "error" | "warning";
  line: number | null;
  message: string;
  source: string;
}

export interface Job {
  id: string;
  status: JobStatus;
  source_name: string;
  source_sha256: string;
  line_count: number;
  queued_at: string;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
  exit_code: number | null;
  assembler: string | null;
  com_size: number | null;
  com_sha256: string | null;
  runnable: boolean;
  diagnostics: Diagnostic[];
  output: string;
  error: string | null;
  hint: string | null;
}

export interface WorkspaceFile {
  id: string;
  name: string;
  group: "game" | "reference" | "docs" | string;
  language: string;
  editable: boolean;
  size: number;
  modified_at: string | null;
}

export interface WorkspaceFileContent extends WorkspaceFile {
  content: string;
  revision: string;
}

export interface AssemblerHealth {
  detected: boolean;
  executable: string | null;
  install_dir: string | null;
  output_dir: string | null;
  output_dir_ready: boolean;
  version: string;
  detected_by: string | null;
  errors: string[];
}

export interface DosHealth {
  ready: boolean;
  path: string;
  size: number | null;
  error: string | null;
  setup_hint: string;
}

export interface Health {
  status: "ok" | "degraded";
  version: string;
  time: string;
  assembler: AssemblerHealth;
  dos: DosHealth;
  workspace: {
    root: string;
    files: WorkspaceFile[];
  };
  jobs: {
    active: number;
    recent: Array<{
      id: string;
      status: JobStatus;
      source_name: string;
      queued_at: string;
      com_size: number | null;
      runnable: boolean;
    }>;
  };
  limits: {
    max_source_bytes: number;
    compile_timeout_seconds: number;
  };
  emulator: {
    engine: string;
    guest: string;
    boot_order: string;
    display: string;
    assets: string[];
  };
  security: {
    bind_host: string;
    localhost_only: boolean;
    allowed_origins: string[];
    arbitrary_paths_accepted: boolean;
  };
}

export interface JobList {
  jobs: Job[];
}

export interface CancelResult {
  id: string;
  status: string;
  message: string;
  accepted: boolean;
}
