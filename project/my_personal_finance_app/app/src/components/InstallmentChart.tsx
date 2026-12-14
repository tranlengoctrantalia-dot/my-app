/**
 * Lịch trả góp (TASK-0021 Đợt 3c): cột = tổng góp đến hạn từng tháng, chọn 6 tháng / 12 tháng / tất cả.
 * Chạm cột → từng khoản + số dư dự kiến cuối tháng (cùng bộ dự báo với Hôm nay, Mua được không).
 */
import { useState } from 'react';
import { monthOf, shiftPeriod, todayISO } from '../domain/calc';
import { forecast, installmentSchedule, installmentSummary, type InstMonth } from '../domain/forecast';
import { dm, money, moneyShort, periodLabel } from '../domain/format';
import { useStore } from '../store';
import { Info } from './ui';
import { NewTip } from './WhatsNew';
import { L } from '../labels';
import { t } from '../i18n';

const I = L.inst;
const my = (p: string) => `${p.slice(5, 7)}/${p.slice(0, 4)}`;

export function InstallmentChart({ accountId }: { accountId?: string }) {
  const { data } = useStore();
  const today = todayISO();
  const [range, setRange] = useState<6 | 12 | 0>(6);
  const sched = installmentSchedule(data, today)
    .map((m) => {
      const items = m.items.filter((x) => !accountId || x.inst.accountId === accountId);
      return { ...m, items, total: items.reduce((a, x) => a + x.amount, 0) };
    })
    .filter((m) => m.total > 0);
  const [picked, setPicked] = useState<string | null>(null);
  if (!sched.length) return null;
  // Đủ từng tháng (tháng không có kỳ góp vẫn hiện cột 0), từ tháng này / tháng góp đầu tiên.
  const first = sched[0].month < monthOf(today) ? sched[0].month : monthOf(today);
  const last = sched[sched.length - 1].month;
  const all: InstMonth[] = [];
  for (let m = first; m <= last; m = shiftPeriod(m, 1)) all.push(sched.find((x) => x.month === m) ?? { month: m, total: 0, items: [] });
  const shown = range ? all.slice(0, range) : all;
  const max = Math.max(...shown.map((m) => m.total), 1);
  const sel = shown.find((m) => m.month === picked) ?? shown.find((m) => m.total > 0) ?? shown[0];
  const fc = forecast(data, today, shown[shown.length - 1].month);
  const end = fc.months.find((m) => m.month === sel.month)?.end;
  const sum = installmentSummary(sched);
  // Giảm về 0 ngay tháng sau kỳ cuối = kết thúc, không lặp thành dòng "giảm".
  const drop = sum?.drop && sum.drop.rest > 0 ? sum.drop : undefined;
  return (
    <div className="inst-chart" data-inst-chart>
      {sum && (
        <dl className="ledger inst-sum" data-inst-sum>
          <div>
            <dt>{I.sumNow}</dt>
            <dd className="num">
              <b>{money(sum.now)}</b>
            </dd>
          </div>
          {drop && (
            <>
              <div>
                <dt>{t(I.sumDrop, { month: my(drop.month) })}</dt>
                <dd className="num pos">{t(I.sumDropAmount, { amount: money(drop.amount) })}</dd>
              </div>
              <div>
                <dt>{I.sumRest}</dt>
                <dd className="num">{money(drop.rest)}</dd>
              </div>
            </>
          )}
          <div>
            <dt>{I.sumEnd}</dt>
            <dd className="num">{sum.end ? my(sum.end) : I.sumOpen}</dd>
          </div>
        </dl>
      )}
      <div className="inst-chart__head">
        <b>
          {I.chart}
          <Info>{I.chartInfo}</Info>
        </b>
        <div className="segmented segmented--sm">
          {([6, 12, 0] as const).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
              {r === 6 ? I.r6 : r === 12 ? I.r12 : I.rAll}
            </button>
          ))}
        </div>
      </div>
      <div className={`inst-chart__bars ${shown.length > 12 ? 'inst-chart__bars--dense' : ''}`} role="list">
        {shown.map((m) => (
          <button
            key={m.month}
            type="button"
            role="listitem"
            className="inst-chart__col"
            aria-pressed={m.month === sel.month}
            aria-label={t(I.monthTotal, { month: periodLabel(m.month), amount: money(m.total) })}
            onClick={() => setPicked(m.month)}
          >
            {shown.length <= 12 && <small>{m.total ? moneyShort(m.total) : ''}</small>}
            <span className="inst-chart__bar" style={{ height: `${Math.max(m.total ? 6 : 2, Math.round((m.total / max) * 100))}%` }} />
            <small>{Number(m.month.slice(5, 7))}</small>
          </button>
        ))}
      </div>
      <div className="inst-chart__detail">
        <b>{t(I.monthTotal, { month: periodLabel(sel.month), amount: money(sel.total) })}</b>
        {sel.items.length ? (
          <ul className="plain-list">
            {sel.items.map((x) => (
              <li key={x.inst.id + x.due}>
                <span>
                  {x.inst.name}
                  <small>{x.n ? t(I.item, { k: x.k, n: x.n, date: dm(x.due) }) : t(I.itemOpen, { k: x.k, date: dm(x.due) })}</small>
                </span>
                <b className="num">{money(x.amount)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{I.none}</p>
        )}
        {end !== undefined && (
          <p className="inst-chart__end">
            <span>{I.end}</span>
            <b className={`num ${end < 0 ? 'neg' : ''}`}>{money(end)}</b>
          </p>
        )}
      </div>
      <NewTip id="instChart" target="[data-inst-chart]" />
    </div>
  );
}
