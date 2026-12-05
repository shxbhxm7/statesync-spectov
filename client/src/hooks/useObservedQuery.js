import { useEffect, useState } from "react";

import { liveQuery } from "dexie";

export function useObservedQuery(
  query,
  initialData,
  errorMessage = "Unable to retrieve local data",
) {
  const [state, setState] = useState(() => ({
    data: initialData,
    loading: true,
    error: null,
  }));

  useEffect(() => {
    let active = true;

    const subscription = liveQuery(query).subscribe({
      next(data) {
        if (!active) {
          return;
        }

        setState({
          data,
          loading: false,
          error: null,
        });
      },

      error(error) {
        if (!active) {
          return;
        }

        setState((previous) => ({
          ...previous,
          loading: false,
          error: error?.message ?? errorMessage,
        }));
      },
    });

    return () => {
      active = false;

      subscription.unsubscribe();
    };
  }, [query, errorMessage]);

  return state;
}
