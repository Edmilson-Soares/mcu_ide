// Empacotador de libs MCU.
//
// O compilador `fogu mcu` só aceita `import mcu from "mcu"`. Para usar libs do
// usuário, a IDE embute cada lib importada no próprio código antes de compilar:
//
//   import tela from "./libs/tela/tela.fg"      →  (a lib entra no topo)
//   tela.titulo(d, "Oi")                        →  tela__titulo(d, "Oi")
//
// Os nomes de topo da lib (fn/const/let/struct) ganham o prefixo `<lib>__`.
// `map` guarda de onde veio cada linha gerada, para levar os erros do
// compilador de volta ao arquivo e à linha certos.
import { basename, dirname, joinPath, normalize } from "./api";

export interface Segment {
  /** primeira linha gerada (1-based) */
  start: number;
  /** quantidade de linhas */
  count: number;
  file: string;
  /** linha do arquivo original correspondente a `start` */
  fileLine: number;
}

export interface Bundle {
  source: string;
  map: Segment[];
  libs: { alias: string; path: string; prefix: string }[];
}

export interface BundleOptions {
  read: (path: string) => Promise<string>;
  projectLibs: string | null;
  globalLibs: string | null;
  exists?: (path: string) => Promise<boolean>;
}

// ---------- tokenizador mínimo (identificadores fora de strings/comentários) ----------

interface Ident {
  start: number;
  end: number;
  text: string;
}

function isIdentStart(c: string) {
  return /[A-Za-z_]/.test(c);
}
function isIdent(c: string) {
  return /[A-Za-z0-9_]/.test(c);
}

/** Lista os identificadores em código (inclui os de `${...}` em templates). */
export function identifiers(src: string): Ident[] {
  const out: Ident[] = [];
  let i = 0;
  const n = src.length;
  // pilha de contextos: "code" | "template"; profundidade de chaves por ${
  const braceStack: number[] = [];
  let depth = 0;

  const scanTemplate = () => {
    // i está logo depois de uma crase ou de um `}` que fecha ${...}
    while (i < n) {
      const c = src[i];
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === "`") {
        i++;
        return;
      }
      if (c === "$" && src[i + 1] === "{") {
        i += 2;
        braceStack.push(depth);
        depth++;
        return "expr";
      }
      i++;
    }
  };

  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const q = c;
      i++;
      while (i < n && src[i] !== q && src[i] !== "\n") {
        if (src[i] === "\\") i++;
        i++;
      }
      i++;
      continue;
    }
    if (c === "`") {
      i++;
      scanTemplate();
      continue;
    }
    if (c === "{") {
      depth++;
      i++;
      continue;
    }
    if (c === "}") {
      depth--;
      i++;
      if (braceStack.length && braceStack[braceStack.length - 1] === depth) {
        braceStack.pop();
        scanTemplate();
      }
      continue;
    }
    if (/[0-9]/.test(c)) {
      while (i < n && /[0-9A-Za-z_.]/.test(src[i])) {
        if (src[i] === "." && !/[0-9]/.test(src[i + 1] ?? "")) break;
        i++;
      }
      continue;
    }
    if (isIdentStart(c)) {
      const s = i;
      while (i < n && isIdent(src[i])) i++;
      out.push({ start: s, end: i, text: src.slice(s, i) });
      continue;
    }
    i++;
  }
  return out;
}

function prevNonSpace(src: string, i: number) {
  let j = i - 1;
  while (j >= 0 && /[ \t]/.test(src[j])) j--;
  return j >= 0 ? src[j] : "";
}
function nextNonSpace(src: string, i: number) {
  let j = i;
  while (j < src.length && /[ \t]/.test(src[j])) j++;
  return { ch: j < src.length ? src[j] : "", at: j };
}

// ---------- imports e declarações ----------

const IMPORT_RE = /^\s*import\s+([A-Za-z_]\w*)\s+from\s+"([^"]+)"\s*;?\s*(\/\/.*)?$/;
const ANY_IMPORT_RE = /^\s*import\s.+from\s+"([^"]+)"/;
const DECL_RE = /^(export\s+)?(fn|const|let|struct)\s+([A-Za-z_]\w*)/;

