import type { ReactNode } from "react";
import { cn } from "./cn";

/** What to show when there's nothing here — and what to do about it. */
export function EmptyState({
  icon,
  title,
  children,
  action,
  compact = false,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center text-center", compact ? "gap-1.5 px-3 py-6" : "gap-2 px-6 py-14", className)}>
      {icon && (
        <div className={cn("grid place-items-center rounded-full bg-surface-muted text-ink-muted", compact ? "mb-1 size-9" : "mb-2 size-12")}>
          {icon}
        </div>
      )}
      <p className={cn("font-medium text-ink-soft", compact ? "text-[13px]" : "text-[15px]")}>{title}</p>
      {children && <p className={cn("max-w-sm text-ink-muted", compact ? "text-xs" : "text-[13px]")}>{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
