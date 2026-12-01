import { useState } from 'preact/hooks';
import { LIMITS } from '../../../domain/limits';

/** The workout note. Saved as you type. */
export function NoteSheet({
  initial,
  onChange,
  onClose,
}: {
  initial: string;
  onChange: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <div class="backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="note-title">
        <h2 id="note-title">Note</h2>
        <div class="list padded">
          <textarea
            class="field"
            autoFocus
            value={text}
            maxLength={LIMITS.textLength}
            placeholder="How did it feel?"
            aria-label="Note"
            onInput={(e) => {
              const v = e.currentTarget.value;
              setText(v);
              onChange(v);
            }}
          />
        </div>
        <button type="button" class="btn primary block" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
