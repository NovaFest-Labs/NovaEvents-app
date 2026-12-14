import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useEventSummary } from "./useEventSummary";

const STUB_SUMMARY = {
  ticket_revenue: "100000000",
  sponsorship_total: "50000000",
  total_collected: "150000000",
  total_paid_out: "0",
  balance: "150000000",
  refunded_total: "0",
  royalty_total: "0",
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useEventSummary", () => {
  it("starts in a loading state", () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useEventSummary("1"));

    expect(result.current.loading).toBe(true);
    expect(result.current.summary).toBeNull();
  });

  it("populates the summary on a successful fetch", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => STUB_SUMMARY,
    } as Response);

    const { result } = renderHook(() => useEventSummary("1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.summary).toEqual(STUB_SUMMARY);
    expect(result.current.error).toBeNull();
  });

  it("sets an error message when the response is not ok", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    } as Response);

    const { result } = renderHook(() => useEventSummary("1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/500/);
    expect(result.current.summary).toBeNull();
  });

  it("requests the summary endpoint for the given event id", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => STUB_SUMMARY,
    } as Response);

    renderHook(() => useEventSummary("42"));

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const calledUrl = vi.mocked(fetch).mock.calls[0][0] as string;
    expect(calledUrl).toMatch(/\/api\/events\/42\/summary$/);
  });
});
