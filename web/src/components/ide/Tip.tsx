import { Button, Tooltip } from "@heroui/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Botão de ícone (HeroUI) com dica (HeroUI Tooltip). */
export function IconButton({
  label,
  onPress,
  children,
  isDisabled,
  active,
  className,
  placement = "bottom",
  variant = "ghost",
}: {
  label: string;
  onPress?: () => void;
  children: ReactNode;
  isDisabled?: boolean;
  active?: boolean;
  className?: string;
  placement?: "top" | "bottom" | "left" | "right";
  variant?: "ghost" | "primary" | "secondary" | "tertiary" | "outline" | "danger" | "danger-soft";
}) {
  return (
    <Tooltip delay={350} closeDelay={0}>
      <Button
        isIconOnly
        size="sm"
        variant={variant}
        aria-label={label}
        onPress={onPress}
        isDisabled={isDisabled}
        className={cn(active && "bg-accent-soft text-accent-soft-foreground", className)}
      >
        {children}
      </Button>
      <Tooltip.Content placement={placement} className="text-xs">
        {label}
      </Tooltip.Content>
    </Tooltip>
  );
}

export function PanelHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between border-b px-3">
      <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">{title}</span>
      <div className="flex items-center gap-0.5">{children}</div>
    </div>
  );
}
