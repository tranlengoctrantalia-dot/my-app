/** Đối soát một ví (TASK-0023): trạng thái, khoản chưa rõ, phần chênh, lịch sử xác nhận. */
import { useState } from 'react';
import { todayISO } from '../domain/calc';
import { accountState, gapCauses, gapOf, incomesFor, marksOf, openAsks, type Ask, type Cause } from '../domain/marks';
import { dm, money } from '../domain/format';
import { personName } from '../domain/split';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { Icon } from './icons';
import { Info, Sheet } from './ui';

const B = L.balanceCheck;
const signed = (n: number) => (n > 0 ? '+' : '−') + money(Math.abs(n));
export const hm = (ts?: number) => (ts ? new Date(ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');

export function StateTag({ accountId }: { accountId: string }) {
  const { data } = useStore();
  const s = accountState(data, accountId, todayISO());
  if (s.state === 'missing') return null;
  return (
    <small className={`state-tag state-tag--${s.state}`}>
      {B.states[s.state]}
      {s.date && ` · ${dm(s.date)}`}
    </small>
  );
}

/** "Số dư lúc 08:30 đã gồm khoản này chưa?" */
export function AskRow({ ask }: { ask: Ask }) {
  const { data, dispatch } = useStore();
  const name = data.accounts.find((a) => a.id === ask.accountId)?.name ?? '';
  const say = (scope: 'in' | 'after') => dispatch({ type: 'answerScope', accountId: ask.accountId, key: ask.key, scope });
  return (
    <div className="ask-row">
      <span>
        <b>
          {ask.label} · {signed(ask.amount)}
        </b>
        <small>{t(ask.mark.ts ? B.askLine : B.askLineNoTime, { wallet: name, amount: money(ask.mark.amount), time: hm(ask.mark.ts) })}</small>
      </span>
      <div className="ask-row__btns">
        <button type="button" className="btn" onClick={() => say('in')}>
          {B.askIn}
        </button>
        <button type="button" className="btn" onClick={() => say('after')}>
          {B.askAfter}
        </button>
      </div>
    </div>
  );
}

export function AskList({ accountId }: { accountId?: string }) {
  const { data } = useStore();
  const asks = openAsks(data, todayISO(), accountId);
  if (!asks.length) return null;
  return (
    <section className="ask-list">
      <h3>
        {t(B.askTitle, { n: asks.length })}
        <Info>{B.askInfo}</Info>
      </h3>
      {asks.map((a) => (
        <AskRow key={`${a.accountId}:${a.key}`} ask={a} />
      ))}
    </section>
  );
}

/** Phần chênh của lần xác nhận gần nhất: xem nguyên nhân, để sau, thôi tìm. */
export function GapRow({ accountId }: { accountId: string }) {
  const { data } = useStore();
  const [open, setOpen] = useState(false);
  const g = gapOf(data, accountId);
  if (!g || g.state === 'none') return null;
  return (
    <>
      <button type="button" className={`gap-row gap-row--${g.state}`} onClick={() => setOpen(true)}>
        <span>
          <b>{t(g.state === 'done' ? B.gapDone : B.gap, { amount: signed(g.state === 'done' ? g.gap : g.left) })}</b>
          {g.state === 'later' && <small>{B.later}</small>}
        </span>
        <Icon name="right" size={18} />
      </button>
      {open && <GapSheet accountId={accountId} id={g.id} onClose={() => setOpen(false)} />}
    </>
  );
}

export function GapSheet({ accountId, id, onClose }: { accountId: string; id: string; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [all, setAll] = useState(false);
  const g = gapOf(data, accountId, id);
  if (!g) return null;
  const causes = gapCauses(data, accountId, id);
  const patch = (p: Parameters<typeof dispatch>[0] extends infer A ? (A extends { type: 'patchMark'; patch: infer P } ? P : never) : never) => dispatch({ type: 'patchMark', accountId, id, patch: p });
  const toggle = (c: Cause) => {
    const rest = (g.mark.causes ?? []).filter((x) => x.key !== c.key);
    const next = c.picked ? rest : [...rest, { key: c.key, amount: c.amount }];
    patch({ causes: next.length ? next : undefined });
  };
  return (
    <Sheet title={B.gapTitle} info={B.gapInfo} onClose={onClose}>
      <div className="form">
        <dl className="ledger">
          <div>
            <dt>{B.expected}</dt>
            <dd>{money(g.expected)}</dd>
          </div>
          <div>
            <dt>{t(B.confirmedAt, { date: dm(g.mark.date) })}</dt>
            <dd>{money(g.mark.amount)}</dd>
          </div>
          <div className="ledger__total">
            <dt>{g.left === g.gap ? B.diff : B.left}</dt>
            <dd>{g.left ? signed(g.left) : money(0)}</dd>
          </div>
        </dl>
        {causes.length > 0 && (
          <section>
            <h3 className="quick__title">{B.causes}</h3>
            <ul className="plain-list">
              {(all ? causes : causes.slice(0, 5)).map((c) => (
                <li key={c.key} className="cause">
                  <button type="button" className="cause__main" aria-pressed={c.picked} onClick={() => toggle(c)}>
                    <Icon name={c.picked ? 'check' : 'add'} size={18} />
                    <span>
                      <b>{c.label}</b>
                      <small>
                        {dm(c.date)} · {B.kinds[c.kind]}
                        {c.exact && !c.picked && ` · ${B.exact}`}
                      </small>
                    </span>
                    <b>{signed(c.amount)}</b>
                  </button>
                  {c.receipt && <ReceiptFix person={c.receipt.person} ts={c.receipt.ts} date={c.date} accountId={accountId} />}
                </li>
              ))}
            </ul>
            {causes.length > 5 && (
              <button type="button" className="link" onClick={() => setAll(!all)}>
                {all ? B.fewer : t(B.more, { n: causes.length - 5 })}
              </button>
            )}
          </section>
        )}
        <div className="ask-row__btns">
          <button
            type="button"
            className="btn"
            onClick={() => {
              patch({ later: true, closed: undefined });
              onClose();
            }}
          >
            {B.doLater}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              patch(g.mark.closed ? { closed: undefined } : { closed: true, later: undefined });
              onClose();
            }}
          >
            {g.mark.closed ? B.reopen : B.close}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** Sửa một lần nhận tiền: ví nào nhận, có phải khoản Thu đã ghi không. */
export function ReceiptFix({ person, ts, date, accountId }: { person: string; ts: number; date: string; accountId: string }) {
  const { data, dispatch } = useStore();
  const linked = data.transactions.find((x) => x.linked?.person === person && x.linked.ts === ts);
  const incomes = linked ? [] : incomesFor(data, { person, ts, date });
  return (
    <div className="receipt-fix">
      <label>
        <span>{B.into}</span>
        <select disabled={!!linked} value={accountId} onChange={(e) => dispatch({ type: 'receiveInto', person, ts, to: e.target.value })}>
          {data.accounts
            .filter((a) => a.kind !== 'credit' || a.id === accountId)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      </label>
      {incomes.map((i) => (
        <button key={i.id} type="button" className="chip" onClick={() => dispatch({ type: 'linkReceipt', person, ts, incomeId: i.id })}>
          {t(B.link, { name: i.merchant || personName(data.settings, person), date: dm(i.date) })}
        </button>
      ))}
      {linked && (
        <button type="button" className="chip" aria-pressed onClick={() => dispatch({ type: 'unlinkReceipt', incomeId: linked.id })}>
          {t(B.linked, { name: linked.merchant })}
        </button>
      )}
    </div>
  );
}

/** Lịch sử xác nhận số dư của một ví. */
export function MarkHistory({ accountId }: { accountId: string }) {
  const { data, dispatch } = useStore();
  const [gap, setGap] = useState<string | null>(null);
  const marks = marksOf(data, accountId).reverse();
  if (!marks.length) return null;
  return (
    <details className="marks">
      <summary>{t(B.history, { n: marks.length })}</summary>
      <ul className="plain-list">
        {marks.map((m, i) => {
          const g = gapOf(data, accountId, m.id);
          return (
            <li key={m.id} className="marks__row">
              <span>
                <b>{money(m.amount)}</b>
                <small>
                  {dm(m.date)}
                  {m.endOfDay ? ` · ${B.endOfDay}` : m.ts ? ` ${hm(m.ts)}` : ''}
                  {m.source && ` · ${B.sources[m.source]}`}
                </small>
                {!!g?.gap && (
                  <button type="button" className="link" onClick={() => setGap(m.id)}>
                    {t(B.gap, { amount: signed(g.gap) })}
                  </button>
                )}
              </span>
              <button
                type="button"
                className="link"
                onClick={() => confirm(t(i ? B.removeOld : B.undoConfirm, { amount: money(m.amount), date: dm(m.date) })) && dispatch({ type: 'undoMark', accountId, id: m.id })}
              >
                {i ? B.remove : B.undo}
              </button>
            </li>
          );
        })}
      </ul>
      {gap && <GapSheet accountId={accountId} id={gap} onClose={() => setGap(null)} />}
    </details>
  );
}
