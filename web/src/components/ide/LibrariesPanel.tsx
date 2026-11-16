import { Button, Card, Chip, Spinner, Tabs } from "@heroui/react";
import {
  ArrowDownToLine,
  Copy,
  FileCode2,
  Globe,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { api, type CatalogLib, errorMessage, type InstalledPkg, type LibKind, type UserLib } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";
import { IconButton, PanelHeader } from "./Tip";

type Scope = "project" | "global";

function fmtSize(n: number) {
  if (!n) return "";
  return n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`;
}

function useLibsChanged(fn: () => void) {
  useEffect(() => {
    window.addEventListener("ide:libs-changed", fn);
    return () => window.removeEventListener("ide:libs-changed", fn);
  }, [fn]);
}

// ---------------------------------------------------------------- pacotes Fogu

function PackagesTab() {
  const ide = useIde();
  const [catalog, setCatalog] = useState<CatalogLib[] | null>(null);
  const [installed, setInstalled] = useState<{ global: InstalledPkg[]; project: InstalledPkg[]; hasProject: boolean }>({
    global: [],
    project: [],
    hasProject: false,
  });
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState("");

  const load = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const [c, i] = await Promise.all([api.libs.catalog(force), api.libs.installed()]);
      setCatalog(c);
      setInstalled(i);
    } catch (e) {
      toast.error(`Bibliotecas: ${errorMessage(e)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, ide.tree?.root]);
  useLibsChanged(useCallback(() => load(), [load]));

  const globalNames = useMemo(() => new Set(installed.global.map((p) => p.name)), [installed]);
  const projectNames = useMemo(() => new Set(installed.project.map((p) => p.name)), [installed]);
  const list = (catalog ?? []).filter(
    (l) => !q || l.name.includes(q.toLowerCase()) || l.description.toLowerCase().includes(q.toLowerCase()),
  );
  // pacotes instalados que não estão no catálogo (git, pasta local…)
  const extra = [...new Set([...installed.global, ...installed.project].map((p) => p.name))].filter(
    (n) => !(catalog ?? []).some((c) => c.name === n),
  );

  const act = async (fn: () => Promise<unknown>) => {
    try {
      const r = await fn();
      if (r === true) load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 p-3 pb-2">
        <div className="flex gap-1.5">
          <Input placeholder="Buscar no catálogo…" value={q} onChange={(e) => setQ(e.target.value)} className="h-8" />
          <IconButton label="Recarregar catálogo" onPress={() => load(true)}>
            {loading ? <Spinner size="sm" /> : <RefreshCw className="size-3.5" />}
          </IconButton>
        </div>
        <p className="text-[11px] leading-snug text-muted">
          Catálogo de <span className="text-foreground/80">fogulang.microaitec.com/libs</span>. Pacotes rodam no PC (Fogu
          completo); no firmware só a lib <code>mcu</code> e as suas libs MCU.
        </p>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-2 px-3 pb-3">
          {list.map((lib) => {
            const g = globalNames.has(lib.name);
            const p = projectNames.has(lib.name);
            return (
              <Card key={lib.name} variant="secondary" className="gap-2 p-3">
                <div className="flex items-start gap-2">
                  <Package className={cn("mt-0.5 size-4 shrink-0", g || p ? "text-accent" : "text-muted")} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold">{lib.name}</span>
                      <span className="text-[11px] text-muted">v{lib.latest}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-3 text-[12px] leading-snug text-muted">{lib.description}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {g && (
                        <Chip size="sm" variant="soft" color="success">
                          global
                        </Chip>
                      )}
                      {p && (
                        <Chip size="sm" variant="soft" color="accent">
                          no projeto
                        </Chip>
                      )}
                      {lib.name === "mcu" && (
                        <Chip size="sm" variant="soft" color="warning">
                          firmware
                        </Chip>
                      )}
                      {lib.size > 0 && (
                        <Chip size="sm" variant="soft" color="default">
                          {fmtSize(lib.size)}
                        </Chip>
                      )}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="rounded-md p-1 text-muted hover:bg-default hover:text-foreground">
                        <MoreHorizontal className="size-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuItem onSelect={() => act(() => api.libs.install(lib.name, "global"))}>
                        <Globe /> {g ? "Reinstalar" : "Instalar"} (global)
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={!installed.hasProject}
                        onSelect={() => act(() => api.libs.install(lib.name, "project"))}
                      >
                        <ArrowDownToLine /> Instalar no projeto
                      </DropdownMenuItem>
                      {(g || p) && <DropdownMenuSeparator />}
                      {p && (
                        <DropdownMenuItem onSelect={() => act(() => api.libs.update(lib.name, "project"))}>
                          <RefreshCw /> Atualizar no projeto
                        </DropdownMenuItem>
                      )}
                      {p && (
                        <DropdownMenuItem variant="destructive" onSelect={() => act(() => api.libs.remove(lib.name, "project"))}>
                          <Trash2 /> Remover do projeto
                        </DropdownMenuItem>
                      )}
                      {g && (
                        <DropdownMenuItem variant="destructive" onSelect={() => act(() => api.libs.remove(lib.name, "global"))}>
                          <Trash2 /> Remover (global)
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {!g && !p && (
                  <Button size="sm" variant="secondary" onPress={() => act(() => api.libs.install(lib.name, "global"))}>
                    <ArrowDownToLine className="size-3.5" /> Instalar
                  </Button>
                )}
              </Card>
            );
          })}

          {extra.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Outros instalados</h3>
              {extra.map((n) => (
                <div key={n} className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px]">
                  <Package className="size-3.5 text-muted" />
                  <span className="flex-1 truncate">{n}</span>
                  <IconButton
                    label="Remover"
                    onPress={() => act(() => api.libs.remove(n, projectNames.has(n) ? "project" : "global"))}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5 pt-2">
            <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Instalar de outra fonte</h3>
            <div className="flex gap-1.5">
              <Input
                placeholder="user/repo, github:…, https://…tar.gz"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                className="h-8 text-xs"
              />
              <Button
                size="sm"
                variant="secondary"
                isDisabled={!custom.trim()}
                onPress={() => act(() => api.libs.install(custom.trim(), installed.hasProject ? "project" : "global"))}
              >
                Instalar
              </Button>
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}

// ---------------------------------------------------------------- libs MCU do usuário

interface LibForm {
  name: string;
  description: string;
  author: string;
  version: string;
  scope: Scope;
  kind: LibKind;
}

const KINDS: [LibKind, string, string][] = [
  ["fogu", "Fogu", "só código .fg, embutido no firmware"],
  ["rust", "Rust", "stubs no .fg + src/lib.rs (crates do crates.io em lib.json)"],
  ["lvgl", "LVGL", "interface gráfica LVGL 9 em Rust para a CYD (nome: lvgl)"],
];

function LibDialog({
  open,
  onOpenChange,
  edit,
  hasProject,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  edit: UserLib | null;
  hasProject: boolean;
  onDone: (lib?: UserLib) => void;
}) {
  const [f, setF] = useState<LibForm>({ name: "", description: "", author: "", version: "0.1.0", scope: "project", kind: "fogu" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (edit) setF({ name: edit.name, description: edit.description, author: edit.author, version: edit.version, scope: edit.scope, kind: edit.kind ?? "fogu" });
    else setF({ name: "", description: "", author: "", version: "0.1.0", scope: hasProject ? "project" : "global", kind: "fogu" });
  }, [open, edit, hasProject]);

  const submit = async () => {
    setBusy(true);
    try {
      if (edit) {
        await api.userLibs.save({ dir: edit.dir, description: f.description, author: f.author, version: f.version });
        toast.success(`${edit.name} atualizada`);
        onDone();
      } else {
        const lib = await api.userLibs.create(f);
        toast.success(`Biblioteca ${lib.name} criada`);
        onDone(lib);
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof LibForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{edit ? `Editar ${edit.name}` : "Nova biblioteca MCU"}</DialogTitle>
          <DialogDescription>
            {edit
              ? "Altere os dados do lib.json. Para editar o código, abra o arquivo .fg da biblioteca."
              : "Cria libs/<nome>/ com lib.json, o arquivo .fg, README e um exemplo. Use com import nome from \"./libs/nome/nome.fg\"."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="block space-y-1">
            <span className="text-xs text-muted">Nome</span>
            <Input
              value={f.name}
              disabled={!!edit}
              onChange={(e) => setF({ ...f, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })}
              placeholder="tela_util"
              autoFocus
            />
          </label>
          {!edit && (
            <div className="space-y-1">
              <span className="text-xs text-muted">Tipo</span>
              <div className="grid grid-cols-3 gap-2">
                {KINDS.map(([k, label, hint]) => (
                  <button
                    key={k}
                    type="button"
                    title={hint}
                    onClick={() =>
                      setF({
                        ...f,
                        kind: k,
                        name: k === "lvgl" ? "lvgl" : f.name,
                        description: k === "lvgl" && !f.description ? "Interface gráfica LVGL 9 (Rust) na tela da CYD" : f.description,
                      })
                    }
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs",
                      f.kind === k ? "border-accent/70 bg-accent-soft" : "hover:bg-surface",
                    )}
                  >
                    <div className="font-medium">{label}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-muted">{hint}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="block space-y-1">
            <span className="text-xs text-muted">Descrição</span>
            <Textarea value={f.description} onChange={set("description")} rows={2} placeholder="O que esta biblioteca faz" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Autor</span>
              <Input value={f.author} onChange={set("author")} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Versão</span>
              <Input value={f.version} onChange={set("version")} />
            </label>
          </div>
          {!edit && (
            <div className="space-y-1">
              <span className="text-xs text-muted">Onde criar</span>
              <div className="grid grid-cols-2 gap-2">
                {(["project", "global"] as Scope[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={s === "project" && !hasProject}
                    onClick={() => setF({ ...f, scope: s })}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs disabled:opacity-40",
                      f.scope === s ? "border-accent/70 bg-accent-soft" : "hover:bg-surface",
                    )}
                  >
                    <div className="font-medium">{s === "project" ? "Neste projeto" : "Global (minhas libs)"}</div>
                    <div className="text-muted">{s === "project" ? "<projeto>/libs/" : "~/.fogu/mcu-libs/"}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" size="sm" onPress={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" type="submit" isDisabled={busy || !f.name}>
              {busy && <Spinner size="sm" color="current" />}
              {edit ? "Salvar" : "Criar biblioteca"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MyLibsTab() {
  const ide = useIde();
  const [libs, setLibs] = useState<UserLib[]>([]);
  const [dialog, setDialog] = useState<{ open: boolean; edit: UserLib | null }>({ open: false, edit: null });

  const load = useCallback(async () => {
    try {
      setLibs(await api.userLibs.list());
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load, ide.tree?.root]);
  useLibsChanged(load);

  const insertImport = (lib: UserLib) => {
    if (!ide.active || !ide.tree) return;
    const rel =
      lib.scope === "project" ? `./libs/${lib.name}/${lib.main}` : `lib:${lib.name}`;
    const line = `import ${lib.name} from "${rel}"`;
    navigator.clipboard.writeText(line);
    toast.success("Import copiado — cole no topo do seu programa", { description: line });
  };

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const groups: [Scope, string][] = [
    ["project", "Neste projeto"],
    ["global", "Globais (minhas libs)"],
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 p-3 pb-2">
        <Button size="sm" variant="primary" className="w-full" onPress={() => setDialog({ open: true, edit: null })}>
          <Plus className="size-4" /> Nova biblioteca
        </Button>
        <p className="text-[11px] leading-snug text-muted">
          Libs em Fogu (subconjunto mcu). Ao compilar, a IDE embute as libs importadas no firmware — só o que tem{" "}
          <code>export</code> vira API.
        </p>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 px-3 pb-3">
          {groups.map(([scope, title]) => {
            const items = libs.filter((l) => l.scope === scope);
            return (
              <section key={scope} className="space-y-1.5">
                <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                  {title} · {items.length}
                </h3>
                {items.length === 0 && (
                  <p className="text-[12px] text-muted">
                    {scope === "project" && !ide.tree ? "Abra um projeto." : "Nenhuma biblioteca."}
                  </p>
                )}
                {items.map((lib) => (
                  <Card key={lib.dir} variant="secondary" className="gap-1.5 p-3">
                    <div className="flex items-start gap-2">
                      <FileCode2 className="mt-0.5 size-4 shrink-0 text-accent" />
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ide.openFile(lib.mainPath)}>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold">{lib.name}</span>
                          <span className="text-[11px] text-muted">v{lib.version}</span>
                          {lib.kind && lib.kind !== "fogu" && (
                            <span className="rounded bg-accent-soft px-1.5 text-[10px] font-medium uppercase text-accent">{lib.kind}</span>
                          )}
                        </div>
                        {lib.description && <p className="line-clamp-2 text-[12px] text-muted">{lib.description}</p>}
                        {lib.author && <p className="text-[11px] text-muted">por {lib.author}</p>}
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button type="button" className="rounded-md p-1 text-muted hover:bg-default hover:text-foreground">
                            <MoreHorizontal className="size-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-60">
                          <DropdownMenuItem onSelect={() => ide.openFile(lib.mainPath)}>
                            <FileCode2 /> Editar código ({lib.main})
                          </DropdownMenuItem>
                          {lib.files
                            .filter((f) => f !== lib.mainPath && /\.(fg|md|json|rs|h|toml)$/.test(f))
                            .map((f) => (
                              <DropdownMenuItem key={f} onSelect={() => ide.openFile(f)} className="pl-8 text-xs">
                                {f.slice(lib.dir.length + 1)}
                              </DropdownMenuItem>
                            ))}
                          <DropdownMenuItem onSelect={() => setDialog({ open: true, edit: lib })}>
                            <Pencil /> Editar dados (lib.json)
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => insertImport(lib)} disabled={!ide.tree}>
                            <Copy /> Copiar linha de import
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {lib.scope === "global" ? (
                            <DropdownMenuItem disabled={!ide.tree} onSelect={() => run(() => api.userLibs.copy(lib.dir, "project"))}>
                              <ArrowDownToLine /> Instalar no projeto
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => run(() => api.userLibs.copy(lib.dir, "global"))}>
                              <Upload /> Publicar nas libs globais
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() =>
                              run(async () => {
                                if (await api.userLibs.remove(lib.dir)) {
                                  for (const f of lib.files) ide.forgetFile(f);
                                }
                              })
                            }
                          >
                            <Trash2 /> Remover biblioteca
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </Card>
                ))}
              </section>
            );
          })}
        </div>
      </ScrollArea>
      <LibDialog
        open={dialog.open}
        edit={dialog.edit}
        hasProject={!!ide.tree}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        onDone={(lib) => {
          load();
          ide.refreshLibDirs();
          if (lib) ide.openFile(lib.mainPath);
        }}
      />
    </div>
  );
}

export function LibrariesPanel() {
  const [tab, setTab] = useState("mine");
  return (
    <div className="flex h-full flex-col">
      <PanelHeader title="Bibliotecas" />
      <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k))} className="flex min-h-0 flex-1 flex-col">
        <Tabs.ListContainer className="px-3 pt-2">
          <Tabs.List aria-label="Tipo de biblioteca" className="w-full">
            <Tabs.Tab id="mine" className="flex-1 text-xs">
              Minhas libs MCU
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="pkgs" className="flex-1 text-xs">
              Pacotes Fogu
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <Tabs.Panel id="mine" className="min-h-0 flex-1 p-0">
          <MyLibsTab />
        </Tabs.Panel>
        <Tabs.Panel id="pkgs" className="min-h-0 flex-1 p-0">
          <PackagesTab />
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}
