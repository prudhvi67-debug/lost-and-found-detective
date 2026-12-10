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

export const POTENTIAL_MATCH_DISCLAIMER =
  "Potential AI match score only — not proof of ownership. Confidential verification and administrator approval are required before recovery.";

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  disabled?: boolean;
  createdAtMs: number;
}

export interface ItemReport {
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

export interface ActivityLogEntry {
  logId: string;
  actorId: string;
  actorRole: UserRole | "system";
  action: string;
  targetType: "item" | "match" | "recovery" | "user";
  targetId: string;
  summary: string;
  createdAtMs: number;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
}

export interface MatchCandidate {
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

export interface MatchSecretAdminView {
  matchId: string;
  expectedTraitsSummary: string;
  uncertaintyNotes: string;
  claimantAnswers?: Array<{
    questionId: string;
    prompt: string;
    answer: string;
  }>;
  advisoryConfidence?: "high" | "medium" | "low";
  advisorySummary?: string;
  advisoryDiscrepancies?: string[];
}

export interface RecoveryRecord {
  recoveryId: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  lostUserId: string;
  foundUserId: string;
  approvedBy: string;
  recoveryStatus: RecoveryStatus;
  pickupLocation: string;
  adminNotes: string;
  approvedAtMs: number;
  recoveredAtMs: number | null;
}

export interface AppNotification {
  notificationId: string;
  userId: string;
  type: string;
  matchId: string | null;
  itemId: string | null;
  title: string;
  message: string;
  read: boolean;
  createdAtMs: number;
}

export const LoginFormSchema = z.object({
  email: z.string().trim().email("Enter a valid campus or personal email address."),
  password: z.string().min(6, "Password must be at least 6 characters.")
});

export const RegisterFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(100, "Full name cannot exceed 100 characters."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password is too long."),
    confirmPassword: z.string()
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

export const ForgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid institution or personal email address.")
});

export const ResetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "Password is too long."),
    confirmPassword: z.string()
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

export const ItemReportFormSchema = z.object({
  itemName: z
    .string()
    .trim()
    .min(2, "Item name must be at least 2 characters.")
    .max(120, "Item name cannot exceed 120 characters."),
  category: z.enum(ITEM_CATEGORIES),
  brand: z.string().trim().max(80, "Brand cannot exceed 80 characters.").optional().default(""),
  color: z
    .string()
    .trim()
    .min(2, "Primary color is required.")
    .max(40, "Color cannot exceed 40 characters."),
  location: z
    .string()
    .trim()
    .min(2, "Location is required.")
    .max(120, "Location cannot exceed 120 characters."),
  dateTimeLocal: z.string().min(1, "Date and time are required."),
  description: z
    .string()
    .trim()
    .min(10, "Please provide at least 10 characters describing the item publicly.")
    .max(1500, "Description cannot exceed 1500 characters."),
  confidentialDetails: z
    .string()
    .trim()
    .max(1000, "Confidential verification details cannot exceed 1000 characters.")
});

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;

export function validateImageFile(file: File | null): string | null {
  if (!file) return null;
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return "Only JPEG, PNG, or WebP images are permitted.";
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_FILE_BYTES) {
    return "Image file must be smaller than 5 MB.";
  }
  return null;
}
