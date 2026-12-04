import {
  COORDINATION_CONFIG,
  COORDINATION_MESSAGE,
} from "./coordinationConfig.js";

export function createSyncChannel({
  Channel = globalThis.BroadcastChannel,

  name = COORDINATION_CONFIG.CHANNEL_NAME,
} = {}) {
  const supported = typeof Channel === "function";

  const listeners = new Set();

  let channel = null;

  function handleMessage(event) {
    const message = event.data;

    if (
      message?.version !== COORDINATION_CONFIG.MESSAGE_VERSION ||
      message?.type !== COORDINATION_MESSAGE.QUEUE_CHANGED
    ) {
      return;
    }

    for (const listener of [...listeners]) {
      try {
        listener(message);
      } catch (error) {
        console.error("Synchronization channel listener failed", error);
      }
    }
  }

  function start() {
    if (!supported || channel) {
      return;
    }

    channel = new Channel(name);

    channel.addEventListener("message", handleMessage);
  }

  function notifyQueueChanged() {
    if (!channel) {
      return false;
    }

    channel.postMessage({
      version: COORDINATION_CONFIG.MESSAGE_VERSION,

      type: COORDINATION_MESSAGE.QUEUE_CHANGED,
    });

    return true;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Channel listener must be a function");
    }

    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  }

  function stop() {
    if (!channel) {
      return;
    }

    channel.removeEventListener("message", handleMessage);

    channel.close();

    channel = null;
  }

  return {
    supported,
    start,
    stop,
    subscribe,
    notifyQueueChanged,
  };
}
