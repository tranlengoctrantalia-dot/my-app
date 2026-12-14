/** Tab "Kế hoạch" (TASK-0021 Đợt 3a): Ngân sách · Mục tiêu · Lịch. Trả góp vẫn nằm trong Ngân sách tới Đợt 3c. */
import { useState } from 'react';
import type { PeriodKey, Transaction } from '../domain/types';
import { Budget } from './Budget';
import { Goals } from './Goals';
import { Calendar } from './Calendar';
import { useStore } from '../store';
import { modulesOf } from '../domain/modules';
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
  const { data } = useStore();
  // Tắt "Tiết kiệm & mục tiêu" → ẩn tab Mục tiêu (mục tiêu đã có vẫn giữ, bật lại là thấy).
  const tabs: PlanTab[] = modulesOf(data).goals ? ['budget', 'goals', 'calendar'] : ['budget', 'calendar'];
  const [pick, setTab] = useState<PlanTab>(initial);
  const tab = tabs.includes(pick) ? pick : 'budget';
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
