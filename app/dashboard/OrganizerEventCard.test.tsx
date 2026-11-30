import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import OrganizerEventCard from "./OrganizerEventCard";
import type { OrganizerEvent } from "../hooks/useOrganizerEvents";
import { useTicketCheckIn } from "../hooks/useTicketCheckIn";

let actualUseTicketCheckIn: typeof import("../hooks/useTicketCheckIn").useTicketCheckIn;

vi.mock("../hooks/useTicketCheckIn", async () => {
  const actual = await vi.importActual<typeof import("../hooks/useTicketCheckIn")>(
    "../hooks/useTicketCheckIn"
  );
  return { ...actual, useTicketCheckIn: vi.fn() };
});

const mockUseTicketCheckIn = vi.mocked(useTicketCheckIn);

const STUB_EVENT: OrganizerEvent = {
  id: "1",
  name: "StellarFest 2026",
  tickets_sold: 40,
  current_balance: "125000000000",
};

beforeEach(async () => {
  cleanup();
  if (!actualUseTicketCheckIn) {
    actualUseTicketCheckIn = (
      await vi.importActual<typeof import("../hooks/useTicketCheckIn")>(
        "../hooks/useTicketCheckIn"
      )
    ).useTicketCheckIn;
  }
  mockUseTicketCheckIn.mockImplementation(actualUseTicketCheckIn);
});

afterEach(() => {
  mockUseTicketCheckIn.mockReset();
});

describe("OrganizerEventCard", () => {
  it("shows ticket sales count and balance", () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);

    expect(screen.getByText(/40 tickets sold/)).toBeInTheDocument();
    expect(screen.getByText(/12,500 USDC/)).toBeInTheDocument();
  });

  it("disables Check In until a ticket ID is entered", () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);
    expect(screen.getByRole("button", { name: "Check In" })).toBeDisabled();
  });

  it("shows the not-wired-up-yet error after submitting a ticket ID", async () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);

    fireEvent.change(screen.getByLabelText("Ticket ID"), { target: { value: "42" } });
    fireEvent.click(screen.getByRole("button", { name: "Check In" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/issue #92/);
  });

  it("clears a stale check-in message once the ticket ID is edited again", async () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);

    fireEvent.change(screen.getByLabelText("Ticket ID"), { target: { value: "42" } });
    fireEvent.click(screen.getByRole("button", { name: "Check In" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/issue #92/);

    fireEvent.change(screen.getByLabelText("Ticket ID"), { target: { value: "43" } });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the ticket ID field once a manual check-in succeeds", async () => {
    mockUseTicketCheckIn.mockReturnValue({
      checkInFromQr: vi.fn(),
      checkInFromTicketId: vi.fn().mockResolvedValue(undefined),
      status: "idle",
      message: null,
      reset: vi.fn(),
    });
    const { rerender } = render(<OrganizerEventCard event={STUB_EVENT} />);

    fireEvent.change(screen.getByLabelText("Ticket ID"), { target: { value: "42" } });
    fireEvent.click(screen.getByRole("button", { name: "Check In" }));
    expect(screen.getByLabelText("Ticket ID")).toHaveValue("42");

    // Simulate the hook's status flipping to "success" once redeemTicket
    // resolves, as it does for real in useTicketCheckIn.
    mockUseTicketCheckIn.mockReturnValue({
      checkInFromQr: vi.fn(),
      checkInFromTicketId: vi.fn().mockResolvedValue(undefined),
      status: "success",
      message: "Ticket #42 checked in.",
      reset: vi.fn(),
    });
    rerender(<OrganizerEventCard event={STUB_EVENT} />);

    expect(await screen.findByText("Ticket #42 checked in.")).toBeInTheDocument();
    // Otherwise a second accidental click re-submits the same, already-
    // redeemed ticket ID.
    expect(screen.getByLabelText("Ticket ID")).toHaveValue("");
  });

  it("does not render the camera scanner until 'Scan QR' is clicked", () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);
    expect(screen.queryByLabelText(/Camera preview/)).not.toBeInTheDocument();
  });

  it("reflects the scanner's open/closed state via aria-expanded", () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);

    const toggle = screen.getByRole("button", { name: "Scan QR" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Close scanner" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
  });

  it("shows the scanner's camera-unavailable fallback when opened in a camera-less environment", async () => {
    render(<OrganizerEventCard event={STUB_EVENT} />);

    fireEvent.click(screen.getByRole("button", { name: "Scan QR" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Enter the ticket ID manually/);
    expect(screen.getByRole("button", { name: "Close scanner" })).toBeInTheDocument();
  });
});
