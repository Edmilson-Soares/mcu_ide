// Linguagem Fogu no CodeMirror: realce, autocompletar da API `mcu` e snippets
// para a ESP32-2432S028 (CYD).
import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  snippetCompletion,
} from "@codemirror/autocomplete";
import { HighlightStyle, StreamLanguage, type StreamParser, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

const KEYWORDS = new Set(
  "let const fn return if else for in loop while break continue match import from export struct new this fg select chan as".split(
    " ",
  ),
);
const ATOMS = new Set(["true", "false", "nil"]);
// Fogu 0.7.4 / mcu 0.7: números com tamanho (int8…uint32, byte, rune) e char
const TYPES = new Set(["int", "float", "str", "bool", "bytes", "any", "void", "char", "int8", "int16", "int32", "uint8", "uint16", "uint32", "uint", "byte", "rune"]);
const BUILTINS = new Set(["print", "len", "typeof", "error", "str", "int", "float", "bool", "mcu", "char", "int8", "int16", "int32", "uint8", "uint16", "uint32", "byte", "rune"]);

interface State {
  inTemplate: boolean;
  inComment: boolean;
  tplDepth: number;
}

const parser: StreamParser<State> = {
  name: "fogu",
  startState: () => ({ inTemplate: false, inComment: false, tplDepth: 0 }),
  token(stream, state) {
    if (state.inComment) {
      if (stream.skipTo("*/")) {
        stream.next();
        stream.next();
        state.inComment = false;
      } else stream.skipToEnd();
      return "comment";
    }
    if (state.inTemplate) {
      while (!stream.eol()) {
        const c = stream.next();
        if (c === "\\") {
          stream.next();
          continue;
        }
        if (c === "`") {
          state.inTemplate = false;
          return "string";
        }
        if (c === "$" && stream.peek() === "{") {
          stream.backUp(1);
          if (stream.pos > stream.start) return "string";
          stream.next();
          stream.next();
          state.inTemplate = false;
          state.tplDepth = 1;
          return "meta";
        }
      }
      return "string";
    }
    if (state.tplDepth > 0) {
      if (stream.peek() === "{") state.tplDepth++;
      if (stream.peek() === "}") {
        state.tplDepth--;
        if (state.tplDepth === 0) {
          stream.next();
          state.inTemplate = true;
          return "meta";
        }
      }
    }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match("/*")) {
      state.inComment = true;
      return "comment";
    }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") {
      stream.next();
      let esc = false;
      while (!stream.eol()) {
        const c = stream.next();
        if (c === ch && !esc) break;
        esc = !esc && c === "\\";
      }
      return "string";
    }
    if (ch === "`") {
      stream.next();
      state.inTemplate = true;
      return "string";
    }
    if (stream.match(/^0x[0-9a-fA-F_]+/) || stream.match(/^0b[01_]+/)) return "number";
    if (stream.match(/^\d[\d_]*(\.\d+)?(ms|us|s|m|h)\b/)) return "unit";
    if (stream.match(/^\d[\d_]*(\.\d+)?/)) return "number";
    if (stream.match(/^[A-Za-z_]\w*/)) {
      const w = stream.current();
      if (KEYWORDS.has(w)) return "keyword";
      if (ATOMS.has(w)) return "atom";
      if (TYPES.has(w)) return "typeName";
      if (stream.match(/^\s*\(/, false)) return BUILTINS.has(w) ? "builtin" : "function";
      if (BUILTINS.has(w)) return "builtin";
      if (/^[A-Z][A-Z0-9_]+$/.test(w)) return "constant";
      return "variableName";
    }
    if (stream.match(/^(=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.|<-|\.\.|[-+*/%]=?)/)) return "operator";
    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: "//", block: { open: "/*", close: "*/" } },
    closeBrackets: { brackets: ["(", "[", "{", '"', "`"] },
    indentOnInput: /^\s*[}\]]$/,
  },
  tokenTable: {
    unit: t.unit,
    constant: t.constant(t.variableName),
    builtin: t.standard(t.variableName),
    function: t.function(t.variableName),
  },
};

export const foguLanguage = StreamLanguage.define(parser);

export const foguHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: t.keyword, color: "#ff8a4c", fontWeight: "500" },
    { tag: [t.atom, t.bool], color: "#f472b6" },
    { tag: t.number, color: "#fbbf24" },
    { tag: t.unit, color: "#facc15", fontWeight: "500" },
    { tag: t.string, color: "#a5e075" },
    { tag: t.meta, color: "#ff8a4c" },
    { tag: t.comment, color: "#6b7280", fontStyle: "italic" },
    { tag: t.typeName, color: "#38bdf8" },
    { tag: t.standard(t.variableName), color: "#c084fc" },
    { tag: t.function(t.variableName), color: "#60a5fa" },
    { tag: t.constant(t.variableName), color: "#fca5a5" },
    { tag: t.operator, color: "#94a3b8" },
    { tag: t.variableName, color: "#e5e7eb" },
  ]),
);

