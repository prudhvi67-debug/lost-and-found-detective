import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { AppRoutes } from "../App";
import * as detectiveService from "../services/detectiveService";
import { ItemReport, MatchCandidate, POTENTIAL_MATCH_DISCLAIMER, UserProfile } from "../types/models";

const STUDENT: UserProfile = {
  userId: "student-1",
  name: "Aarav",
  email: "aarav@campus.edu",
  role: "student",
  createdAtMs: Date.now()
};

const ITEMS_FIXTURE: ItemReport[] = [
  {
    itemId: "item-a",
    reportType: "found",
    itemName: "Silver Graphing Calculator",
    description: "Found TI-84 calculator near Math Building room 204",
    imageUrl: null,
    imagePath: null,
    category: "Electronics",
    color: "Silver",
    location: "Math Building",
    timestampMs: Date.now(),
    userId: "student-2",
    status: "open",
    aiStatus: "completed",
    aiSummary: "Silver scientific/graphing calculator found in Math Building.",
    createdAtMs: Date.now()
  },
  {
    itemId: "item-b",
    reportType: "lost",
    itemName: "Navy Canvas Backpack",
    description: "Lost navy backpack near Student Union cafeteria",
    imageUrl: null,
    imagePath: null,
    category: "Bags & Accessories",
    color: "Navy",
    location: "Student Union",
    timestampMs: Date.now(),
    userId: "student-1",
    status: "open",
    aiStatus: "completed",
    createdAtMs: Date.now()
  }
];

function renderApp(route: string) {
  return render(
    <AuthProvider
      mockValue={{
        user: STUDENT,
        loading: false,
        isConfigured: true,
        isAdmin: false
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

describe("BrowseItemsPage, MyReportsPage, and MatchResultsPage", () => {
  it("filters browse items and shows empty state with reset action", async () => {
    const user = userEvent.setup();
    const notifSpy = vi.spyOn(detectiveService, "subscribeUserNotifications").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const browseSpy = vi.spyOn(detectiveService, "subscribeBrowseItems").mockImplementation((cb) => {
      cb(ITEMS_FIXTURE);
      return () => {};
    });

    renderApp("/browse");
    expect(await screen.findByText("Silver Graphing Calculator")).toBeInTheDocument();
    expect(screen.getByText("Navy Canvas Backpack")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Search Keywords/i), "Calculator");
    expect(screen.getByText("Silver Graphing Calculator")).toBeInTheDocument();
    expect(screen.queryByText("Navy Canvas Backpack")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Search Keywords/i), "NonExistentQuery");
    expect(await screen.findByText(/No matching reports found/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reset Filters/i }));
    expect(await screen.findByText("Navy Canvas Backpack")).toBeInTheDocument();

    notifSpy.mockRestore();
    browseSpy.mockRestore();
  });

  it("allows closing and deleting own report in My Reports", async () => {
    const user = userEvent.setup();
    const notifSpy = vi.spyOn(detectiveService, "subscribeUserNotifications").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const userItemsSpy = vi.spyOn(detectiveService, "subscribeUserItems").mockImplementation((_u, cb) => {
      cb([ITEMS_FIXTURE[1]]);
      return () => {};
    });
    const statusSpy = vi.spyOn(detectiveService, "updateOwnItemStatus").mockResolvedValue();
    const deleteSpy = vi.spyOn(detectiveService, "deleteOwnItemReport").mockResolvedValue();

    renderApp("/my-reports");
    expect(await screen.findByText("Navy Canvas Backpack")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Close Report/i }));
    expect(statusSpy).toHaveBeenCalledWith("item-b", "closed");

    await user.click(screen.getByRole("button", { name: /Delete Navy Canvas Backpack/i }));
    await user.click(screen.getByRole("button", { name: /Confirm Delete/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("item-b");
    });

    notifSpy.mockRestore();
    userItemsSpy.mockRestore();
    statusSpy.mockRestore();
    deleteSpy.mockRestore();
  });

  it("displays potential AI matches with score and reasons on MatchResultsPage", async () => {
    const notifSpy = vi.spyOn(detectiveService, "subscribeUserNotifications").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const matchFixture: MatchCandidate = {
      matchId: "item-b__item-a",
      lostItemId: "item-b",
      foundItemId: "item-a",
      lostUserId: "student-1",
      foundUserId: "student-2",
      matchScore: 79,
      matchReasons: ["Matching color tone", "Proximate campus zone"],
      verificationStatus: "pending_verification",
      verificationQuestions: [{ id: "q_1", prompt: "What keychain is attached?" }],
      aiFallback: false,
      needsAdminReview: false,
      disclaimer: POTENTIAL_MATCH_DISCLAIMER,
      createdAtMs: Date.now()
    };
    const matchesSpy = vi.spyOn(detectiveService, "subscribeUserMatches").mockImplementation((_u, cb) => {
      cb([matchFixture]);
      return () => {};
    });
    const itemSpy = vi.spyOn(detectiveService, "fetchItemById").mockImplementation(async (id) => {
      return ITEMS_FIXTURE.find((i) => i.itemId === id) ?? null;
    });

    renderApp("/matches");
    expect(await screen.findByText("79%")).toBeInTheDocument();
    expect(screen.getByText(/Matching color tone/i)).toBeInTheDocument();
    expect(screen.getAllByText(/No photograph uploaded \(text-based match\)/i)).toHaveLength(2);
    expect(screen.getByText("Student Union")).toBeInTheDocument();
    expect(screen.getByText("Math Building")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Verify Ownership/i })).toHaveAttribute(
      "href",
      "/verify/item-b__item-a"
    );

    notifSpy.mockRestore();
    matchesSpy.mockRestore();
    itemSpy.mockRestore();
  });
});
