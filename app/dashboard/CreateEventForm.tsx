"use client";

import { useState } from "react";
import { useCreateEvent, type CreateEventTierInput } from "../hooks/useCreateEvent";

interface TierRow extends CreateEventTierInput {
  /** Stable identity for React's key, independent of the row's position. */
  id: string;
}

function createEmptyTier(): TierRow {
  return { id: crypto.randomUUID(), name: "", price: "", supplyCap: "" };
}

// Mirrors MAX_TIERS in NovaEvents/src/lib.rs. The contract rejects an event
// with more tiers than this, so the UI must stop the organizer before they
// submit a transaction that is guaranteed to fail.
const MAX_TIERS = 20;

/**
 * YYYY-MM-DD in the user's own timezone, matching what a date input shows.
 * toISOString() would give the UTC date, which is a day off for part of
 * every day anywhere outside UTC.
 */
function localDateString(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

interface CreateEventFormProps {
  organizerAddress: string;
  onCreated?: () => void;
}

export default function CreateEventForm({
  organizerAddress,
  onCreated,
}: CreateEventFormProps) {
  const { createEvent, status, error, reset } = useCreateEvent(organizerAddress);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState("");
  const [fundingGoal, setFundingGoal] = useState("");
  const [tiers, setTiers] = useState<TierRow[]>([createEmptyTier()]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const today = localDateString(new Date());

  function updateTier(id: string, field: keyof CreateEventTierInput, value: string) {
    setTiers((prev) =>
      prev.map((tier) => (tier.id === id ? { ...tier, [field]: value } : tier))
    );
  }

  function addTier() {
    setTiers((prev) =>
      prev.length >= MAX_TIERS ? prev : [...prev, createEmptyTier()]
    );
  }

  function removeTier(id: string) {
    setTiers((prev) => prev.filter((tier) => tier.id !== id));
  }

  function validate(): string | null {
    if (!name.trim()) return "Event name is required.";
    if (!description.trim()) return "Description is required.";
    if (!venue.trim()) return "Venue is required.";
    if (!date) return "Date is required.";
    if (date < today) return "Date must be today or in the future.";
    if (!fundingGoal || !Number.isFinite(Number(fundingGoal)) || Number(fundingGoal) <= 0) return "Funding goal must be greater than 0.";
    if (tiers.length === 0) return "Add at least one ticket tier.";
    for (const tier of tiers) {
      if (!tier.name.trim() || !tier.price || !tier.supplyCap) {
        return "Every ticket tier needs a name, price, and supply cap.";
      }
      if (Number(tier.price) <= 0) return "Tier price must be greater than 0.";
      if (Number(tier.supplyCap) <= 0) return "Tier supply cap must be greater than 0.";
      if (!Number.isInteger(Number(tier.supplyCap)))
        return "Tier supply cap must be a whole number.";
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    reset();
    const validationMessage = validate();
    setValidationError(validationMessage);
    if (validationMessage) return;

    const trimmedTiers = tiers.map((tier) => ({
      name: tier.name.trim(),
      price: tier.price.trim(),
      supplyCap: tier.supplyCap.trim(),
    }));

    const succeeded = await createEvent({
      name: name.trim(),
      description: description.trim(),
      venue: venue.trim(),
      date,
      fundingGoal: fundingGoal.trim(),
      tiers: trimmedTiers,
    });
    if (succeeded) onCreated?.();
  }

  const pending = status === "pending";

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="create-event-name" className="text-sm text-slate-400">
            Event name
          </label>
          <input
            id="create-event-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-slate-900 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="create-event-venue" className="text-sm text-slate-400">
            Venue
          </label>
          <input
            id="create-event-venue"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            className="bg-slate-900 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white"
          />
        </div>

        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="create-event-description" className="text-sm text-slate-400">
            Description
          </label>
          <textarea
            id="create-event-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="bg-slate-900 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="create-event-date" className="text-sm text-slate-400">
            Date
          </label>
          <input
            id="create-event-date"
            type="date"
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="bg-slate-900 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="create-event-funding-goal" className="text-sm text-slate-400">
            Funding goal (USDC)
          </label>
          <input
            id="create-event-funding-goal"
            type="number"
            min="0"
            step="0.0000001"
            value={fundingGoal}
            onChange={(e) => setFundingGoal(e.target.value)}
            className="bg-slate-900 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white"
          />
        </div>
      </div>

      <div className="mt-6">
        <h3 className="text-sm font-medium text-slate-300 mb-3">Ticket tiers</h3>
        <div className="space-y-3">
          {tiers.map((tier, i) => (
            <div key={tier.id} className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_auto] gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label htmlFor={`tier-name-${tier.id}`} className="text-xs text-slate-500">
                  Tier name
                </label>
                <input
                  id={`tier-name-${tier.id}`}
                  value={tier.name}
                  onChange={(e) => updateTier(tier.id, "name", e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`tier-price-${tier.id}`} className="text-xs text-slate-500">
                  Price (USDC)
                </label>
                <input
                  id={`tier-price-${tier.id}`}
                  type="number"
                  min="0"
                  step="0.0000001"
                  value={tier.price}
                  onChange={(e) => updateTier(tier.id, "price", e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`tier-supply-${tier.id}`} className="text-xs text-slate-500">
                  Supply cap
                </label>
                <input
                  id={`tier-supply-${tier.id}`}
                  type="number"
                  min="1"
                  step="1"
                  value={tier.supplyCap}
                  onChange={(e) => updateTier(tier.id, "supplyCap", e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => removeTier(tier.id)}
                disabled={tiers.length === 1}
                aria-label={`Remove tier ${i + 1}`}
                className="sm:self-end text-slate-500 hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed text-sm px-2 py-2"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={addTier}
          disabled={tiers.length >= MAX_TIERS}
          className="mt-3 text-sm text-violet-400 hover:text-violet-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          + Add tier
        </button>
        {tiers.length >= MAX_TIERS && (
          <p className="mt-1 text-xs text-slate-500">
            You&apos;ve reached the maximum of 20 ticket tiers per event.
          </p>
        )}
      </div>

      {validationError && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {validationError}
        </p>
      )}

      {!validationError && status === "error" && error && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {error}
        </p>
      )}

      {status === "success" && (
        <p role="status" className="mt-4 text-sm text-green-400">
          Event created successfully.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-6 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-medium px-6 py-3 rounded-lg transition-colors"
      >
        {pending ? "Creating..." : "Create Event"}
      </button>
    </form>
  );
}
