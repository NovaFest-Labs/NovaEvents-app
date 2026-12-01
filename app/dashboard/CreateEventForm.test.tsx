import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateEventForm from "./CreateEventForm";
import * as useCreateEventModule from "../hooks/useCreateEvent";

const STUB_ADDRESS = "GBWMCCC3NHSKLAOJDBKKYW7SSH2PFTTNVFKWKH6BDLSZRA4ZBXVQBBK";

beforeEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "StellarFest" } });
  fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "The Grand Hall" } });
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "A great event." } });
  // Far enough out that it stays a future date whenever the suite runs.
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2099-12-31" } });
  fireEvent.change(screen.getByLabelText("Funding goal (USDC)"), { target: { value: "1000" } });
  fireEvent.change(screen.getByLabelText("Tier name"), { target: { value: "General" } });
  fireEvent.change(screen.getByLabelText("Price (USDC)"), { target: { value: "50" } });
  fireEvent.change(screen.getByLabelText("Supply cap"), { target: { value: "100" } });
}

describe("CreateEventForm", () => {
  it("associates each field's label with its input", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);

    for (const label of ["Event name", "Venue", "Description", "Date", "Funding goal (USDC)"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("starts with a single ticket tier row", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    expect(screen.getAllByLabelText("Tier name")).toHaveLength(1);
  });

  it("adds another tier row when 'Add tier' is clicked", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fireEvent.click(screen.getByText("+ Add tier"));
    expect(screen.getAllByLabelText("Tier name")).toHaveLength(2);
  });

  it("does not allow removing the last remaining tier", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    expect(screen.getByLabelText("Remove tier 1")).toBeDisabled();
  });

  it("disables 'Add tier' once the contract's 20-tier cap is reached", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    const addTierButton = screen.getByText("+ Add tier");

    for (let i = 1; i < 20; i++) {
      fireEvent.click(addTierButton);
    }

    expect(screen.getAllByLabelText("Tier name")).toHaveLength(20);
    expect(addTierButton).toBeDisabled();
    expect(screen.getByText(/maximum of 20 ticket tiers/i)).toBeInTheDocument();
  });

  it("shows a validation error when required fields are missing", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Event name is required.");
  });

  it("rejects a date in the past", () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fillRequiredFields();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2000-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Date must be today or in the future.");
  });

  it('rejects "Infinity" as a funding goal without creating an event', () => {
    const createEvent = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(useCreateEventModule, "useCreateEvent").mockReturnValue({
      createEvent,
      status: "idle",
      error: null,
      reset: vi.fn(),
    });

    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fillRequiredFields();
    const fundingGoal = screen.getByLabelText("Funding goal (USDC)");
    // Let the literal reach validation instead of number-input sanitization clearing it.
    fundingGoal.setAttribute("type", "text");
    fireEvent.change(fundingGoal, { target: { value: "Infinity" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Funding goal must be greater than 0.");
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("submits and shows the not-wired-up-yet error once all fields are valid", async () => {
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fillRequiredFields();
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/issue #92/);
  });
  
  it("does not call onCreated when createEvent fails", async () => {
    const createEvent = vi.fn().mockResolvedValue(false);
    vi.spyOn(useCreateEventModule, "useCreateEvent").mockReturnValue({
      createEvent,
      status: "error",
      error: "Event creation isn't wired up to the contract yet — see issue #92.",
      reset: vi.fn(),
    });
    const onCreated = vi.fn();

    render(<CreateEventForm organizerAddress={STUB_ADDRESS} onCreated={onCreated} />);
    fillRequiredFields();
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));
    await screen.findByRole("alert");

    expect(onCreated).not.toHaveBeenCalled();
  });

  it("calls onCreated when createEvent succeeds", async () => {
    const createEvent = vi.fn().mockResolvedValue(true);
    vi.spyOn(useCreateEventModule, "useCreateEvent").mockReturnValue({
      createEvent,
      status: "success",
      error: null,
      reset: vi.fn(),
    });
    const onCreated = vi.fn();

    render(<CreateEventForm organizerAddress={STUB_ADDRESS} onCreated={onCreated} />);
    fillRequiredFields();
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    await vi.waitFor(() => expect(createEvent).toHaveBeenCalled());
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("strips leading/trailing whitespace from a submitted tier name", async () => {
    const createEvent = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(useCreateEventModule, "useCreateEvent").mockReturnValue({
      createEvent,
      status: "idle",
      error: null,
      reset: vi.fn(),
    });

    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fillRequiredFields();
    fireEvent.change(screen.getByLabelText("Tier name"), { target: { value: "  VIP  " } });
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    await vi.waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent.mock.calls[0][0].tiers[0].name).toBe("VIP");
  });

  it("keeps focus on the tier a user is editing when an earlier tier is removed", async () => {
    const user = userEvent.setup();
    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);

    fireEvent.change(screen.getByLabelText("Tier name"), { target: { value: "Alpha" } });
    fireEvent.click(screen.getByText("+ Add tier"));

    const tierNameInputs = screen.getAllByLabelText("Tier name");
    fireEvent.change(tierNameInputs[1], { target: { value: "Beta" } });

    const betaInput = screen.getAllByLabelText("Tier name")[1];
    await user.click(betaInput);
    expect(document.activeElement).toBe(betaInput);

    fireEvent.click(screen.getByLabelText("Remove tier 1"));

    // Only "Beta"'s row remains. With a stable per-tier key, React reuses
    // the same DOM node the user was focused in, so focus survives the
    // removal instead of being dropped back to the document body.
    expect(document.activeElement).toBe(betaInput);
    expect(screen.getByLabelText("Tier name")).toHaveValue("Beta");
  });

  describe("'today' follows the user's local calendar date, not UTC", () => {
    const originalTz = process.env.TZ;

    afterEach(() => {
      vi.useRealTimers();
      process.env.TZ = originalTz;
    });

    function atLocalTime(tz: string, isoInstant: string) {
      process.env.TZ = tz;
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(isoInstant));
    }

    it("accepts today's local date in the evening west of UTC", () => {
      // 9pm on Oct 21 in New York is already Oct 22 in UTC.
      atLocalTime("America/New_York", "2026-10-22T01:00:00Z");
      const createEvent = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(useCreateEventModule, "useCreateEvent").mockReturnValue({
        createEvent,
        status: "idle",
        error: null,
        reset: vi.fn(),
      });

      render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
      fillRequiredFields();
      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-10-21" } });
      fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(createEvent).toHaveBeenCalledOnce();
      expect(screen.getByLabelText("Date")).toHaveAttribute("min", "2026-10-21");
    });

    it("rejects yesterday's local date just after midnight east of UTC", () => {
      // 00:30 on Oct 22 in Lagos is still Oct 21 in UTC.
      atLocalTime("Africa/Lagos", "2026-10-21T23:30:00Z");

      render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
      fillRequiredFields();
      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-10-21" } });
      fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

      expect(screen.getByRole("alert")).toHaveTextContent("Date must be today or in the future.");
      expect(screen.getByLabelText("Date")).toHaveAttribute("min", "2026-10-22");
    });
  });

  it("rejects a non-integer tier supply cap, since the contract's supply_cap is a u32", () => {
    const createEvent = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(useCreateEventModule, "useCreateEvent").mockReturnValue({
      createEvent,
      status: "idle",
      error: null,
      reset: vi.fn(),
    });

    render(<CreateEventForm organizerAddress={STUB_ADDRESS} />);
    fillRequiredFields();
    const supplyCap = screen.getByLabelText("Supply cap");
    // Let the literal reach validation instead of number-input sanitization clearing it.
    supplyCap.setAttribute("type", "text");
    fireEvent.change(supplyCap, { target: { value: "2.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tier supply cap must be a whole number."
    );
    expect(createEvent).not.toHaveBeenCalled();
  });
});
