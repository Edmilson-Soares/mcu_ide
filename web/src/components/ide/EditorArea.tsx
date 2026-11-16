import { Button, Kbd } from "@heroui/react";
import { Copy, FileCode2, Flame, FolderOpen, FolderPlus, Lock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";
import { CodeEditor } from "./CodeEditor";

function Welcome() {
  const ide = useIde();
  return (
    <div className="flex h-full items-center justify-center bg-editor">
      <div className="max-w-md space-y-5 text-center">
        <Flame className="mx-auto size-12 text-accent" />
        <div>
          <h1 className="text-xl font-semibold">Fogu MCU IDE</h1>
          <p className="mt-1 text-[13px] text-muted">
            Escreva firmware em Fogu para a <span className="text-foreground">ESP32-2432S028</span> (CYD), compile e grave
            com <code>fogu mcu</code>.
          </p>
        </div>
        <div className="flex justify-center gap-2">
          <Button variant="primary" size="sm" onPress={ide.newProject}>
            <FolderPlus className="size-4" /> Novo projeto
          </Button>
          <Button variant="secondary" size="sm" onPress={() => ide.openFolder()}>
            <FolderOpen className="size-4" /> Abrir pasta
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-left text-[12px] text-muted">
          {[
            ["Salvar", "Ctrl+S"],
            ["Compilar", "Ctrl+B"],
            ["Gravar", "Ctrl+U"],
            ["Comandos", "Ctrl+Shift+P"],
          ].map(([l, k]) => (
            <div key={l} className="flex items-center justify-between">
              <span>{l}</span>
              <Kbd className="text-[11px]">{k}</Kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EditorArea() {
  const ide = useIde();
  const activeFile = ide.files.find((f) => f.path === ide.active);
  return (
    <div className="flex h-full flex-col bg-editor">
      {ide.files.length > 0 && (
        <div className="flex h-9 shrink-0 items-stretch overflow-x-auto border-b bg-panel">
          {ide.files.map((f) => {
            const activeTab = f.path === ide.active;
            const dirty = ide.dirty.has(f.path);
            return (
              <div
                key={f.path}
                role="tab"
                tabIndex={0}
                title={f.path}
                onClick={() => ide.selectFile(f.path)}
                onAuxClick={(e) => e.button === 1 && ide.closeFile(f.path)}
                className={cn(
                  "group relative flex shrink-0 cursor-pointer items-center gap-1.5 border-r pr-1.5 pl-3 text-[13px]",
                  activeTab ? "bg-editor text-foreground" : "text-muted hover:text-foreground",
                )}
              >
                {activeTab && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
                {f.readOnly ? (
                  <Lock className="size-3.5 text-muted" />
                ) : (
                  <FileCode2 className={cn("size-3.5", f.name.endsWith(".fg") ? "text-accent" : "text-muted")} />
                )}
                <span className={cn(f.readOnly && "italic")}>{f.name}</span>
                <button
                  type="button"
                  aria-label={`Fechar ${f.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    ide.closeFile(f.path);
                  }}
                  className="flex size-5 items-center justify-center rounded hover:bg-default"
                >
                  {dirty ? (
                    <span className="size-2 rounded-full bg-foreground/70 group-hover:hidden" />
                  ) : null}
                  <X className={cn("size-3.5", dirty && "hidden group-hover:block")} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {activeFile?.readOnly && activeFile.example && (
        <div className="flex shrink-0 items-center gap-2 border-b bg-accent-soft px-3 py-1.5 text-[12px]">
          <Lock className="size-3.5 text-accent" />
          <span className="min-w-0 flex-1 truncate">
            Exemplo da lib <code>mcu</code> — só leitura. Para alterar, edite uma cópia; o original não muda.
          </span>
          <Button size="sm" variant="primary" className="h-7" onPress={() => ide.copyExample(activeFile.example!)}>
            <Copy className="size-3.5" /> Editar uma cópia
          </Button>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <div className={cn("absolute inset-0", !ide.active && "invisible")}>
          <CodeEditor />
        </div>
        {!ide.active && (
          <div className="absolute inset-0">
            <Welcome />
          </div>
        )}
      </div>
    </div>
  );
}
