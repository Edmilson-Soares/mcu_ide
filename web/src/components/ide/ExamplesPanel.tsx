import { Chip } from "@heroui/react";
import { BookOpen, Copy } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";
import { PanelHeader } from "./Tip";

export function ExamplesPanel() {
  const ide = useIde();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "cyd" | "pins">("all");
  const list = ide.examples.filter(
    (e) =>
      (filter === "all" || (filter === "cyd" && (e.cyd || e.esp)) || (filter === "pins" && e.pins)) &&
      (!q || e.name.toLowerCase().includes(q.toLowerCase()) || e.summary.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={`Exemplos (${ide.examples.length})`} />
      <div className="space-y-2 p-3 pb-2">
        <Input placeholder="Buscar exemplos…" value={q} onChange={(e) => setQ(e.target.value)} className="h-8" />
        <div className="flex gap-1.5">
          {(
            [
              ["all", "Todos"],
              ["pins", "Eventos de pino"],
              ["cyd", "ESP32 / CYD"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFilter(v)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px]",
                filter === v ? "border-accent/60 bg-accent-soft text-foreground" : "text-muted hover:bg-surface",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 px-2 pb-3">
          {list.map((ex) => (
            <div key={ex.path} className="group flex items-start gap-1 rounded-lg hover:bg-surface">
              <button
                type="button"
                onClick={() => ide.openExample(ex)}
                className="flex min-w-0 flex-1 items-start gap-2 px-2 py-2 text-left"
                title="Abre o exemplo só para leitura (o original da lib mcu não é alterado)"
              >
                <BookOpen className={cn("mt-0.5 size-4 shrink-0", ex.cyd ? "text-accent" : "text-muted")} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium">{ex.name.replace(/\.fg$/, "")}</span>
                    {ex.source === "ide" && (
                      <Chip size="sm" variant="soft" color="success">
                        IDE
                      </Chip>
                    )}
                    {ex.cyd && (
                      <Chip size="sm" variant="soft" color="accent">
                        CYD
                      </Chip>
                    )}
                  </div>
                  <p className="line-clamp-2 text-[12px] text-muted">{ex.summary}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => ide.copyExample(ex)}
                disabled={!ide.tree}
                className="mt-1.5 mr-1.5 rounded-md p-1 text-muted opacity-0 group-hover:opacity-100 hover:bg-default hover:text-foreground disabled:opacity-0"
                title="Editar uma cópia: copia para exemplos/ do projeto (nome novo, nunca sobrescreve) e abre"
                aria-label={`Editar uma cópia de ${ex.name}`}
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
