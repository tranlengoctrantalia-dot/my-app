/** Tab "Khám phá" (TASK-0025): báo cáo tháng, và các việc xem lại. Phân tích thói quen (TASK-0029) sẽ đặt ở đây. */
import { Suspense, lazy, useState } from 'react';
import { budgetReport, monthOf, spentTxs, todayISO } from '../domain/calc';
import { findDuplicates } from '../domain/dedupe';
import { dm, money } from '../domain/format';
import type { Transaction } from '../domain/types';
import { DupSheet } from '../components/DupSheet';
import { LineCat } from '../components/LineIcon';
import { Card, Sheet } from '../components/ui';
import { useLookups, useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { LinkRow } from './Money';

const Report = lazy(() => import('./Report').then((m) => ({ default: m.Report })));
const X = L.explore;

export function Explore({ onEdit, onChat, onShared }: { onEdit: (t: Transaction) => void; onChat?: () => void; onShared?: () => void }) {
  const { data } = useStore();
  const { category } = useLookups();
  const period = monthOf(todayISO());
  const [dups, setDups] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const over = budgetReport(data, period)
    .rows.filter((r) => r.limit > 0 && r.remaining < 0)
    .sort((a, b) => a.remaining - b.remaining)
    .slice(0, 3);
  const dupN = findDuplicates(data).length;
  return (
    <div className="stack">
      {over.length > 0 && (
        <Card title={X.over}>
          <div className="mb-list">
            {over.map((r) => (
              <button key={r.categoryId} type="button" onClick={() => setCat(r.categoryId)}>
                <LineCat id={r.categoryId} />
                <span>
                  <b>{category(r.categoryId)?.name}</b>
                  <small>{t(X.overSub, { spent: money(r.spent), limit: money(r.limit) })}</small>
                </span>
                <span className="num neg">{money(-r.remaining)}</span>
              </button>
            ))}
          </div>
        </Card>
      )}
      <ul className="me-list card card--flush">
        {onChat && <LinkRow icon="stars_2" label={L.nav.ai} onClick={onChat} />}
        <LinkRow icon="content_copy" label={L.dup.open} sub={dupN ? t(L.dup.count, { n: dupN }) : undefined} onClick={() => setDups(true)} />
        {onShared && <LinkRow icon="users" label={L.me.shared} onClick={onShared} />}
      </ul>
      <Suspense fallback={<p className="empty">{L.common.loading}</p>}>
        <Report />
      </Suspense>
      {dups && <DupSheet onClose={() => setDups(false)} />}
      {cat && (
        <Sheet title={category(cat)?.name ?? ''} onClose={() => setCat(null)}>
          <ul className="me-list">
            {spentTxs(data, period, cat)
              .sort((a, b) => b.share - a.share)
              .map(({ tx, share }) => (
                <LinkRow
                  key={tx.id}
                  icon="receipt"
                  label={tx.merchant}
                  sub={dm(tx.date)}
                  value={money(share)}
                  onClick={() => {
                    setCat(null);
                    onEdit(tx);
                  }}
                />
              ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
