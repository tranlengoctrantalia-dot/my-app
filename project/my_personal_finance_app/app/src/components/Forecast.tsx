/**
 * Dự báo dòng tiền nhiều tháng (TASK-0021 Đợt 3c): cùng bộ tính với Hôm nay, Mua được không, Trả góp.
 * Tháng này từ tiền thật; các tháng sau dự kiến. Thử cân đối chỉ mô phỏng, không ghi giao dịch.
 */
import { Fragment, useState } from 'react';
import { monthOf, monthRange, shiftPeriod, todayISO } from '../domain/calc';
import { assumedFixed, balanceLevers, forecast, shortToday, simulate, type Forecast, type ForecastFlow, type Lever } from '../domain/forecast';
import { dm, money, periodLabel } from '../domain/format';
import { useStore } from '../store';
import { forecastName } from './PayPlan';
import { CategoryForm } from './Manage';
import { Info, Sheet } from './ui';
import { NewTip } from './WhatsNew';
import { L } from '../labels';
import { t } from '../i18n';

const F = L.fc;
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Thiếu hôm nay / lần đầu / nhiều nhất của một dự báo (dùng ở sheet Cân đối và Dòng tiền). */
export function ShortRows({ fc, worstOnly }: { fc: Forecast; worstOnly?: boolean }) {
  const today = worstOnly ? undefined : shortToday(fc);
  const first = fc.firstShort;
  const worst = fc.worstShort;
  if (!first) return <p className="muted">{F.noShort}</p>;
  return (
    <dl className="ledger fc-short">
      {today && (
        <div>
          <dt>{F.shortToday}</dt>
          <dd className="num neg">{money(today.amount)}</dd>
        </div>
      )}
      {!today && !worstOnly && (
        <div>
          <dt>{F.shortFirst}</dt>
          <dd className="num neg">
            {money(first.amount)} <small>{dm(first.date)}</small>
          </dd>
        </div>
      )}
      {worst && worst.date !== first.date && (
        <div>
          <dt>{F.shortWorst}</dt>
          <dd className="num neg">
            {money(worst.amount)} <small>{dm(worst.date)}</small>
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Ghi rõ giả định khi khoản cố định chưa có ngày trả; chạm để đặt ngày. */
export function AssumedNote({ fc }: { fc: Forecast }) {
  const { data } = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const list = assumedFixed(fc);
  if (!list.length) return null;
  const cat = editing ? data.categories.find((c) => c.id === editing) : undefined;
  return (
    <div className="fc-assumed">
      <p>{t(F.assumedNote, { names: list.map((x) => x.label).join(', ') })}</p>
      <div className="chips">
        {list.map((x) => (
          <button key={x.categoryId} type="button" className="chip" onClick={() => setEditing(x.categoryId)}>
            {F.setDay} · {x.label}
          </button>
        ))}
      </div>
      {cat && <CategoryForm category={cat} onClose={() => setEditing(null)} />}
    </div>
  );
}

const leverLabel = (l: Lever, today: string) =>
  l.key === 'salary' ? (l.date === today ? F.simSalaryToday : t(F.simSalary, { date: dm(l.date) })) : l.key === 'owed' ? F.simOwed : l.key === 'refund' ? F.simRefund : F.simSaving;

/** Thử cân đối: bật / tắt từng phương án, xem thiếu hôm nay, thiếu nhiều nhất, cuối tháng thay đổi ra sao. */
export function Simulate({ until }: { until: string }) {
  const { data } = useStore();
  const today = todayISO();
  const [on, setOn] = useState<Set<string>>(new Set());
  // Lương: mặc định giả định nhận hôm nay, cho đổi sang ngày khác (chỉ trong mô phỏng).
  const [salDate, setSalDate] = useState('');
  const levers = balanceLevers(data, today).map((l) => (l.key === 'salary' && salDate >= today ? { ...l, date: salDate } : l));
  if (!levers.length) return null;
  const base = forecast(data, today, until);
  const chosen = levers.filter((l) => on.has(l.key));
  const sim = chosen.length ? simulate(data, today, until, chosen) : base;
  const row = (label: string, a: number, b: number, neg: (n: number) => boolean) => (
    <div>
      <dt>{label}</dt>
      <dd className="num">
        <span className="muted">{money(a)}</span> → <b className={neg(b) ? 'neg' : 'pos'}>{money(b)}</b>
      </dd>
    </div>
  );
  return (
    <section className="fc-sim" data-simulate>
      <h3 className="balance-sub">
        {F.simTitle}
        <Info>{F.simInfo}</Info>
      </h3>
      <div className="fc-sim__levers">
        {levers.map((l) => (
          <Fragment key={l.key}>
            <label className="fc-sim__lever">
              <input
                type="checkbox"
                checked={on.has(l.key)}
                onChange={(e) => {
                  const next = new Set(on);
                  if (e.target.checked) next.add(l.key);
                  else next.delete(l.key);
                  setOn(next);
                }}
              />
              <span>{leverLabel(l, today)}</span>
              <b className="num pos">+{money(l.amount)}</b>
            </label>
            {l.key === 'salary' && on.has('salary') && (
              <label className="fc-sim__date">
                <span>{F.simSalaryDate}</span>
                <input type="date" className="input" min={today} max={monthRange(until).end} value={l.date} onChange={(e) => setSalDate(e.target.value)} />
              </label>
            )}
          </Fragment>
        ))}
      </div>
      <dl className="ledger fc-sim__res">
        {row(F.shortToday, shortToday(base)?.amount ?? 0, shortToday(sim)?.amount ?? 0, (n) => n > 0)}
        {row(F.shortWorst, base.worstShort?.amount ?? 0, sim.worstShort?.amount ?? 0, (n) => n > 0)}
        {row(F.simEnd, base.months[0]?.end ?? 0, sim.months[0]?.end ?? 0, (n) => n < 0)}
      </dl>
      <NewTip id="simulate" target="[data-simulate]" />
    </section>
  );
}

function FlowRow({ f }: { f: ForecastFlow }) {
  const { data } = useStore();
  return (
    <li className="fc-flow">
      <span className="fc-flow__date">{dm(f.date)}</span>
      <span className="fc-flow__name">
        {cap(forecastName(f, data.settings))}
        {f.assumed ? <span className="tag tag--warn">{F.assumed}</span> : f.expected ? <span className="tag">{F.expected}</span> : null}
      </span>
      <b className={`num ${f.out ? '' : 'pos'}`}>{f.out ? `−${money(f.amount)}` : `+${money(f.amount)}`}</b>
    </li>
  );
}

/** Dòng tiền tháng này + 2 tháng tới: đầu tháng → thu / chi → cuối tháng, bấm xem từng khoản. */
export function ForecastSheet({ onClose }: { onClose: () => void }) {
  const { data } = useStore();
  const today = todayISO();
  const month = monthOf(today);
  const until = shiftPeriod(month, 2);
  const fc = forecast(data, today, until);
  const line = (label: string, n: number, sign: 1 | -1, tag?: string) =>
    n !== 0 && (
      <div>
        <dt>
          {label}
          {tag && <span className="tag">{tag}</span>}
        </dt>
        <dd className="num">{sign < 0 ? `−${money(n)}` : money(n)}</dd>
      </div>
    );
  return (
    <Sheet title={F.title} info={F.info} onClose={onClose}>
      <ShortRows fc={fc} />
      <AssumedNote fc={fc} />
      {fc.months.map((m) => {
        const flows = fc.flows.filter((f) => f.month === m.month || (m.current && f.date < `${month}-01`));
        return (
          <section key={m.month} className={`fc-month ${m.current ? '' : 'fc-month--later'}`}>
            <h3>{t(m.current ? F.now : F.later, { month: periodLabel(m.month) })}</h3>
            <dl className="ledger">
              <div>
                <dt>
                  {m.current ? F.startNow : F.start}
                  <span className="tag">{m.current ? F.actual : F.expected}</span>
                </dt>
                <dd className={`num ${m.start < 0 ? 'neg' : ''}`}>{money(m.start)}</dd>
              </div>
              {line(F.income, m.income, 1, F.expected)}
              {line(F.fixed, m.fixed, -1)}
              {line(F.cards, m.cards, -1)}
              {line(F.saving, m.saving, -1)}
              {line(F.flex, m.flex, -1, F.expected)}
              <div className="fc-month__end">
                <dt>{F.end}</dt>
                <dd className={`num ${m.end < 0 ? 'neg' : ''}`}>{money(m.end)}</dd>
              </div>
            </dl>
            {flows.length > 0 && (
              <details className="fold">
                <summary>{F.items}</summary>
                <ul className="plain-list">
                  {flows.map((f, i) => (
                    <FlowRow key={i} f={f} />
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}
    </Sheet>
  );
}
