import { useEffect, useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ItemCard } from "../components/ItemCard";
import { useAuth } from "../context/useAuth";
import { subscribeBrowseItems } from "../services/detectiveService";
import { ITEM_CATEGORIES, ItemReport } from "../types/models";

export function BrowseItemsPage() {
  const { isConfigured } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(isConfigured);
  const [error, setError] = useState<string | null>(null);

  const [queryText, setQueryText] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "lost" | "found">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("open");

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      return;
    }
    const unsub = subscribeBrowseItems(
      (data) => {
        setItems(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isConfigured]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.reportType !== typeFilter) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return [item.itemName, item.description, item.aiSummary ?? "", item.color, item.location]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [items, queryText, typeFilter, categoryFilter, statusFilter]);

  const resetFilters = () => {
    setQueryText("");
    setTypeFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Browse Campus Items</h1>
          <p className="mt-1 text-sm text-slate-300">
            Search active lost and found reports across campus.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-detective-blue/30 bg-detective-blue/10 px-3 py-2 text-xs text-detective-cyan">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Confidential verification clues &amp; ID digits are redacted publicly</span>
        </div>
      </div>

      <section aria-label="Filter reports" className="detective-card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="browse-search" className="mb-1 block text-xs font-medium text-slate-300">
            Search Keywords
          </label>
          <input
            id="browse-search"
            type="search"
            className="detective-input"
            placeholder="Name, color, location..."
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="browse-type" className="mb-1 block text-xs font-medium text-slate-300">
            Report Type
          </label>
          <select
            id="browse-type"
            className="detective-input"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "all" | "lost" | "found")}
          >
            <option value="all">All Reports</option>
            <option value="lost">Lost Items</option>
            <option value="found">Found Items</option>
          </select>
        </div>

        <div>
          <label htmlFor="browse-category" className="mb-1 block text-xs font-medium text-slate-300">
            Category
          </label>
          <select
            id="browse-category"
            className="detective-input"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All Categories</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="browse-status" className="mb-1 block text-xs font-medium text-slate-300">
            Status
          </label>
          <select
            id="browse-status"
            className="detective-input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="open">Open</option>
            <option value="matched">Matched</option>
            <option value="recovered">Recovered</option>
            <option value="all">All Statuses</option>
          </select>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <p role="status" className="text-sm text-slate-300">
          Loading campus item reports...
        </p>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching reports found"
          description="Try broadening your search keywords or resetting filters."
          actionLabel="Reset Filters"
          onAction={resetFilters}
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <ItemCard key={item.itemId} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
