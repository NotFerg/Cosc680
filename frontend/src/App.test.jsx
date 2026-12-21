import { MemoryRouter } from "react-router";
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";

import App from "./App.jsx";
import { AuthProvider, useAuth } from "./auth/AuthProvider.jsx";
import {
  AuthenticationError,
  signInWithEmail,
} from "./services/authService.js";

// vi.mock("./lib/supabase.js", () => ({
//   supabase: null,
// }));

vi.mock("./lib/supabase.js", () => ({
  supabase: {
    from: () => ({
      select: async () => ({
        data: [],
        error: null,
      }),
    }),
  },
}));
vi.mock("./services/authService.js", async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    signInWithEmail: vi.fn(),
  };
});

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(cleanup);

function createMockClient() {
  let listener;

  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: null },
        error: null,
      }),

      onAuthStateChange: vi.fn((callback) => {
        listener = callback;

        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(),
            },
          },
        };
      }),
    },
  };

  return {
    client,

    emit(event, session) {
      listener?.(event, session);
    },
  };
}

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
  const mock = createMockClient();

  render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider client={mock.client}>
        <App />
        <AuthStateObserver />
      </AuthProvider>
    </MemoryRouter>,
  );

  await screen.findByRole("heading", {
    name: "Log In",
  });

  return mock;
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

describe("Authentication error handling UI", () => {
  it("does not expose unexpected internal error details", async () => {
    signInWithEmail.mockRejectedValue(
      new Error("Internal authentication configuration details"),
    );

    await renderLogin();

    submitLogin();

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Sign-in could not be completed. Please try again.",
      );
    });

    expect(
      screen.queryByText("Internal authentication configuration details"),
    ).toBeNull();

    expect(screen.getByTestId("auth-status").textContent).toBe(
      "unauthenticated",
    );

    expect(screen.getByTestId("has-user").textContent).toBe("false");

    expect(screen.getByTestId("has-session").textContent).toBe("false");

    expect(screen.getByRole("button", { name: "Log in" }).disabled).toBe(false);
  });

  it.each([
    [
      "INVALID_CREDENTIALS",
      "Email or password is incorrect. Please try again.",
    ],
    [
      "SERVICE_UNAVAILABLE",
      "Login service is temporarily unavailable. Please try again.",
    ],
  ])("displays safe feedback for %s", async (code, message) => {
    signInWithEmail.mockRejectedValue(new AuthenticationError(code));

    await renderLogin();

    submitLogin();

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(message);
    });

    expect(screen.getByTestId("auth-status").textContent).toBe(
      "unauthenticated",
    );

    expect(screen.getByTestId("has-user").textContent).toBe("false");

    expect(screen.getByTestId("has-session").textContent).toBe("false");

    expect(screen.getByRole("button", { name: "Log in" }).disabled).toBe(false);
  });

  it("uses the predefined message instead of modified error details", async () => {
    const error = new AuthenticationError("INVALID_CREDENTIALS");

    error.message = "Sensitive internal authentication details";

    signInWithEmail.mockRejectedValue(error);

    await renderLogin();

    submitLogin();

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Email or password is incorrect. Please try again.",
      );
    });

    expect(
      screen.queryByText("Sensitive internal authentication details"),
    ).toBeNull();
  });

  it("disables login during a pending request and restores it after failure", async () => {
    let rejectLogin;

    signInWithEmail.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          rejectLogin = reject;
        }),
    );

    await renderLogin();

    submitLogin();

    const button = screen.getByRole("button", {
      name: "Logging in…",
    });

    expect(button.disabled).toBe(true);

    fireEvent.click(button);

    expect(signInWithEmail).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectLogin(new AuthenticationError("SERVICE_UNAVAILABLE"));
    });

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Login service is temporarily unavailable. Please try again.",
      );
    });

    expect(screen.getByRole("button", { name: "Log in" }).disabled).toBe(false);

    expect(screen.getByTestId("auth-status").textContent).toBe(
      "unauthenticated",
    );
  });

  it("clears the previous error and allows successful login after retry", async () => {
    const mock = await renderLogin();

    signInWithEmail.mockRejectedValueOnce(
      new AuthenticationError("INVALID_CREDENTIALS"),
    );

    submitLogin();

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Email or password is incorrect. Please try again.",
      );
    });

    expect(screen.getByTestId("auth-status").textContent).toBe(
      "unauthenticated",
    );

    let resolveLogin;

    signInWithEmail.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );

    submitLogin();

    expect(screen.getByRole("status").textContent).toBe("");

    expect(
      screen.getByRole("button", {
        name: "Logging in…",
      }).disabled,
    ).toBe(true);

    const session = {
      access_token: "mock-access-token",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: "user-123",
        email: "customer@example.com",
      },
    };

    await act(async () => {
      mock.emit("SIGNED_IN", session);

      resolveLogin({
        user: session.user,
        session,
      });
    });

    await screen.findByRole("heading", {
      name: "Profile",
    });

    expect(screen.getByTestId("auth-status").textContent).toBe("authenticated");

    expect(screen.getByTestId("has-user").textContent).toBe("true");

    expect(screen.getByTestId("has-session").textContent).toBe("true");

    expect(signInWithEmail).toHaveBeenCalledTimes(2);

    expect(
      screen.queryByText("Email or password is incorrect. Please try again."),
    ).toBeNull();
  });
});
