import { Button, Chip, Tabs } from "@heroui/react";
import { CircleX, Eraser, Plug, PlugZap, RotateCcw, Send, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { api, basename, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { type BottomTab, useIde } from "@/state/ide";
import { IconButton } from "./Tip";

function AutoScroll({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [text]);
  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
      className={cn("terminal h-full overflow-auto px-3 py-2", className)}
    >
      {text}
    </div>
  );
}

function OutputView() {
  const ide = useIde();
  // destaca linhas de erro/sucesso
  // "\r" sem "\n" = progresso que reescreve a linha (ex.: "writing 128/3456 bytes\r")
  const lines = ide.output
    .split("\n")
    .slice(-3000)
    .map((l) => {
      const parts = l.split("\r").filter((p) => p !== "");
      return parts[parts.length - 1] ?? "";
    });
  return <OutputLines lines={lines} />;
}

function OutputLines({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
      className="terminal h-full overflow-auto px-3 py-2"
    >
      {lines.length <= 1 && !lines[0] && (
        <span className="text-muted">A saída de compilar, gravar e instalar aparece aqui.</span>
      )}
      {lines.map((l, i) => (
        <div
          key={i}
          className={cn(
            /^\s*(error|✖)/.test(l) && "text-danger",
            /^\s*(warning|aviso)/i.test(l) && "text-warning",
            /^(✔|built )/.test(l) && "text-success",
            /^▶/.test(l) && "mt-1 font-semibold text-accent",
            /^\s+\$ /.test(l) && "text-muted",
          )}
        >
          {l || " "}
        </div>
      ))}
    </div>
  );
}

function SerialView() {
  const ide = useIde();
  const [text, setText] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [ending, setEnding] = useState<"\n" | "\r\n" | "">("\r\n");

  const send = async () => {
    if (!text) return;
    try {
      await api.serial.send(text + ending);
      setHistory((h) => [text, ...h.filter((x) => x !== text)].slice(0, 30));
      setText("");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        {ide.serial.open || ide.serialLog ? (
          <AutoScroll text={ide.serialLog} className="text-emerald-200/90" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-[13px] text-muted">
            <span>
              Monitor serial fechado. Porta {ide.port} · {ide.baud} baud
            </span>
            <Button size="sm" variant="secondary" onPress={() => ide.openSerial()}>
              <Plug className="size-4" /> Abrir monitor
            </Button>
          </div>
        )}
      </div>
      <form
        className="flex shrink-0 items-center gap-1.5 border-t px-2 py-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Input
          list="serial-history"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!ide.serial.open}
          placeholder={ide.serial.open ? "Enviar para a placa…" : "abra o monitor para enviar"}
          className="h-7 font-mono text-xs"
        />
        <datalist id="serial-history">
          {history.map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
        <select
          value={ending}
          onChange={(e) => setEnding(e.target.value as typeof ending)}
          className="h-7 rounded-md border bg-field px-1.5 text-xs"
          aria-label="Fim de linha"
        >
          <option value={"\r\n"}>CR+LF</option>
          <option value={"\n"}>LF</option>
          <option value="">nenhum</option>
        </select>
        <IconButton label="Enviar" onPress={send} isDisabled={!ide.serial.open} placement="top">
          <Send className="size-3.5" />
        </IconButton>
      </form>
    </div>
  );
}

function ProblemsView() {
  const ide = useIde();
  if (ide.diagnostics.length === 0)
    return <div className="px-3 py-2 text-[13px] text-muted">Nenhum problema. Use Verificar ou Compilar.</div>;
  return (
    <div className="h-full overflow-auto py-1">
      {ide.diagnostics.map((d, i) => (
        <button
          type="button"
          key={i}
          onClick={async () => {
            const path = d.file.includes("/") ? d.file : ide.active ?? d.file;
            await ide.openFile(path);
            setTimeout(() => window.dispatchEvent(new CustomEvent("ide:goto", { detail: { line: d.line } })), 60);
          }}
          className="flex w-full items-start gap-2 px-3 py-1 text-left text-[13px] hover:bg-surface"
        >
          {d.severity === "error" ? (
            <CircleX className="mt-0.5 size-4 shrink-0 text-danger" />
          ) : (
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
          )}
          <span className="flex-1 select-text">{d.message}</span>
          <span className="shrink-0 text-xs text-muted">
            {basename(d.file)}:{d.line}
          </span>
        </button>
      ))}
    </div>
  );
}

export function BottomPanel() {
  const ide = useIde();
  const errors = ide.diagnostics.length;
  return (
    <Tabs
      selectedKey={ide.bottom}
      onSelectionChange={(k) => ide.setBottom(k as BottomTab)}
      className="flex h-full flex-col gap-0 bg-panel"
    >
      <div className="flex h-9 shrink-0 items-center border-b pr-2">
        <Tabs.ListContainer className="h-full">
          <Tabs.List aria-label="Painel" className="h-full gap-0 bg-transparent p-0">
            <Tabs.Tab id="output" className="h-full px-3 text-xs whitespace-nowrap">
              Saída
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="serial" className="h-full px-3 text-xs whitespace-nowrap">
              Monitor serial
              {ide.serial.open && <span className="ml-1.5 size-1.5 rounded-full bg-success" />}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="problems" className="h-full px-3 text-xs whitespace-nowrap">
              Problemas
              {errors > 0 && (
                <Chip size="sm" color="danger" variant="soft" className="ml-1.5 h-4 px-1 text-[10px]">
                  {errors}
                </Chip>
              )}
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <div className="ml-auto flex items-center gap-0.5">
          {ide.bottom === "serial" && (
            <>
              <span className="mr-1 text-[11px] text-muted">
                {ide.serial.open ? `${ide.serial.port} · ${ide.serial.baud}` : ide.port}
              </span>
              <select
                value={ide.baud}
                onChange={(e) => ide.updateSettings({ baud: Number(e.target.value) })}
                className="h-6 rounded border bg-field px-1 text-[11px]"
                aria-label="Baud"
              >
                {[9600, 57600, 115200, 230400, 460800, 921600].map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <IconButton label="Reiniciar placa (RTS)" onPress={() => api.serial.reset().catch((e) => toast.error(errorMessage(e)))} isDisabled={!ide.serial.open} placement="top">
                <RotateCcw className="size-3.5" />
              </IconButton>
              <IconButton
                label={ide.serial.open ? "Fechar monitor" : "Abrir monitor"}
                onPress={() => (ide.serial.open ? ide.closeSerial() : ide.openSerial())}
                active={ide.serial.open}
                placement="top"
              >
                {ide.serial.open ? <PlugZap className="size-3.5" /> : <Plug className="size-3.5" />}
              </IconButton>
            </>
          )}
          <IconButton
            label="Limpar"
            placement="top"
            onPress={() => (ide.bottom === "serial" ? ide.clearSerial() : ide.clearOutput())}
          >
            <Eraser className="size-3.5" />
          </IconButton>
        </div>
      </div>
      <Tabs.Panel id="output" className="min-h-0 flex-1 p-0">
        <OutputView />
      </Tabs.Panel>
      <Tabs.Panel id="serial" className="min-h-0 flex-1 p-0">
        <SerialView />
      </Tabs.Panel>
      <Tabs.Panel id="problems" className="min-h-0 flex-1 p-0">
        <ProblemsView />
      </Tabs.Panel>
    </Tabs>
  );
}
