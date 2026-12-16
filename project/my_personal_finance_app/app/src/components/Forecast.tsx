/**
 * Dự báo dòng tiền nhiều tháng (TASK-0021 Đợt 3c): cùng bộ tính với Hôm nay, Mua được không, Trả góp.
 * Tháng này từ tiền thật; các tháng sau dự kiến. Thử cân đối chỉ mô phỏng, không ghi giao dịch.
 */
import { Fragment, useState } from 'react';
import { monthOf, monthRange, shiftPeriod, todayISO } from '../domain/calc';
import { assumedFixed, balanceLevers, forecast, leverDate, shortToday, simulate, type Forecast, type ForecastFlow, type Lever } from '../domain/forecast';
import { dm, money, periodLabel } from '../domain/format';
import { useStore } from '../store';
import { forecastName } from './PayPlan';
import { CategoryForm } from './Manage';
import { Info, MoneyInput, Sheet } from './ui';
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

const leverLabel = (l: Lever, today: string) => {
  const when = l.date === today;
  if (l.key === 'salary') return when ? F.simSalaryToday : t(F.simSalary, { date: dm(l.date) });
  if (l.key === 'owed') return l.parts && l.parts.length > 1 ? F.simOwedParts : when ? F.simOwed : t(F.simOwedOn, { date: dm(l.date) });
  if (l.key === 'refund') return when ? F.simRefund : t(F.simRefundOn, { date: dm(l.date) });
  return F.simSaving;
};

type LeverEdit = { date?: string; amount?: number; to?: 'wallet' | 'card' };

/** Thử cân đối: bật / tắt từng phương án, chọn ngày · số tiền · nơi nhận; xem thiếu hôm nay, thiếu nhiều nhất, cuối tháng. */
export function Simulate({ until }: { until: string }) {
  const { data } = useStore();
  const today = todayISO();
  const [on, setOn] = useState<Set<string>>(new Set());
  // Chỉ trong mô phỏng: ngày, số tiền, nơi nhận của từng phương án (mặc định theo ngày hẹn / dự kiến).
  const [edit, setEdit] = useState<Record<string, LeverEdit>>({});
  const patch = (key: string, p: LeverEdit) => setEdit((e) => ({ ...e, [key]: { ...e[key], ...p } }));
  const levers = balanceLevers(data, today).map((l) => {
    const e = edit[l.key] ?? {};
    // Đổi ngày / số tiền: dùng một ngày cho cả khoản; chưa đổi: tiền ứng hộ về theo ngày hẹn từng người.
    const own = (e.date && e.date >= today) || e.amount !== undefined;
    return {
      ...l,
      ...(own ? { parts: undefined } : {}),
      ...(e.date && e.date >= today ? { date: e.date } : {}),
      ...(e.amount !== undefined ? { amount: Math.min(Math.max(0, e.amount), l.max ?? e.amount) } : {}),
      ...(e.to && (e.to === 'wallet' || l.cardId) ? { to: e.to } : {}),
    };
  });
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
            {l.key !== 'saving' && on.has(l.key) && (
              <div className="fc-sim__opts">
                <label className="fc-sim__date">
                  <span>{l.key === 'salary' ? F.simSalaryDate : F.simDate}</span>
                  <input type="date" className="input" min={today} max={monthRange(until).end} value={l.date} onChange={(e) => patch(l.key, { date: e.target.value })} />
                </label>
                <label className="fc-sim__date">
                  <span>{t(F.simAmount, { max: money(l.max ?? l.amount) })}</span>
                  <MoneyInput value={l.amount} onChange={(v) => patch(l.key, { amount: v })} />
                </label>
                {l.key === 'refund' && l.cardId && (
                  <label className="fc-sim__date">
                    <span>{F.simTo}</span>
                    <select className="input" value={l.to ?? 'wallet'} onChange={(e) => patch(l.key, { to: e.target.value as 'wallet' | 'card' })}>
                      <option value="wallet">{F.simToWallet}</option>
                      <option value="card">{t(F.simToCard, { date: dm(leverDate(data, { ...l, to: 'card' })) })}</option>
                    </select>
                  </label>
                )}
              </div>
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
