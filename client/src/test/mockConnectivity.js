import { vi } from "vitest";

export function createMockConnectivity({
  initialOnline = true,
  eventTarget = window,
} = {}) {
  let online = Boolean(initialOnline);

  const onlineGetter = vi
    .spyOn(window.navigator, "onLine", "get")
    .mockImplementation(() => online);

  function isOnline() {
    return online;
  }

  function setOnline(nextOnline) {
    const next = Boolean(nextOnline);

    if (online === next) {
      return;
    }

    online = next;

    eventTarget.dispatchEvent(new window.Event(online ? "online" : "offline"));
  }

  function restore() {
    onlineGetter.mockRestore();
  }

  return {
    isOnline,
    setOnline,
    restore,
    goOnline: () => setOnline(true),
    goOffline: () => setOnline(false),
  };
}
