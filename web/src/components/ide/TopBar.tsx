import { Button, Header, ListBox, Select, Spinner } from "@heroui/react";
import {
  CircleCheck,
  Cpu,
  Flame,
  FolderOpen,
  FolderPlus,
  Hammer,
  Plug,
  PlugZap,
  RefreshCw,
  Save,
  Search,
  Square,
  Upload,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { basename } from "@/lib/api";
import { useIde } from "@/state/ide";
import { IconButton } from "./Tip";

function MenuButton({ label }: { label: string }) {
  return (
    <DropdownMenuTrigger className="rounded-md px-2 py-1 text-[13px] text-foreground/80 outline-none hover:bg-default data-[state=open]:bg-default">
      {label}
    </DropdownMenuTrigger>
  );
}

export function TopBar() {
  const ide = useIde();
  const busy = ide.job !== null;
  const familyOrder = ["ESP32", "RP2040", "STM32", "AVR"];
  const familyLabel: Record<string, string> = {
    ESP32: "ESP32 · Espressif",
    RP2040: "RP2040 · Raspberry Pi",
    STM32: "STM32 · ST",
    AVR: "AVR · Arduino",
  };
  const rank = (f: string) => (familyOrder.includes(f) ? familyOrder.indexOf(f) : 99);
  const families = [...new Set(ide.boards.map((b) => b.family))].sort((a, b) => rank(a) - rank(b));
  const portNames = new Set(ide.ports.map((p) => p.name));
  const portItems = [...ide.ports];
  if (ide.port && !portNames.has(ide.port)) portItems.unshift({ name: ide.port, label: "não conectada", board: false });

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-activity px-2">
      <div className="flex items-center gap-1.5 pr-2 pl-1">
        <Flame className="size-5 text-accent" />
        <span className="text-sm font-semibold tracking-tight">Fogu MCU</span>
      </div>

      <nav className="flex items-center">
        <DropdownMenu>
          <MenuButton label="Arquivo" />
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuItem onSelect={() => ide.newProject()}>
              <FolderPlus /> Novo projeto…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.openFolder()}>
              <FolderOpen /> Abrir pasta…
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Recentes</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-80">
                {(ide.settings?.recent ?? []).length === 0 && (
                  <DropdownMenuItem disabled>Nenhuma pasta recente</DropdownMenuItem>
                )}
                {(ide.settings?.recent ?? []).map((r) => (
                  <DropdownMenuItem key={r} onSelect={() => ide.openFolder(r)}>
                    <span className="truncate" title={r}>
                      {basename(r)} <span className="text-muted-foreground">— {r}</span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => ide.save()} disabled={!ide.active}>
              <Save /> Salvar <DropdownMenuShortcut>Ctrl+S</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.saveAll()} disabled={ide.dirty.size === 0}>
              Salvar tudo
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <MenuButton label="Placa" />
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>{ide.board}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => ide.run("check")}>
              <CircleCheck /> Verificar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.run("build")}>
              <Hammer /> Compilar <DropdownMenuShortcut>Ctrl+B</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.run("flash")}>
              <Upload /> Gravar na placa <DropdownMenuShortcut>Ctrl+U</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => ide.run("detect")}>
              <Cpu /> Detectar chip (bootloader)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.refreshPorts()}>
              <RefreshCw /> Atualizar portas
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.setSide("boards")}>Ver todas as placas</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <MenuButton label="Ferramentas" />
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuItem onSelect={() => ide.setPaletteOpen(true)}>
              <Search /> Paleta de comandos <DropdownMenuShortcut>Ctrl+Shift+P</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.setSide("libs")}>Gerenciar bibliotecas</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ide.setSide("toolchain")}>Toolchain ESP32</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <Select
          aria-label="Placa"
          className="w-60"
          value={ide.board}
          onChange={(k) => k && ide.updateSettings({ board: String(k) })}
        >
          <Select.Trigger className="h-8 min-h-8 gap-1.5">
            <Cpu className="size-3.5 shrink-0 text-accent" />
            <Select.Value className="truncate text-xs" />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover className="max-h-96 min-w-80">
            <ListBox>
              {families.map((fam) => (
                <ListBox.Section key={fam}>
                  <Header className="px-2 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-accent uppercase">
                    {familyLabel[fam] ?? fam} · {ide.boards.filter((b) => b.family === fam).length}
                  </Header>
                  {ide.boards
                    .filter((b) => b.family === fam)
                    .map((b) => (
                      <ListBox.Item key={b.id} id={b.id} textValue={b.id}>
                        <div className="flex flex-col">
                          <span className="text-xs font-medium">{b.id}</span>
                          <span className="text-[11px] text-muted">
                            {b.chip} · {b.family}
                          </span>
                        </div>
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                </ListBox.Section>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>

        <Select
          aria-label="Porta serial"
          className="w-36"
          value={ide.port}
          onChange={(k) => k && ide.updateSettings({ port: String(k) })}
          onOpenChange={(open) => open && ide.refreshPorts()}
        >
          <Select.Trigger className="h-8 min-h-8 gap-1.5">
            <Plug className="size-3.5 shrink-0 text-muted" />
            <Select.Value className="truncate text-xs" />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover className="min-w-72">
            <ListBox>
              {portItems.map((p) => (
                <ListBox.Item key={p.name} id={p.name} textValue={p.name}>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">{p.name}</span>
                    <span className="text-[11px] text-muted">{p.hint ?? p.label ?? ""}</span>
                  </div>
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>

        <div className="mx-1 h-6 w-px bg-separator" />

        <IconButton label="Verificar sintaxe" onPress={() => ide.run("check")} isDisabled={busy}>
          <CircleCheck className="size-4" />
        </IconButton>
        <IconButton label="Compilar (Ctrl+B)" onPress={() => ide.run("build")} isDisabled={busy}>
          <Hammer className="size-4" />
        </IconButton>
        <Button size="sm" variant="primary" onPress={() => ide.run("flash")} isDisabled={busy} className="h-8">
          {busy && ide.job?.kind === "flash" ? <Spinner size="sm" color="current" /> : <Upload className="size-4" />}
          Gravar
        </Button>
        {busy && (
          <IconButton label="Interromper tarefa" onPress={ide.cancelJob} variant="danger-soft">
            <Square className="size-3.5" />
          </IconButton>
        )}
        <IconButton
          label={ide.serial.open ? `Fechar monitor (${ide.serial.port})` : `Abrir monitor serial (${ide.port})`}
          onPress={() => (ide.serial.open ? ide.closeSerial() : ide.openSerial())}
          active={ide.serial.open}
        >
          {ide.serial.open ? <PlugZap className="size-4" /> : <Plug className="size-4" />}
        </IconButton>
      </div>
    </header>
  );
}
