import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { CUES, SAFETY } from '../../../content/coaching';
import { LIMITS } from '../../../domain/limits';
import type { Lift } from '../../../domain/types';
import { Card, Footnote, SectionAction, SectionTitle } from '../../components/layout';

/** Form cues (editable) and safety notes for training alone. */
export function FormTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const cues = lift.cues.length ? lift.cues : (CUES[lift.name] ?? []);
  const safety = SAFETY[lift.name] ?? [];
  const [draft, setDraft] = useState<string | null>(null);

  const save = () => {
    if (draft === null) return;
    const lines = draft
      .split('\n')
      .map((l) => l.trim().slice(0, LIMITS.cueLength))
      .filter(Boolean);
    store.updateLift({ ...lift, cues: [...new Set(lines)].slice(0, LIMITS.cues) });
    setDraft(null);
  };

  return (
    <>
      <SectionTitle
        action={
          draft === null ? (
            <SectionAction onClick={() => setDraft(cues.join('\n'))}>Edit</SectionAction>
          ) : (
            <SectionAction onClick={save}>Save</SectionAction>
          )
        }
      >
        Key points
      </SectionTitle>
      <Card>
        {draft !== null ? (
          <>
            <textarea
              class="field tall"
              value={draft}
              aria-label="Key points, one per line"
              onInput={(e) => setDraft(e.currentTarget.value)}
            />
            <p class="tiny muted">One point per line. Clear everything to go back to the built-in points.</p>
          </>
        ) : cues.length ? (
          <ol class="bullets">
            {cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        ) : (
          <span class="muted">No form notes for this exercise yet. Tap Edit to add your own.</span>
        )}
      </Card>
      {safety.length > 0 && (
        <>
          <SectionTitle>Lifting safely alone</SectionTitle>
          <Card>
            <ul class="bullets">
              {safety.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </Card>
        </>
      )}
      <Footnote>Film a set from the side now and then and compare it with these points.</Footnote>
    </>
  );
}
