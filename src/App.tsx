import { useEffect, useRef, useState } from "react";
import { Hud } from "./components/Hud";
import { StartScreen } from "./components/StartScreen";
import type { WorldId } from "./engine/worlds";
import { useHandTracker } from "./hooks/useHandTracker";
import { useMouseHand } from "./hooks/useMouseHand";
import { useParticleEngine } from "./hooks/useParticleEngine";

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"menu" | "camera" | "mouse">("menu");
  const [world, setWorld] = useState<WorldId>(0);
  const tracker = useHandTracker();
  const readMouse = useMouseHand(mode === "mouse");
  const { stats, error } = useParticleEngine(canvasRef, {
    world,
    onWorldChange: setWorld,
    readHands: mode === "mouse" ? readMouse : tracker.read,
    playing: mode !== "menu",
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= "1" && e.key <= "4") setWorld((Number(e.key) - 1) as WorldId);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="stage" />
      {mode === "menu" ? (
        <StartScreen
          loading={tracker.status === "loading"}
          message={error || tracker.message}
          disabled={error !== ""}
          onCamera={async () => { if (await tracker.start()) setMode("camera"); }}
          onMouse={() => setMode("mouse")}
        />
      ) : (
        <Hud world={world} onWorld={setWorld} {...stats} withMouse={mode === "mouse"} />
      )}
      {mode === "camera" && (
        <canvas ref={tracker.previewRef} className="preview" width={320} height={240} role="img" aria-label="Your camera with the tracked hand points" />
      )}
    </>
  );
}
