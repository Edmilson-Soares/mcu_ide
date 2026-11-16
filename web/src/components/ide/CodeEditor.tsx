import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab, toggleComment } from "@codemirror/commands";
import { bracketMatching, foldGutter, indentOnInput, indentUnit } from "@codemirror/language";
import { type Diagnostic as CmDiagnostic, lintGutter, setDiagnostics } from "@codemirror/lint";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import { useEffect, useRef } from "react";
import { foguCompletions, foguHighlight, foguLanguage } from "@/lib/fogu-lang";
import { useIde } from "@/state/ide";

const theme = EditorView.theme(
  {
    "&": { color: "var(--foreground)" },
    ".cm-content": { caretColor: "var(--accent)", padding: "8px 0" },
    ".cm-cursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
      backgroundColor: "oklch(0.7 0.18 45 / 22%) !important",
    },
    ".cm-selectionMatch": { backgroundColor: "oklch(1 0 0 / 8%)" },
    ".cm-matchingBracket": { backgroundColor: "oklch(1 0 0 / 12%)", outline: "none" },
    ".cm-foldGutter span": { color: "oklch(0.5 0.01 265)" },
  },
  { dark: true },
);

export function CodeEditor() {
  const ide = useIde();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const states = useRef(new Map<string, EditorState>());
  const current = useRef<string | null>(null);
  // callbacks sempre atuais para as extensões (criadas uma vez)
  const cb = useRef(ide);
  cb.current = ide;

  const makeState = (path: string, text: string) => {
    const isFogu = path.endsWith(".fg");
    const readOnly = cb.current.files.find((f) => f.path === path)?.readOnly === true;
    const exts: Extension[] = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      search({ top: true }),
      indentUnit.of("    "),
      EditorState.tabSize.of(4),
      lintGutter(),
      theme,
      keymap.of([
        { key: "Mod-/", run: toggleComment },
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...completionKeymap,
        indentWithTab,
      ]),
      EditorView.updateListener.of((u) => {
        const p = current.current;
        if (!p) return;
        if (u.docChanged) cb.current.setBuffer(p, u.state.doc.toString());
        if (u.selectionSet || u.docChanged) {
          const head = u.state.selection.main.head;
          const line = u.state.doc.lineAt(head);
          cb.current.setCursor({ line: line.number, col: head - line.from + 1 });
        }
      }),
    ];
    if (isFogu) {
      exts.push(
        foguLanguage,
        foguHighlight,
        autocompletion({ override: [foguCompletions(() => cb.current.libExports)], activateOnTyping: true }),
      );
    }
    if (readOnly) {
      // exemplo da lib mcu: só leitura (editar = "Editar uma cópia")
      exts.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
    }
    return EditorState.create({ doc: text, extensions: exts });
  };

  // cria a view uma vez
  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({ parent: host.current, state: EditorState.create({ doc: "" }) });
    view.current = v;
    return () => v.destroy();
  }, []);

  // troca de arquivo ativo: guarda o estado anterior e carrega o novo
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const prev = current.current;
    if (prev) states.current.set(prev, v.state);
    const path = ide.active;
    current.current = path;
    if (!path) {
      v.setState(EditorState.create({ doc: "" }));
      return;
    }
    let st = states.current.get(path);
    if (!st) {
      st = makeState(path, ide.buffers.current.get(path) ?? "");
      states.current.set(path, st);
    }
    v.setState(st);
    const head = st.selection.main.head;
    const line = st.doc.lineAt(head);
    ide.setCursor({ line: line.number, col: head - line.from + 1 });
    requestAnimationFrame(() => v.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ide.active]);

  // esquece estados de abas fechadas
  useEffect(() => {
    const open = new Set(ide.files.map((f) => f.path));
    for (const k of [...states.current.keys()]) if (!open.has(k)) states.current.delete(k);
  }, [ide.files]);

  // diagnósticos do arquivo ativo
  useEffect(() => {
    const v = view.current;
    const path = ide.active;
    if (!v || !path) return;
    const doc = v.state.doc;
    const diags: CmDiagnostic[] = ide.diagnostics
      .filter((d) => d.file.replace(/\\/g, "/").toLowerCase() === path.toLowerCase() || (!d.file.includes("/") && path.endsWith("/" + d.file)))
      .filter((d) => d.line >= 1 && d.line <= doc.lines)
      .map((d) => {
        const line = doc.line(d.line);
        const from = Math.min(line.from + Math.max(0, (d.column ?? 1) - 1), line.to);
        return { from, to: line.to > from ? line.to : from, severity: d.severity, message: d.message };
      });
    v.dispatch(setDiagnostics(v.state, diags));
  }, [ide.diagnostics, ide.active]);

  // ir para uma linha (evento disparado pelo painel Problemas)
  useEffect(() => {
    const go = (e: Event) => {
      const { line } = (e as CustomEvent<{ line: number }>).detail;
      const v = view.current;
      if (!v) return;
      const l = v.state.doc.line(Math.min(Math.max(1, line), v.state.doc.lines));
      v.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: "center" }) });
      v.focus();
    };
    window.addEventListener("ide:goto", go);
    return () => window.removeEventListener("ide:goto", go);
  }, []);

  return <div ref={host} className="h-full w-full overflow-hidden" />;
}
