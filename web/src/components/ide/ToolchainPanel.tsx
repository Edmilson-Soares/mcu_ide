import { Button, Card, Chip, Spinner } from "@heroui/react";
import { CheckCircle2, CircleAlert, Download, RefreshCw } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { type ToolchainFamily, toolchainFamily } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useIde } from "@/state/ide";
import { IconButton, PanelHeader } from "./Tip";

function Item({ ok, name }: { ok: boolean; name: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[12px]">
      {ok ? (
        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
      ) : (
        <CircleAlert className="size-3.5 shrink-0 text-warning" />
      )}
      <span className={ok ? "text-foreground/85" : "text-foreground"}>{name}</span>
    </div>
  );
}

function FamilyCard({ f, current, busy, onInstall }: { f: ToolchainFamily; current: boolean; busy: boolean; onInstall: () => void }) {
  return (
    <Card variant="secondary" className={cn("gap-2 p-3", current && "ring-1 ring-accent/60")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] font-semibold">{f.label}</span>
            {current && (
              <Chip size="sm" variant="soft" color="accent">
                placa atual
              </Chip>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-muted">{f.boards}</p>
        </div>
        <Chip size="sm" variant="soft" color={f.ok ? "success" : "warning"}>
          {f.ok ? "pronta" : "incompleta"}
        </Chip>
      </div>
      <div className="space-y-1">
        {f.items.map((it) => (
          <Item key={it.name} ok={it.ok} name={it.name} />
        ))}
      </div>
      {!f.ok && (
        <>
          <pre className="terminal rounded-md bg-editor p-2 text-[11px]">{f.commands.join("\n")}</pre>
          <Button size="sm" variant={current ? "primary" : "secondary"} onPress={onInstall} isDisabled={busy}>
            {busy ? <Spinner size="sm" color="current" /> : <Download className="size-4" />}
            Instalar
          </Button>
        </>
      )}
    </Card>
  );
}

export function ToolchainPanel() {
  const ide = useIde();
  const t = ide.toolchain;
  const busy = ide.job !== null;
  const current = toolchainFamily(ide.boardInfo);
  const families = [...(t?.families ?? [])].sort((a, b) => (a.id === current ? -1 : b.id === current ? 1 : 0));
  const missing = families.filter((f) => !f.ok);

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title="Toolchain">
        <IconButton label="Verificar novamente" onPress={ide.refreshToolchain}>
          <RefreshCw className="size-3.5" />
        </IconButton>
      </PanelHeader>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 p-3">
          <Card variant="secondary" className="gap-1.5 p-3">
            <Item ok name={`Fogu ${ide.info?.fogu ?? ""}`} />
            <Item ok={!!t?.cargo} name={t?.cargo ? "Rust (rustup + cargo)" : "Rust ausente — instale em https://rustup.rs"} />
          </Card>

          {!t && (
            <div className="flex items-center gap-2 text-[12px] text-muted">
              <Spinner size="sm" /> verificando…
            </div>
          )}

          {families.map((f) => (
            <FamilyCard
              key={f.id}
              f={f}
              current={f.id === current}
              busy={busy}
              onInstall={() => ide.installToolchain(f.id)}
            />
          ))}

          {missing.length > 1 && (
            <Button size="sm" variant="ghost" className="w-full" onPress={() => ide.installToolchain()} isDisabled={busy}>
              <Download className="size-4" /> Instalar tudo o que falta ({missing.length} famílias)
            </Button>
          )}

          <p className="text-[11px] leading-relaxed text-muted">
            O <code>fogu mcu</code> gera Rust <code>no_std</code>: STM32, RP2040 e ESP32-C3 usam alvos do Rust estável
            (<code>rustup target add</code>); AVR usa o nightly com <code>rust-src</code> (sem avr-gcc); ESP32 clássico
            (Xtensa, CYD) usa a toolchain <code>esp</code> do espup. A gravação não precisa de esptool, avrdude nem
            stm32flash.
          </p>
        </div>
      </ScrollArea>
    </div>
  );
}
