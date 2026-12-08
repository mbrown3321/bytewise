import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimezoneSync } from "./timezone-sync";

const { saveDetectedTimezone } = vi.hoisted(() => ({
  saveDetectedTimezone: vi.fn(async () => {}),
}));
vi.mock("@/lib/profile/actions", () => ({ saveDetectedTimezone }));

it("saves the browser's timezone once", () => {
  const { rerender } = render(<TimezoneSync />);
  rerender(<TimezoneSync />);
  expect(saveDetectedTimezone).toHaveBeenCalledExactlyOnceWith(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
});
