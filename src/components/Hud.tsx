import { WORLDS, type WorldId } from "../engine/worlds";

interface Props {
  world: WorldId;
  onWorld: (world: WorldId) => void;
  particles: number;
  fps: number;
  withMouse: boolean;
}

export function Hud({ world, onWorld, particles, fps, withMouse }: Props) {
  return (
    <div className="hud">
      <div className="worlds" role="group" aria-label="World">
        {WORLDS.map((name, i) => (
          <button key={name} aria-pressed={world === i} onClick={() => onWorld(i as WorldId)}>{name}</button>
        ))}
      </div>
      <p>{withMouse
        ? "Move to push · Hold the button to pull · Keys 1–4"
        : "Open palm: push · Pinch: pull · Two hands: stretch · Fist: next world · Keys 1–4"}</p>
      <p className="stats">{particles.toLocaleString("en")} particles · {fps} fps</p>
    </div>
  );
}
