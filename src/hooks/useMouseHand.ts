import { useCallback, useEffect, useRef } from "react";
import { mouseHand, type Hand, type View } from "../engine/hand";

/** The pointer as an open palm. Hold the button to pinch. */
export function useMouseHand(active: boolean) {
  const pointer = useRef({ x: 0.9, y: 0, down: false }) /* -1 to 1 across the window */;

  useEffect(() => {
    if (!active) return;
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / innerWidth - 0.5) * 2;
      pointer.current.y = (0.5 - e.clientY / innerHeight) * 2;
    };
    const down = (e: PointerEvent) => { move(e); pointer.current.down = true; };
    const up = () => { pointer.current.down = false; };
    addEventListener("pointermove", move);
    addEventListener("pointerdown", down);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  }, [active]);

  return useCallback((view: View): Hand[] => {
    const { x, y, down } = pointer.current;
    return [mouseHand(x * view.x, y * view.y, down)];
  }, []);
}
