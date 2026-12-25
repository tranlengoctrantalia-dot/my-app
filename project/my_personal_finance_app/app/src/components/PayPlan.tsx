import type { ForecastFlow } from '../domain/forecast';
import { Fragment, useState } from 'react';
import { todayISO } from '../domain/calc';
import { cashflow, type Flow } from '../domain/cashflow';
import { owedIncoming } from '../domain/advice';
import { dm, money } from '../domain/format';
import { personName } from '../domain/split';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';

const P = L.plan;

/** Tên một khoản trong dòng tiền. */
export function flowName(f: Flow, people: Parameters<typeof personName>[0]) {
  if (f.kind === 'salary') return P.flowSalary;
  if (f.kind === 'card') return f.overdue ? t(P.flowCardOverdue, { card: f.label, date: dm(f.due!) }) : t(P.flowCard, { card: f.label });
  if (f.kind === 'saving') return t(P.flowSaving, { name: f.label });
  if (f.kind === 'promise') return t(P.flowPromise, { name: personName(people, f.person) });
  if (f.kind === 'refund') return t(f.cardId ? P.flowRefundCard : P.flowRefund, { name: f.label });
  return f.label;
}

/** Tên khoản trong dự báo nhiều tháng (thêm chi ăn tiêu theo ngân sách, trả góp). */
export function forecastName(f: ForecastFlow, people: Parameters<typeof personName>[0]) {
  if (f.kind === 'flex') return L.buy.causeFlex;
  if (f.kind === 'installment') return t(L.buy.causeInst, { card: f.label });
  if (f.kind === 'refund') return f.txId ? flowName(f as Flow, people) : L.fc.causeRefund;
  if (f.kind === 'owed') return L.fc.causeOwed;
  return flowName(f as Flow, people);
}

/** Ai còn nợ mình, hẹn ngày trả nào. Không tính vào dòng tiền; chỉ cho biết nếu trả đúng hẹn thì sao. */
export function OwedPromises() {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const [editing, setEditing] = useState<string | null>(null);
  const owed = new Map<string, number>();
  for (const i of owedIncoming(data, today)) owed.set(i.person, (owed.get(i.person) ?? 0) + i.amount);
  if (!owed.size) return null;
  const cf = cashflow(data, today);
  const setPromise = (id: string, date: string) => {
    const rest = { ...(data.settings.promises ?? {}) };
    if (date) rest[id] = date;
    else delete rest[id];
    dispatch({ type: 'settings', patch: { promises: rest } });
  };
  return (
    <details className="fold">
      <summary>{P.flowOwed}</summary>
      <dl className="ledger ledger--sheet">
        {[...owed].map(([id, amount]) => {
          const promise = data.settings.promises?.[id];
          return (
            <Fragment key={id}>
              <div className="payplan__tap" onClick={() => setEditing(editing === id ? null : id)}>
                <dt>
                  {personName(data.settings, id)}
                  <small className="payplan__hint">{promise ? (promise < today ? t(P.late, { date: dm(promise) }) : t(P.flowPromiseOn, { date: dm(promise) })) : P.flowNoPromise}</small>
                </dt>
                <dd>{money(amount)}</dd>
              </div>
              {editing === id && (
                <div className="payplan__promise">
                  <label>
                    <span>{P.promiseLabel}</span>
                    <input type="date" value={promise ?? ''} onChange={(e) => setPromise(id, e.target.value)} />
                  </label>
                </div>
              )}
            </Fragment>
          );
        })}
      </dl>
      {cf.promised.length > 0 && cf.shortage && (
        <p className={cf.shortageIfPromised ? 'neg' : 'pos'}>
          {cf.shortageIfPromised ? t(P.flowIfStill, { amount: money(cf.shortageIfPromised.amount), date: dm(cf.shortageIfPromised.date) }) : P.flowIfOk}
        </p>
      )}
    </details>
  );
}
