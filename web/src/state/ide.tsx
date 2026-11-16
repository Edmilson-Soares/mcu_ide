// Estado central da IDE: projeto, arquivos abertos, placa/porta, tarefas
// (compilar/gravar), monitor serial e diagnósticos.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type AppInfo,
  api,
  type Board,
  basename,
  type Diagnostic,
  type Example,
  errorMessage,
  isDesktop,
  type JobDone,
  type JobStart,
  joinPath,
  on,
  type Port,
  type SerialStatus,
  type Settings,
  type Toolchain,
  type Tree,
  toolchainFamily,
} from "@/lib/api";
import { type Bundle, BundleError, bundle, mapLine } from "@/lib/bundler";
import { exportsOf, type LibExports } from "@/lib/fogu-lang";

export type SideView = "explorer" | "boards" | "libs" | "examples" | "toolchain";
export type BottomTab = "output" | "serial" | "problems";
export type Action = "check" | "build" | "flash" | "detect";

export interface OpenFile {
  path: string;
  name: string;
  /** texto salvo no disco */
  saved: string;
  /** exemplo da lib mcu: só leitura (editar = fazer uma cópia no projeto) */
  readOnly?: boolean;
  example?: Example;
}

export interface FileDiagnostic extends Diagnostic {
  file: string;
}

interface Job {
  id: number;
  label: string;
  kind: string;
  started: number;
}

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const MAX_LOG = 300_000;

function trimLog(s: string) {
  return s.length > MAX_LOG ? s.slice(s.length - MAX_LOG) : s;
}