interface ImportLine {
  line: number; // 0-based
  alias: string;
  path: string;
}

function parseImports(lines: string[]) {
  const mcu: ImportLine[] = [];
  const libs: ImportLine[] = [];
  const bad: { line: number; path: string }[] = [];
  lines.forEach((l, idx) => {
    const m = IMPORT_RE.exec(l);
    if (m) {
      const entry = { line: idx, alias: m[1], path: m[2] };
      if (m[2] === "mcu") mcu.push(entry);
      else libs.push(entry);
      return;
    }
    const any = ANY_IMPORT_RE.exec(l);
    if (any && any[1] !== "mcu") bad.push({ line: idx, path: any[1] });
  });
  return { mcu, libs, bad };
}

function topLevelNames(lines: string[]) {
  const names = new Set<string>();
  for (const l of lines) {
    const m = DECL_RE.exec(l);
    if (m) names.add(m[3]);
  }
  return names;
}

function sanitize(name: string) {
  return name.replace(/\.fg$/, "").replace(/[^A-Za-z0-9_]/g, "_");
}

export class BundleError extends Error {
  file: string;
  line: number;
  constructor(message: string, file: string, line: number) {
    super(message);
    this.file = file;
    this.line = line;
  }
}

async function resolveLib(spec: string, fromFile: string, opts: BundleOptions): Promise<string> {
  if (spec.startsWith("lib:")) {
    const name = spec.slice(4);
    const candidates = [
      opts.projectLibs && joinPath(opts.projectLibs, name, `${name}.fg`),
      opts.globalLibs && joinPath(opts.globalLibs, name, `${name}.fg`),
    ].filter(Boolean) as string[];
    for (const c of candidates) {
      try {
        await opts.read(c);
        return normalize(c);
      } catch {
        /* próxima */
      }
    }
    throw new Error(`lib "${name}" não encontrada (procurei em libs/ do projeto e nas libs globais)`);
  }
  if (/^[A-Za-z]:\//.test(spec) || spec.startsWith("/")) return normalize(spec);
  return normalize(joinPath(dirname(fromFile), spec));
}

/** Reescreve `alias.membro` → `prefixo + membro` e renomeia nomes de topo. */
function rewrite(
  src: string,
  ownNames: Set<string>,
  ownPrefix: string | null,
  aliasPrefix: Map<string, string>,
  mcuFrom: string | null,
  mcuTo: string,
) {
  const ids = identifiers(src);
  const edits: { start: number; end: number; text: string }[] = [];
  for (let k = 0; k < ids.length; k++) {
    const id = ids[k];
    const before = prevNonSpace(src, id.start);
    if (before === ".") continue; // membro de outro objeto
    // alias.membro
    const pref = aliasPrefix.get(id.text);
    if (pref !== undefined) {
      const nx = nextNonSpace(src, id.end);
      const member = ids[k + 1];
      if (nx.ch === "." && member && member.start > nx.at) {
        edits.push({ start: id.start, end: member.end, text: pref + member.text });
        k++;
        continue;
      }
    }
    if (mcuFrom && id.text === mcuFrom && mcuFrom !== mcuTo) {
      edits.push({ start: id.start, end: id.end, text: mcuTo });
      continue;
    }
    if (ownPrefix && ownNames.has(id.text)) {
      // chave de mapa ({ x: 1 }) não é renomeada
      const nx = nextNonSpace(src, id.end);
      if (nx.ch === ":" && (before === "{" || before === ",")) continue;
      edits.push({ start: id.start, end: id.end, text: ownPrefix + id.text });
    }
  }
  let out = "";
  let last = 0;
  for (const e of edits) {
    out += src.slice(last, e.start) + e.text;
    last = e.end;
  }
  return out + src.slice(last);
}

interface Module {
  path: string;
  prefix: string;
  lines: string[]; // já reescrito, sem as linhas de import (viram comentários)
}

/** Embute as libs importadas por `mainPath`. */
export async function bundle(mainPath: string, mainText: string, opts: BundleOptions): Promise<Bundle> {
  const mainLines = mainText.split(/\r?\n/);
  const top = parseImports(mainLines);
  for (const b of top.bad) {
    throw new BundleError(
      `import não suportado no firmware: "${b.path}". Use import x from "./libs/x/x.fg" para libs MCU.`,
      mainPath,
      b.line + 1,
    );
  }
  if (top.libs.length === 0) {
    return {
      source: mainText,
      map: [{ start: 1, count: mainLines.length, file: mainPath, fileLine: 1 }],
      libs: [],
    };
  }
  const mcuAlias = top.mcu[0]?.alias ?? "mcu";
  const modules: Module[] = [];
  const done = new Map<string, string>(); // path → prefix
  const visiting = new Set<string>();
  const usedPrefixes = new Set<string>();

  const load = async (path: string, fromFile: string, fromLine: number): Promise<string> => {
    if (done.has(path)) return done.get(path)!;
    if (visiting.has(path)) throw new BundleError(`import circular: ${basename(path)}`, fromFile, fromLine);
    visiting.add(path);
    let text: string;
    try {
      text = await opts.read(path);
    } catch (e) {
      throw new BundleError(`não consegui ler a lib ${path}: ${(e as Error).message}`, fromFile, fromLine);
    }
    const lines = text.split(/\r?\n/);
    const imp = parseImports(lines);
    for (const b of imp.bad) {
      throw new BundleError(`import não suportado: "${b.path}"`, path, b.line + 1);
    }
    const aliasPrefix = new Map<string, string>();
    for (const l of imp.libs) {
      const dep = await resolveLib(l.path, path, opts).catch((e) => {
        throw new BundleError(e.message, path, l.line + 1);
      });
      aliasPrefix.set(l.alias, await load(dep, path, l.line + 1));
    }
    let prefix = sanitize(basename(path)) + "__";
    while (usedPrefixes.has(prefix)) prefix = "_" + prefix;
    usedPrefixes.add(prefix);
    const importLines = new Set([...imp.libs, ...imp.mcu].map((l) => l.line));
    const body = lines
      .map((l, i) => (importLines.has(i) ? `// ${l.trim()}` : l.replace(/^export\s+/, "")))
      .join("\n");
    const libMcu = imp.mcu[0]?.alias ?? null;
    const rewritten = rewrite(body, topLevelNames(lines), prefix, aliasPrefix, libMcu, mcuAlias);
    modules.push({ path, prefix, lines: rewritten.split("\n") });
    visiting.delete(path);
    done.set(path, prefix);
    return prefix;
  };

  const mainAliases = new Map<string, string>();
  const libsInfo: Bundle["libs"] = [];
  for (const l of top.libs) {
    let resolved: string;
    try {
      resolved = await resolveLib(l.path, mainPath, opts);
    } catch (e) {
      throw new BundleError((e as Error).message, mainPath, l.line + 1);
    }
    const prefix = await load(resolved, mainPath, l.line + 1);
    mainAliases.set(l.alias, prefix);
    libsInfo.push({ alias: l.alias, path: resolved, prefix });
  }

  // main: imports viram comentários (mantém a numeração de linhas)
  const mainImportLines = new Set([...top.libs, ...top.mcu].map((l) => l.line));
  const mainBody = mainLines.map((l, i) => (mainImportLines.has(i) ? `// ${l.trim()}` : l)).join("\n");
  const mainOut = rewrite(mainBody, new Set(), null, mainAliases, null, mcuAlias).split("\n");

  const out: string[] = [];
  const map: Segment[] = [];
  out.push(`import ${mcuAlias} from "mcu"`);
  for (const m of modules) {
    out.push(`// ---- lib ${basename(m.path)} (${m.prefix}*) ----`);
    map.push({ start: out.length + 1, count: m.lines.length, file: m.path, fileLine: 1 });
    out.push(...m.lines);
  }
  out.push(`// ---- ${basename(mainPath)} ----`);
  map.push({ start: out.length + 1, count: mainOut.length, file: mainPath, fileLine: 1 });
  out.push(...mainOut);
  return { source: out.join("\n"), map, libs: libsInfo };
}

/** Linha gerada → arquivo e linha originais. */
export function mapLine(map: Segment[], line: number): { file: string; line: number } | null {
  for (const s of map) {
    if (line >= s.start && line < s.start + s.count) {
      return { file: s.file, line: s.fileLine + (line - s.start) };
    }
  }
  return null;
}
