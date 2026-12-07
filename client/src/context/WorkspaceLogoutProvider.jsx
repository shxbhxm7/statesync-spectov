import { useCallback, useMemo, useRef, useState } from "react";
import { WorkspaceLogoutContext } from "./WorkspaceLogoutContext.js";
import { useSyncState } from "../hooks/useSync.js";
import { leaveWorkspace } from "../workspaceEntry.js";
import { performWorkspaceLogout } from "../services/workspaceLogout.js";

export default function WorkspaceLogoutProvider({ children }) {
  const { online } = useSyncState();
  const supported = ["private", "demo"].includes(globalThis.__STATESYNC_ENTRY_KIND__);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const prepareRef = useRef(null);

  const registerPreparation = useCallback((prepare) => {
    prepareRef.current = prepare;
    return () => {
      if (prepareRef.current === prepare) prepareRef.current = null;
    };
  }, []);

  const logout = useCallback(async () => {
    if (!supported || online === false || inFlight.current) return;
    inFlight.current = true;
    setError("");
    try {
      const completed = await performWorkspaceLogout({
        confirm: (message) => {
          const approved = window.confirm(message);
          if (approved) setLeaving(true);
          return approved;
        },
        prepare: () => prepareRef.current?.(),
        leave: leaveWorkspace,
      });
      if (completed) return; // Keep controls locked until location.replace completes.
    } catch (cause) {
      setError(cause?.message || "Unable to sign out. Please try again.");
    }
    inFlight.current = false;
    setLeaving(false);
  }, [supported, online]);

  const value = useMemo(() => ({ supported, leaving, error, logout, registerPreparation, disabled: leaving || online === false }), [supported, leaving, error, logout, registerPreparation, online]);
  return <WorkspaceLogoutContext.Provider value={value}>{children}</WorkspaceLogoutContext.Provider>;
}
