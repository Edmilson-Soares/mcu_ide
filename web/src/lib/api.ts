// Ponte tipada com o backend Fogu (src/*.fg): fogu.call(...) e eventos.
import { call, isDesktop, on } from "./fogu-desktop.js";

export { isDesktop, on };

export interface TreeNode {
  name: string;
  path: string;
  dir: boolean;
  kind?: string;
  children?: TreeNode[];
}

export interface Tree {
  root: string;
  name: string;
  children: TreeNode[];
}

export interface Settings {
  workspace: string | null;
  recent: string[];
  board: string;
  port: string;
  baud: number;
  fontSize: number;
  autoMonitor: boolean;
  openFiles: string[];
  activeFile: string | null;
}

export interface Board {
  id: string;
  chip: string;
  family: string;
  led: string;
  button: string;
  console: string;
  flash: string;
  description: string;
  network: boolean;
}

export interface Port {
  name: string;
  label?: string;
  hint?: string;
  board: boolean;
  vid?: number;
  pid?: number;
}

export interface Example {
  name: string;
  path: string;
  summary: string;
  cyd: boolean;
  esp: boolean;
  /** usa eventos de pino (onClick, onChange, onDblClick, onPress, onEdge, onInterrupt) */
  pins?: boolean;
  /** "ide": exemplo da própria IDE; "mcu": da lib mcu */
  source?: "ide" | "mcu";
}

export interface CatalogLib {
  name: string;
  description: string;
  latest: string;
  versions: string[];
  native: string[];
  size: number;
}

export interface InstalledPkg {
  name: string;
  id?: string;
  size?: string;
  source?: string;
}

export interface UserLib {
  name: string;
  version: string;
  description: string;
  author: string;
  main: string;
  boards: string[];
  scope: "project" | "global";
  dir: string;
  mainPath: string;
  files: string[];
  /** "fogu" (só .fg), "rust" (src/lib.rs) ou "lvgl" (LVGL 9 em Rust) */
  kind?: LibKind;
  deps?: Record<string, unknown>;
  requires?: string;
}

export type LibKind = "fogu" | "rust" | "lvgl";

export interface ToolchainFamily {
  id: "esp32" | "esp32c3" | "stm32" | "rp2040" | "avr";
  label: string;
  boards: string;
  ok: boolean;
  items: { name: string; ok: boolean }[];
  commands: string[];
}

export interface Toolchain {
  cargo: boolean;
  espup: boolean;
  esp: boolean;
  ready: boolean;
  fogu: string;
  families: ToolchainFamily[];
}

/** Família de toolchain de uma placa. */
export function toolchainFamily(b: Board | null): ToolchainFamily["id"] | null {
  if (!b) return null;
  const chip = b.chip.toUpperCase();
  if (chip.startsWith("ESP32-C3")) return "esp32c3";
  if (chip.startsWith("ESP32")) return "esp32";
  if (b.family === "STM32") return "stm32";
  if (b.family === "RP2040") return "rp2040";
  if (b.family === "AVR") return "avr";
  return null;
}

export interface Diagnostic {
  file: string;
  line: number;
  column?: number;
  severity: "error" | "warning";
  message: string;
  code?: string;
}

export interface AppInfo {
  fogu: string;
  os: string;
  desktop: string;
  workspace: string | null;
  tree: Tree | null;
  settings: Settings;
}

export type JobKind = "build" | "flash" | "detect" | "lib" | "toolchain";

export interface JobMeta {
  action?: string;
  board?: string;
  port?: string;
  name?: string;
  lib?: string;
}

export interface JobStart {
  id: number;
  label: string;
  kind: JobKind;
  command: string;
  meta: JobMeta | null;
}

export interface JobDone {
  id: number;
  kind: JobKind;
  ok: boolean;
  code: number;
  ms: number;
  error: string;
  meta: JobMeta | null;
}

export interface SerialStatus {
  open: boolean;
  port: string | null;
  baud: number;
}

export interface RunRequest {
  action: "build" | "flash" | "detect";
  source?: string;
  name?: string;
  board: string;
  port: string;
  /** libs embutidas (as libs Rust/LVGL entram na crate do firmware) */
  libs?: { alias: string; path: string; prefix: string }[];
}