// ---------- API mcu (para autocompletar) ----------

type Api = [label: string, detail: string, info?: string];

const MCU: Api[] = [
  ["pin", '("GPIO4")', "Um pino pelo nome: .output() .input() .inputPullUp() .high() .low() .toggle() .read()"],
  ["led", "()", "LED da placa (CYD: vermelho, GPIO4, ativo em nível baixo)"],
  ["button", "()", "Botão da placa (CYD: BOOT, GPIO0)"],
  ["delay", "(500ms)", "Espera uma duração"],
  ["delayMs", "(n)", "Espera n milissegundos"],
  ["delayUs", "(n)", "Espera n microssegundos"],
  ["millis", "()", "Milissegundos desde o boot"],
  ["micros", "()", "Microssegundos desde o boot"],
  ["elapsed", "(since)", "Tempo desde um instante"],
  ["every", "(1s, h)", "Chama h periodicamente"],
  ["timer", "(period, h, { oneShot })", "Timer de software"],
  ["poll", "()", "Processa eventos pendentes"],
  ["pwm", "(pin, { freq: 1000 })", ".duty(0..100) .dutyFine(0..10000) .off()"],
  ["adc", "(pin)", ".read() .millivolts() — ESP32: GPIO32–39 (CYD: LDR no GPIO34)"],
  ["analog", "(pin, { samples })", "Leitura analógica com eventos onChange/onAbove/onBelow"],
  ["i2c", "({ sda, scl, freq })", ".write .read .writeRead .probe"],
  ["spi", "({ sck, mosi, miso, freq })", "SPI2 (livre na CYD) .transfer .write .read"],
  ["uart", "(2, { tx, rx, baud })", "CYD: UART2 TX GPIO22 / RX GPIO27 (CN1)"],
  ["serial", "", "Console 115200 8N1: .print .read .readLine .available .onReceive"],
  ["display", "({ rotation })", "TFT ILI9341 320x240 da CYD: fill pixel rect fillRect line circle fillCircle text width height backlight"],
  ["touch", "()", "Touch XPT2046 da CYD: touched() x() y() onTouch onRelease"],
  ["rgb", "(r, g, b)", "Cor RGB565"],
  ["ui", "", "Widgets: button toggle checkbox radio slider stepper progress label input select list tabs panel dialog show theme"],
  ["wifi", "", "connect(ssid, senha) accessPoint ip scan"],
  ["http", "", "serve(port, (req) => …) get post"],
  ["mqtt", "", 'connect("mqtt://host:1883") subscribe publish'],
  ["websocket", "", "listen connect"],
  ["net", "", "tcpConnect tcpListen udpBind"],
  ["espnow", "", "start({ channel })"],
  ["sd", "()", "Cartão microSD (CYD: VSPI 18/19/23, CS 5)"],
  ["fs", "", "Arquivos na flash"],
  ["storage", "", "Chave/valor na flash"],
  ["task", "(fn, { stack })", "Tarefa (RTOS)"],
  ["spawn", "(fn)", "Roda no outro núcleo"],
  ["channel", "(n)", "Canal entre tarefas"],
  ["atomic", "(v)", "Valor atômico"],
  ["mutex", "()", "Exclusão mútua"],
  ["yield", "()", "Cede a CPU"],
  ["bytes", "(n)", "Buffer de bytes"],
  ["crc16", "(bytes)", "CRC16 Modbus"],
  ["watchdog", "", "Watchdog"],
  ["deepSleep", "(dur)", "Sono profundo"],
  ["resetReason", "()", "Motivo do último reset"],
  ["reset", "()", "Reinicia a placa"],
  ["ble", "", "Bluetooth LE: advertise scan"],
  ["rfid", "", "mfrc522 / pn532"],
  ["lora", "({ cs, reset, dio0 })", "SX1276/SX1278"],
];

