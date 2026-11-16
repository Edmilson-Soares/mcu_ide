import { Component, type ErrorInfo, type ReactNode } from "react";

/** Mostra o erro de um painel em vez de apagar a janela inteira. */
export class ErrorBoundary extends Component<{ children: ReactNode; name?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(this.props.name ?? "painel", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="h-full overflow-auto p-3 text-[12px]">
        <div className="font-semibold text-danger">Erro em {this.props.name ?? "painel"}</div>
        <pre className="terminal mt-2 text-muted">{String(this.state.error.stack ?? this.state.error.message)}</pre>
        <button
          type="button"
          className="mt-2 rounded-md border px-2 py-1 hover:bg-surface"
          onClick={() => this.setState({ error: null })}
        >
          Tentar de novo
        </button>
      </div>
    );
  }
}
