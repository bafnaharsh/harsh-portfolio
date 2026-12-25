import { useRef } from "react";

const MIN_DISTANCE = 40;

/**
 * Handlers for swiping an element sideways with one finger. `onMove` gets how
 * far the finger is from where it started (0 when it lets go), `onSwipe` gets 1
 * for "next" (to the left) or -1 for "previous".
 *
 * Touch events, not pointer events: those need a touch-action, which would
 * also stop pinching and panning a zoomed photo.
 */
export function useSwipe(onSwipe, onMove) {
  const start = useRef(null);

  // 0 unless the finger went mostly sideways.
  const distance = ({ clientX, clientY }) => {
    const x = clientX - start.current.x;
    return Math.abs(x) > 2 * Math.abs(clientY - start.current.y) ? x : 0;
  };
  const cancel = () => {
    if (start.current) onMove(0);
    start.current = null;
  };

  return {
    onTouchStart: (event) => {
      cancel();
      const zoomed = window.visualViewport?.scale > 1.05;
      if (event.touches.length > 1 || zoomed) return;
      const { clientX: x, clientY: y } = event.touches[0];
      start.current = { x, y };
    },
    onTouchMove: (event) => {
      if (!start.current) return;
      const x = distance(event.touches[0]);
      if (x && event.cancelable) event.preventDefault(); // or a swipe to the right also goes back a page
      onMove(x);
    },
    onTouchEnd: (event) => {
      if (!start.current) return;
      const x = distance(event.changedTouches[0]);
      cancel();
      if (Math.abs(x) >= MIN_DISTANCE) onSwipe(x < 0 ? 1 : -1);
    },
    onTouchCancel: cancel,
  };
}
