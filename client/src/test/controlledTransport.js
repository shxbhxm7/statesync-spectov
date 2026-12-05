import { vi } from "vitest";

import { createDeferred } from "./deferred.js";

export function createControlledTransport() {
  const uploads = [];
  const waiters = new Map();

  let closed = false;

  const transport = vi.fn((record, { signal } = {}) => {
    const response = createDeferred();

    const upload = {
      record,
      signal,

      resolve(value = { revision: record.revision }) {
        response.resolve(value);
      },

      reject(error) {
        response.reject(error);
      },
    };

    const index = uploads.length;

    uploads.push(upload);

    const waiter = waiters.get(index);

    if (waiter) {
      waiter.resolve(upload);

      waiters.delete(index);
    }

    if (closed) {
      upload.resolve();
    }

    return response.promise;
  });

  function waitForUpload(index = 0) {
    if (uploads[index]) {
      return Promise.resolve(uploads[index]);
    }

    if (closed) {
      return Promise.reject(new Error("Controlled transport is closed"));
    }

    if (!waiters.has(index)) {
      waiters.set(index, createDeferred());
    }

    return waiters.get(index).promise;
  }

  function close() {
    closed = true;

    for (const upload of uploads) {
      upload.resolve();
    }

    for (const waiter of waiters.values()) {
      waiter.reject(new Error("Controlled transport is closed"));
    }

    waiters.clear();
  }

  return {
    transport,
    uploads,
    waitForUpload,
    close,
  };
}
