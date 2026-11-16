import { Button } from "@heroui/react";
import {
  ChevronRight,
  FileCode2,
  FileJson,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Library,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { api, errorMessage, type TreeNode } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";
import { askText } from "./PromptDialog";
import { IconButton, PanelHeader } from "./Tip";

function FileIcon({ node, open }: { node: TreeNode; open?: boolean }) {
  if (node.dir) {
    if (node.name === "libs") return <Library className="size-4 shrink-0 text-accent" />;
    return open ? <FolderOpen className="size-4 shrink-0 text-sky-400" /> : <Folder className="size-4 shrink-0 text-sky-400" />;
  }
  if (node.name.endsWith(".fg")) return <FileCode2 className="size-4 shrink-0 text-accent" />;
  if (node.name.endsWith(".json")) return <FileJson className="size-4 shrink-0 text-yellow-400" />;
  return <FileText className="size-4 shrink-0 text-muted" />;
}

function useFileActions() {
  const ide = useIde();
  const newFile = async (dir: string, folder = false) => {
    const name = await askText(folder ? "Nova pasta" : "Novo arquivo", {
      value: folder ? "" : "novo.fg",
      placeholder: folder ? "nome da pasta" : "arquivo.fg",
      ok: "Criar",
    });
    if (!name) return;
    try {
      const text = !folder && name.endsWith(".fg") ? 'import mcu from "mcu"\n\n' : "";
      const r = await api.fs.create(dir, name, folder, text);
      if (!folder) ide.openFile(r.path);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const rename = async (node: TreeNode) => {
    const name = await askText(`Renomear ${node.name}`, { value: node.name, ok: "Renomear" });
    if (!name || name === node.name) return;
    try {
      await api.fs.rename(node.path, name);
      ide.forgetFile(node.path);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (node: TreeNode) => {
    try {
      if (await api.fs.remove(node.path)) ide.forgetFile(node.path);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return { newFile, rename, remove };
}

function Node({ node, depth }: { node: TreeNode; depth: number }) {
  const ide = useIde();
  const actions = useFileActions();
  const [open, setOpen] = useState(depth === 0 && (node.name === "libs" || node.name === "src"));
  const isActive = ide.active === node.path;
  const dirty = ide.dirty.has(node.path);

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex h-[26px] w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] outline-none hover:bg-default/60",
              isActive && "bg-accent-soft text-foreground",
            )}
            style={{ paddingLeft: 8 + depth * 12 }}
            onClick={() => (node.dir ? setOpen(!open) : ide.openFile(node.path))}
            title={node.path}
          >
            {node.dir ? (
              <ChevronRight className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-90")} />
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            <FileIcon node={node} open={open} />
            <span className={cn("truncate", dirty && "italic")}>{node.name}</span>
            {dirty && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-foreground/70" />}
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          {node.dir ? (
            <>
              <ContextMenuItem onSelect={() => actions.newFile(node.path)}>
                <FilePlus /> Novo arquivo
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => actions.newFile(node.path, true)}>
                <FolderPlus /> Nova pasta
              </ContextMenuItem>
              <ContextMenuSeparator />
            </>
          ) : (
            <ContextMenuItem onSelect={() => ide.openFile(node.path)}>Abrir</ContextMenuItem>
          )}
          <ContextMenuItem onSelect={() => actions.rename(node)}>Renomear…</ContextMenuItem>
          <ContextMenuItem onSelect={() => navigator.clipboard.writeText(node.path)}>Copiar caminho</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onSelect={() => actions.remove(node)}>
            Excluir
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {node.dir && open && node.children?.map((c) => <Node key={c.path} node={c} depth={depth + 1} />)}
    </>
  );
}

export function Explorer() {
  const ide = useIde();
  const actions = useFileActions();
  const tree = ide.tree;

  if (!tree) {
    return (
      <div className="flex h-full flex-col">
        <PanelHeader title="Explorador" />
        <div className="flex flex-col gap-3 p-4 text-[13px] text-muted">
          <p>Nenhuma pasta aberta. A IDE trabalha direto com os arquivos do disco.</p>
          <Button variant="primary" size="sm" onPress={() => ide.newProject()}>
            <FolderPlus className="size-4" /> Novo projeto
          </Button>
          <Button variant="secondary" size="sm" onPress={() => ide.openFolder()}>
            <FolderOpen className="size-4" /> Abrir pasta
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={tree.name}>
        <IconButton label="Novo arquivo" onPress={() => actions.newFile(tree.root)}>
          <FilePlus className="size-4" />
        </IconButton>
        <IconButton label="Nova pasta" onPress={() => actions.newFile(tree.root, true)}>
          <FolderPlus className="size-4" />
        </IconButton>
        <IconButton label="Recarregar" onPress={() => ide.openFolder(tree.root)}>
          <RefreshCw className="size-3.5" />
        </IconButton>
      </PanelHeader>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div className="min-h-0 flex-1">
            <ScrollArea className="h-full">
              <div className="p-1.5">
                {tree.children.map((n) => (
                  <Node key={n.path} node={n} depth={0} />
                ))}
              </div>
            </ScrollArea>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          <ContextMenuItem onSelect={() => actions.newFile(tree.root)}>
            <FilePlus /> Novo arquivo
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.newFile(tree.root, true)}>
            <FolderPlus /> Nova pasta
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </div>
  );
}
