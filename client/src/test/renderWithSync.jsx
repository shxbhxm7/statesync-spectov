import { StrictMode } from "react";

import {
  render,
} from "@testing-library/react";

import SyncProvider from "../context/SyncProvider.jsx";

import {
  createMockSyncEngine,
} from "./mockSyncEngine.js";

export function renderWithSync(
  ui,
  {
    enabled = true,
    strictMode = false,
    mock = createMockSyncEngine(),
    ...renderOptions
  } = {},
) {
  function Wrapper({ children }) {
    const provider = (
      <SyncProvider
        enabled={enabled}
        createEngine={mock.createEngine}
      >
        {children}
      </SyncProvider>
    );

    return strictMode ? (
      <StrictMode>
        {provider}
      </StrictMode>
    ) : (
      provider
    );
  }

  const result = render(ui, {
    ...renderOptions,
    wrapper: Wrapper,
  });

  return {
    ...result,
    mock,
    engine: mock.engine,
  };
}