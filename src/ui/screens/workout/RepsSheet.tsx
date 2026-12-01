/** Long-press a set to log an exact rep count without tapping down through the numbers. */
export function RepsSheet({
  title,
  target,
  current,
  onPick,
  onClose,
}: {
  title: string;
  target: number;
  current: number | null;
  onPick: (reps: number | null) => void;
  onClose: () => void;
}) {
  const choices = Array.from({ length: target + 1 }, (_, i) => target - i);
  return (
    <div
      class="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="reps-title">
        <h2 id="reps-title">{title}</h2>
        <p class="dialog-message">How many reps did you get?</p>
        <div class="reps-grid" role="group" aria-label="Reps">
          {choices.map((n) => (
            <button
              type="button"
              key={n}
              class={`set-btn ${n >= target ? 'full' : n > 0 ? 'partial' : 'zero'}`}
              aria-pressed={current === n}
              aria-label={`${n} reps`}
              onClick={() => onPick(n)}
            >
              {n}
            </button>
          ))}
        </div>
        <div class="dialog-actions">
          {current !== null && (
            <button type="button" class="btn block" onClick={() => onPick(null)}>
              Clear set
            </button>
          )}
          <button type="button" class="btn block" onClick={onClose} autoFocus>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
