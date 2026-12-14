import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import type { EventDetail as EventDetailData } from "../../hooks/useEvent";

vi.mock("../../hooks/useEvent", () => ({ useEvent: vi.fn() }));
vi.mock("../../hooks/useEventSummary", () => ({ useEventSummary: vi.fn() }));
vi.mock("../../hooks/useWallet", () => ({ useWallet: vi.fn() }));
vi.mock("../../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../../components/Nav", () => ({ default: () => null }));

import EventDetail from "./EventDetail";
import { useEvent } from "../../hooks/useEvent";
import { useEventSummary } from "../../hooks/useEventSummary";
import { useWallet } from "../../hooks/useWallet";
import { useToast } from "../../context/ToastContext";

const mockUseEvent = vi.mocked(useEvent);
const mockUseEventSummary = vi.mocked(useEventSummary);
const mockUseWallet = vi.mocked(useWallet);
const mockUseToast = vi.mocked(useToast);

const STUB_EVENT: EventDetailData = {
  id: "1",
  name: "StellarFest 2026",
  description: "A festival for Stellar builders.",
  venue: "The Grand Hall",
  date: "2026-11-01T00:00:00Z",
  organizer_address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK",
  funding_goal: "500000000000",
  current_balance: "125000000000",
  status: "active",
  tiers: [
    { id: "t1", name: "General", price: "50000000", supply_cap: 100, tickets_sold: 40 },
    { id: "t2", name: "VIP", price: "200000000", supply_cap: 10, tickets_sold: 10 },
  ],
  sponsorships: [
    {
      sponsor_address: "GASPONSOR1ADDRESS000000000000000000000000000000000000000",
      amount: "1000000000",
    },
  ],
};

function eventState(overrides: Partial<ReturnType<typeof useEvent>> = {}) {
  return {
    event: null,
    loading: false,
    error: null,
    notFound: false,
    refetch: vi.fn(),
    ...overrides,
  };
}

function walletState(overrides: Partial<ReturnType<typeof useWallet>> = {}) {
  return {
    address: null,
    isConnecting: false,
    isInitializing: false,
    error: null,
    connect: vi.fn(),
    disconnect: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  mockUseWallet.mockReturnValue(walletState());
  mockUseToast.mockReturnValue({ showToast: vi.fn(), removeToast: vi.fn(), toasts: [] });
  mockUseEventSummary.mockReturnValue({ summary: null, loading: false, error: null });
});

