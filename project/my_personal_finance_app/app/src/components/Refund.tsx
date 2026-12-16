/** Hoàn tiền có trạng thái: Đang chờ → Đã về / Không về (TASK-0021 Đợt 2). */
import { useState } from 'react';
import { cardSettings, periodInfo, periodOf, shiftPeriod, todayISO } from '../domain/calc';
import { dm, money } from '../domain/format';
import { dropRefund, editArrived, refundLanding, refundLate, setRefundExpect, refundArrived, refundCame, refundFailed, refundState, requestRefund, undoArrived } from '../domain/refund';
import type { Transaction } from '../domain/types';
import { useStore } from '../store';
import { Info, MoneyInput, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const F = L.refund;

export function RefundSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  // `tx` là khoản hoàn đã về (refundOf): sửa lại số / ngày / kỳ, hoặc đưa về Đang chờ.
  const arrived = !!tx.refundOf;
  const orig = arrived ? data.transactions.find((x) => x.id === tx.refundOf) : undefined;
  const [amount, setAmount] = useState(arrived ? -tx.amount : (tx.refund?.amount ?? tx.amount));
  const [arriving, setArriving] = useState(arrived);
  const [accountId, setAccountId] = useState(tx.accountId);
  const [date, setDate] = useState(arrived ? tx.date : today);
  // Hoàn về thẻ: '' = để app tự đoán; còn lại = kỳ ngân hàng trừ.
  const [period, setPeriod] = useState(tx.refundPeriod ?? '');
  const [expect, setExpect] = useState(tx.refund?.expect ?? '');
  const save = (...txs: Transaction[]) => {
    for (const x of txs) dispatch({ type: 'upsertTx', tx: x });
    onClose();
  };
  const isCard = data.accounts.find((a) => a.id === accountId)?.kind === 'credit';
  const cs = cardSettings(data, accountId);
  const own = periodOf(date, cs.cutoffDay);
  const prev = shiftPeriod(own, -1);
  const status = tx.refund?.status;
  // Đợt 3d.4: hoàn về ví hay trừ vào kỳ thẻ nào.
  const land = status === 'pending' ? refundLanding(data, tx, today) : undefined;
  const landing = !land ? '' : land.to === 'wallet' ? F.toWallet : t(land.current ? F.toCardNow : F.toCard, { date: dm(land.due) });

  return (
    <Sheet title={t(F.title, { name: tx.merchant })} onClose={onClose} info={F.info}>
      <div className="form">
        {status && <p className={`refund-status refund-status--${status}`}>{status === 'pending' ? t(F.pendingSince, { date: dm(tx.refund!.date) }) : F.failed}
          {status === 'pending' && tx.refund?.expect ? ` · ${t(F.expectLine, { date: dm(tx.refund.expect) })}` : ''}
          {status === 'pending' && refundLate(tx, today) ? ` · ${F.lateLine}` : ''}
          {status === 'pending' && landing ? ` · ${landing}` : ''}</p>}
        {!arrived && refundState(data, tx) === 'partial' && (
          <p className="refund-status refund-status--pending">
            <span className="tag tag--warn">{F.tagPartial}</span> {t(F.partialLine, { came: money(refundCame(data, tx)), left: money(tx.refund!.amount) })}
          </p>
        )}
        <label className="field field--big">
          <span>{F.amount}</span>
          <MoneyInput value={amount} onChange={setAmount} />
        </label>

        {!arrived && status !== 'failed' && !arriving && (
          <label className="field">
            <span>
              {F.expect}
              <Info>{F.expectInfo}</Info>
            </span>
            <input
              type="date"
              value={expect}
              min={tx.date}
              onChange={(e) => {
                setExpect(e.target.value);
                if (status === 'pending') dispatch({ type: 'upsertTx', tx: setRefundExpect(tx, e.target.value || undefined) });
              }}
            />
          </label>
        )}
        {!status && !arrived && (
          <button className="btn btn--primary btn--block" disabled={amount <= 0} onClick={() => save(requestRefund(tx, amount, today, expect || undefined))}>
            {F.request}
          </button>
        )}

        {status && !arriving && (
          <>
            <button className="btn btn--primary btn--block" disabled={amount <= 0} onClick={() => setArriving(true)}>
              {F.arrived}
            </button>
            <details className="more">
              <summary>{F.more}</summary>
              <div className="form">
                {status === 'pending' && (
                  <button className="btn btn--block" onClick={() => save(refundFailed(tx))}>
                    {F.markFailed}
                  </button>
                )}
                <button className="btn btn--danger-ghost btn--block" onClick={() => save(dropRefund(tx))}>
                  {F.stop}
                </button>
              </div>
            </details>
          </>
        )}

        {(status || arrived) && arriving && (
          <>
            <label className="field">
              <span>{F.to}</span>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{F.date}</span>
              <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </label>
            {isCard && (
              <div className="field">
                <span>
                  {F.period}
                  <Info>{F.periodInfo}</Info>
                </span>
                <div className="segmented segmented--wrap">
                  <button type="button" aria-pressed={period === ''} onClick={() => setPeriod('')}>
                    {F.periodAuto}
                  </button>
                  <button type="button" aria-pressed={period === prev} onClick={() => setPeriod(prev)}>
                    {t(F.periodDue, { date: dm(periodInfo(prev, cs).due) })}
                  </button>
                  <button type="button" aria-pressed={period === own} onClick={() => setPeriod(own)}>
                    {t(F.periodDue, { date: dm(periodInfo(own, cs).due) })}
                  </button>
                </div>
              </div>
            )}
            <button
              className="btn btn--primary btn--block"
              disabled={amount <= 0}
              onClick={() => {
                const opts = { date, accountId, amount, period: isCard && period ? period : undefined };
                // Sửa khoản đã về: ghi đè đúng khoản đó, không tạo thêm (không trừ 2 lần).
                if (arrived) save(editArrived(tx, orig, opts));
                else save(...refundArrived(tx, opts));
              }}
            >
              {arrived ? F.saveEdit : t(F.save, { amount: money(amount) })}
            </button>
            {arrived && orig && (
              <button
                type="button"
                className="btn btn--danger-ghost btn--block"
                onClick={() => {
                  const [back, id] = undoArrived(tx, orig);
                  dispatch({ type: 'deleteTx', id });
                  save(back);
                }}
              >
                {F.undoArrived}
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
