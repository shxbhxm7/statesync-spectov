import { useEffect } from "react";

export function useScrollCapture(dispatch, enabled, interval = 150) {
  useEffect(() => {
    if (!enabled) return;

    let timer = null;

    function capture() {
      dispatch({
        type: "SET_SCROLL",
        payload: window.scrollY,
      });
    }

    function handleScroll() {
      if (timer !== null) return;

      timer = setTimeout(() => {
        timer = null;
        capture();
      }, interval);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      clearTimeout(timer);

      window.removeEventListener("scroll", handleScroll);
    };
  }, [dispatch, enabled, interval]);
}
