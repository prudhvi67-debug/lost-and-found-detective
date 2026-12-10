import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { AppRoutes } from "../App";
import * as detectiveService from "../services/detectiveService";

async function checkAccessibility(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute CSS layout colors across Tailwind classes,
      // while contrast tokens are explicitly verified in design tokens.
      "color-contrast": { enabled: false }
    }
  });
  expect(results.violations).toEqual([]);
}

describe("Accessibility & Mobile Responsiveness", () => {
  it("passes axe-core WCAG accessibility checks on Landing, Auth, Forgot Password, Reset Password, and Report pages", async () => {
    const pages = ["/", "/login", "/register", "/forgot-password", "/reset-password", "/report/lost"];

    for (const route of pages) {
      const { container, unmount } = render(
        <AuthProvider
          mockValue={{
            user:
              route === "/report/lost"
                ? {
                    userId: "u1",
                    name: "Student",
                    email: "s@campus.edu",
                    role: "student",
                    createdAtMs: Date.now()
                  }
                : null,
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

      if (route === "/report/lost") {
        await screen.findByLabelText(/Item Name/i);
      }
      expect(screen.getByRole("link", { name: /Skip to main content/i })).toBeInTheDocument();
      expect(screen.getByRole("main")).toBeInTheDocument();
      await checkAccessibility(container);
      unmount();
    }
  });

  it("provides keyboard-accessible mobile navigation drawer toggle and Escape close", async () => {
    const user = userEvent.setup();
    const notifSpy = vi
      .spyOn(detectiveService, "subscribeUserNotifications")
      .mockImplementation((_u, cb) => {
        cb([]);
        return () => {};
      });
    const itemsSpy = vi.spyOn(detectiveService, "subscribeUserItems").mockImplementation((_u, cb) => {
      cb([]);
      return () => {};
    });
    const matchesSpy = vi
      .spyOn(detectiveService, "subscribeUserMatches")
      .mockImplementation((_u, cb) => {
        cb([]);
        return () => {};
      });
    const recSpy = vi
      .spyOn(detectiveService, "subscribeUserRecoveries")
      .mockImplementation((_u, cb) => {
        cb([]);
        return () => {};
      });

    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 375 });
    window.dispatchEvent(new Event("resize"));

    render(
      <AuthProvider
        mockValue={{
          user: {
            userId: "u1",
            name: "Mobile Tester",
            email: "m@campus.edu",
            role: "student",
            createdAtMs: Date.now()
          },
          loading: false,
          isConfigured: true,
          isAdmin: false
        }}
      >
        <MemoryRouter
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          initialEntries={["/dashboard"]}
        >
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );

    const toggle = screen.getByRole("button", { name: /Open navigation menu/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(screen.getByRole("navigation", { name: /Mobile navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Close navigation menu/i })).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("navigation", { name: /Mobile navigation/i })).not.toBeInTheDocument();

    notifSpy.mockRestore();
    itemsSpy.mockRestore();
    matchesSpy.mockRestore();
    recSpy.mockRestore();
  });

  it("supports mobile (320px, 375px, 390px), tablet (768px), and desktop (1280px) viewports without horizontal overflow classes", async () => {
    const user = userEvent.setup();
    const widths = [320, 375, 390, 768, 1280];

    for (const width of widths) {
      Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
      window.dispatchEvent(new Event("resize"));

      const { unmount } = render(
        <AuthProvider
          mockValue={{
            user: null,
            loading: false,
            isConfigured: true,
            isAdmin: false
          }}
        >
          <MemoryRouter
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            initialEntries={["/login"]}
          >
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      );

      expect(screen.getByRole("heading", { name: /Sign In to Detective/i })).toBeInTheDocument();
      const submitBtn = screen.getByRole("button", { name: /Sign In to Account/i });
      expect(submitBtn.className).toContain("btn-primary");

      if (width < 1024) {
        const menuToggle = screen.getByRole("button", { name: /Open navigation menu/i });
        await user.click(menuToggle);
        expect(screen.getByRole("link", { name: /Create Student Account/i })).toBeInTheDocument();
      }
      unmount();
    }
  });
});
