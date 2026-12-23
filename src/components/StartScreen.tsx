interface Props {
  loading: boolean;
  message: string;
  disabled: boolean;
  onCamera: () => void;
  onMouse: () => void;
}

export function StartScreen({ loading, message, disabled, onCamera, onMouse }: Props) {
  return (
    <main className="start">
      <h1>Move it with your hand</h1>
      <p>Your webcam finds 21 points on each hand and turns them into forces. The video stays on this computer.</p>
      <div className="start-actions">
        <button className="primary" onClick={onCamera} disabled={disabled || loading}>Start camera</button>
        <button onClick={onMouse} disabled={disabled || loading}>Try with the mouse</button>
      </div>
      <p className="message" role="status">{message}</p>
    </main>
  );
}
