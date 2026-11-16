import { Spinner } from "@heroui/react";
import { CircleX, Cpu, Plug, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";

export function StatusBar() {
  const ide = useIde();
  const errors = ide.diagnostics.filter((d) => d.severity === "error").length;
  const warns = ide.diagnostics.length - errors;
  return (
    <footer
      className={cn(
        "flex h-6 shrink-0 items-center gap-3 border-t px-3 text-[11px]",
        ide.job ? "bg-accent text-accent-foreground" : "bg-activity text-muted",
      )}
    >
      <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => ide.setSide("boards")}>
        <Cpu className="size-3" /> {ide.board}
      </button>
      <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => ide.setBottom("serial")}>
        <Plug className="size-3" /> {ide.port}
        {ide.serial.open && <span className="size-1.5 rounded-full bg-success" />}
      </button>
      <button type="button" className="flex items-center gap-2 hover:text-foreground" onClick={() => ide.setBottom("problems")}>
        <span className="flex items-center gap-0.5">
          <CircleX className="size-3" /> {errors}
        </span>
        <span className="flex items-center gap-0.5">
          <TriangleAlert className="size-3" /> {warns}
        </span>
      </button>
      {ide.job && (
        <span className="flex items-center gap-1.5 font-medium">
          <Spinner size="sm" color="current" className="size-3" /> {ide.job.label}
        </span>
      )}
      <span className="ml-auto">
        {ide.active && `Ln ${ide.cursor.line}, Col ${ide.cursor.col}`}
      </span>
      <span>Fogu {ide.info?.fogu ?? ""}</span>
      {ide.toolchainMissing && (
        <button type="button" className="text-warning hover:underline" onClick={() => ide.setSide("toolchain")}>
          falta toolchain {ide.toolchainMissing.label}
        </button>
      )}
    </footer>
  );
}
