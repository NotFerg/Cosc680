// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

import { OrderSubmissionFeedback } from "./OrderSubmissionFeedback.jsx";

afterEach(cleanup);

describe("OrderSubmissionFeedback", () => {
  it("displays an appropriate message for rejected orders", () => {
    render(
      <OrderSubmissionFeedback
        result={{
          outcome: "rejected",
          message: "Please review your order and try again.",
        }}
      />
    );

    const alert = screen.getByRole("alert");

    expect(alert.textContent).toContain("Order not accepted");
    expect(alert.textContent).toContain(
      "Please review your order and try again."
    );
  });

  it("displays an unknown status without claiming failure", () => {
    render(
      <OrderSubmissionFeedback
        result={{
          outcome: "unknown",
          message: "Your order may have been accepted.",
        }}
      />
    );

    const alert = screen.getByRole("alert");

    expect(alert.textContent).toContain("Order status unknown");
    expect(alert.textContent).toContain(
      "Your order may have been accepted."
    );
    expect(alert.textContent).not.toContain("Order not accepted");
  });

  it("does not display an error for successful orders", () => {
    render(
      <OrderSubmissionFeedback
        result={{
          outcome: "success",
          orderId: "d81e8e75-398a-429b-aab0-c473767d1ef3",
          status: "received",
        }}
      />
    );

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not display feedback before submission", () => {
    render(<OrderSubmissionFeedback result={null} />);

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
