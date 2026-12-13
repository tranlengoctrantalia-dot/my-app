/** Tab "Kế hoạch" (TASK-0021 Đợt 3a): Ngân sách · Mục tiêu · Lịch. Trả góp vẫn nằm trong Ngân sách tới Đợt 3c. */
import { useState } from 'react';
import type { PeriodKey, Transaction } from '../domain/types';
import { Budget } from './Budget';
import { Goals } from './Goals';
import { Calendar } from './Calendar';
import { L } from '../labels';

export type PlanTab = 'budget' | 'goals' | 'calendar';

export function Plan({
  initial = 'budget',
  period,
  setPeriod,
  onEdit,
}: {
  initial?: PlanTab;
  period: PeriodKey;
  setPeriod: (p: PeriodKey) => void;
  onEdit: (t: Transaction) => void;
}) {
  const [tab, setTab] = useState<PlanTab>(initial);
  const tabs: PlanTab[] = ['budget', 'goals', 'calendar'];
  return (
    <div className="stack">
      <div className="segmented plan-tabs" role="tablist">
        {tabs.map((x) => (
          <button key={x} type="button" role="tab" aria-pressed={tab === x} aria-selected={tab === x} onClick={() => setTab(x)}>
            {L.planTabs[x]}
          </button>
        ))}
      </div>
      {tab === 'budget' && <Budget period={period} setPeriod={setPeriod} onEdit={onEdit} />}
      {tab === 'goals' && <Goals />}
      {tab === 'calendar' && <Calendar />}
    </div>
  );
}
