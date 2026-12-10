import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { ReportForm } from "../components/ReportForm";

export function ReportFoundPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Dashboard
      </Link>
      <ReportForm reportType="found" />
    </div>
  );
}
