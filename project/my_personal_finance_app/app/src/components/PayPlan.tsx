import type { ForecastFlow } from '../domain/forecast';
import { Fragment, useState } from 'react';
import { todayISO } from '../domain/calc';
import { cashflow, type Flow } from '../domain/cashflow';
import { owedIncoming } from '../domain/advice';
import { bufferHave } from '../domain/coach';
import { dm, money } from '../domain/format';
import { personName } from '../domain/split';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { Sheet } from './ui';
import { Piggy } from './Piggy';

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

/**
 * "Dòng tiền": đi từng ngày tới cuối tháng (và các hạn thẻ sau đó) — ngày nào thiếu thì báo.
 * Cùng bộ tính với "Có thể chi hôm nay" (domain/cashflow.ts): không còn 2 số trái nhau.
 */
export function PayPlanSheet({ onClose, onCards }: { onClose: () => void; onCards: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const cf = cashflow(data, today);
  const [editing, setEditing] = useState<string | null>(null);
  const buffer = bufferHave(data, today);
  // Người còn nợ (không tính vào tiền có): gom theo người để hẹn ngày.
  const owed = new Map<string, { amount: number; late: boolean }>();
  for (const i of owedIncoming(data, today)) {
    const cur = owed.get(i.person);
    owed.set(i.person, { amount: (cur?.amount ?? 0) + i.amount, late: (cur?.late ?? false) || i.late });
  }
  const setPromise = (id: string, date: string) => {
    const rest = { ...(data.settings.promises ?? {}) };
    if (date) rest[id] = date;
    else delete rest[id];
    dispatch({ type: 'settings', patch: { promises: rest } });
  };

  // Số dư chạy dọc theo ngày (không trừ ăn tiêu, để thấy đúng ngày nào thiếu vì khoản nào).
  let bal = cf.cash - cf.setAway;
  const short = cf.shortage;
  const later = cf.flows.filter((f) => f.date > cf.monthEnd);
  const flowRow = (f: Flow, i: number) => {
    bal += f.out ? -f.amount : f.amount;
    return (
      <div key={`${f.date}-${i}`} className={bal < 0 ? 'payplan__neg' : undefined}>
        <dt>
          <small className="muted">{dm(f.date)}</small> {flowName(f, data.settings)}
        </dt>
        <dd>
          <span className={f.out || f.cardId ? '' : 'pos'}>{(f.out ? '− ' : f.cardId ? '' : '+ ') + money(f.amount)}</span>
          <small className={`payplan__bal ${bal < 0 ? 'neg' : 'muted'}`}>{money(bal)}</small>
        </dd>
      </div>
    );
  };
  return (
    <Sheet title={P.flowTitle} onClose={onClose} info={P.flowInfo}>
      <div className="payplan">
        <div className="payplan__head">
          <Piggy mood={short ? 'sad' : 'happy'} size={68} />
          <div>
            <p className={`payplan__big ${short ? 'neg' : 'pos'}`}>
              {short ? t(P.flowShort, { amount: money(short.amount), date: dm(short.date) }) : P.flowOk}
            </p>
            {short && <p className="payplan__alt">{flowName(short.cause, data.settings)}</p>}
            {short && short.worst > short.amount && <p className="payplan__alt neg">{t(P.flowWorst, { amount: money(short.worst) })}</p>}
            {cf.savingShort && <p className="payplan__alt warn">{t(P.savingShort, { amount: money(cf.savingShort.amount) })}</p>}
            <p className={`payplan__alt ${cf.endOfMonth < 0 ? 'neg' : ''}`}>{t(P.flowEnd, { amount: (cf.endOfMonth < 0 ? '−' : '+') + money(Math.abs(cf.endOfMonth)) })}</p>
          </div>
        </div>

        <section>
          <dl className="ledger ledger--sheet payplan__flow">
            <div>
              <dt>{t(P.flowStart, { date: dm(today) })}</dt>
              <dd>{money(bal)}</dd>
            </div>
            {cf.flows.filter((f) => f.date <= cf.monthEnd).map((f, i) => flowRow(f, i))}
            {cf.flexLeft > 0 && (
              <div>
                <dt>{t(P.flowFlex, { days: cf.daysLeft })}</dt>
                <dd>− {money(cf.flexLeft)}</dd>
              </div>
            )}
            <div className="ledger__subtotal">
              <dt>{t(P.flowEndLine, { date: dm(cf.monthEnd) })}</dt>
              <dd className={cf.endOfMonth < 0 ? 'neg' : 'pos'}>{money(cf.endOfMonth)}</dd>
            </div>
          </dl>
        </section>

        {later.length > 0 && (
          <section>
            <h4>{P.flowLater}</h4>
            <dl className="ledger ledger--sheet payplan__flow">
              {/* Tiếp từ số còn lại cuối tháng. */}
              {(() => {
                bal = cf.endOfMonth;
                return later.map((f, i) => flowRow(f, i));
              })()}
            </dl>
          </section>
        )}

        {owed.size > 0 && (
          <section>
            <h4>{P.flowOwed}</h4>
            <dl className="ledger ledger--sheet">
              {[...owed].map(([id, v]) => {
                const promise = data.settings.promises?.[id];
                return (
                  <Fragment key={id}>
                    <div className="payplan__tap" onClick={() => setEditing(editing === id ? null : id)}>
                      <dt>
                        {personName(data.settings, id)}
                        <small className="payplan__hint">{promise ? (promise < today ? t(P.late, { date: dm(promise) }) : t(P.flowPromiseOn, { date: dm(promise) })) : P.flowNoPromise}</small>
                      </dt>
                      <dd>{money(v.amount)}</dd>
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
            {cf.promised.length > 0 && (
              <p className={`payplan__note ${cf.shortageIfPromised ? 'neg' : 'pos'}`}>
                {cf.shortageIfPromised
                  ? t(P.flowIfStill, { amount: money(cf.shortageIfPromised.amount), date: dm(cf.shortageIfPromised.date) })
                  : short
                    ? P.flowIfOk
                    : P.flowIfFine}
              </p>
            )}
          </section>
        )}

        {short && buffer > 0 && <p className="payplan__note">{t(P.useBuffer, { amount: money(buffer) })}</p>}

        {cf.reserves.some((r) => r.periods.length) && (
          <button className="btn btn--block" onClick={onCards}>
            {L.card.enough.seeCards}
          </button>
        )}
      </div>
    </Sheet>
  );
}
