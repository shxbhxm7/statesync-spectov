export function createCaptureController({
  persist,
  delay = 500,
  onStatus = () => {},
}) {
  let timer = null;
  let pending = null;
  let inFlight = null;
  let disposed = false;

  function clearTimer() {
    clearTimeout(timer);
    timer = null;
  }

  function schedule(snapshot) {
    if (disposed) return;

    pending = snapshot;

    clearTimer();
    onStatus("pending");

    timer = setTimeout(() => {
      void flush().catch(() => {});
    }, delay);
  }

  async function flush() {
    clearTimer();

    if (inFlight) {
      await inFlight;
      return flush();
    }

    if (!pending) return;

    const snapshot = pending;
    pending = null;

    onStatus("syncing");

    inFlight = Promise.resolve().then(() => persist(snapshot));

    try {
      await inFlight;

      onStatus(pending ? "pending" : "synced");
    } catch (error) {
      pending ??= snapshot;

      onStatus("error", error);
      throw error;
    } finally {
      inFlight = null;
    }

    if (pending) {
      return flush();
    }
  }

  function dispose() {
    disposed = true;
    clearTimer();
  }

  return {
    schedule,
    flush,
    dispose,
  };
}
