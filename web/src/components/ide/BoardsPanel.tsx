import { Button, Card, Chip } from "@heroui/react";
import { Check, Cpu, Plug, RefreshCw, Usb, Wifi } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Board } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";
import { IconButton, PanelHeader } from "./Tip";

const FAMILY_COLOR: Record<string, "accent" | "success" | "warning" | "default"> = {
  ESP32: "accent",
  RP2040: "success",
  STM32: "warning",
  AVR: "default",
};

const FAMILY_LABEL: Record<string, string> = {
  ESP32: "ESP32 · Espressif",
  RP2040: "RP2040 · Raspberry Pi",
  STM32: "STM32 · ST",
  AVR: "AVR · Arduino",
};

/** Pinagem da ESP32-2432S028 ("Cheap Yellow Display"). */
const CYD_PINS: [string, string][] = [
  ["Tela ILI9341 320×240", "SCK 14 · MOSI 13 · MISO 12 · CS 15 · DC 2 · BL 21"],
  ["Touch XPT2046", "CLK 25 · MOSI 32 · MISO 39 · CS 33 · IRQ 36"],
  ["LED RGB (ativo baixo)", "R 4 · G 16 · B 17 — mcu.led() = vermelho"],
  ["Botão BOOT", "GPIO0 — mcu.button()"],
  ["Sensor de luz (LDR)", "GPIO34 (ADC)"],
  ["Alto-falante", "GPIO26"],
  ["microSD (VSPI)", "SCK 18 · MISO 19 · MOSI 23 · CS 5"],
  ["Livres (CN1/P3)", "GPIO22 · GPIO27 · GPIO35 (só entrada)"],
  ["Console", "UART0 via CH340 · 115200 8N1"],
];

function BoardCard({ b, selected, onUse }: { b: Board; selected: boolean; onUse: () => void }) {
  const [open, setOpen] = useState(selected);
  return (
    <Card
      variant={selected ? "secondary" : "transparent"}
      className={cn("gap-2 p-3 transition-colors", selected ? "ring-1 ring-accent/60" : "hover:bg-surface")}
    >
      <button type="button" className="flex w-full items-start gap-2 text-left" onClick={() => setOpen(!open)}>
        <Cpu className={cn("mt-0.5 size-4 shrink-0", selected ? "text-accent" : "text-muted")} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium">{b.id}</span>
            {selected && <Check className="size-3.5 text-accent" />}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <Chip size="sm" variant="soft" color={FAMILY_COLOR[b.family] ?? "default"}>
              {b.chip}
            </Chip>
            {b.network && (
              <Chip size="sm" variant="soft" color="default">
                <Wifi className="size-3" /> Wi-Fi/BLE
              </Chip>
            )}
            {b.id.startsWith("esp32-2432s028") && (
              <Chip size="sm" variant="soft" color="success">
                tela + touch
              </Chip>
            )}
          </div>
        </div>
      </button>
      {open && (
        <div className="space-y-1.5 pl-6 text-[12px] text-muted">
          <div className="grid grid-cols-[70px_1fr] gap-x-2 gap-y-0.5">
            <span>LED</span>
            <span className="text-foreground/85">{b.led}</span>
            <span>Botão</span>
            <span className="text-foreground/85">{b.button}</span>
            <span>Console</span>
            <span className="text-foreground/85">{b.console}</span>
            <span>Gravação</span>
            <span className="text-foreground/85">{b.flash}</span>
          </div>
          {b.description && <p className="leading-relaxed">{b.description}</p>}
          {!selected && (
            <Button size="sm" variant="secondary" onPress={onUse} className="mt-1">
              Usar esta placa
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export function BoardsPanel() {
  const ide = useIde();
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const ql = q.toLowerCase();
    const list = ide.boards.filter(
      (b) => !ql || b.id.includes(ql) || b.chip.toLowerCase().includes(ql) || b.description.toLowerCase().includes(ql),
    );
    const order = ["ESP32", "RP2040", "STM32", "AVR"];
    const map = new Map<string, Board[]>();
    for (const b of list) map.set(b.family, [...(map.get(b.family) ?? []), b]);
    return [...map.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [ide.boards, q]);
  const isCyd = ide.board.startsWith("esp32-2432s028");

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={`Placas (${ide.boards.length})`}>
        <IconButton label="Atualizar portas" onPress={ide.refreshPorts}>
          <RefreshCw className="size-3.5" />
        </IconButton>
      </PanelHeader>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 p-3">
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Portas conectadas</h3>
            {ide.ports.length === 0 && <p className="text-[12px] text-muted">Nenhuma porta serial encontrada.</p>}
            {ide.ports.map((p) => (
              <button
                type="button"
                key={p.name}
                onClick={() => ide.updateSettings({ port: p.name })}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left hover:bg-surface",
                  ide.port === p.name && "border-accent/60 bg-accent-soft",
                )}
              >
                <Usb className={cn("size-4 shrink-0", p.board ? "text-success" : "text-muted")} />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium">{p.name}</div>
                  <div className="truncate text-[11px] text-muted">{p.hint ?? p.label}</div>
                </div>
                {ide.port === p.name && <Check className="ml-auto size-4 text-accent" />}
              </button>
            ))}
            <Button size="sm" variant="ghost" onPress={() => ide.run("detect")} className="w-full">
              <Plug className="size-3.5" /> Detectar chip em {ide.port}
            </Button>
          </section>

          {isCyd && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Pinagem da CYD</h3>
              <div className="space-y-1.5 rounded-lg border bg-surface/60 p-2.5">
                {CYD_PINS.map(([k, v]) => (
                  <div key={k} className="text-[12px]">
                    <div className="font-medium text-foreground/90">{k}</div>
                    <div className="text-muted">{v}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <Input placeholder="Filtrar placas…" value={q} onChange={(e) => setQ(e.target.value)} className="h-8" />
          {groups.map(([family, list]) => (
            <section key={family} className="space-y-1.5">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {FAMILY_LABEL[family] ?? family} · {list.length}
              </h3>
              {list.map((b) => (
                <BoardCard key={b.id} b={b} selected={b.id === ide.board} onUse={() => ide.updateSettings({ board: b.id })} />
              ))}
            </section>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