const MEMBERS: Record<string, Api[]> = {
  ui: [
    ["button", '({ x, y, text, onClick: () => { } })'],
    ["toggle", '({ x, y, text, onChange: (on: bool) => { } })'],
    ["checkbox", '({ x, y, text, onChange })'],
    ["radio", '({ text, group: 1, onChange })'],
    ["slider", "({ x, y, w, min, max, value, onChange: (v) => { } })"],
    ["stepper", "({ x, y, min, max, value, onChange })"],
    ["progress", "({ x, y, w, value })"],
    ["label", '({ x, y, text, size })'],
    ["input", '({ x, y, w, text, numeric, onSubmit: (s) => { } })'],
    ["select", '({ x, y, w, items: "A|B|C", onChange: (k) => { } })'],
    ["list", '({ x, y, w, rows, items: "A|B|C" })'],
    ["tabs", '({ items: "Home|Config", onChange })'],
    ["panel", '({ x, y, w, h, dir: "row" })'],
    ["dialog", '({ text, ok, cancel, onClose: (ok: bool) => { } })'],
    ["show", "(n)"],
    ["screen", "()"],
    ["theme", "({ bg, fg, accent, size })"],
  ],
  wifi: [
    ["connect", '("ssid", "senha", { timeout: 15s })'],
    ["accessPoint", '("nome", "senha")'],
    ["ip", "()"],
    ["scan", "()"],
  ],
  http: [
    ["serve", "(80, (req) => { })"],
    ["get", '("http://…")'],
    ["post", '("http://…", body)'],
  ],
  mqtt: [["connect", '("mqtt://host:1883", { })']],
  serial: [
    ["print", "(…)"],
    ["read", "()"],
    ["readLine", "()"],
    ["available", "()"],
    ["flush", "()"],
    ["onReceive", "(h)"],
  ],
};

// métodos de objetos comuns (pinos, display, touch, widgets) após "x."
const OBJECT_METHODS: Api[] = [
  ["output", "()", "pino"],
  ["input", "()", "pino"],
  ["inputPullUp", "()", "pino"],
  ["inputPullDown", "()", "pino"],
  ["high", "()", "pino"],
  ["low", "()", "pino"],
  ["toggle", "()", "pino"],
  ["write", "(b)", "pino / uart"],
  ["read", "()", "pino / adc"],
  ["onPress", "(h)", "pino (30 ms de debounce)"],
  ["onRelease", "(h)", "pino / touch"],
  ["onEdge", '("rising", h)', "pino"],
  ["onInterrupt", '("falling", h)', "pino"],
  ["onChange", "(h, { interrupt: true, debounce: 5ms })", "pino (mcu 0.7): qualquer mudança de nível"],
  ["onClick", "(h, { debounce: 20ms })", "pino (mcu 0.7): clique (pressionar e soltar)"],
  ["onDblClick", "(h, { window: 400ms })", "pino (mcu 0.7): duplo clique"],
  ["code", "()", "str (0.7.4): código do 1º caractere"],
  ["duty", "(0..100)", "pwm"],
  ["millivolts", "()", "adc"],
  ["fill", "(cor)", "display"],
  ["pixel", "(x, y, cor)", "display"],
  ["rect", "(x, y, w, h, cor)", "display"],
  ["fillRect", "(x, y, w, h, cor)", "display"],
  ["line", "(x1, y1, x2, y2, cor)", "display"],
  ["circle", "(x, y, r, cor)", "display"],
  ["fillCircle", "(x, y, r, cor)", "display"],
  ["text", '(x, y, "texto", cor, { size: 2 })', "display"],
  ["width", "()", "display"],
  ["height", "()", "display"],
  ["backlight", "(true)", "display"],
  ["touched", "()", "touch"],
  ["x", "()", "touch"],
  ["y", "()", "touch"],
  ["onTouch", "(h)", "touch"],
  ["setText", '("…")', "widget"],
  ["setValue", "(v)", "widget"],
  ["onClick", "(h)", "widget"],
  ["onChange", "(h)", "widget"],
  ["value", "()", "widget"],
  ["open", "()", "dialog"],
];

