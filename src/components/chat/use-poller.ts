"use client";

import { useCallback, useEffect, useRef } from "react";

const MAX_DELAY_MS = 60_000;

type PollerOptions = {
  /** Time between runs (it stretches after failures, up to a minute). */
  intervalMs: number;
  enabled: boolean;
  /** Run once right away when (re)started, instead of waiting a full interval. */
  immediate?: boolean;
  /** Skip runs while the tab is hidden and run right away when it becomes visible again (default true). */
  pauseWhenHidden?: boolean;
  /** Restarts the loop (and the immediate run) when it changes, e.g. a changed filter. */
  resetKey?: unknown;
};

/**
 * Runs `task` repeatedly, one run at a time. `task` returns false (or throws) when it failed; the next run is then
 * delayed (2x, 4x, ... up to a minute) so an outage is not hammered. Returns a function that runs the task now.
 */
export function usePoller(task: () => Promise<boolean | void>, options: PollerOptions): () => void {
  const { intervalMs, enabled, immediate = false, pauseWhenHidden = true, resetKey } = options;
  const taskRef = useRef(task);
  const runNowRef = useRef<() => void>(() => {});

  useEffect(() => {
    taskRef.current = task;
  });

  useEffect(() => {
    if (!enabled) {
      runNowRef.current = () => {};
      return;
    }
    let stopped = false;
    let running = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const paused = () => pauseWhenHidden && document.hidden;

    const schedule = () => {
      clearTimeout(timer);
      if (stopped || paused()) return; // resumed by the visibilitychange listener
      const delay = Math.min(intervalMs * 2 ** Math.min(failures, 5), MAX_DELAY_MS);
      timer = setTimeout(run, delay);
    };

    async function run() {
      if (stopped || running || paused()) return;
      running = true;
      try {
        failures = (await taskRef.current()) === false ? failures + 1 : 0;
      } catch {
        failures += 1;
      }
      running = false;
      schedule();
    }

    const runNow = () => {
      clearTimeout(timer);
      void run();
    };
    runNowRef.current = runNow;

    const onVisibility = () => {
      if (!document.hidden) runNow();
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (immediate) void run();
    else schedule();

    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      runNowRef.current = () => {};
    };
  }, [enabled, intervalMs, immediate, pauseWhenHidden, resetKey]);

  return useCallback(() => runNowRef.current(), []);
}
