import { useEffect } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useIde } from "@/state/ide";

export function CommandPalette() {
  const ide = useIde();
  const open = ide.paletteOpen;
  const setOpen = ide.setPaletteOpen;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setOpen(true);
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        ide.save();
      } else if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        ide.run("build");
      } else if (mod && e.key.toLowerCase() === "u") {
        e.preventDefault();
        ide.run("flash");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ide, setOpen]);

  const go = (fn: () => unknown) => () => {
    setOpen(false);
    setTimeout(fn, 10);
  };

  const fileItems: { path: string; label: string }[] = [];
  const walk = (nodes: NonNullable<typeof ide.tree>["children"], prefix: string) => {
    for (const n of nodes) {
      if (n.dir) walk(n.children ?? [], `${prefix}${n.name}/`);
      else fileItems.push({ path: n.path, label: prefix + n.name });
    }
  };
  if (ide.tree) walk(ide.tree.children, "");

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Paleta de comandos" description="Ações, placas e arquivos">
      <Command loop>
      <CommandInput placeholder="Digite um comando, placa ou arquivo…" />
      <CommandList>
        <CommandEmpty>Nada encontrado.</CommandEmpty>
        <CommandGroup heading="Ações">
          <CommandItem onSelect={go(() => ide.run("check"))}>Verificar sintaxe</CommandItem>
          <CommandItem onSelect={go(() => ide.run("build"))}>
            Compilar <CommandShortcut>Ctrl+B</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={go(() => ide.run("flash"))}>
            Gravar na placa <CommandShortcut>Ctrl+U</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={go(() => ide.run("detect"))}>Detectar chip</CommandItem>
          <CommandItem onSelect={go(() => (ide.serial.open ? ide.closeSerial() : ide.openSerial()))}>
            {ide.serial.open ? "Fechar" : "Abrir"} monitor serial
          </CommandItem>
          <CommandItem onSelect={go(() => ide.save())}>
            Salvar <CommandShortcut>Ctrl+S</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={go(() => ide.newProject())}>Novo projeto…</CommandItem>
          <CommandItem onSelect={go(() => ide.openFolder())}>Abrir pasta…</CommandItem>
          <CommandItem onSelect={go(() => ide.setSide("libs"))}>Gerenciar bibliotecas</CommandItem>
          <CommandItem onSelect={go(() => ide.setSide("boards"))}>Ver placas disponíveis</CommandItem>
          <CommandItem onSelect={go(() => ide.setSide("examples"))}>Ver exemplos</CommandItem>
          <CommandItem onSelect={go(() => ide.setSide("explorer"))}>Explorador de arquivos</CommandItem>
          <CommandItem onSelect={go(() => ide.setSide("toolchain"))}>Toolchain ESP32</CommandItem>
        </CommandGroup>
        {["ESP32", "RP2040", "STM32", "AVR"].map((fam) => (
          <CommandGroup key={fam} heading={`Placas ${fam}`}>
            {ide.boards
              .filter((b) => b.family === fam)
              .map((b) => (
                <CommandItem key={b.id} value={`placa ${b.id} ${b.chip}`} onSelect={go(() => ide.updateSettings({ board: b.id }))}>
                  {b.id} <span className="text-muted-foreground">— {b.chip}</span>
                </CommandItem>
              ))}
          </CommandGroup>
        ))}
        {fileItems.length > 0 && (
          <CommandGroup heading="Arquivos">
            {fileItems.slice(0, 300).map((f) => (
              <CommandItem key={f.path} value={`arquivo ${f.label}`} onSelect={go(() => ide.openFile(f.path))}>
                {f.label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
