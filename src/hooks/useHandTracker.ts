import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { BONES, distance, type Hand, type View } from "../engine/hand";

// the wasm files have to match the installed npm version
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task";
const LOST_AFTER = 180; // ms without a hand before letting go, to bridge dropped frames

export type TrackerStatus = "idle" | "loading" | "ready" | "error";

function explain(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "The camera is blocked. Allow it in the address bar, then press Start again.";
  if (name === "NotFoundError") return "No camera found. Plug one in, or try with the mouse.";
  if (name === "NotReadableError") return "Another app is using the camera. Close it, then press Start again.";
  if (!navigator.mediaDevices) return "The camera only works on https or localhost.";
  return "Couldn't load the hand model. Check your internet connection and press Start again.";
}

async function loadLandmarker(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM);
  const create = (delegate: "GPU" | "CPU") =>
    HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: "VIDEO",
      numHands: 2,
    });
  return create("GPU").catch(() => create("CPU"));
}

function drawPreview(canvas: HTMLCanvasElement, video: HTMLVideoElement, hands: NormalizedLandmark[][]) {
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.globalAlpha = 0.55;
  ctx.drawImage(video, 0, 0, width, height);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#7f9bff";
  ctx.lineWidth = 2;
  for (const points of hands) {
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(points[a].x * width, points[a].y * height);
      ctx.lineTo(points[b].x * width, points[b].y * height);
    }
    ctx.stroke();
    for (const p of points) {
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Webcam in, hands in world units out. Call `read` once per animation frame. */
export function useHandTracker() {
  const [status, setStatus] = useState<TrackerStatus>("idle");
  const [message, setMessage] = useState("");
  const previewRef = useRef<HTMLCanvasElement>(null);
  const session = useRef<{ video: HTMLVideoElement; landmarker: HandLandmarker; stream: MediaStream } | null>(null);
  const last = useRef<{ hands: Hand[]; seen: number; videoTime: number }>({ hands: [], seen: 0, videoTime: -1 });
  const mounted = useRef(true);

  const start = useCallback(async () => {
    setStatus("loading");
    setMessage("Loading the hand model…");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, frameRate: { ideal: 60 }, facingMode: "user" },
      });
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      const [landmarker] = await Promise.all([loadLandmarker(), video.play()]);
      if (!mounted.current) {
        landmarker.close();
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      session.current = { video, landmarker, stream };
      setStatus("ready");
      setMessage("");
      return true;
    } catch (error) {
      console.error(error);
      stream?.getTracks().forEach((track) => track.stop());
      setStatus("error");
      setMessage(explain(error));
      return false;
    }
  }, []);

  const read = useCallback((view: View): Hand[] => {
    const memory = last.current;
    if (!session.current) return memory.hands;
    const { video, landmarker } = session.current;
    if (video.currentTime === memory.videoTime) return memory.hands; // no new camera frame yet
    memory.videoTime = video.currentTime;

    const now = performance.now();
    const { landmarks } = landmarker.detectForVideo(video, now);
    const reach = Math.min(view.x, 1.9); // on very wide screens, stay near the shape
    // mirrored left to right, so it feels like looking into a mirror
    const hands: Hand[] = landmarks.map((points) =>
      points.map((p) => [(0.5 - p.x) * 2 * reach, (0.5 - p.y) * 2 * view.y, -p.z * 1.6] as const));
    // keep hand 0 the same hand from frame to frame
    const before = memory.hands[0];
    if (hands.length === 2 && before && distance(hands[1][9], before[9]) < distance(hands[0][9], before[9])) {
      hands.reverse();
    }
    if (hands.length) memory.seen = now;
    if (hands.length || now - memory.seen > LOST_AFTER) memory.hands = hands;

    const preview = previewRef.current;
    if (preview) {
      const height = Math.round((preview.width * video.videoHeight) / video.videoWidth);
      if (height && preview.height !== height) preview.height = height;
      drawPreview(preview, video, landmarks);
    }
    return memory.hands;
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current?.landmarker.close();
      session.current?.stream.getTracks().forEach((track) => track.stop());
      session.current = null;
    };
  }, []);

  return { status, message, start, read, previewRef };
}
