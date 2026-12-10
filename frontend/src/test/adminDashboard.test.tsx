import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { AppRoutes } from "../App";
import * as detectiveService from "../services/detectiveService";
import {
  ItemReport,
  MatchCandidate,
  POTENTIAL_MATCH_DISCLAIMER,
  UserProfile
} from "../types/models";

const ADMIN: UserProfile = {
  userId: "admin-1",
  name: "Chief Detective Admin",
  email: "admin@campus.edu",
  role: "admin",
  createdAtMs: Date.now()
};

describe("AdminDashboardPage full management & recovery coordination", () => {
  it("supports metrics, match review, all-reports moderation, user management, and activity logs", async () => {
    const user = userEvent.setup();
    const match: MatchCandidate = {
      matchId: "lost-1__found-1",
      lostItemId: "lost-1",
      foundItemId: "found-1",
      lostUserId: "s1",
      foundUserId: "s2",
      matchScore: 84,
      matchReasons: ["Matching category", "Same building"],
      verificationStatus: "submitted_for_review",
      verificationQuestions: [{ id: "q_1", prompt: "What sticker is inside?" }],
      aiFallback: false,
      needsAdminReview: true,
      disclaimer: POTENTIAL_MATCH_DISCLAIMER,
      createdAtMs: Date.now()
    };

    const itemsFixture: ItemReport[] = [
      {
        itemId: "lost-1",
        reportType: "lost",
        itemName: "Silver MacBook",
        description: "Lost laptop in library",
        category: "Electronics",
        color: "Silver",
        location: "Library",
        imageUrl: null,
        imagePath: null,
        timestampMs: Date.now(),
        userId: "s1",
        status: "open",
        aiStatus: "completed",
        moderationFlag: "none",
        createdAtMs: Date.now()
      }
    ];

    const usersFixture: UserProfile[] = [
      ADMIN,
      {
        userId: "s1",
        name: "Student One",
        email: "s1@campus.edu",
        role: "student",
        disabled: false,
        createdAtMs: Date.now()
      }
    ];

    const notifSpy = vi.spyOn(detectiveService, "subscribeUserNotifications").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const itemsSpy = vi.spyOn(detectiveService, "subscribeAdminItems").mockImplementation((cb) => {
      cb(itemsFixture);
      return () => {};
    });
    const matchesSpy = vi.spyOn(detectiveService, "subscribeAdminMatches").mockImplementation((cb) => {
      cb([match]);
      return () => {};
    });
    const recSpy = vi.spyOn(detectiveService, "subscribeAdminRecoveries").mockImplementation((cb) => {
      cb([]);
      return () => {};
    });
    const usersSpy = vi.spyOn(detectiveService, "subscribeAdminUsers").mockImplementation((cb) => {
      cb(usersFixture);
      return () => {};
    });
    const logsSpy = vi.spyOn(detectiveService, "subscribeAdminActivityLogs").mockImplementation((cb) => {
      cb([
        {
          logId: "log-1",
          actorId: "system",
          actorRole: "system",
          action: "spark_worker_processed_item",
          targetType: "item",
          targetId: "lost-1",
          summary: "Processed item lost-1 (1 match created).",
          createdAtMs: Date.now()
        }
      ]);
      return () => {};
    });

    const ctxSpy = vi.spyOn(detectiveService, "fetchAdminMatchContext").mockResolvedValue({
      lostItem: itemsFixture[0],
      foundItem: null,
      lostSecret: "Blue robotics sticker",
      foundSecret: "Blue robotics sticker inside lid",
      matchSecret: {
        matchId: match.matchId,
        expectedTraitsSummary: "Blue robotics sticker",
        uncertaintyNotes: "Strong match",
        advisoryConfidence: "high",
        advisorySummary: "Claimant matched private sticker clue.",
        claimantAnswers: [
          {
            questionId: "q_1",
            prompt: "What sticker is inside?",
            answer: "Blue robotics club sticker"
          }
        ]
      },
      recovery: null
    });
    const reviewSpy = vi.spyOn(detectiveService, "reviewMatchAndRecovery").mockResolvedValue({
      matchId: match.matchId,
      recoveryStatus: "approved_for_pickup"
    });
    const updateItemSpy = vi.spyOn(detectiveService, "adminUpdateItemReport").mockResolvedValue();
    const manageUserSpy = vi.spyOn(detectiveService, "adminManageUserAccount").mockResolvedValue();

    render(
      <AuthProvider
        mockValue={{
          user: ADMIN,
          loading: false,
          isConfigured: true,
          isAdmin: true
        }}
      >
        <MemoryRouter
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          initialEntries={["/admin"]}
        >
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );

    expect(await screen.findByText(/Total Lost Reports/i)).toBeInTheDocument();
    expect(screen.getByText(/Successfully Recovered/i)).toBeInTheDocument();

    const caseBtn = await screen.findByRole("button", { name: /Match: lost-1__found-1/i });
    await user.click(caseBtn);

    expect(await screen.findByText(/Claimant matched private sticker clue/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Approve Recovery/i }));
    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          matchId: "lost-1__found-1",
          decision: "approve_recovery"
        })
      );
    });

    await user.click(screen.getByRole("button", { name: /All Reports \(1\)/i }));
    await user.selectOptions(
      screen.getByLabelText(/Moderation flag for Silver MacBook/i),
      "suspicious"
    );
    expect(updateItemSpy).toHaveBeenCalledWith({
      itemId: "lost-1",
      moderationFlag: "suspicious"
    });

    await user.click(screen.getByRole("button", { name: /Users \(2\)/i }));
    await user.click(screen.getByRole("button", { name: /Suspend Student One/i }));
    expect(manageUserSpy).toHaveBeenCalledWith({ targetUserId: "s1", disabled: true });

    await user.click(screen.getByRole("button", { name: /Activity Log \(1\)/i }));
    expect(await screen.findByText(/Processed item lost-1/i)).toBeInTheDocument();

    notifSpy.mockRestore();
    itemsSpy.mockRestore();
    matchesSpy.mockRestore();
    recSpy.mockRestore();
    usersSpy.mockRestore();
    logsSpy.mockRestore();
    ctxSpy.mockRestore();
    reviewSpy.mockRestore();
    updateItemSpy.mockRestore();
    manageUserSpy.mockRestore();
  });
});
