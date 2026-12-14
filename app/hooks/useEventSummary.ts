"use client";

import { useEffect, useState } from "react";
import { getApiBaseUrl } from "../lib/env";

export interface EventFinancialSummary {
  ticket_revenue: string;
  sponsorship_total: string;
  total_collected: string;
  total_paid_out: string;
  balance: string;
  refunded_total: string;
  royalty_total: string;
}

interface UseEventSummaryResult {
  summary: EventFinancialSummary | null;
  loading: boolean;
  error: string | null;
}

/**
 * Fetches an event's audited financial summary from the API
 * (GET /api/events/:id/summary).
 */
export function useEventSummary(id: string): UseEventSummaryResult {
  const [summary, setSummary] = useState<EventFinancialSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const baseUrl = getApiBaseUrl();

    async function fetchSummary() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`${baseUrl}/api/events/${id}/summary`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Failed to fetch event summary (${response.status})`);
        }
        const data = (await response.json()) as EventFinancialSummary;
        if (controller.signal.aborted) return;
        setSummary(data);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to fetch event summary");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    fetchSummary();
    return () => controller.abort();
  }, [id]);

  return { summary, loading, error };
}
