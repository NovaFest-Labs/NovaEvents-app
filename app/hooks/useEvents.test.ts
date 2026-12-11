import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useEvents } from "./useEvents";

const STUB_RESPONSE = [
  {
    id: "1",
    name: "StellarFest 2026",
    venue: "The Grand Hall",
    date: "2026-11-01T00:00:00Z",
    funding_goal: "500000000000",
    current_balance: "125000000000",
    tier_count: 3,
  },
];

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useEvents", () => {
  it("starts in a loading state", () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useEvents());

    expect(result.current.loading).toBe(true);
    expect(result.current.events).toEqual([]);
  });

  it("populates events on a successful fetch", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => STUB_RESPONSE,
    } as Response);

    const { result } = renderHook(() => useEvents());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.events).toEqual(STUB_RESPONSE);
    expect(result.current.error).toBeNull();
  });

  it("sets an error message when the response is not ok", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    } as Response);

    const { result } = renderHook(() => useEvents());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/500/);
    expect(result.current.events).toEqual([]);
  });

  it("re-fetches when retry is called", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({}),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => STUB_RESPONSE,
      } as Response);

    const { result } = renderHook(() => useEvents());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/503/);

    act(() => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.events).toEqual(STUB_RESPONSE);
  });

  it("aborts the previous request and ignores its result when retry is called mid-flight", async () => {
    let resolveFetch1: (value: Response) => void;
    const fetch1Promise = new Promise<Response>(
      (resolve) => (resolveFetch1 = resolve)
    );
    const STALE_RESPONSE = [{ ...STUB_RESPONSE[0], id: "stale" }];

    vi.mocked(fetch)
      .mockReturnValueOnce(fetch1Promise)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => STUB_RESPONSE,
      } as Response);

    const { result } = renderHook(() => useEvents());
    expect(result.current.loading).toBe(true);

    // Call retry before the first fetch resolves.
    act(() => {
      result.current.retry();
    });

    // Resolve the first (now-superseded) fetch after retry has already
    // started the second one. A real aborted fetch would reject, but a
    // response can also already be in flight past the point abort() takes
    // effect, so the hook must not trust this result either way.
    resolveFetch1!({
      ok: true,
      json: async () => STALE_RESPONSE,
    } as Response);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.events).toEqual(STUB_RESPONSE);
  });

  it("includes a status query param when a status filter is given", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => STUB_RESPONSE,
    } as Response);

    renderHook(() => useEvents("Active"));

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const calledUrl = vi.mocked(fetch).mock.calls[0][0] as string;
    expect(calledUrl).toMatch(/\?status=Active$/);
  });

  it("omits the status query param when no status filter is given", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => STUB_RESPONSE,
    } as Response);

    renderHook(() => useEvents());

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const calledUrl = vi.mocked(fetch).mock.calls[0][0] as string;
    expect(calledUrl).not.toMatch(/status/);
  });

  it("re-fetches when the status filter changes", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => STUB_RESPONSE,
    } as Response);

    const { rerender } = renderHook(({ status }) => useEvents(status), {
      initialProps: { status: "Active" as string | undefined },
    });

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    rerender({ status: "Ended" });

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const secondUrl = vi.mocked(fetch).mock.calls[1][0] as string;
    expect(secondUrl).toMatch(/\?status=Ended$/);
  });
});
