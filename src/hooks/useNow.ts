"use client";

import { useEffect, useState } from "react";

/**
 * The current time, as render-safe state.
 *
 * Calling `Date.now()` during render is impure — two renders of the same
 * component can disagree, which is exactly the bug that makes an "overdue"
 * badge flicker. Holding it in state makes render deterministic, and the
 * interval means a task actually becomes overdue on screen while someone is
 * looking at it rather than only after a refresh.
 *
 * @param intervalMs how often to re-read the clock. Defaults to a minute,
 *   which is the finest granularity any due-date UI in this app displays.
 */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
