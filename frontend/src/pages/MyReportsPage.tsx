import { useEffect, useState } from "react";
import { FolderKanban, RefreshCw, Trash2 } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ItemCard } from "../components/ItemCard";
import { useAuth } from "../context/useAuth";
import {
  deleteOwnItemReport,
  rerunItemMatching,
  subscribeUserItems,
  updateOwnItemStatus
} from "../services/detectiveService";
import type { ItemReport } from "../types/models";

export function MyReportsPage() {
  const { user, isConfigured } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(isConfigured);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isConfigured) {
      setLoading(false);
      return;
    }
    const unsub = subscribeUserItems(
      user.userId,
      (data) => {
        setItems(data);
        setLoading(false);
      },
      (err) => {
        setErrorMessage(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user, isConfigured]);

  const handleRerun = async (itemId: string) => {
    setBusyId(itemId);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await rerunItemMatching(itemId);
      setStatusMessage(
        `AI check completed (${res.matchesCreated} candidate match${res.matchesCreated === 1 ? "" : "es"} updated).`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to re-run matching.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleClose = async (item: ItemReport) => {
    setBusyId(item.itemId);
    setErrorMessage(null);
    try {
      await updateOwnItemStatus(item.itemId, item.status === "closed" ? "open" : "closed");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to update report status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (itemId: string) => {
    setBusyId(itemId);
    setErrorMessage(null);
    try {
      await deleteOwnItemReport(itemId);
      setConfirmDeleteId(null);
      setStatusMessage("Report removed.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to delete report.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">My Reports</h1>
        <p className="mt-1 text-sm text-slate-300">
          Manage your lost and found submissions, trigger re-matching, or close resolved reports.
        </p>
      </div>

      {statusMessage && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3.5 text-sm text-emerald-200">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm text-rose-200">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <p role="status" className="text-sm text-slate-300">
          Loading your reports...
        </p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="You have not submitted any reports yet"
          description="Submit a lost-item report or found-item photograph to start Gemini AI matching."
          actionLabel="Report Lost Item"
          actionTo="/report/lost"
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const canEdit = item.status === "open" || item.status === "closed" || item.status === "under_review";
            const isBusy = busyId === item.itemId;
            return (
              <ItemCard
                key={item.itemId}
                item={item}
                footer={
                  <div className="flex flex-wrap items-center gap-2">
                    {(item.status === "open" || item.status === "under_review") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRerun(item.itemId)}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Re-run AI Match
                      </button>
                    )}

                    {canEdit && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleClose(item)}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        {item.status === "closed" ? "Reopen" : "Close Report"}
                      </button>
                    )}

                    {(item.status === "open" || item.status === "closed") && (
                      <>
                        {confirmDeleteId === item.itemId ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(item.itemId)}
                              className="btn-danger px-2.5 py-1 text-xs"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.itemId)}
                            aria-label={`Delete ${item.itemName}`}
                            className="btn-danger px-2.5 py-1.5 text-xs"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
