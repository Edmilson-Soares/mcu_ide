import { BookOpen, Cpu, Files, Library, Wrench } from "lucide-react";
import { type SideView, useIde } from "@/state/ide";
import { IconButton } from "./Tip";

const ITEMS: { id: SideView; label: string; icon: typeof Files }[] = [
  { id: "explorer", label: "Explorador de arquivos", icon: Files },
  { id: "boards", label: "Placas disponíveis", icon: Cpu },
  { id: "libs", label: "Bibliotecas", icon: Library },
  { id: "examples", label: "Exemplos", icon: BookOpen },
  { id: "toolchain", label: "Toolchain", icon: Wrench },
];

export function ActivityBar() {
  const ide = useIde();
  return (
    <aside className="flex w-12 shrink-0 flex-col items-center gap-1 border-r bg-activity py-2">
      {ITEMS.map(({ id, label, icon: Icon }) => (
        <div key={id} className="relative">
          {ide.side === id && <span className="absolute top-1.5 -left-2 h-6 w-0.5 rounded-full bg-accent" />}
          <IconButton
            label={label}
            placement="right"
            active={ide.side === id}
            onPress={() => ide.setSide(id)}
            className="size-9"
          >
            <Icon className="size-[18px]" />
          </IconButton>
          {id === "toolchain" && ide.toolchainMissing && (
            <span className="pointer-events-none absolute top-1 right-1 size-2 rounded-full bg-warning" />
          )}
        </div>
      ))}
    </aside>
  );
}