function useIdeState() {
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tree, setTree] = useState<Tree | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [ports, setPorts] = useState<Port[]>([]);
  const [examples, setExamples] = useState<Example[]>([]);
  const [toolchain, setToolchain] = useState<Toolchain | null>(null);

  const [side, setSide] = useState<SideView>("explorer");
  const [bottom, setBottom] = useState<BottomTab>("output");

  const [files, setFiles] = useState<OpenFile[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const readOnlyPaths = useRef(new Set<string>());
  const buffers = useRef(new Map<string, string>()); // texto atual (editor)
  const savedText = useRef(new Map<string, string>()); // texto no disco
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState({ line: 1, col: 1 });

  const [output, setOutput] = useState("");
  const [serialLog, setSerialLog] = useState("");
  const [serial, setSerial] = useState<SerialStatus>({ open: false, port: null, baud: 115200 });
  const [job, setJob] = useState<Job | null>(null);
  const [diagnostics, setDiagnostics] = useState<FileDiagnostic[]>([]);
  const [libExports, setLibExports] = useState<LibExports>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [libDirs, setLibDirs] = useState<{ global: string; project: string | null }>({ global: "", project: null });

  // o bundle da última tarefa (para mapear erros) e se o monitor deve reabrir
  const lastBundle = useRef<{ bundle: Bundle; name: string } | null>(null);
  const reopenMonitor = useRef<{ port: string; baud: number } | null>(null);
  const jobErrors = useRef<FileDiagnostic[]>([]);
  const logTail = useRef("");

  const board = settings?.board ?? "esp32-2432s028";
  const port = settings?.port ?? "COM5";
  const baud = settings?.baud ?? 115200;
  const boardInfo = useMemo(() => boards.find((b) => b.id === board) ?? null, [boards, board]);
  const toolchainMissing = useMemo(() => {
    const fam = toolchain?.families?.find((f) => f.id === toolchainFamily(boardInfo));
    return fam && !fam.ok ? fam : null;
  }, [toolchain, boardInfo]);

  const log = useCallback((text: string) => {
    setOutput((o) => trimLog(o + text.replace(ANSI, "")));
  }, []);

  // ---------- carga inicial ----------

  const refreshPorts = useCallback(async () => {
    try {
      setPorts(await api.boards.ports());
    } catch (e) {
      toast.error(`Portas: ${errorMessage(e)}`);
    }
  }, []);

  const refreshToolchain = useCallback(async () => {
    try {
      setToolchain(await api.toolchain.status());
    } catch {
      /* ignora */
    }
  }, []);

  const refreshLibDirs = useCallback(async () => {
    try {
      setLibDirs(await api.userLibs.dirs());
    } catch {
      /* ignora */
    }
  }, []);

  useEffect(() => {
    if (!isDesktop()) {
      setReady(true);
      return;
    }
    (async () => {
      try {
        const i = await api.info();
        setInfo(i);
        setSettings(i.settings);
        setTree(i.tree);
        document.documentElement.style.setProperty("--editor-font", `${i.settings.fontSize ?? 14}px`);
        const [b, ex] = await Promise.all([api.boards.list(), api.boards.examples().catch(() => [])]);
        setBoards(b);
        setExamples(ex);
        setSerial(await api.serial.status());
        // reabre os arquivos da última sessão
        if (i.tree) {
          for (const p of i.settings.openFiles ?? []) {
            await openFileRef.current(p, false).catch(() => {});
          }
          const opened = i.settings.openFiles ?? [];
          const act = i.settings.activeFile && opened.includes(i.settings.activeFile) ? i.settings.activeFile : opened[0];
          if (act) setActive(act);
          else await openFileRef.current(joinPath(i.tree.root, "main.fg"), true).catch(() => {});
        }
      } catch (e) {
        toast.error(errorMessage(e));
      } finally {
        setReady(true);
      }
      refreshPorts();
      refreshToolchain();
      refreshLibDirs();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- eventos do backend ----------

  useEffect(() => {
    const offs = [
      on<Tree>("workspace", (t) => setTree(t)),
      on<SerialStatus>("serial.status", (s) => setSerial(s)),
      on<string>("serial.data", (d) => setSerialLog((l) => trimLog(l + d.replace(ANSI, "")))),
      on<string>("serial.error", (m) => toast.error(`Serial: ${m}`)),
      on<string>("serial.released", (port) =>
        toast.info(`Monitor de ${port} fechado: outra janela da IDE precisou da porta`),
      ),
      on<JobStart>("job.start", (j) => {
        setJob({ id: j.id, label: j.label, kind: j.kind, started: Date.now() });
        jobErrors.current = [];
        logTail.current = "";
        log(`\n▶ ${j.label}\n  $ ${j.command}\n`);
      }),
      on<{ id: number; text: string }>("job.log", ({ text }) => {
        log(text);
        // erros do compilador: "error: main.fg:12: mensagem"
        const all = logTail.current + text.replace(ANSI, "");
        const lines = all.split(/\r?\n/);
        logTail.current = lines.pop() ?? "";
        for (const line of lines) {
          const m = /^\s*error(?:\[[A-Z0-9]+\])?:\s*([^:\s]+\.fg):(\d+)(?::(\d+))?:\s*(.*)$/.exec(line);
          if (!m) continue;
          const genLine = Number(m[2]);
          const lb = lastBundle.current;
          const mapped = lb ? mapLine(lb.bundle.map, genLine) : null;
          jobErrors.current.push({
            file: mapped?.file ?? m[1],
            line: mapped?.line ?? genLine,
            column: m[3] ? Number(m[3]) : 1,
            severity: "error",
            message: m[4],
          });
        }
      }),
      on<JobDone>("job.done", (d) => {
        setJob(null);
        const secs = (d.ms / 1000).toFixed(1);
        log(d.ok ? `✔ concluído em ${secs}s\n` : `✖ falhou (código ${d.code}) em ${secs}s\n${d.error ? d.error + "\n" : ""}`);
        if (d.kind === "build" || d.kind === "flash") {
          setDiagnostics(jobErrors.current);
          if (jobErrors.current.length) setBottom("problems");
        }
        if (d.ok) toast.success(labelFor(d.kind, true));
        else toast.error(labelFor(d.kind, false));
        if (d.kind === "lib") window.dispatchEvent(new CustomEvent("ide:libs-changed"));
        if (d.kind === "toolchain") refreshToolchain();
        const re = reopenMonitor.current;
        reopenMonitor.current = null;
        if (re && d.kind === "flash") {
          openSerialRef.current(re.port, re.baud).then(() => {
            if (d.ok) setBottom("serial");
          });
        }
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [log, refreshToolchain]);

  // ---------- configurações ----------

  const updateSettings = useCallback(async (s: Partial<Settings>) => {
    try {
      setSettings(await api.settings.set(s));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  const persistSession = useCallback(
    (list: OpenFile[], act?: string | null) => {
      // exemplos (só leitura) não voltam na próxima sessão
      const s: Partial<Settings> = { openFiles: list.filter((f) => !f.readOnly).map((f) => f.path) };
      if (act !== undefined) s.activeFile = act;
      api.settings.set(s).catch(() => {});
    },
    [],
  );

  // ---------- projeto e arquivos ----------

  const resetEditors = () => {
    setFiles([]);
    setActive(null);
    buffers.current.clear();
    setDirty(new Set());
    setDiagnostics([]);
  };

  const openFolder = useCallback(async (dir?: string) => {
    try {
      const t = dir ? await api.workspace.open(dir) : await api.workspace.pick();
      if (!t) return;
      resetEditors();
      setTree(t);
      setSettings(await api.settings.get());
      refreshLibDirs();
      window.dispatchEvent(new CustomEvent("ide:libs-changed"));
      await openFileRef.current(joinPath(t.root, "main.fg"), true).catch(() => {});
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, [refreshLibDirs]);

  const newProject = useCallback(async () => {
    try {
      const t = await api.workspace.create();
      if (!t) return;
      resetEditors();
      setTree(t);
      setSettings(await api.settings.get());
      refreshLibDirs();
      await openFileRef.current(joinPath(t.root, "main.fg"), true).catch(() => {});
      toast.success(`Projeto ${t.name} pronto`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, [refreshLibDirs]);

  const openFile = useCallback(
    async (path: string, focus = true) => {
      const existing = files.find((f) => f.path === path);
      if (existing) {
        if (focus) {
          setActive(path);
          persistSession(files, path);
        }
        return;
      }
      const r = await api.fs.read(path);
      buffers.current.set(r.path, r.text);
      savedText.current.set(r.path, r.text);
      setFiles((fs) => {
        if (fs.some((f) => f.path === r.path)) return fs;
        const next = [...fs, { path: r.path, name: r.name, saved: r.text }];
        persistSession(next, focus ? r.path : undefined);
        return next;
      });
      if (focus) setActive(r.path);
    },
    [files, persistSession],
  );
  const openFileRef = useRef(openFile);
  openFileRef.current = openFile;

  const openPath = useCallback(
    (path: string) => openFile(path).catch((e) => toast.error(errorMessage(e))),
    [openFile],
  );

  const setBuffer = useCallback((path: string, text: string) => {
    buffers.current.set(path, text);
    const isDirty = savedText.current.get(path) !== text;
    setDirty((d) => {
      if (d.has(path) === isDirty) return d;
      const n = new Set(d);
      if (isDirty) n.add(path);
      else n.delete(path);
      return n;
    });
  }, []);

  const save = useCallback(async (path?: string | null) => {
    const p = path ?? active;
    if (!p) return;
    if (readOnlyPaths.current.has(p)) return; // exemplo: nunca grava no original
    const text = buffers.current.get(p);
    if (text === undefined) return;
    try {
      await api.fs.write(p, text);
      savedText.current.set(p, text);
      setFiles((fs) => fs.map((f) => (f.path === p ? { ...f, saved: text } : f)));
      setDirty((d) => {
        const n = new Set(d);
        n.delete(p);
        return n;
      });
    } catch (e) {
      toast.error(`Salvar: ${errorMessage(e)}`);
      throw e;
    }
  }, [active]);

  const saveAll = useCallback(async () => {
    for (const p of dirty) await save(p);
  }, [dirty, save]);

  const closeFile = useCallback(
    (path: string) => {
      if (dirty.has(path) && !window.confirm(`${basename(path)} tem alterações não salvas. Fechar mesmo assim?`)) return;
      setFiles((fs) => {
        const idx = fs.findIndex((f) => f.path === path);
        const next = fs.filter((f) => f.path !== path);
        let act = active;
        if (active === path) act = next[Math.min(idx, next.length - 1)]?.path ?? null;
        setActive(act);
        persistSession(next, act);
        return next;
      });
      buffers.current.delete(path);
      setDirty((d) => {
        const n = new Set(d);
        n.delete(path);
        return n;
      });
    },
    [dirty, active, persistSession],
  );

  const selectFile = useCallback(
    (path: string) => {
      setActive(path);
      persistSession(files, path);
    },
    [files, persistSession],
  );

  /** Fecha abas de arquivos apagados/renomeados. */
  const forgetFile = useCallback((path: string) => {
    setFiles((fs) => fs.filter((f) => f.path !== path && !f.path.startsWith(path + "/")));
    setActive((a) => (a && (a === path || a.startsWith(path + "/")) ? null : a));
  }, []);

  /** Abre o exemplo da lib mcu só para leitura (o arquivo original nunca é alterado). */
  const openExample = useCallback(
    async (ex: Example) => {
      try {
        const r = await api.boards.readExample(ex.path);
        readOnlyPaths.current.add(r.path);
        buffers.current.set(r.path, r.text);
        savedText.current.set(r.path, r.text);
        setFiles((fs) => {
          if (fs.some((f) => f.path === r.path)) return fs;
          return [...fs, { path: r.path, name: r.name, saved: r.text, readOnly: true, example: ex }];
        });
        setActive(r.path);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [],
  );

  /** Copia um exemplo para exemplos/ do projeto com um nome novo (nunca sobrescreve) e abre a cópia. */
  const copyExample = useCallback(
    async (ex: Example) => {
      if (!tree) {
        toast.error("Abra ou crie um projeto para editar uma cópia do exemplo");
        return;
      }
      try {
        const r = await api.boards.readExample(ex.path);
        const dir = joinPath(tree.root, "exemplos");
        const base = ex.name.replace(/\.fg$/, "");
        let created: string | null = null;
        for (let i = 0; i < 100 && !created; i++) {
          const name = i === 0 ? `${base}.fg` : `${base}-${i + 1}.fg`;
          try {
            created = (await api.fs.create(dir, name, false, r.text)).path;
          } catch {
            /* já existe: tenta o próximo nome */
          }
        }
        if (!created) throw new Error("não consegui criar a cópia em exemplos/");
        toast.success(`Cópia criada: exemplos/${basename(created)} — o exemplo original fica intacto`);
        await openFile(created);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [tree, openFile],
  );

  // ---------- libs (exports para o autocompletar) ----------

  const readForBundle = useCallback(async (path: string) => {
    const buf = buffers.current.get(path);
    if (buf !== undefined) return buf;
    return (await api.fs.read(path)).text;
  }, []);

  const makeBundle = useCallback(
    async (path: string) => {
      const text = buffers.current.get(path) ?? (await api.fs.read(path)).text;
      return bundle(path, text, {
        read: readForBundle,
        projectLibs: libDirs.project,
        globalLibs: libDirs.global || null,
      });
    },
    [readForBundle, libDirs],
  );

  // atualiza os exports das libs importadas pelo arquivo ativo
  useEffect(() => {
    if (!active || !active.endsWith(".fg")) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const b = await makeBundle(active);
        const map: LibExports = {};
        for (const l of b.libs) map[l.alias] = exportsOf(await readForBundle(l.path));
        if (!cancelled) setLibExports(map);
      } catch {
        /* erros aparecem ao compilar */
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [active, makeBundle, readForBundle, dirty]);

  // ---------- monitor serial ----------

  const openSerial = useCallback(
    async (p = port, b = baud) => {
      try {
        setSerial(await api.serial.open(p, b));
        setBottom("serial");
      } catch (e) {
        toast.error(`Não abriu ${p}: ${errorMessage(e)}`);
      }
    },
    [port, baud],
  );
  const openSerialRef = useRef(openSerial);
  openSerialRef.current = openSerial;

  const closeSerial = useCallback(async () => {
    try {
      setSerial(await api.serial.close());
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  // ---------- ações: verificar / compilar / gravar ----------

  const run = useCallback(
    async (action: Action) => {
      if (action === "detect") {
        if (serial.open) {
          reopenMonitor.current = { port: serial.port ?? port, baud: serial.baud };
          await api.serial.close().catch(() => {});
        }
        setBottom("output");
        await api.mcu.run({ action: "detect", board, port }).catch((e) => toast.error(errorMessage(e)));
        return;
      }
      if (job) {
        toast.warning("Já há uma tarefa em execução");
        return;
      }
      const target = active;
      if (!target || !target.endsWith(".fg")) {
        toast.error("Abra um arquivo .fg para compilar");
        return;
      }
      await saveAll().catch(() => {});
      let b: Bundle;
      try {
        b = await makeBundle(target);
      } catch (e) {
        if (e instanceof BundleError) {
          setDiagnostics([{ file: e.file, line: e.line, severity: "error", message: e.message }]);
          setBottom("problems");
        }
        toast.error(errorMessage(e));
        return;
      }
      const name = basename(target);
      lastBundle.current = { bundle: b, name };
      if (b.libs.length) log(`\n• libs embutidas: ${b.libs.map((l) => `${l.alias} (${basename(l.path)})`).join(", ")}\n`);

      if (action === "check") {
        try {
          const r = await api.mcu.check(b.source, name);
          const diags: FileDiagnostic[] = (r.diagnostics ?? []).map((d) => {
            const m = mapLine(b.map, d.line);
            return { ...d, file: m?.file ?? target, line: m?.line ?? d.line };
          });
          setDiagnostics(diags);
          if (diags.length) {
            setBottom("problems");
            toast.error(`${diags.length} problema(s) encontrado(s)`);
          } else toast.success("Nenhum problema de sintaxe");
        } catch (e) {
          toast.error(errorMessage(e));
        }
        return;
      }
      const fam = toolchain?.families?.find((f) => f.id === toolchainFamily(boardInfo));
      if (fam && !fam.ok) {
        toast.warning(`Falta a toolchain ${fam.label} — veja o painel Toolchain`, { duration: 8000 });
      }
      setDiagnostics([]);
      setBottom("output");
      if (action === "flash" && serial.open) {
        reopenMonitor.current = { port: serial.port ?? port, baud: serial.baud };
        await api.serial.close().catch(() => {});
      } else if (action === "flash" && settings?.autoMonitor) {
        reopenMonitor.current = { port, baud };
      }
      try {
        await api.mcu.run({ action, source: b.source, name, board, port, libs: b.libs });
      } catch (e) {
        reopenMonitor.current = null;
        toast.error(errorMessage(e));
      }
    },
    [job, active, saveAll, makeBundle, log, boardInfo, toolchain, serial, settings, board, port],
  );

  const cancelJob = useCallback(async () => {
    await api.jobs.cancel().catch(() => {});
    log("■ interrompido pelo usuário\n");
  }, [log]);

  const installToolchain = useCallback(async (family?: string) => {
    setBottom("output");
    try {
      await api.toolchain.install(family);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  return {
    ready,
    desktop: isDesktop(),
    info,
    settings,
    updateSettings,
    tree,
    boards,
    board,
    boardInfo,
    ports,
    port,
    baud,
    refreshPorts,
    examples,
    toolchain,
    toolchainMissing,
    refreshToolchain,
    installToolchain,
    side,
    setSide,
    bottom,
    setBottom,
    files,
    active,
    selectFile,
    buffers,
    dirty,
    setBuffer,
    cursor,
    setCursor,
    openFolder,
    newProject,
    openFile: openPath,
    openExample,
    copyExample,
    save,
    saveAll,
    closeFile,
    forgetFile,
    output,
    clearOutput: () => setOutput(""),
    serialLog,
    clearSerial: () => setSerialLog(""),
    serial,
    openSerial,
    closeSerial,
    job,
    run,
    cancelJob,
    diagnostics,
    libExports,
    libDirs,
    refreshLibDirs,
    paletteOpen,
    setPaletteOpen,
  };
}

function labelFor(kind: string, ok: boolean) {
  const names: Record<string, [string, string]> = {
    build: ["Compilado com sucesso", "Erro ao compilar"],
    flash: ["Gravado na placa", "Falha ao gravar"],
    detect: ["Placa detectada", "Placa não respondeu"],
    lib: ["Bibliotecas atualizadas", "Falha na biblioteca"],
    toolchain: ["Toolchain ESP32 instalada", "Falha ao instalar a toolchain"],
  };
  const n = names[kind] ?? ["Concluído", "Falhou"];
  return ok ? n[0] : n[1];
}

export type Ide = ReturnType<typeof useIdeState>;

const IdeContext = createContext<Ide | null>(null);

export function IdeProvider({ children }: { children: ReactNode }) {
  const ide = useIdeState();
  return <IdeContext.Provider value={ide}>{children}</IdeContext.Provider>;
}

export function useIde(): Ide {
  const ide = useContext(IdeContext);
  if (!ide) throw new Error("useIde fora do IdeProvider");
  return ide;
}
