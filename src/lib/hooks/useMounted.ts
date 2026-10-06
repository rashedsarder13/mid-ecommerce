"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** false on the server and during hydration, true on the client afterwards. */
export function useMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
