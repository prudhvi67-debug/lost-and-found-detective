import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import type { AuthContextValue } from "../context/useAuth";
import { AppRoutes } from "../App";
import * as authService from "../services/authService";
import * as detectiveService from "../services/detectiveService";
import {
  POTENTIAL_MATCH_DISCLAIMER,
  UserProfile,
  validateImageFile
} from "../types/models";

const STUDENT_USER: UserProfile = {
  userId: "student-1",
  name: "Riya Patel",
  email: "riya@campus.edu",
  role: "student",
  createdAtMs: Date.now()
};

function renderWithAuth(route: string, authOverrides: Partial<AuthContextValue>) {
  return render(
    <AuthProvider
      mockValue={{
        user: null,
        loading: false,
        isConfigured: true,
        isAdmin: authOverrides.user?.role === "admin",
        login: vi.fn().mockResolvedValue(undefined),
        register: vi.fn().mockResolvedValue(undefined),
        requestPasswordReset: vi.fn().mockResolvedValue(undefined),
        logout: vi.fn().mockResolvedValue(undefined),
        error: null,
        clearError: vi.fn(),
        ...authOverrides
      }}
    >
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        initialEntries={[route]}
      >
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe("Lost & Found Detective core user, auth & security flows", () => {
  it("renders landing page with brand identity and workflow", () => {
    renderWithAuth("/", { user: null });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /THE LOST & FOUND DETECTIVE/i
    );
    expect(screen.getByText(/Gemini Multimodal Analysis/i)).toBeInTheDocument();
  });

  it("supports student registration validation and submission with institution email", async () => {
    const user = userEvent.setup();
    const registerMock = vi.fn().mockResolvedValue(undefined);
    renderWithAuth("/register", { user: null, register: registerMock });

    await user.type(screen.getByLabelText(/Full Name/i), "Riya Patel");
    await user.type(screen.getByLabelText(/Institution Email/i), "riya@institution.edu");
    await user.type(screen.getByLabelText(/^Password/i), "StrongPass123");
    await user.type(screen.getByLabelText(/Confirm Password/i), "Mismatch999");
    await user.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/Confirm Password/i));
    await user.type(screen.getByLabelText(/Confirm Password/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /Create Account/i }));

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith(
        "Riya Patel",
        "riya@institution.edu",
        "StrongPass123"
      );
    });
  });

  it("supports user login and logout flows", async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn().mockResolvedValue(undefined);
    renderWithAuth("/login", { user: null, login: loginMock });

    await user.type(screen.getByLabelText(/Email Address/i), "riya@campus.edu");
    await user.type(screen.getByLabelText(/^Password/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /Sign In to Account/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith("riya@campus.edu", "StrongPass123");
    });

    const logoutMock = vi.fn().mockResolvedValue(undefined);
    const notifSpy = vi.spyOn(detectiveService, "subscribeUserNotifications").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const itemsSpy = vi.spyOn(detectiveService, "subscribeUserItems").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const matchesSpy = vi.spyOn(detectiveService, "subscribeUserMatches").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const recSpy = vi.spyOn(detectiveService, "subscribeUserRecoveries").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });

    renderWithAuth("/dashboard", { user: STUDENT_USER, logout: logoutMock });
    await user.click(screen.getByRole("button", { name: /Sign out/i }));
    expect(logoutMock).toHaveBeenCalledOnce();

    notifSpy.mockRestore();
    itemsSpy.mockRestore();
    matchesSpy.mockRestore();
    recSpy.mockRestore();
  });

  it("supports forgot password and password reset flows", async () => {
    const user = userEvent.setup();
    const resetReqMock = vi.fn().mockResolvedValue(undefined);
    renderWithAuth("/forgot-password", { user: null, requestPasswordReset: resetReqMock });

    await user.type(screen.getByLabelText(/Institution Email/i), "riya@institution.edu");
    await user.click(screen.getByRole("button", { name: /Send Password Reset Link/i }));

    expect(
      await screen.findByText(/password reset instructions have been sent/i)
    ).toBeInTheDocument();
    expect(resetReqMock).toHaveBeenCalledWith("riya@institution.edu");

    const verifyCodeSpy = vi
      .spyOn(authService, "verifyResetActionCode")
      .mockResolvedValue("riya@institution.edu");
    const confirmResetSpy = vi
      .spyOn(authService, "confirmResetWithNewPassword")
      .mockResolvedValue(undefined);

    renderWithAuth("/reset-password?oobCode=valid-code-123", { user: null });
    expect(await screen.findByText(/riya@institution.edu/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^New Password/i), "NewStrongPass99");
    await user.type(screen.getByLabelText(/Confirm New Password/i), "NewStrongPass99");
    await user.click(screen.getByRole("button", { name: /Update Password/i }));

    expect(await screen.findByText(/Your password has been updated/i)).toBeInTheDocument();
    expect(confirmResetSpy).toHaveBeenCalledWith("valid-code-123", "NewStrongPass99");

    verifyCodeSpy.mockRestore();
    confirmResetSpy.mockRestore();
  });

  it("blocks unauthorized unauthenticated access and restricts /admin to admin role", () => {
    renderWithAuth("/dashboard", { user: null });
    expect(screen.getByRole("heading", { name: /Sign In to Detective/i })).toBeInTheDocument();

    renderWithAuth("/admin", { user: STUDENT_USER });
    expect(screen.getByRole("heading", { name: /Administrator Access Required/i })).toBeInTheDocument();
  });

  it("keeps image validation helper ready for future Storage enablement", () => {
    const badFile = new File(["hello"], "script.exe", { type: "application/x-msdownload" });
    expect(validateImageFile(badFile)).toMatch(/Only JPEG, PNG, or WebP/i);

    const validFile = new File(["img"], "wallet.jpg", { type: "image/jpeg" });
    expect(validateImageFile(validFile)).toBeNull();
  });

  it("submits text-based lost item report with brand, unavailable Storage notice, and returns Report ID", async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(detectiveService, "createItemReport").mockResolvedValue("lost-123");

    renderWithAuth("/report/lost", { user: STUDENT_USER });

    const itemNameInput = await screen.findByLabelText(/Item Name/i);
    expect(screen.getByText(/Temporarily Unavailable \(Free Tier\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Photo Upload Unavailable/i })).toBeDisabled();

    await user.type(itemNameInput, "Navy Leather Wallet");
    await user.type(screen.getByLabelText(/Brand/i), "Fossil");
    await user.type(screen.getByLabelText(/Colour/i), "Navy Blue");
    await user.type(screen.getByLabelText(/Last Seen Location/i), "Engineering Library");
    await user.type(
      screen.getByLabelText(/Item Description/i),
      "Lost leather bifold wallet near third floor study pods"
    );
    await user.type(
      screen.getByLabelText(/Additional Private Identifying Details/i),
      "Has a green metro card and gym pass inside"
    );

    await user.click(screen.getByRole("button", { name: /Submit Lost Item Report/i }));

    expect(await screen.findByText(/Lost Item Report Logged/i)).toBeInTheDocument();
    expect(screen.getByText("lost-123")).toBeInTheDocument();
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "student-1",
        reportType: "lost",
        itemName: "Navy Leather Wallet",
        brand: "Fossil",
        confidentialDetails: "Has a green metro card and gym pass inside",
        imageFile: null
      })
    );
    createSpy.mockRestore();
  });

  it("submits text-based found item report cleanly with Report ID confirmation", async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(detectiveService, "createItemReport").mockResolvedValue("found-456");

    renderWithAuth("/report/found", { user: STUDENT_USER });

    const itemNameInput = await screen.findByLabelText(/Item Name or Estimated Title/i);
    await user.type(itemNameInput, "Silver USB-C Hub");
    await user.type(screen.getByLabelText(/Visible Colour/i), "Silver");
    await user.type(screen.getByLabelText(/Found Location/i), "Lecture Hall 3");
    await user.type(
      screen.getByLabelText(/Item Description/i),
      "Found brushed aluminum USB-C adapter on podium desk"
    );
    await user.type(
      screen.getByLabelText(/Additional Private Observations/i),
      "Has a small blue scratch on bottom edge"
    );
    await user.click(screen.getByRole("button", { name: /Submit Found Item Report/i }));

    expect(await screen.findByText(/Found Item Submission Logged/i)).toBeInTheDocument();
    expect(screen.getByText("found-456")).toBeInTheDocument();
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        reportType: "found",
        itemName: "Silver USB-C Hub",
        imageFile: null
      })
    );
    createSpy.mockRestore();
  });

  it("renders ownership verification page and submits confidential answers", async () => {
    const user = userEvent.setup();
    const matchFixture = {
      matchId: "lost-1__found-1",
      lostItemId: "lost-1",
      foundItemId: "found-1",
      lostUserId: "student-1",
      foundUserId: "student-2",
      matchScore: 86,
      matchReasons: ["Matching Electronics category", "Silver aluminum enclosure"],
      verificationStatus: "pending_verification" as const,
      verificationQuestions: [
        { id: "q_1", prompt: "What sticker is affixed to the bottom casing?" }
      ],
      aiFallback: false,
      needsAdminReview: false,
      disclaimer: POTENTIAL_MATCH_DISCLAIMER,
      createdAtMs: Date.now()
    };

    const matchSpy = vi
      .spyOn(detectiveService, "fetchMatchById")
      .mockResolvedValue(matchFixture);
    const itemSpy = vi.spyOn(detectiveService, "fetchItemById").mockResolvedValue(null);
    const recSpy = vi.spyOn(detectiveService, "fetchRecoveryByMatchId").mockResolvedValue(null);
    const verifySpy = vi
      .spyOn(detectiveService, "submitOwnershipVerification")
      .mockResolvedValue({ matchId: matchFixture.matchId, verificationStatus: "submitted_for_review" });

    renderWithAuth("/verify/lost-1__found-1", { user: STUDENT_USER });

    expect(await screen.findByText(/86%/)).toBeInTheDocument();
    expect(screen.getByText(/not proof of ownership/i)).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/What sticker is affixed to the bottom casing/i),
      "Blue robotics club hexagon sticker"
    );
    await user.click(screen.getByRole("button", { name: /Submit Verification for Admin Review/i }));

    expect(await screen.findByText(/Confidential Verification Submitted/i)).toBeInTheDocument();
    expect(verifySpy).toHaveBeenCalledWith(
      "lost-1__found-1",
      [{ questionId: "q_1", answer: "Blue robotics club hexagon sticker" }],
      "student-1"
    );

    matchSpy.mockRestore();
    itemSpy.mockRestore();
    recSpy.mockRestore();
    verifySpy.mockRestore();
  });

  it("renders all Student Dashboard sections connected to Firestore streams", async () => {
    const user = userEvent.setup();

    const notifSpy = vi
      .spyOn(detectiveService, "subscribeUserNotifications")
      .mockImplementation((_uid, onData) => {
        onData([
          {
            notificationId: "n1",
            userId: "student-1",
            type: "potential_match",
            matchId: "m1",
            itemId: "i1",
            title: "Potential match found (86% similarity)",
            message: "Review your candidate match now.",
            read: false,
            createdAtMs: Date.now()
          }
        ]);
        return () => {};
      });
    const itemsSpy = vi.spyOn(detectiveService, "subscribeUserItems").mockImplementation((_u, cb) => {
      cb([
        {
          itemId: "lost-x",
          reportType: "lost",
          itemName: "Blue Mechanical Keyboard",
          description: "Compact keyboard",
          category: "Electronics",
          color: "Blue",
          location: "Lab 2",
          imageUrl: null,
          imagePath: null,
          timestampMs: Date.now(),
          userId: "student-1",
          status: "open",
          aiStatus: "completed",
          createdAtMs: Date.now()
        },
        {
          itemId: "found-y",
          reportType: "found",
          itemName: "Silver Water Bottle",
          description: "Insulated bottle",
          category: "Other",
          color: "Silver",
          location: "Gym",
          imageUrl: null,
          imagePath: null,
          timestampMs: Date.now(),
          userId: "student-1",
          status: "open",
          aiStatus: "completed",
          createdAtMs: Date.now()
        }
      ]);
      return () => {};
    });
    const matchesSpy = vi.spyOn(detectiveService, "subscribeUserMatches").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const recSpy = vi.spyOn(detectiveService, "subscribeUserRecoveries").mockImplementation((_u, cb) => {
      cb([
        {
          recoveryId: "m1",
          matchId: "m1",
          lostItemId: "lost-x",
          foundItemId: "found-x",
          lostUserId: "student-1",
          foundUserId: "student-2",
          approvedBy: "admin-1",
          recoveryStatus: "approved_for_pickup",
          pickupLocation: "Main Security Office",
          adminNotes: "",
          approvedAtMs: Date.now(),
          recoveredAtMs: null
        }
      ]);
      return () => {};
    });
    const markReadSpy = vi.spyOn(detectiveService, "markNotificationRead").mockResolvedValue();

    renderWithAuth("/dashboard", { user: STUDENT_USER });

    expect(await screen.findByText(/Welcome back, Riya Patel/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /My Lost Reports/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /My Found Reports/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Recently Updated Reports/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Item Recovery Status/i })).toBeInTheDocument();
    expect(screen.getByText(/Main Security Office/i)).toBeInTheDocument();
    expect(screen.getByText(/Potential match found \(86% similarity\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Mark read$/i }));
    expect(markReadSpy).toHaveBeenCalledWith("n1");

    notifSpy.mockRestore();
    itemsSpy.mockRestore();
    matchesSpy.mockRestore();
    recSpy.mockRestore();
    markReadSpy.mockRestore();
  });
});
