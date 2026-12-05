import { useEffect, useRef, useState } from "react";
import "./app-update.css";

const UPDATE_CHECK_INTERVAL = 60_000;
const AUTO_DISMISS_DELAY = 10_000;
const ACTIVATION_TIMEOUT = 15_000;

export default function AppUpdate() {
  const [waiting, setWaiting] = useState(null);
  const [dismissed, setDismissed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [interacting, setInteracting] = useState(false);

  const requested = useRef(false);
  const timeout = useRef(null);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

    const sw = navigator.serviceWorker;

    let active = true;
    let registration;
    let installing;

    const inspect = () => {
      if (active && registration) {
        setWaiting(sw.controller ? registration.waiting : null);
      }
    };

    const watch = () => {
      installing?.removeEventListener("statechange", inspect);
      installing = registration.installing;
      installing?.addEventListener("statechange", inspect);
      inspect();
    };

    const check = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        registration
          ?.update()
          .then(inspect)
          .catch(() => {});
        inspect();
      }
    };

    const changed = () => {
      window.clearTimeout(timeout.current);

      if (requested.current) {
        window.location.reload();
      } else if (active) {
        setWaiting(null);
      }
    };

    sw.addEventListener("controllerchange", changed);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);

    const interval = window.setInterval(check, UPDATE_CHECK_INTERVAL);

    sw.register(`${import.meta.env.BASE_URL}sw.js`, {
      updateViaCache: "none",
    })
      .then((reg) => {
        if (!active) return;

        registration = reg;
        reg.addEventListener("updatefound", watch);

        watch();
        check();
      })
      .catch((error) => {
        console.error("Offline shell registration failed", error);
      });

    return () => {
      active = false;

      window.clearInterval(interval);
      window.clearTimeout(timeout.current);

      registration?.removeEventListener("updatefound", watch);
      installing?.removeEventListener("statechange", inspect);

      sw.removeEventListener("controllerchange", changed);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);

  // Collapse the notification after 10 seconds.
  useEffect(() => {
    if (!waiting || waiting === dismissed || busy || error || interacting) {
      return;
    }

    const timer = window.setTimeout(() => {
      setDismissed(waiting);
    }, AUTO_DISMISS_DELAY);

    return () => window.clearTimeout(timer);
  }, [waiting, dismissed, busy, error, interacting]);

  function dismiss() {
    setDismissed(waiting);
    setError("");
    setInteracting(false);
  }

  function activate() {
    if (!waiting || busy) return;

    if (window.location.pathname.includes("/editor")) {
      setError("Use Back to home to finish local capture before updating.");
      return;
    }

    const confirmed = window.confirm(
      "Update StateSync now? Make sure your working session " +
        "has been captured locally and other StateSync tabs are closed.",
    );

    if (!confirmed) return;

    setError("");
    setBusy(true);
    requested.current = true;

    const channel = new MessageChannel();

    const fail = (message) => {
      requested.current = false;
      setBusy(false);
      setError(message);

      channel.port1.close();
      window.clearTimeout(timeout.current);
    };

    channel.port1.onmessage = ({ data }) => {
      channel.port1.close();

      if (!data?.ok) {
        fail(data?.message || "Update failed. Try again.");
      }
    };

    timeout.current = window.setTimeout(() => {
      fail(
        "Update not confirmed. Close other tabs and reopen StateSync if needed.",
      );
    }, ACTIVATION_TIMEOUT);

    try {
      waiting.postMessage({ type: "ACTIVATE_UPDATE" }, [channel.port2]);
    } catch {
      fail("Update unavailable. Try again.");
    }
  }

  if (!waiting) return null;

  // Compact indicator when the notification is dismissed.
  if (waiting === dismissed) {
    return (
      <button
        type="button"
        className="app-update-indicator"
        aria-label="Review available application update"
        onClick={() => setDismissed(null)}
      >
        <span className="app-update-dot" aria-hidden="true" />
        Update available
      </button>
    );
  }

  return (
    <aside
      className="app-update"
      aria-label="Application update"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) {
          setInteracting(false);
        }
      }}
      onFocus={() => setInteracting(true)}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          !event.currentTarget.matches(":hover")
        ) {
          setInteracting(false);
        }
      }}
    >
      <div role="status">
        <strong>Update available</strong>
        <p>A new version of StateSync is ready.</p>
      </div>

      {error && <p role="alert">{error}</p>}

      <div className="app-update-actions">
        <button type="button" disabled={busy} onClick={activate}>
          {busy ? "Updating..." : "Update now"}
        </button>

        <button type="button" disabled={busy} onClick={dismiss}>
          Later
        </button>
      </div>
    </aside>
  );
}