describe("EventDetail", () => {
  it("shows a loading skeleton", () => {
    mockUseEvent.mockReturnValue(eventState({ loading: true }));
    render(<EventDetail id="1" />);

    expect(screen.getByLabelText("Loading event details")).toBeInTheDocument();
  });

  it("shows a 404 state for an unknown event id", () => {
    mockUseEvent.mockReturnValue(eventState({ notFound: true }));
    render(<EventDetail id="unknown" />);

    expect(screen.getByText("Event not found")).toBeInTheDocument();
  });

  it("shows an error state when the fetch fails", () => {
    mockUseEvent.mockReturnValue(
      eventState({ error: "Failed to fetch event (500)" })
    );
    render(<EventDetail id="1" />);

    expect(screen.getByText("Couldn't load this event")).toBeInTheDocument();
  });

  it("gives the user a way back to the events list from the error state", () => {
    mockUseEvent.mockReturnValue(
      eventState({ error: "Failed to fetch event (500)" })
    );
    render(<EventDetail id="1" />);

    expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
      "href",
      "/events"
    );
  });

  it('shows "Date TBA" when the API omits a date it couldn\'t represent', () => {
    // The API drops `date` for an on-chain date_unix past what JavaScript
    // can represent (~year 275760) instead of failing the request.
    mockUseEvent.mockReturnValue(eventState({ event: { ...STUB_EVENT, date: undefined } }));
    render(<EventDetail id="1" />);

    expect(screen.getByText(/The Grand Hall · Date TBA/)).toBeInTheDocument();
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
  });

  it("renders event details, tiers, and sponsorships", () => {
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    expect(screen.getByText("StellarFest 2026")).toBeInTheDocument();
    expect(screen.getByText("A festival for Stellar builders.")).toBeInTheDocument();
    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByText("VIP")).toBeInTheDocument();
    // Sponsor address is shortened to first-6…last-6 chars
    expect(screen.getByText(/GASPON\.\.\./)).toBeInTheDocument();
  });

  it("gives the sponsorships table an accessible name", () => {
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    expect(screen.getByRole("table", { name: /sponsorships/i })).toBeInTheDocument();
  });

  it("disables Buy Ticket and Sponsor when wallet is not connected", () => {
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    const buyButtons = screen.getAllByRole("button", { name: "Buy Ticket" });
    expect(buyButtons[0]).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sponsor" })).toBeDisabled();
  });

  it("visibly explains why Buy Ticket is disabled, not just via a title tooltip", () => {
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    expect(
      screen.getAllByText(/connect your wallet to buy a ticket/i).length
    ).toBeGreaterThan(0);
  });

  it("marks a sold-out tier and keeps it disabled even when wallet is connected", () => {
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    expect(screen.getByRole("button", { name: "Sold out" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Buy Ticket" })).toBeEnabled();
  });

  it("shows confirmation step when wallet is connected and a valid amount is entered", () => {
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    fireEvent.change(screen.getByLabelText("Sponsorship amount (USDC)"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sponsor" }));

    // After clicking Sponsor with a valid amount the panel transitions to the
    // confirmation step showing the staged amount and Confirm & Sponsor button.
    expect(screen.getByText("Confirm sponsorship")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm & Sponsor" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("disables Confirm & Sponsor if the wallet disconnects while on the confirmation step", () => {
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    const { rerender } = render(<EventDetail id="1" />);

    fireEvent.change(screen.getByLabelText("Sponsorship amount (USDC)"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sponsor" }));
    expect(screen.getByRole("button", { name: "Confirm & Sponsor" })).toBeEnabled();

    // Wallet disconnect is reachable from Nav on every page, including this
    // one, while the confirmation step is still showing.
    mockUseWallet.mockReturnValue(walletState({ address: null }));
    rerender(<EventDetail id="1" />);

    expect(screen.getByRole("button", { name: "Confirm & Sponsor" })).toBeDisabled();
    expect(
      screen.getByText(/wallet disconnected.*reconnect to continue/i)
    ).toBeInTheDocument();
  });

  it("returns to the amount-input step when Back is clicked", () => {
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    fireEvent.change(screen.getByLabelText("Sponsorship amount (USDC)"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sponsor" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(screen.getByLabelText("Sponsorship amount (USDC)")).toBeInTheDocument();
  });

  it("shows exactly one toast and refetches exactly once when a sponsorship settles under StrictMode", async () => {
    // SponsorPanel handles the status -> toast/refetch transition directly in
    // its render body (not a useEffect), which React's StrictMode
    // double-invokes for every render in development to catch exactly this
    // kind of impure render. A real network/toast side effect in render can
    // fire twice per transition instead of once.
    const showToast = vi.fn();
    const refetch = vi.fn();
    mockUseToast.mockReturnValue({ showToast, removeToast: vi.fn(), toasts: [] });
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT, refetch }));

    render(
      <StrictMode>
        <EventDetail id="1" />
      </StrictMode>
    );

    fireEvent.change(screen.getByLabelText("Sponsorship amount (USDC)"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sponsor" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm & Sponsor" }));

    // submit() always throws today (not wired up to the contract yet — see
    // useSponsorEvent.ts), so this reliably reaches the "error" terminal
    // state without needing to fake a real contract call.
    await waitFor(() => expect(showToast).toHaveBeenCalled());

    expect(showToast).toHaveBeenCalledTimes(1);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("shows a validation error when an invalid amount is submitted", () => {
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    fireEvent.change(screen.getByLabelText("Sponsorship amount (USDC)"), {
      target: { value: "-5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sponsor" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Amount must be greater than 0."
    );
  });

  it("rejects an amount with trailing non-numeric characters instead of silently truncating it", () => {
    mockUseWallet.mockReturnValue(
      walletState({ address: "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK" })
    );
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    render(<EventDetail id="1" />);

    const amountInput = screen.getByLabelText("Sponsorship amount (USDC)");
    // Let the literal reach validation instead of number-input sanitization clearing it.
    amountInput.setAttribute("type", "text");
    fireEvent.change(amountInput, { target: { value: "25abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Sponsor" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Amount must be greater than 0."
    );
    expect(screen.queryByText("Confirm sponsorship")).not.toBeInTheDocument();
  });

  it("shows the financial summary once it loads", () => {
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    mockUseEventSummary.mockReturnValue({
      summary: {
        ticket_revenue: "100000000",
        sponsorship_total: "50000000",
        total_collected: "150000000",
        total_paid_out: "25000000",
        balance: "125000000",
        refunded_total: "0",
        royalty_total: "1000000",
      },
      loading: false,
      error: null,
    });
    render(<EventDetail id="1" />);

    expect(screen.getByText("Financials")).toBeInTheDocument();
    expect(screen.getByText("2.5 USDC")).toBeInTheDocument();
  });

  it("does not show the financial summary while it's still loading", () => {
    mockUseEvent.mockReturnValue(eventState({ event: STUB_EVENT }));
    mockUseEventSummary.mockReturnValue({ summary: null, loading: true, error: null });
    render(<EventDetail id="1" />);

    expect(screen.queryByText("Financials")).not.toBeInTheDocument();
  });
});
