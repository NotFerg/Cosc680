
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInMock } = vi.hoisted(() => ({
  signInMock: vi.fn(),
}));

vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      signInWithPassword: signInMock,
    },
  },
}));

import { loginWithEmail } from "./authService";

describe("loginWithEmail", () => {
  beforeEach(() => {
    signInMock.mockReset();
  });

  it("returns the user when login succeeds", async () => {
    const user = { id: "test-user-1" };

    signInMock.mockResolvedValue({
      data: {
        user,
        session: { access_token: "test-token" },
      },
      error: null,
    });

    const result = await loginWithEmail(
      "test@example.com",
      "Password123!"
    );

    expect(result).toEqual(user);
    expect(signInMock).toHaveBeenCalledWith({
      email: "test@example.com",
      password: "Password123!",
    });
  });

  it("rejects invalid credentials", async () => {
    signInMock.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "Invalid login credentials" },
    });

    await expect(
      loginWithEmail("test@example.com", "wrong-password")
    ).rejects.toThrow("Authentication failed");
  });

  it("rejects a missing session", async () => {
    signInMock.mockResolvedValue({
      data: {
        user: { id: "test-user-1" },
        session: null,
      },
      error: null,
    });

    await expect(
      loginWithEmail("test@example.com", "Password123!")
    ).rejects.toThrow("Authentication failed");
  });

  it("handles authentication service failures", async () => {
    signInMock.mockRejectedValue(new Error("Network error"));

    await expect(
      loginWithEmail("test@example.com", "Password123!")
    ).rejects.toThrow("Network error");
  });
});
