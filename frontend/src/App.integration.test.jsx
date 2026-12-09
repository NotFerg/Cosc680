import { MemoryRouter } from "react-router";
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { AuthRetryableFetchError } from "@supabase/supabase-js";

import App from "./App.jsx";
import { AuthProvider, useAuth } from "./auth/AuthProvider.jsx";
import { supabase } from "./lib/supabase.js";

vi.mock("./lib/supabase.js", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
    },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();

  supabase.auth.getSession.mockResolvedValue({
    data: { session: null },
    error: null,
  });

  supabase.auth.onAuthStateChange.mockReturnValue({
    data: {
      subscription: {
        unsubscribe: vi.fn(),
      },
    },
  });
});

afterEach(cleanup);

function AuthStateObserver() {
  const { status, user, session } = useAuth();

  return (
    <div>
      <p data-testid='auth-status'>{status}</p>
      <p data-testid='has-user'>{String(Boolean(user))}</p>
      <p data-testid='has-session'>{String(Boolean(session))}</p>
    </div>
  );
}

async function renderLogin() {
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider client={supabase}>
        <App />
        <AuthStateObserver />
      </AuthProvider>
    </MemoryRouter>,
  );

  await screen.findByRole("heading", {
    name: "Log In",
  });
}

function submitLogin() {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "customer@example.com" },
  });

  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "test-password" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
}

describe("Customer signup", () => {
  const user = { id: "auth-user-1", email: "customer@example.com" };

  async function submitSignup(confirmPassword = "test-password") {
    await renderLogin();
    fireEvent.click(screen.getByRole("link", { name: "Register" }));
    fireEvent.change(await screen.findByLabelText("First Name"), {
      target: { value: "  Hana  " },
    });
    fireEvent.change(screen.getByLabelText("Last Name"), {
      target: { value: "  Lee  " },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: user.email },
    });
    fireEvent.change(screen.getByLabelText("Phone Number"), {
      target: { value: "0211234567" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "test-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm Password"), {
      target: { value: confirmPassword },
    });
    fireEvent.click(screen.getByRole("button", { name: "Register" }));
  }

  it("stops signup when the passwords differ", async () => {
    await submitSignup("different-password");
    await screen.findByText("Passwords do not match. Please enter them again.");
    expect(supabase.auth.signUp).not.toHaveBeenCalled();
  });

  it("sends the display name and shows the confirmation step when there is no session", async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user, session: null },
      error: null,
    });
    await submitSignup();
    await screen.findByRole("heading", { name: "Check your email" });
    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: user.email,
      password: "test-password",
      options: {
        data: { display_name: "Hana Lee", phone: "0211234567" },
        emailRedirectTo: new URL("/account", window.location.origin).href,
      },
    });
    fireEvent.click(screen.getByRole("link", { name: "Log in" }));
    await screen.findByRole("heading", { name: "Log In" });
  });

  it("opens the account when Auth issues a session immediately", async () => {
    const session = {
      user,
      access_token: "test-token",
      expires_at: Date.now() / 1000 + 3600,
    };
    supabase.auth.signUp.mockResolvedValue({
      data: { user, session },
      error: null,
    });
    await submitSignup();
    const [onAuthChange] = supabase.auth.onAuthStateChange.mock.calls[0];
    await act(async () => onAuthChange("SIGNED_IN", session));
    await screen.findByRole("heading", { name: "Welcome to ChowChurch" });
  });
});

describe("Authentication error integration", () => {
  it.each([
    [
      {
        status: 400,
        code: "invalid_credentials",
        message: "Invalid password",
      },
      "Email or password is incorrect. Please try again.",
    ],
    [
      {
        status: 400,
        code: "user_not_found",
        message: "User does not exist",
      },
      "Email or password is incorrect. Please try again.",
    ],
    [
      new AuthRetryableFetchError("Failed to fetch", 0),
      "Login service is temporarily unavailable. Please try again.",
    ],
    [
      {
        status: 400,
        code: "unexpected_failure",
        message: "Internal authentication details",
      },
      "Sign-in could not be completed. Please try again.",
    ],
  ])("handles SDK error %o safely", async (error, message) => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {
        user: null,
        session: null,
      },
      error,
    });

    await renderLogin();

    submitLogin();

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(message);
    });

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "customer@example.com",
      password: "test-password",
    });

    expect(screen.queryByText(error.message)).toBeNull();

    expect(screen.getByTestId("auth-status").textContent).toBe(
      "unauthenticated",
    );

    expect(screen.getByTestId("has-user").textContent).toBe("false");

    expect(screen.getByTestId("has-session").textContent).toBe("false");

    expect(screen.getByRole("button", { name: "Log in" }).disabled).toBe(false);
  });
});