export const api = {
  info: () => call<AppInfo>("app.info"),
  settings: {
    get: () => call<Settings>("settings.get"),
    set: (s: Partial<Settings>) => call<Settings>("settings.set", s),
  },
  workspace: {
    pick: () => call<Tree | null>("workspace.pick"),
    create: () => call<Tree | null>("workspace.create"),
    open: (dir: string) => call<Tree>("workspace.open", dir),
    tree: () => call<Tree | null>("workspace.tree"),
  },
  fs: {
    read: (path: string) => call<{ path: string; name: string; text: string }>("fs.read", path),
    write: (path: string, text: string) => call<{ path: string }>("fs.write", { path, text }),
    create: (dir: string, name: string, folder = false, text = "") =>
      call<{ path: string }>("fs.create", { dir, name, folder, text }),
    rename: (from: string, name: string) => call<{ path: string }>("fs.rename", { from, name }),
    remove: (path: string) => call<boolean>("fs.delete", path),
  },
  boards: {
    list: () => call<Board[]>("boards.list"),
    examples: () => call<Example[]>("boards.examples"),
    readExample: (path: string) => call<{ path: string; name: string; text: string }>("examples.read", path),
    ports: () => call<Port[]>("ports.list"),
  },
  mcu: {
    run: (r: RunRequest) => call<number>("mcu.run", r),
    check: (source: string, name: string) =>
      call<{ ok: boolean; diagnostics: Diagnostic[] }>("mcu.check", { source, name }),
    rust: (source: string, name: string, board: string) => call<string>("mcu.rust", { source, name, board }),
  },
  toolchain: {
    status: () => call<Toolchain>("toolchain.status"),
    install: (family?: string) => call<number>("toolchain.install", { family }),
  },
  jobs: {
    cancel: () => call<boolean>("jobs.cancel"),
  },
  serial: {
    open: (port: string, baud: number) => call<SerialStatus>("serial.open", { port, baud }),
    close: () => call<SerialStatus>("serial.close"),
    send: (text: string) => call<number>("serial.send", text),
    status: () => call<SerialStatus>("serial.status"),
    reset: () => call<boolean>("serial.reset"),
  },
  libs: {
    catalog: (force = false) => call<CatalogLib[]>("libs.catalog", { force }),
    installed: () =>
      call<{ global: InstalledPkg[]; project: InstalledPkg[]; hasProject: boolean }>("libs.installed"),
    install: (name: string, scope: "global" | "project", version?: string) =>
      call<number>("libs.install", { name, scope, version }),
    update: (name: string, scope: "global" | "project") => call<number>("libs.update", { name, scope }),
    remove: (name: string, scope: "global" | "project") => call<boolean | number>("libs.remove", { name, scope }),
  },
  userLibs: {
    list: () => call<UserLib[]>("userlibs.list"),
    create: (p: { name: string; description: string; author: string; version: string; scope: "project" | "global"; kind?: LibKind }) =>
      call<UserLib>("userlibs.create", p),
    save: (p: { dir: string; version?: string; description?: string; author?: string; boards?: string[] }) =>
      call("userlibs.save", p),
    remove: (dir: string) => call<boolean>("userlibs.delete", { dir }),
    copy: (dir: string, to: "project" | "global") => call<boolean>("userlibs.copy", { dir, to }),
    dirs: () => call<{ global: string; project: string | null }>("userlibs.dirs"),
  },
};

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

export function basename(p: string): string {
  const parts = p.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || p;
}

export function dirname(p: string): string {
  const s = p.replace(/\\/g, "/");
  const i = s.lastIndexOf("/");
  return i <= 0 ? s : s.slice(0, i);
}

export function joinPath(...parts: string[]): string {
  return parts
    .filter(Boolean)
    .map((p, i) => (i === 0 ? p.replace(/\/+$/, "") : p.replace(/^\/+|\/+$/g, "")))
    .join("/");
}

/** Normaliza "a/b/../c" e "./x". */
export function normalize(p: string): string {
  const s = p.replace(/\\/g, "/");
  const drive = /^[A-Za-z]:/.test(s) ? s.slice(0, 2) : "";
  const rest = drive ? s.slice(2) : s;
  const out: string[] = [];
  for (const seg of rest.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return (drive ? drive + "/" : s.startsWith("/") ? "/" : "") + out.join("/");
}