const SNIPPETS: Completion[] = [
  snippetCompletion("import mcu from \"mcu\"\n${}", { label: "import mcu", detail: "módulo da placa", type: "keyword" }),
  snippetCompletion("loop {\n\t${}\n\tmcu.delay(${100ms})\n}", { label: "loop", detail: "laço infinito", type: "keyword" }),
  snippetCompletion("for ${i} in 0..${10} {\n\t${}\n}", { label: "for", detail: "for i in 0..n", type: "keyword" }),
  snippetCompletion("if ${cond} {\n\t${}\n}", { label: "if", type: "keyword" }),
  snippetCompletion("fn ${nome}(${}) {\n\t\n}", { label: "fn", detail: "função", type: "keyword" }),
  snippetCompletion("print(`${texto} \\${${valor}}`)", { label: "print", detail: "console serial", type: "function" }),
  snippetCompletion(
    "const d = mcu.display()                 // 320 x 240, paisagem\nconst t = mcu.touch()\nd.fill(mcu.rgb(0, 0, 0))\nd.text(10, 10, \"${Olá, CYD!}\", mcu.rgb(255, 255, 255), { size: 2 })\n",
    { label: "cyd:display", detail: "tela + touch da ESP32-2432S028", type: "text" },
  ),
  snippetCompletion(
    "const red = mcu.pin(\"GPIO4\").output()\nconst green = mcu.pin(\"GPIO16\").output()\nconst blue = mcu.pin(\"GPIO17\").output()\nred.high()   // ativo em nível baixo: high = apagado\ngreen.high()\nblue.high()\n",
    { label: "cyd:rgb", detail: "LED RGB da CYD (4/16/17)", type: "text" },
  ),
  snippetCompletion(
    "mcu.ui.button({ x: ${10}, y: ${40}, text: \"${Botão}\", onClick: () => {\n\t${}\n} })",
    { label: "cyd:button", detail: "botão touch (mcu.ui)", type: "text" },
  ),
  snippetCompletion(
    "const ldr = mcu.adc(mcu.pin(\"GPIO34\"))\nprint(`luz: \\${ldr.read()}`)\n",
    { label: "cyd:ldr", detail: "sensor de luz (GPIO34)", type: "text" },
  ),
  snippetCompletion(
    "const CLICKED = 1 << 0\nconst DOUBLE = 1 << 1\nlet flags = 0\nlet clicks: uint16 = 0\nconst button = mcu.button()\nbutton.onClick(() => { clicks = uint16(clicks + 1); flags |= CLICKED })\nbutton.onDblClick(() => { flags |= DOUBLE }, { window: 350ms })\nloop {\n\tif flags & CLICKED != 0 { print(`clique \\${clicks}`); flags &= ~CLICKED }\n\tif flags & DOUBLE != 0 { print(\"duplo clique\"); flags &= ~DOUBLE }\n\tmcu.delay(${20ms})\n}\n",
    { label: "button:gestures", detail: "clique/duplo clique com flags em bits (mcu 0.7)", type: "text" },
  ),
  snippetCompletion(
    "mcu.wifi.connect(\"${ssid}\", \"${senha}\", { timeout: 15s })\nprint(`IP: \\${mcu.wifi.ip()}`)\n",
    { label: "wifi:connect", detail: "conectar ao Wi-Fi", type: "text" },
  ),
  snippetCompletion(
    "mcu.http.serve(80, (req) => {\n\treturn \"${Olá da CYD!}\"\n})\n",
    { label: "http:serve", detail: "servidor HTTP", type: "text" },
  ),
];

function apiToCompletion(a: Api, type = "function"): Completion {
  return { label: a[0], detail: a[1], info: a[2], type: a[1] === "" ? "namespace" : type };
}

/** exports de libs por alias (preenchido pela IDE). */
export type LibExports = Record<string, string[]>;

export function foguCompletions(getLibExports: () => LibExports) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const member = ctx.matchBefore(/[A-Za-z_][\w.]*\.\w*$/);
    if (member) {
      const text = member.text;
      const dot = text.lastIndexOf(".");
      const objPath = text.slice(0, dot);
      const from = member.from + dot + 1;
      const parts = objPath.split(".");
      let options: Completion[];
      const libs = getLibExports();
      if (parts.length === 1 && parts[0] === "mcu") options = MCU.map((a) => apiToCompletion(a));
      else if (parts.length === 2 && parts[0] === "mcu" && MEMBERS[parts[1]])
        options = MEMBERS[parts[1]].map((a) => apiToCompletion(a, "method"));
      else if (parts.length === 1 && libs[parts[0]])
        options = libs[parts[0]].map((n) => ({ label: n, type: "function", detail: `lib ${parts[0]}` }));
      else options = OBJECT_METHODS.map((a) => ({ label: a[0], detail: a[1], info: a[2], type: "method" }));
      return { from, options, validFor: /^\w*$/ };
    }
    const word = ctx.matchBefore(/[\w:]*/);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    const kw: Completion[] = [...KEYWORDS, ...ATOMS].map((k) => ({ label: k, type: "keyword" }));
    const types: Completion[] = [...TYPES].map((k) => ({ label: k, type: "type" }));
    const libs = Object.keys(getLibExports()).map((k) => ({ label: k, type: "namespace", detail: "lib" }));
    return {
      from: word.from,
      options: [...SNIPPETS, { label: "mcu", type: "namespace", detail: "placa" }, ...libs, ...kw, ...types],
      validFor: /^[\w:]*$/,
    };
  };
}

/** Lista os nomes exportados de um arquivo de lib. */
export function exportsOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^export\s+(?:fn|const|let|struct)\s+([A-Za-z_]\w*)/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}
