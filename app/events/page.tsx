"use client";

import { useState } from "react";
import Nav from "../components/Nav";
import EventCard from "./EventCard";
import { useEvents } from "../hooks/useEvents";

const STATUS_FILTERS = ["All", "Active", "Ended", "Cancelled"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

function LoadingGrid() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading events"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="bg-slate-900 border border-white/10 rounded-xl p-6 animate-pulse"
        >
          <div className="h-5 bg-slate-700 rounded w-3/4 mb-3" />
          <div className="h-4 bg-slate-800 rounded w-1/2 mb-6" />
          <div className="flex justify-between items-center">
            <div className="h-4 bg-slate-800 rounded w-1/3" />
            <div className="h-8 bg-violet-700/40 rounded-lg w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function EventsPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const { events, loading, error, retry } = useEvents(
    statusFilter === "All" ? undefined : statusFilter
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Nav />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Events</h1>
          <p className="text-slate-400">
            All events are settled on Stellar. Ticket sales, sponsorships, and
            payouts are publicly verifiable.
          </p>
        </div>

        <div className="flex gap-2 mb-8" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === status
                  ? "bg-violet-600 text-white"
                  : "bg-slate-900 border border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {loading && <LoadingGrid />}

        {!loading && error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-10 text-center">
            <p className="text-red-300 font-medium mb-2">
              Couldn&apos;t load events
            </p>
            <p className="text-slate-400 text-sm mb-6">{error}</p>
            <button
              onClick={retry}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && events.length === 0 && (
          <div className="bg-slate-900 border border-white/10 rounded-xl p-12 text-center">
            <p className="text-lg font-semibold mb-2">No events yet</p>
            <p className="text-slate-400 text-sm">
              Check back soon — new events will show up here as they&apos;re
              created.
            </p>
          </div>
        )}

        {!loading && !error && events.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
