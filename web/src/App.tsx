import { Spinner } from "@heroui/react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Toaster } from "@/components/ui/sonner";
import { ActivityBar } from "@/components/ide/ActivityBar";
import { BoardsPanel } from "@/components/ide/BoardsPanel";
import { BottomPanel } from "@/components/ide/BottomPanel";
import { CommandPalette } from "@/components/ide/CommandPalette";
import { EditorArea } from "@/components/ide/EditorArea";
import { ErrorBoundary } from "@/components/ide/ErrorBoundary";
import { ExamplesPanel } from "@/components/ide/ExamplesPanel";
import { Explorer } from "@/components/ide/Explorer";
import { LibrariesPanel } from "@/components/ide/LibrariesPanel";
import { PromptDialogHost } from "@/components/ide/PromptDialog";
import { StatusBar } from "@/components/ide/StatusBar";
import { ToolchainPanel } from "@/components/ide/ToolchainPanel";
import { TopBar } from "@/components/ide/TopBar";
import { IdeProvider, useIde } from "@/state/ide";

function SidePanel() {
  const ide = useIde();
  switch (ide.side) {
    case "boards":
      return <BoardsPanel />;
    case "libs":
      return <LibrariesPanel />;
    case "examples":
      return <ExamplesPanel />;
    case "toolchain":
      return <ToolchainPanel />;
    default:
      return <Explorer />;
  }
}

function Shell() {
  const ide = useIde();
  if (!ide.ready) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-muted">
        <Spinner size="sm" /> Carregando…
      </div>
    );
  }
  if (!ide.desktop) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-muted">
        Esta interface roda dentro do app desktop: use <code className="mx-1">fogu desktop dev</code> na pasta do projeto.
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <ActivityBar />
        <ResizablePanelGroup orientation="horizontal" className="min-w-0 flex-1">
          <ResizablePanel defaultSize="22%" minSize="200px" maxSize="45%" className="bg-panel">
            <ErrorBoundary key={ide.side} name={ide.side}>
              <SidePanel />
            </ErrorBoundary>
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel minSize="30%">
            <ResizablePanelGroup orientation="vertical">
              <ResizablePanel defaultSize="68%" minSize="20%">
                <ErrorBoundary name="editor">
                  <EditorArea />
                </ErrorBoundary>
              </ResizablePanel>
              <ResizableHandle />
              <ResizablePanel defaultSize="32%" minSize="80px">
                <ErrorBoundary name="painel inferior">
                  <BottomPanel />
                </ErrorBoundary>
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      <StatusBar />
      <ErrorBoundary name="paleta">
        <CommandPalette />
      </ErrorBoundary>
      <PromptDialogHost />
    </div>
  );
}

export default function App() {
  return (
    <IdeProvider>
      <Shell />
      <Toaster position="bottom-right" theme="dark" richColors closeButton />
    </IdeProvider>
  );
}
