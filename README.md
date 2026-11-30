# Fogu MCU IDE

IDE desktop para escrever firmware em [Fogu](https://fogulang.microaitec.com), compilar e gravar na
**ESP32-2432S028** ("Cheap Yellow Display", CYD). Também funciona com as outras placas do `fogu mcu`.
A IDE trabalha direto com os arquivos e pastas do disco.

- **Backend:** Fogu 0.8.7 ou mais novo, com as libs `desktop` 0.7.0 (janela), `hardware` (monitor serial) e `mcu` 0.9.0 (compilar e gravar). O código de `src/` tem anotações de tipo do Fogu 0.8.7
  (parâmetros, retornos `(T, error)`, constantes), verificadas pelo `fogu check src` e na execução.
- **Frontend:** React, Vite e Tailwind v4, com componentes **HeroUI v3** e **shadcn/ui**, e CodeMirror 6 como editor.

## Executar

```sh
fogu install                 # libs desktop + hardware (fogu.json)
cd web && bun install && cd ..
fogu desktop dev             # janela com hot reload (ou só `fogu .`)
fogu desktop build           # dist/mcu_ide.exe
```

### Toolchains por família

O `fogu mcu` gera Rust `no_std`, então cada família de chip precisa da sua parte do Rust. O painel
**Toolchain** mostra o estado de cada família (a da placa atual aparece primeiro) e tem um botão
**Instalar** para cada uma. Os comandos equivalentes no terminal:

| Família | Placas | Comando |
|---|---|---|
| ESP32 (Xtensa) | esp32-2432s028 (CYD), esp32-devkitc | `cargo install espup --locked` e `espup install --targets esp32` |
| ESP32-C3 | esp32c3-devkitm, esp32c3-supermini | `rustup target add riscv32imc-unknown-none-elf` |
| STM32 | nucleo-f401re/f411re, bluepill, blackpill | `rustup target add thumbv7em-none-eabihf` e `rustup target add thumbv7m-none-eabi` |
| RP2040 | pico | `rustup target add thumbv6m-none-eabi` |
| AVR | uno, nano, nano-old | `rustup toolchain install nightly --component rust-src` (não precisa de avr-gcc) |

O `espup` 0.19 instala o GCC Xtensa em `~/.rustup/toolchains/esp/xtensa-esp-elf/bin` e só grava o
PATH para programas abertos depois dele. A IDE acrescenta essa pasta, a do clang Xtensa e a
`~/.cargo/bin` ao PATH dos comandos que roda, então não é preciso reiniciar o Windows.

## Recursos

| Área | O que faz |
|---|---|
| Explorador | Abre uma pasta de projeto e permite criar, renomear e excluir arquivos e pastas. **Novo projeto** cria `main.fg`, `libs/` e `fogu.json`. |
| Editor | Realce de sintaxe Fogu, autocompletar da API `mcu` (inclui `mcu.ui`, `mcu.wifi`, tela e touch), snippets da CYD (`cyd:display`, `cyd:rgb`, `cyd:button`, `cyd:ldr`) e erros sublinhados na linha. |
| Placas | Lista todas as placas de `fogu mcu boards`, as portas seriais (COM5 é reconhecida como CH340 da CYD) e a pinagem da CYD. A placa e a porta escolhidas ficam salvas. |
| Compilar e gravar | **Verificar** (`fogu check`), **Compilar** (`fogu mcu build`), **Gravar** (`fogu mcu flash`) e **Detectar chip**. A saída aparece em tempo real e os erros vão para a aba Problemas. |
| Monitor serial | Usa `hardware/serial` a 115200 baud. Envia texto e reinicia a placa por RTS. Fecha sozinho antes de gravar e reabre depois. |
| Bibliotecas | **Pacotes Fogu**: o catálogo de `fogulang.microaitec.com/api/libs`. Instala, atualiza e remove pacotes globais ou do projeto (`fogu add` / `fogu remove`).<br>**Minhas libs MCU**: cria, edita (código e `lib.json`), copia (projeto ↔ global) e remove libs. |
| Exemplos | 6 exemplos da IDE sobre **eventos de pino** (filtro *Eventos de pino*) e os 70 da lib `mcu` (0.9.0). Abrem **só para leitura**, direto da lib, que nunca é alterada. **Editar uma cópia** (na faixa acima do editor ou no ícone do exemplo) copia para `exemplos/` do projeto com um nome novo (`nome-2.fg`…), sem sobrescrever nada, e abre a cópia. |

Atalhos: `Ctrl+S` salva, `Ctrl+B` compila, `Ctrl+U` grava e `Ctrl+Shift+P` abre a paleta de comandos.

## Várias janelas e processos

- **Várias janelas:** cada janela publica em `instances/<pid>.json` (na pasta de dados do app) o
  projeto aberto e a porta serial em uso. Antes de gravar, detectar ou abrir o monitor, a janela pede a
  porta à outra janela que a está usando, e a outra fecha o monitor sozinha. Uma janela nova não reabre
  um projeto que já está aberto em outra. A placa e a porta valem para cada janela, e o
  `settings.json` recebe só o que mudou.
- **Sem terminal:** no Windows, os comandos (`fogu mcu …`, `rustup`, `taskkill`) rodam por `wscript.exe`
  com a janela oculta (`util.run`), então nenhuma janela de console aparece por cima da IDE.

## Exemplos de eventos de pino (CYD)

Ficam em `examples/*.fg.txt` e vão embutidos no executável. Abrem só para leitura; **Editar uma cópia**
os copia para o projeto.

| Exemplo | Evento | O que faz |
|---|---|---|
| `pino-01-onclick` | `onClick` | cada clique no BOOT acende/apaga o LED vermelho |
| `pino-02-ondblclick` | `onClick` + `onDblClick({ window })` | clique troca a cor do LED RGB, duplo clique apaga |
| `pino-03-onchange` | `onChange({ debounce })` e `{ interrupt: false }` | GPIO27 (CN1) por interrupção, BOOT amostrado |
| `pino-04-onpress-onrelease` | `onPress` / `onRelease` | mede o toque: curto pisca o verde, longo alterna o azul |
| `pino-05-onedge` | `onEdge("rising" / "falling")` + `mcu.every` | conta bordas no GPIO22 e mostra a frequência |
| `pino-06-oninterrupt` | `onInterrupt({ immediate })`, `pulseCount`, `off` / `on` | pulsos contados na ISR; o BOOT liga/desliga a escuta |

## Libs em Rust e LVGL

No painel **Bibliotecas → Nova biblioteca**, escolha o tipo:

| Tipo | O que cria | Como funciona |
|---|---|---|
| **Fogu** | `libs/<nome>/<nome>.fg` | embutida no código antes de compilar (como antes) |
| **Rust** | `<nome>.fg` com *stubs* + `src/lib.rs` | cada `export fn` cujo corpo começa com `// rust` é implementada em `src/lib.rs` (mesmo nome em snake_case: `setText` → `set_text`; `int` → `i32`, `bool` → `bool`, `str` → `crate::rt::Str`). Crates do crates.io vão em `lib.json` → `deps`, variáveis do cargo em `env` |
| **LVGL** | a lib `lvgl` pronta: stubs, `src/lib.rs` sobre `lvgl-rust-sys` (LVGL 9.6), `lv_conf.h`, exemplo | `lvgl.init`, `label`, `button`, `slider`, `switch`, `bar`, `setText`, `setValue`, `value`, `checked`, `clicked`, `background`, `poll(touch, ms)`; desenha no display do `mcu.display()` e lê o toque do `mcu.touch()` |

Ao compilar ou gravar um programa que importa uma lib Rust, a IDE faz:

1. `fogu mcu build` (gera a crate do firmware no cache do fogu-mcu, com os stubs);
2. `rustbuild.fg` copia a crate para `.build/rust-firmware/`, troca o corpo de cada stub pela chamada
   ao Rust (`lvgl::label(v_x, v_y, v_text)`), acrescenta `mod <lib>;`, as `deps` e o compilador C
   da placa (`CC_<target>`, para crates `-sys` como a do LVGL);
3. o `cargo` compila (mesmo `target/` do cache: só o que mudou);
4. `fogu mcu flash firmware.elf` grava (ou `fogu mcu inspect` confere, ao só compilar).

O LVGL tem partes em C: precisa do GCC da placa (no ESP32, o `xtensa-esp32-elf-gcc` que o `espup`
já instala) e do `libclang` (o `esp-clang` do espup; `LIBCLANG_PATH`). O programa precisa chamar
`mcu.display()` e `mcu.touch()`.

## Libs MCU do usuário

O compilador do firmware só aceita `import mcu from "mcu"`. Para usar suas libs, a IDE **embute** no
código, antes de compilar, cada lib importada. Os nomes de topo da lib ganham o prefixo `<lib>__`, e
`alias.fn(...)` vira `<lib>__fn(...)`. Os erros de compilação apontam o arquivo e a linha originais.

```fogu
import mcu from "mcu"
import tela from "./libs/tela_util/tela_util.fg"   // ou "lib:tela_util" (procura no projeto e depois nas globais)

const d = mcu.display()
tela.titulo(d, "Olá CYD")
```

Cada lib fica em `libs/<nome>/` (no projeto) ou em `~/.fogu/mcu-libs/<nome>/` (global). A pasta tem
`lib.json`, `<nome>.fg`, `README.md` e `examples/`. Só o que tem `export` vira API da lib. No firmware,
parâmetros que não são `int` precisam de tipo: `d: display`, `t: touch`, `p: pin`, `s: str`, `b: bool`.

## Estrutura

```
fogu.json            app desktop (entry: src/main.fg)
src/                 backend Fogu (import/export)
  main.fg            registra os módulos
  workspace.fg       pasta do projeto e arquivos
  boards.fg          placas, portas e exemplos
  mcu.fg             verificar, compilar, gravar, detectar e toolchain
  jobs.fg            tarefas longas com log em tempo real (eventos job.*)
  monitor.fg         monitor serial (hardware/serial)
  libs.fg            catálogo de pacotes e libs MCU do usuário
  settings.fg        configurações (placa, porta, recentes)
  util.fg            utilitários (processos sem janela, caminhos)
  instances.fg       várias janelas: registro e troca de porta serial
  selftest.fg        teste de hardware sem janela (abre COM5 e reinicia a placa)
  selftest_instances.fg  duas "janelas" disputando uma porta (fogu src/selftest_instances.fg dono COM6)
web/                 interface (bun + Vite + React + HeroUI + shadcn)
  src/lib/bundler.ts embute as libs MCU no firmware
  src/lib/fogu-lang.ts  linguagem Fogu para o CodeMirror
  src/state/ide.tsx  estado da IDE
  src/components/ide/   painéis da IDE
```
