import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="surface-card flex min-h-[220px] flex-col items-center justify-center p-10 text-center">
      <h3 className="font-display text-2xl font-bold text-civic-text">{title}</h3>
      <p className="mt-3 max-w-md text-base text-civic-muted">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
