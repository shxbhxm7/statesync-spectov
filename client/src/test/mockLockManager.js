export function createMockLockManager() {
  const queues = new Map();

  function request(name, options, callback) {
    return new Promise((resolve, reject) => {
      const signal = options.signal;

      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }

      const queue = queues.get(name) ?? [];

      queues.set(name, queue);

      const entry = {
        started: false,
        callback,
        resolve,
        reject,
        signal,
        onAbort: null,
      };

      entry.onAbort = () => {
        if (entry.started) {
          return;
        }

        const index = queue.indexOf(entry);

        if (index !== -1) {
          queue.splice(index, 1);
        }

        signal?.removeEventListener("abort", entry.onAbort);

        reject(signal.reason);

        if (queue.length === 0) {
          queues.delete(name);
        }
      };

      signal?.addEventListener("abort", entry.onAbort, { once: true });

      queue.push(entry);

      if (queue.length === 1) {
        drain(name, queue);
      }
    });
  }

  function drain(name, queue) {
    const entry = queue[0];

    if (!entry) {
      queues.delete(name);
      return;
    }

    entry.started = true;

    entry.signal?.removeEventListener("abort", entry.onAbort);

    Promise.resolve()
      .then(() =>
        entry.callback({
          name,
          mode: "exclusive",
        }),
      )
      .then(entry.resolve, entry.reject)
      .finally(() => {
        queue.shift();

        drain(name, queue);
      });
  }

  return { request };
}
