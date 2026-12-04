export function createMockBroadcastChannel() {
  const channels = new Set();

  return class MockBroadcastChannel extends EventTarget {
    constructor(name) {
      super();

      this.name = name;
      this.closed = false;

      channels.add(this);
    }

    postMessage(data) {
      if (this.closed) {
        throw new Error("Channel is closed");
      }

      for (const channel of channels) {
        if (channel === this || channel.closed || channel.name !== this.name) {
          continue;
        }

        const payload = structuredClone(data);

        queueMicrotask(() => {
          if (!channel.closed) {
            channel.dispatchEvent(
              new MessageEvent("message", {
                data: payload,
              }),
            );
          }
        });
      }
    }

    close() {
      this.closed = true;

      channels.delete(this);
    }
  };
}
