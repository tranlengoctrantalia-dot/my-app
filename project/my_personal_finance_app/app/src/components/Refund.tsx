/** Hoàn tiền có trạng thái: Chờ hoàn → Đã duyệt → Đã về (một phần / đủ) / Không về (TASK-0021 Đợt 2, 3d.5). */
import { useState } from 'react';
import { cardSettings, periodInfo, periodOf, shiftPeriod, todayISO } from '../domain/calc';
import { dm, money } from '../domain/format';
import { approveRefund, dropRefund, editArrived, refundLanding, refundLate, setRefundExpect, setRefundPeriod, refundArrived, refundCame, refundFailed, refundState, requestRefund, undoArrived } from '../domain/refund';
import { NewTip } from './WhatsNew';
import type { Transaction } from '../domain/types';
import { useStore } from '../store';
import { Info, MoneyInput, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const F = L.refund;

export function RefundSheet({ tx: tx0, onClose }: { tx: Transaction; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  // Bản đang lưu (đổi ngày dự kiến / duyệt / kỳ ghi ngay): luôn sửa trên bản mới nhất, không ghi đè thay đổi trước.
  const tx = data.transactions.find((x) => x.id === tx0.id) ?? tx0;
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
  const [approved, setApproved] = useState(!!tx.refund?.approved);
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
  // Đợt 3d.5: không tự đoán kỳ khi chưa có ngày dự kiến / đã quá ngày; kỳ app đoán thì ghi "Ước tính".
  const landKnown = !!tx.refundPeriod || (!!tx.refund?.expect && tx.refund.expect >= today);
  const landing = !land
    ? ''
    : land.to === 'wallet'
      ? F.toWallet
      : !landKnown
        ? F.landUnknown
        : tx.refundPeriod
          ? t(land.current ? F.toCardNow : F.toCard, { date: dm(land.due) })
          : t(F.landEstimated, { date: dm(land.due) });
  // Chọn kỳ ngân hàng trừ cho khoản đang chờ (thẻ): kỳ đã chốt chưa tới hạn, kỳ chứa ngày dự kiến và kỳ sau đó.
  const pendCard = status === 'pending' && land?.to === 'card';
  const base = periodOf(tx.refund?.expect && tx.refund.expect >= today ? tx.refund.expect : today, cardSettings(data, tx.accountId).cutoffDay);
  const before = shiftPeriod(base, -1);
  const choices = [
    ...new Set([
      ...(tx.refundPeriod ? [tx.refundPeriod] : []),
      ...(periodInfo(before, cardSettings(data, tx.accountId)).due >= today ? [before] : []),
      base,
      shiftPeriod(base, 1),
    ]),
  ].sort();

  return (
    <Sheet title={t(F.title, { name: tx.merchant })} onClose={onClose} info={F.info}>
      <div className="form">
        {status && <p className={`refund-status refund-status--${status}`}>{status === 'pending' ? (tx.refund!.approved ? t(F.approvedSince, { date: dm(tx.refund!.approved) }) : t(F.pendingSince, { date: dm(tx.refund!.date) })) : F.failed}
          {status === 'pending' && tx.refund?.expect ? ` · ${t(F.expectLine, { date: dm(tx.refund.expect) })}` : ''}
          {status === 'pending' && refundLate(tx, today) ? ` · ${F.lateLine}` : ''}
          {status === 'pending' && landing ? ` · ${landing}` : ''}</p>}
        {!arrived && refundState(data, tx) === 'partial' && (
          <p className="refund-status refund-status--pending">
            <span className="tag tag--warn">{F.tagPartial}</span> {t(F.partialLine, { came: money(refundCame(data, tx)), left: money(tx.refund!.amount) })}
          </p>
        )}
        {(tx.installmentId || orig?.installmentId) && (
          <p className="refund-status">
            <span className="tag tag--warn">
              {F.inst}
              <Info>{F.instInfo}</Info>
            </span>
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
        {!arrived && status !== 'failed' && !arriving && (
          <label className="switch-row" data-refund-approved>
            <span>
              {F.approved}
              <Info>{F.approvedInfo}</Info>
            </span>
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => {
                setApproved(e.target.checked);
                if (status === 'pending') dispatch({ type: 'upsertTx', tx: approveRefund(tx, e.target.checked, today) });
              }}
            />
          </label>
        )}
        {!arrived && status !== 'failed' && !arriving && <NewTip id="refundApproved" target="[data-refund-approved]" />}
        {pendCard && !arriving && (
          <div className="field">
            <span>
              {F.landPeriod}
              <Info>{F.landPeriodInfo}</Info>
            </span>
            <div className="segmented segmented--wrap">
              <button type="button" aria-pressed={!tx.refundPeriod} onClick={() => dispatch({ type: 'upsertTx', tx: setRefundPeriod(tx, undefined) })}>
                {F.periodAuto}
              </button>
              {choices.map((p) => (
                <button key={p} type="button" aria-pressed={tx.refundPeriod === p} onClick={() => dispatch({ type: 'upsertTx', tx: setRefundPeriod(tx, p) })}>
                  {t(F.periodDue, { date: dm(periodInfo(p, cardSettings(data, tx.accountId)).due) })}
                </button>
              ))}
            </div>
          </div>
        )}
        {!status && !arrived && (
          <button className="btn btn--primary btn--block" disabled={amount <= 0} onClick={() => save(approveRefund(requestRefund(tx, amount, today, expect || undefined), approved, today))}>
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
