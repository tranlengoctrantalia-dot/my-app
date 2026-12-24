/** Hoàn tiền có trạng thái: Chờ hoàn → Đã duyệt → Đã về (một phần / đủ) / Không về (TASK-0021 Đợt 2, 3d.5). */
import { useState } from 'react';
import { cardSettings, matchedPeriod, periodInfo, periodOf, refundOnStatement, refundPastDue, shiftPeriod, todayISO } from '../domain/calc';
import { dm, money } from '../domain/format';
import { moneyBack } from '../domain/home';
import { approveRefund, dropRefund, editArrived, refundLanding, refundLate, setRefundExpect, setRefundPeriod, setRefundStated, stateOn, refundArrived, refundCame, refundChecks, refundFailed, refundState, requestRefund, undoArrived } from '../domain/refund';
import { keepMatch, nearLine } from '../domain/reconcile';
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
  const [amount, setAmount0] = useState(arrived ? -tx.amount : (tx.refund?.amount ?? tx.amount));
  const [arriving, setArriving] = useState(arrived);
  const [accountId, setAccountId] = useState(tx.accountId);
  const [date, setDate] = useState(arrived ? tx.date : today);
  // Hoàn về thẻ: '' = để app tự đoán; còn lại = kỳ ngân hàng trừ.
  const [pick, setPick] = useState(tx.refundPeriod ?? '');
  // Đợt 3d.6: số sao kê đã xác nhận đã trừ khoản hoàn này chưa (undefined = chưa rõ).
  // Lấy câu trả lời còn hiệu lực: đổi số sao kê rồi thì là chưa rõ (3d.6.1).
  const [stated, setStated] = useState<boolean | undefined>(() => {
    const on = tx.refundPeriod ? refundOnStatement(data, tx, tx.accountId, tx.refundPeriod) : 'open';
    return on === 'in' ? true : on === 'out' ? false : undefined;
  });
  // Đợt 3d.6.1: xác nhận ngân hàng vẫn trừ vào kỳ đã quá hạn lúc tiền về. Đổi thẻ / ngày / kỳ thì phải xác nhận lại.
  const [pastDue, setPastDue] = useState(arrived && !!tx.refundPastDue && tx.refundPastDue.period === tx.refundPeriod && tx.refundPastDue.date === tx.date);
  // Người dùng có tự chọn kỳ / trả lời trong lần mở này không. Chỉ điều tự chọn mới được ghi vào khoản hoàn (3d.6.3).
  const [touched, setTouched] = useState(false);
  const pickPeriod = (p: string, v?: boolean, byUser = true) => {
    setPick(p);
    setStated(v);
    setPastDue(false);
    setTouched(byUser);
  };
  // Đã khớp dòng sao kê: kỳ và "Đã trừ" là app suy ra, chỉ để hiện, và chỉ khi các ô đang nhập còn đúng với dòng đó.
  const matchP = arrived ? matchedPeriod(tx) : undefined;
  const fits = !!matchP && accountId === tx.accountId && amount === -tx.amount && !!date && nearLine(tx.reconciled!, date);
  const period = fits && !touched ? matchP! : pick;
  const included = fits && period === matchP && stated === undefined ? true : stated;
  const lost = arrived && !touched && !pick && !fits && (!!matchP || !!tx.refundRecheck || !!tx.refundPeriod);
  const setAmount = (v: number) => {
    setAmount0(v);
    // "Đã trừ" là nói về số tiền cũ: đổi số tiền thì hỏi lại. "Chưa trừ" vẫn đúng.
    if (arrived && v !== amount && stated) setStated(undefined);
  };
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
  const totalOf = (card: string, p: string) => data.accounts.find((a) => a.id === card)?.confirmed?.[p];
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
  // Chỉ gợi ý kỳ có hạn từ ngày hoàn trở đi; kỳ đã chọn mà không kịp thì vẫn hiện để sửa (Đợt 3d.6).
  const from = tx.refund?.expect && tx.refund.expect > today ? tx.refund.expect : today;
  const early = pendCard && landKnown && !!tx.refund?.expect && land.due < tx.refund.expect;
  const pendTotal = pendCard && landKnown && !early ? totalOf(tx.accountId, land.period) : undefined;
  const pendOn = pendTotal !== undefined && land?.to === 'card' ? refundOnStatement(data, tx, tx.accountId, land.period) : 'open';
  const spare = pendCard ? moneyBack(data, today).card.find((b) => b.txId === tx.id)?.unallocated : undefined;
  // Khoản đã về: kỳ đang chọn trong form có số ngân hàng chưa.
  // Để Tự động mà kỳ chứa ngày hoàn đã có số ngân hàng: cũng hỏi, trả lời thì chọn luôn kỳ đó (3d.6.1).
  const askOn = period || own;
  const arrTotal = isCard && date ? totalOf(accountId, askOn) : undefined;
  const isPast = isCard && !!period && !!date && refundPastDue(data, { ...tx, date, refundPastDue: undefined }, accountId, period);
  // Sao kê đã trừ / chưa rõ thì app không trừ thêm, khỏi xác nhận ngoại lệ.
  const askPast = isPast && (arrTotal === undefined || included === false);
  const badDate = !date || date > today;
  const flagged = arrived ? refundChecks(data, today).find((c) => c.tx.id === tx.id) : undefined;
  const askStatement = (total: number, value: boolean | undefined, pick: (v: boolean | undefined) => void) => (
    <div className="field" data-refund-stated>
      <span>
        {t(F.stated, { total: money(total) })}
        <Info>{F.statedInfo}</Info>
      </span>
      <div className="segmented segmented--wrap">
        {([[true, F.statedYes], [false, F.statedNo], [undefined, F.statedUnsure]] as const).map(([v, label]) => (
          <button key={label} type="button" aria-pressed={value === v} onClick={() => pick(v)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
  const choices = [
    ...new Set([
      ...(tx.refundPeriod ? [tx.refundPeriod] : []),
      ...(periodInfo(before, cardSettings(data, tx.accountId)).due >= from ? [before] : []),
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
        {early && land?.to === 'card' && (
          <p className="refund-status refund-status--failed">
            <span className="tag tag--danger">{F.tagCheck}</span> {t(F.earlyLine, { due: dm(land.due), date: dm(tx.refund!.expect!) })}
          </p>
        )}
        {!!spare && (
          <p className="refund-status refund-status--pending">
            {t(F.unallocated, { amount: money(spare) })}
            <Info>{F.unallocatedInfo}</Info>
          </p>
        )}
        {flagged?.status === 'unsure' && (
          <p className="refund-status refund-status--failed">
            <span className="tag tag--danger">{F.tagCheck}</span>
          </p>
        )}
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
              <button type="button" aria-pressed={!tx.refundPeriod} onClick={() => (setPick(''), setStated(undefined), dispatch({ type: 'upsertTx', tx: setRefundPeriod(tx, undefined) }))}>
                {F.periodAuto}
              </button>
              {choices.map((p) => (
                <button key={p} type="button" aria-pressed={tx.refundPeriod === p} onClick={() => (setPick(p), setStated(undefined), dispatch({ type: 'upsertTx', tx: setRefundPeriod(tx, p) }))}>
                  {t(F.periodDue, { date: dm(periodInfo(p, cardSettings(data, tx.accountId)).due) })}
                </button>
              ))}
            </div>
          </div>
        )}
        {pendTotal !== undefined &&
          land?.to === 'card' &&
          !arriving &&
          askStatement(pendTotal, pendOn === 'in' ? true : pendOn === 'out' ? false : undefined, (v) => {
            setPick(land.period);
            setStated(v);
            dispatch({ type: 'upsertTx', tx: setRefundStated(data, tx, land.period, v) });
          })}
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
              <select value={accountId} onChange={(e) => (setAccountId(e.target.value), pickPeriod('', undefined, false))}>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{F.date}</span>
              <input type="date" value={date} max={today} onChange={(e) => (setDate(e.target.value), setPastDue(false))} />
            </label>
            {isCard && (
              <div className="field">
                <span>
                  {F.period}
                  <Info>{F.periodInfo}</Info>
                </span>
                <div className="segmented segmented--wrap">
                  <button type="button" aria-pressed={period === ''} onClick={() => pickPeriod('')}>
                    {F.periodAuto}
                  </button>
                  {[...new Set([prev, own, ...(period ? [period] : [])])].sort().map((p) => (
                    <button key={p} type="button" aria-pressed={period === p} onClick={() => pickPeriod(p)}>
                      {t(F.periodDue, { date: dm(periodInfo(p, cs).due) })}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {lost && isCard && (
              <p className="refund-status refund-status--failed" data-refund-lost>
                <span className="tag tag--danger">{F.tagCheck}</span> {F.lostMatch}
              </p>
            )}
            {arrTotal !== undefined && askStatement(arrTotal, included, (v) => pickPeriod(v === undefined ? period : askOn, v))}
            {askPast && (
              <>
                <p className="refund-status refund-status--failed">
                  <span className="tag tag--danger">{F.tagCheck}</span> {t(F.pastDueLine, { date: dm(date), due: dm(periodInfo(period, cs).due) })}
                </p>
                <label className="switch-row" data-refund-pastdue>
                  <span>
                    {F.pastDue}
                    <Info>{F.pastDueInfo}</Info>
                  </span>
                  <input type="checkbox" checked={pastDue} onChange={(e) => setPastDue(e.target.checked)} />
                </label>
              </>
            )}
            <button
              className="btn btn--primary btn--block"
              disabled={amount <= 0 || badDate || (askPast && !pastDue)}
              onClick={() => {
                const opts = { date, accountId, amount, period: isCard && pick ? pick : undefined, stated: isCard && pick ? stateOn(data, accountId, pick, stated) : undefined, pastDue: askPast && pastDue };
                // Sửa khoản đã về: ghi đè đúng khoản đó, không tạo thêm (không trừ 2 lần).
                if (arrived) save(keepMatch(data, tx, editArrived(tx, orig, opts), touched));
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
