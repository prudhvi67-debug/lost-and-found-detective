import { AlertTriangle, Calendar, FileText, MapPin, Palette, Tag } from "lucide-react";
import type { ItemReport } from "../types/models";
import { AiStatusBadge, ItemStatusBadge, ReportTypeBadge } from "./StatusBadge";

interface ItemCardProps {
  item: ItemReport;
  footer?: React.ReactNode;
}

export function ItemCard({ item, footer }: ItemCardProps) {
  const formattedDate = new Date(item.timestampMs).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  return (
    <article className="detective-card flex h-full flex-col overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-detective-blue/50">
      <div className="relative h-40 w-full overflow-hidden border-b border-navy-800 bg-navy-950">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={`${item.reportType === "lost" ? "Lost" : "Found"} item: ${item.itemName} (${item.color} ${item.category})`}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-slate-400">
            <FileText className="h-9 w-9 text-detective-blue/60" aria-hidden="true" />
            <span className="text-xs font-medium text-slate-300">
              Text-based report (no photograph attached)
            </span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <ReportTypeBadge type={item.reportType} />
          <ItemStatusBadge status={item.status} />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="break-words font-display text-lg font-semibold text-white">
            {item.itemName}
          </h3>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-navy-700 bg-navy-800/80 px-2 py-0.5 text-xs font-medium text-slate-200">
            {item.category}
          </span>
          <AiStatusBadge status={item.aiStatus} />
          {item.moderationFlag && item.moderationFlag !== "none" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {item.moderationFlag}
            </span>
          )}
        </div>

        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-300">
          {item.aiSummary || item.description}
        </p>

        {item.aiCharacteristics && item.aiCharacteristics.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Visible non-sensitive traits">
            {item.aiCharacteristics.slice(0, 3).map((trait) => (
              <li
                key={trait}
                className="rounded-md bg-detective-blue/10 px-2 py-0.5 text-xs text-detective-bright"
              >
                {trait}
              </li>
            ))}
          </ul>
        )}

        <dl className="mt-4 space-y-1.5 border-t border-navy-800 pt-3 text-xs text-slate-300">
          {item.brand && (
            <div className="flex items-center gap-2">
              <Tag className="h-3.5 w-3.5 text-detective-cyan" aria-hidden="true" />
              <dt className="sr-only">Brand</dt>
              <dd>Brand: {item.brand}</dd>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Palette className="h-3.5 w-3.5 shrink-0 text-detective-cyan" aria-hidden="true" />
            <dt className="sr-only">Color</dt>
            <dd className="min-w-0 break-words">{item.color}</dd>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-detective-cyan" aria-hidden="true" />
            <dt className="sr-only">Location</dt>
            <dd className="min-w-0 break-words">{item.location}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-detective-cyan" aria-hidden="true" />
            <dt className="sr-only">Time</dt>
            <dd>{formattedDate}</dd>
          </div>
        </dl>

        {footer && <div className="mt-4 border-t border-navy-800 pt-3">{footer}</div>}
      </div>
    </article>
  );
}
