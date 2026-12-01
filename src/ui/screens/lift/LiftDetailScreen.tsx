import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { Segmented, type SegmentOption } from '../../components/controls';
import { Empty, TopBar } from '../../components/layout';
import { FormTab } from './FormTab';
import { HistoryTab } from './HistoryTab';
import { ProgressTab } from './ProgressTab';
import { WeightTab } from './WeightTab';

type Tab = 'weight' | 'form' | 'progress' | 'history';
const TABS: readonly SegmentOption<Tab>[] = [
  { value: 'weight', label: 'Weight' },
  { value: 'form', label: 'Form' },
  { value: 'progress', label: 'Progress' },
  { value: 'history', label: 'History' },
];

/** One exercise: its weight and settings, form notes, progress chart and log. */
export function LiftDetailScreen({ liftId, left }: { liftId: string; left: ComponentChildren }) {
  const store = useStore();
  const [tab, setTab] = useState<Tab>('weight');
  const lift = store.lift(liftId);
  if (!lift) {
    return (
      <>
        <TopBar title="Exercise" left={left} />
        <div class="screen-body">
          <Empty>This exercise no longer exists.</Empty>
        </div>
      </>
    );
  }
  return (
    <>
      <TopBar title={lift.name} left={left} />
      <div class="screen-body">
        <Segmented label="Section" options={TABS} value={tab} onChange={setTab} />
        {tab === 'weight' && <WeightTab lift={lift} />}
        {tab === 'form' && <FormTab lift={lift} />}
        {tab === 'progress' && <ProgressTab lift={lift} />}
        {tab === 'history' && <HistoryTab lift={lift} />}
      </div>
    </>
  );
}
