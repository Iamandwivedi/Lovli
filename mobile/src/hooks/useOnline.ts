// Connectivity as a boolean (decision 24). True until the phone says it has
// no connection at all, so a wrong reading can never lock "Get replies".
//
// The netinfo native module arrived with this redesign. A dev build made
// before it does not have it, and loading the package then throws inside
// Metro's module loader, where a try and catch cannot reach it. So the native
// module is looked up first, and the package is only loaded when it is there.
// Without it the app simply never reports offline.
import { useEffect, useState } from "react";
import { NativeModules, Platform, TurboModuleRegistry } from "react-native";

type NetInfoState = { isConnected: boolean | null };
type NetInfoApi = { addEventListener: (listener: (state: NetInfoState) => void) => () => void };

let cached: NetInfoApi | null | undefined;

const hasNativeModule = (): boolean => {
  if (Platform.OS === "web") return true; // the web build uses the browser
  try {
    return !!(TurboModuleRegistry?.get?.("RNCNetInfo") ?? NativeModules.RNCNetInfo);
  } catch {
    return false;
  }
};

const loadNetInfo = (): NetInfoApi | null => {
  if (cached !== undefined) return cached;
  if (!hasNativeModule()) {
    cached = null;
    return cached;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-community/netinfo");
    cached = (mod?.default ?? mod) as NetInfoApi;
  } catch {
    cached = null;
  }
  return cached;
};

export const useOnline = (): boolean => {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const netInfo = loadNetInfo();
    if (!netInfo) return;
    try {
      return netInfo.addEventListener((state) => setOnline(state.isConnected !== false));
    } catch {
      return;
    }
  }, []);
  return online;
};
