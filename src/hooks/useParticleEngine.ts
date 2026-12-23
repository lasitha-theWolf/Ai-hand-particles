import { useEffect, useRef, useState, type RefObject } from "react";
import { viewFor, type Hand, type View } from "../engine/hand";
import { ParticleEngine } from "../engine/ParticleEngine";
import type { WorldId } from "../engine/worlds";

interface Options {
  world: WorldId;
  onWorldChange: (world: WorldId) => void;
  readHands: (view: View) => Hand[];
  /** Once someone is playing, slow computers may drop to fewer particles. */
  playing: boolean;
}

/** Runs the engine on a canvas. The animation loop stays outside React, so it never waits for a render. */
export function useParticleEngine(canvasRef: RefObject<HTMLCanvasElement | null>, options: Options) {
  const [stats, setStats] = useState({ particles: 0, fps: 0 });
  const [error, setError] = useState("");
  const engineRef = useRef<ParticleEngine | null>(null);
  const latest = useRef(options);
  useEffect(() => { latest.current = options; });

  useEffect(() => {
    let engine: ParticleEngine;
    try {
      engine = new ParticleEngine(canvasRef.current!);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    engineRef.current = engine;
    engine.setWorld(latest.current.world);
    engine.onWorldChange = (world) => latest.current.onWorldChange(world);

    let request = 0;
    let before = performance.now();
    let reported = 0;
    const loop = (now: number) => {
      request = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - before) / 1000));
      before = now;
      const { readHands, playing } = latest.current;
      engine.frame(dt, readHands(viewFor(innerWidth / innerHeight)), playing);
      if (now - reported > 500) {
        reported = now;
        setStats({ particles: engine.particles, fps: engine.fps });
      }
    };
    request = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(request);
      engine.dispose();
      engineRef.current = null;
    };
  }, [canvasRef]);

  useEffect(() => { engineRef.current?.setWorld(options.world); }, [options.world]);

  return { stats, error };
}
