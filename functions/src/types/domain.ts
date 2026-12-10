import { z } from "zod";

export const ITEM_CATEGORIES = [
  "ID Card",
  "Electronics",
  "Wallet & Keys",
  "Books & Notes",
  "Bags & Accessories",
  "Clothing",
  "Other"
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];
export type ReportType = "lost" | "found";
export type ItemStatus = "open" | "under_review" | "matched" | "recovered" | "closed";
export type AiStatus = "pending" | "completed" | "fallback" | "failed";
export type VerificationStatus =
  | "pending_verification"
  | "submitted_for_review"
  | "approved"
  | "rejected";
export type RecoveryStatus = "approved_for_pickup" | "recovered" | "cancelled";
export type UserRole = "student" | "admin";
export type ModerationFlag = "none" | "suspicious" | "duplicate";

export interface ItemRecord {
  itemId: string;
  reportType: ReportType;
  itemName: string;
  description: string;
  brand?: string | null;
  imageUrl: string | null;
  imagePath: string | null;
  category: ItemCategory;
  color: string;
  location: string;
  timestampMs: number;
  userId: string;
  status: ItemStatus;
  aiStatus: AiStatus;
  aiCategory?: ItemCategory;
  aiColors?: string[];
  aiSummary?: string;
  aiCharacteristics?: string[];
  moderationFlag?: ModerationFlag;
  moderationNote?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface ItemSecretRecord {
  itemId: string;
  userId: string;
  confidentialDetails: string;
  aiPrivateClues?: string[];
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
}

export interface VerificationAnswer {
  questionId: string;
  prompt: string;
  answer: string;
}

export interface MatchRecord {
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  lostUserId: string;
  foundUserId: string;
  matchScore: number;
  matchReasons: string[];
  verificationStatus: VerificationStatus;
  verificationQuestions: VerificationQuestion[];
  aiFallback: boolean;
  needsAdminReview: boolean;
  disclaimer: string;
  createdAtMs: number;
}

export interface GeminiImageAnalysis {
  category: ItemCategory;
  colors: string[];
  visibleCharacteristics: string[];
  publicSummary: string;
  privateVerificationClues: string[];
}

export const GeminiImageAnalysisSchema = z.object({
  category: z.enum(ITEM_CATEGORIES),
  colors: z.array(z.string().min(1).max(40)).min(1).max(5),
  visibleCharacteristics: z.array(z.string().min(2).max(160)).min(1).max(8),
  publicSummary: z.string().min(10).max(500),
  privateVerificationClues: z.array(z.string().min(2).max(200)).max(6)
});

export interface GeminiMatchComparison {
  matchScore: number;
  matchReasons: string[];
  verificationQuestions: string[];
  expectedTraitsSummary: string;
  uncertaintyNotes: string;
}

export const GeminiMatchComparisonSchema = z.object({
  matchScore: z.number().min(0).max(100),
  matchReasons: z.array(z.string().min(3).max(240)).min(1).max(6),
  verificationQuestions: z.array(z.string().min(5).max(240)).min(1).max(4),
  expectedTraitsSummary: z.string().min(3).max(500),
  uncertaintyNotes: z.string().max(400)
});

export interface GeminiVerificationAdvisory {
  advisoryConfidence: "high" | "medium" | "low";
  summary: string;
  discrepancies: string[];
}

export const GeminiVerificationAdvisorySchema = z.object({
  advisoryConfidence: z.enum(["high", "medium", "low"]),
  summary: z.string().min(5).max(500),
  discrepancies: z.array(z.string().min(2).max(200)).max(5)
});

export const VerificationSubmissionInputSchema = z.object({
  matchId: z.string().min(3).max(200),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(64),
        answer: z.string().trim().min(2, "Answer must be at least 2 characters").max(500)
      })
    )
    .min(1)
    .max(5)
});

export const AdminReviewInputSchema = z.object({
  matchId: z.string().min(3).max(200),
  decision: z.enum(["approve_recovery", "mark_recovered", "reject_match"]),
  pickupLocation: z.string().trim().min(2).max(160).optional(),
  adminNotes: z.string().trim().max(500).optional()
});

export const RerunMatchingInputSchema = z.object({
  itemId: z.string().min(3).max(120)
});

export const AdminUpdateItemInputSchema = z.object({
  itemId: z.string().min(3).max(120),
  status: z.enum(["open", "under_review", "matched", "recovered", "closed"]).optional(),
  moderationFlag: z.enum(["none", "suspicious", "duplicate"]).optional(),
  moderationNote: z.string().trim().max(500).optional()
});

export const AdminManageUserInputSchema = z.object({
  targetUserId: z.string().min(3).max(128),
  role: z.enum(["student", "admin"]).optional(),
  disabled: z.boolean().optional()
});

export const POTENTIAL_MATCH_DISCLAIMER =
  "Potential AI match score only — not proof of ownership. Ownership verification and administrator approval are required before item handoff.";
