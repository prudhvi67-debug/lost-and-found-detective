import React, { useId, useState } from "react";
import { AlertCircle, CheckCircle2, Copy, Info, Loader2, Lock, Upload, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { isImageStorageEnabled } from "../lib/firebase";
import { createItemReport } from "../services/detectiveService";
import {
  ITEM_CATEGORIES,
  ItemCategory,
  ItemReportFormSchema,
  ReportType,
  validateImageFile
} from "../types/models";

interface ReportFormProps {
  reportType: ReportType;
}

export function ReportForm({ reportType }: ReportFormProps) {
  const { user, isConfigured } = useAuth();
  const navigate = useNavigate();
  const formId = useId();
  const isLost = reportType === "lost";

  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Electronics");
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState("");
  const [location, setLocation] = useState("");
  const [dateTimeLocal, setDateTimeLocal] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [description, setDescription] = useState("");
  const [confidentialDetails, setConfidentialDetails] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedItemId, setSubmittedItemId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isImageStorageEnabled) return;
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    const error = validateImageFile(file);
    if (error) {
      setFieldErrors((prev) => ({ ...prev, image: error }));
      setImageFile(null);
      setPreviewUrl(null);
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.image;
      return next;
    });
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearImage = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(null);
    setPreviewUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const parsed = ItemReportFormSchema.safeParse({
      itemName,
      category,
      brand,
      color,
      location,
      dateTimeLocal,
      description,
      confidentialDetails
    });

    const errors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!errors[key]) errors[key] = issue.message;
      }
    }

    const imageError = isImageStorageEnabled ? validateImageFile(imageFile) : null;
    if (imageError) errors.image = imageError;

    if (Object.keys(errors).length > 0 || !parsed.success) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    if (!user || !isConfigured) {
      setSubmitError("Firebase must be configured and you must be signed in to submit a report.");
      return;
    }

    setSubmitting(true);
    try {
      const itemId = await createItemReport({
        userId: user.userId,
        reportType,
        ...parsed.data,
        imageFile: isImageStorageEnabled ? imageFile : null
      });
      setSubmittedItemId(itemId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  const copyReportId = async () => {
    if (!submittedItemId) return;
    try {
      await navigator.clipboard.writeText(submittedItemId);
      setCopiedId(true);
    } catch {
      setCopiedId(false);
    }
  };

  if (submittedItemId) {
    return (
      <section className="detective-card mx-auto max-w-2xl p-8 text-center" role="status">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <h2 className="font-display text-2xl font-bold text-white">
          {isLost ? "Lost Item Report Logged" : "Found Item Submission Logged"}
        </h2>
        <p className="mt-2 text-sm text-slate-300">
          Your report has been saved to Cloud Firestore with status <strong>OPEN</strong>. Gemini
          text matching will compare your details against active campus reports.
        </p>

        <div className="mx-auto mt-5 flex max-w-md flex-wrap items-center justify-between gap-3 rounded-xl border border-navy-700 bg-navy-950 px-4 py-3 text-left">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Report ID
            </p>
            <p className="break-all font-mono text-sm font-semibold text-detective-cyan">
              {submittedItemId}
            </p>
          </div>
          <button type="button" onClick={copyReportId} className="btn-secondary px-3 py-1.5 text-xs">
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copiedId ? "Copied" : "Copy ID"}
          </button>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => navigate("/my-reports")} className="btn-primary">
            View My Reports
          </button>
          <button type="button" onClick={() => navigate("/matches")} className="btn-secondary">
            Check AI Matches
          </button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="detective-card space-y-6 p-4 sm:p-8">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            {isLost ? "Report a Lost Item" : "Report a Found Item"}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {isLost
              ? "Provide descriptive text traits for Gemini matching and private identifying details for verification."
              : "Simple 1-minute submission. Avoid writing sensitive ID numbers in public fields."}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase text-sky-200">
          Initial Status: OPEN
        </span>
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${formId}-name`} className="mb-1.5 block text-sm font-medium text-slate-200">
            {isLost ? "Item Name" : "Item Name or Estimated Title"} <span className="text-rose-400">*</span>
          </label>
          <input
            id={`${formId}-name`}
            type="text"
            className="detective-input"
            placeholder={isLost ? "e.g., Navy Leather Bifold Wallet" : "e.g., Silver Laptop Charger"}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.itemName)}
            aria-describedby={fieldErrors.itemName ? `${formId}-name-err` : undefined}
            required
          />
          {fieldErrors.itemName && (
            <p id={`${formId}-name-err`} className="mt-1 text-xs text-rose-300">
              {fieldErrors.itemName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-cat`} className="mb-1.5 block text-sm font-medium text-slate-200">
            Item Category <span className="text-rose-400">*</span>
          </label>
          <select
            id={`${formId}-cat`}
            className="detective-input"
            value={category}
            onChange={(e) => setCategory(e.target.value as ItemCategory)}
          >
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${formId}-brand`} className="mb-1.5 block text-sm font-medium text-slate-200">
            Brand <span className="text-xs font-normal text-slate-400">(if known)</span>
          </label>
          <input
            id={`${formId}-brand`}
            type="text"
            className="detective-input"
            placeholder="e.g., Apple, Fossil, Casio, Nike"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            aria-invalid={Boolean(fieldErrors.brand)}
          />
          {fieldErrors.brand && (
            <p className="mt-1 text-xs text-rose-300">{fieldErrors.brand}</p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-color`} className="mb-1.5 block text-sm font-medium text-slate-200">
            {isLost ? "Colour" : "Visible Colour"} <span className="text-rose-400">*</span>
          </label>
          <input
            id={`${formId}-color`}
            type="text"
            className="detective-input"
            placeholder="e.g., Matte Black, Navy Blue"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            aria-invalid={Boolean(fieldErrors.color)}
            aria-describedby={fieldErrors.color ? `${formId}-color-err` : undefined}
            required
          />
          {fieldErrors.color && (
            <p id={`${formId}-color-err`} className="mt-1 text-xs text-rose-300">
              {fieldErrors.color}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-loc`} className="mb-1.5 block text-sm font-medium text-slate-200">
            {isLost ? "Last Seen Location" : "Found Location"} <span className="text-rose-400">*</span>
          </label>
          <input
            id={`${formId}-loc`}
            type="text"
            className="detective-input"
            placeholder="e.g., Central Library 2nd Floor"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-invalid={Boolean(fieldErrors.location)}
            aria-describedby={fieldErrors.location ? `${formId}-loc-err` : undefined}
            required
          />
          {fieldErrors.location && (
            <p id={`${formId}-loc-err`} className="mt-1 text-xs text-rose-300">
              {fieldErrors.location}
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={`${formId}-time`} className="mb-1.5 block text-sm font-medium text-slate-200">
            {isLost ? "Approximate Date and Time" : "Date and Time Found"}{" "}
            <span className="text-rose-400">*</span>
          </label>
          <input
            id={`${formId}-time`}
            type="datetime-local"
            className="detective-input"
            value={dateTimeLocal}
            onChange={(e) => setDateTimeLocal(e.target.value)}
            aria-invalid={Boolean(fieldErrors.dateTimeLocal)}
            aria-describedby={fieldErrors.dateTimeLocal ? `${formId}-time-err` : undefined}
            required
          />
          {fieldErrors.dateTimeLocal && (
            <p id={`${formId}-time-err`} className="mt-1 text-xs text-rose-300">
              {fieldErrors.dateTimeLocal}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor={`${formId}-desc`} className="mb-1.5 block text-sm font-medium text-slate-200">
          Item Description (Public Listing) <span className="text-rose-400">*</span>
        </label>
        <textarea
          id={`${formId}-desc`}
          rows={3}
          className="detective-input"
          placeholder="Describe size, material, visible wear, or case style. Do NOT write confidential ID digits or private contents here."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-invalid={Boolean(fieldErrors.description)}
          aria-describedby={fieldErrors.description ? `${formId}-desc-err` : undefined}
          required
        />
        {fieldErrors.description && (
          <p id={`${formId}-desc-err`} className="mt-1 text-xs text-rose-300">
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-detective-blue/30 bg-detective-blue/5 p-4">
        <label
          htmlFor={`${formId}-secret`}
          className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-detective-cyan"
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          {isLost
            ? "Additional Private Identifying Details (Hidden from Public Listings)"
            : "Additional Private Observations (Hidden from Public Listings)"}
        </label>
        <p className="mb-2.5 text-xs text-slate-300">
          {isLost
            ? "Share hidden marks, serial suffix, or contents so administrators and AI can verify ownership privately."
            : "Note hidden markings, internal items, or custody location so claimants must prove ownership without guessing."}
        </p>
        <textarea
          id={`${formId}-secret`}
          rows={2}
          className="detective-input"
          placeholder="Stored confidentially in protected Firestore records..."
          value={confidentialDetails}
          onChange={(e) => setConfidentialDetails(e.target.value)}
          aria-invalid={Boolean(fieldErrors.confidentialDetails)}
        />
        {fieldErrors.confidentialDetails && (
          <p className="mt-1 text-xs text-rose-300">{fieldErrors.confidentialDetails}</p>
        )}
      </div>

      <div className="rounded-xl border border-navy-700 bg-navy-950/70 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${formId}-file`} className="block text-sm font-medium text-slate-200">
            Photograph <span className="text-xs font-normal text-slate-400">(Optional)</span>
          </label>
          {!isImageStorageEnabled && (
            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              Temporarily Unavailable (Free Tier)
            </span>
          )}
        </div>

        {!isImageStorageEnabled ? (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-detective-cyan" aria-hidden="true" />
              <p>
                Photograph uploads are temporarily disabled because Firebase Storage requires a
                billing plan upgrade. Your text-based report and Gemini text matching are fully
                active, and photo upload integration remains ready when Storage is enabled.
              </p>
            </div>
            <input
              id={`${formId}-file`}
              type="file"
              disabled
              aria-disabled="true"
              className="sr-only"
            />
            <button
              type="button"
              disabled
              className="btn-secondary cursor-not-allowed opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Photo Upload Unavailable
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                id={`${formId}-file`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="peer sr-only"
              />
              <label
                htmlFor={`${formId}-file`}
                className="btn-secondary cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-detective-bright"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {imageFile ? "Replace Photo" : "Upload Photo"}
              </label>
              <span className="text-xs text-slate-400">
                {imageFile ? imageFile.name : "JPEG, PNG, or WebP up to 5 MB"}
              </span>
            </div>
            {fieldErrors.image && (
              <p role="alert" className="mt-1.5 text-xs text-rose-300">
                {fieldErrors.image}
              </p>
            )}
            {previewUrl && (
              <div className="relative mt-3 inline-block max-w-full overflow-hidden rounded-xl border border-navy-700 bg-navy-950">
                <img
                  src={previewUrl}
                  alt="Selected item preview"
                  className="h-40 w-full max-w-[14rem] object-cover"
                />
                <button
                  type="button"
                  onClick={clearImage}
                  aria-label="Remove selected image"
                  className="absolute right-2 top-2 rounded-full bg-navy-950/90 p-1 text-slate-200 hover:bg-rose-600 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-navy-800 pt-4">
        <button type="submit" disabled={submitting} className="btn-primary px-6">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting
            ? "Saving Report..."
            : isLost
              ? "Submit Lost Item Report"
              : "Submit Found Item Report"}
        </button>
      </div>
    </form>
  );
}
