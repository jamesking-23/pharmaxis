import { useEffect, useState } from "react";
import { AppState } from "react-native";
import * as Network from "expo-network";

/**
 * Device connectivity from the OS (expo-network), updated the moment Android reports a change.
 * `online` is false only when the OS says there is no connection or no internet reachability;
 * an unknown reachability (null, reported briefly after a change) counts as online.
 */
type Listener = (online: boolean) => void;
let current = true;
const listeners = new Set<Listener>();

const toOnline = (s: Network.NetworkState) => s.isConnected !== false && s.isInternetReachable !== false;

function set(next: boolean) {
  if (next === current) return;
  current = next;
  for (const l of listeners) l(next);
}

let started = false;
function start() {
  if (started) return;
  started = true;
  const check = () => Network.getNetworkStateAsync().then((s) => set(toOnline(s))).catch(() => undefined);
  void check();
  Network.addNetworkStateListener((s) => set(toOnline(s)));
  // Re-check on resume: changes while the app was in the background may not be delivered.
  AppState.addEventListener("change", (state) => { if (state === "active") void check(); });
}

/** Last known connectivity; used by the cache to skip slow network attempts while offline. */
export function isOnline() {
  start();
  return current;
}

/** Subscribe to connectivity changes. Returns an unsubscribe function. */
export function onConnectivityChange(l: Listener) {
  start();
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function useOnline() {
  const [online, setOnline] = useState(isOnline);
  useEffect(() => {
    setOnline(isOnline());
    return onConnectivityChange(setOnline);
  }, []);
  return online;
}
