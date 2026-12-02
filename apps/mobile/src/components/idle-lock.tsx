import { useEffect, useRef, type ReactNode } from "react";
import { AppState, View } from "react-native";
import { MOBILE_STAFF_IDLE_TIMEOUT_MS } from "@pharmaxis/core";
import { useSession } from "@/lib/session";
import { setLockReason } from "@/lib/staff-login";

/**
 * Staff (PIN) sessions end after MOBILE_STAFF_IDLE_TIMEOUT_MS without a touch, including time
 * spent in the background. The device keeps the staff login, so signing back in needs only the
 * PIN. Unsynced offline sales are kept (see cacheClear).
 */
export function IdleLock({ children }: { children: ReactNode }) {
  const { session, signOut } = useSession();
  const isStaff = session?.user.app_metadata?.system_account === true;
  const last = useRef(Date.now());
  useEffect(() => {
    if (!isStaff) return;
    last.current = Date.now();
    const check = () => {
      if (Date.now() - last.current > MOBILE_STAFF_IDLE_TIMEOUT_MS) {
        void setLockReason("idle").then(() => signOut({ local: true }));
      }
    };
    const timer = setInterval(check, 15_000);
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") check(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [isStaff, signOut]);
  return (
    <View style={{ flex: 1 }} onStartShouldSetResponderCapture={() => { last.current = Date.now(); return false; }} onMoveShouldSetResponderCapture={() => { last.current = Date.now(); return false; }}>
      {children}
    </View>
  );
}
