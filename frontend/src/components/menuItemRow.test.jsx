// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import MenuItemRow from "./menuItemRow.jsx";

describe("MenuItemRow", () => {
  it("prevents customers from adding unavailable items", () => {
    const onAdd = vi.fn();

    const unavailableItem = {
      item_no: 3,
      name: "Short Black",
      price_nzd: 4.2,
      is_available: false,
    };

    render(
      <ul>
        <MenuItemRow
          item={unavailableItem}
          onAdd={onAdd}
        />
      </ul>
    );

    try {
      expect(screen.getByText("Sold out")).toBeTruthy();

      const button = screen.getByRole("button", {
        name: "Add to order",
      });

      expect(button.disabled).toBe(true);

      fireEvent.click(button);

      expect(onAdd).not.toHaveBeenCalled();
    } finally {
      cleanup();
    }
  });
});
