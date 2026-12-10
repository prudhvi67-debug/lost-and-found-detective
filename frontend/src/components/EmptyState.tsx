import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction
}: EmptyStateProps) {
  return (
    <section
      className="detective-card flex flex-col items-center justify-center px-6 py-12 text-center"
      aria-label={title}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-detective-blue/30 bg-detective-blue/10 text-detective-bright">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="font-display text-lg font-semibold text-white">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-slate-300">{description}</p>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="btn-primary mt-6">
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionTo && (
        <button type="button" onClick={onAction} className="btn-primary mt-6">
          {actionLabel}
        </button>
      )}
    </section>
  );
}
