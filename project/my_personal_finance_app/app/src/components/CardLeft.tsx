/** Mốc "còn phải trả" của một kỳ thẻ (P0-11): các số tách riêng, khoản chưa rõ, lý do cần xem lại, lịch sử. */
import { useState } from 'react';
import { cardSettings, leftMark, periodInfo, todayISO } from '../domain/calc';
import { dm, money } from '../domain/format';
import { leftView, outsideGuesses } from '../domain/marks';
import type { Account, PeriodKey } from '../domain/types';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { hm } from './BalanceCheck';
import { Icon } from './icons';
import { Cell } from './QuickUpdate';
import { Sheet } from './ui';

const C = L.cardLeft;

/** Dòng dưới kỳ thẻ: ngân hàng báo còn bao nhiêu, ngày nào; có gì cần xem lại. */
export function LeftRow({ card, period }: { card: Account; period: PeriodKey }) {
  const { data } = useStore();
  const [open, setOpen] = useState(false);
  const v = leftView(data, card.id, period);
  const guess = outsideGuesses(data).some((g) => g.cardId === card.id && g.period === period);
  if (!v && !guess) return null;
  const check = guess || !!v?.why.length || !!v?.asks.length;
  return (
    <>
      <button type="button" className={`gap-row gap-row--${check ? 'open' : 'done'}`} data-card-left={period} onClick={() => setOpen(true)}>
        <span>
          <b>{v ? t(C.row, { amount: money(v.mark.left), date: dm(v.mark.date) }) : C.guessRow}</b>
          {check && <small>{C.check}</small>}
        </span>
        <Icon name="right" size={18} />
      </button>
      {open && <CardLeftSheet card={card} period={period} onClose={() => setOpen(false)} />}
    </>
  );
}

export function CardLeftSheet({ card, period, onClose }: { card: Account; period: PeriodKey; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [value, setValue] = useState<number | undefined>();
  const today = todayISO();
  const at = { accountId: card.id, period };
  const v = leftView(data, card.id, period);
  const acc = data.accounts.find((a) => a.id === card.id) ?? card;
  const history = acc.leftAt?.[period] ?? [];
  const guesses = outsideGuesses(data).filter((g) => g.cardId === card.id && g.period === period);
  const save = (left: number) => dispatch({ type: 'cardLeft', ...at, left, date: today, ts: Date.now() });
  const row = (label: string, n: number, minus = false) => (
    <div>
      <dt>{label}</dt>
      <dd className="num">
        {minus && n > 0 ? '− ' : ''}
        {money(n)}
      </dd>
    </div>
  );
  return (
    <Sheet title={t(C.title, { card: card.name, date: dm(periodInfo(period, cardSettings(data, card.id)).due) })} info={C.info} onClose={onClose}>
      <div className="form">
        {v && (
          <dl className="ledger ledger--sheet" data-left-ledger>
            {row(acc.confirmed?.[period] === undefined ? C.app : C.statement, v.owed)}
            {row(C.paid, v.paid, true)}
            {v.outside > 0 && row(C.outside, v.outside, true)}
            {v.unknown !== 0 && row(v.unknown > 0 ? C.unknown : C.more, Math.abs(v.unknown), v.unknown > 0)}
            <div className="ledger__subtotal">
              <dt>{C.left}</dt>
              <dd className="num">{money(v.left)}</dd>
            </div>
          </dl>
        )}
        {guesses.map((g) => (
          <section key={g.reviewId} className="ask-list">
            <p>{t(C.guess, { amount: money(g.amount), date: dm(g.date) })}</p>
            <div className="form__actions">
              <button type="button" className="btn" onClick={() => dispatch({ type: 'answerOutside', guess: g, paid: false })}>
                {C.guessNo}
              </button>
              <button type="button" className="btn" onClick={() => dispatch({ type: 'answerOutside', guess: g, paid: true })}>
                {C.guessYes}
              </button>
            </div>
          </section>
        ))}
        {v?.asks.map((x) => (
          <section key={x.id} className="ask-list">
            <p>{t(x.kind === 'transfer' ? C.askPay : C.askRefund, { amount: money(Math.abs(x.amount)), date: dm(x.date) })}</p>
            <div className="form__actions">
              <button type="button" className="btn" onClick={() => dispatch({ type: 'answerCardLeft', ...at, txId: x.id, scope: 'in' })}>
                {L.balanceCheck.askIn}
              </button>
              <button type="button" className="btn" onClick={() => dispatch({ type: 'answerCardLeft', ...at, txId: x.id, scope: 'after' })}>
                {L.balanceCheck.askAfter}
              </button>
            </div>
          </section>
        ))}
        {!!v?.why.length && (
          <section className="ask-list" data-left-why>
            {v.why.map((w) => (
              <p key={w} className="warn">
                {C.why[w]}
              </p>
            ))}
            <button type="button" className="btn btn--block" onClick={() => save(v.left)}>
              {t(C.still, { amount: money(v.left) })}
            </button>
          </section>
        )}
        <label className="field">
          <span>{C.enter}</span>
          <Cell label={C.enter} value={value} placeholder="" onChange={setValue} />
        </label>
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={value === undefined}
          onClick={() => {
            save(value!);
            setValue(undefined);
          }}
        >
          {C.save}
        </button>
        {history.length > 0 && (
          <>
            <h3 className="section-title">{C.history}</h3>
            <ul className="plain-list marks">
              {[...history].reverse().map((m) => (
                <li key={m.id} className="owed-row">
                  <span>
                    <b className="num">{money(m.left)}</b>
                    <small>
                      {dm(m.date)} {hm(m.ts)}
                      {m.id === leftMark(data, card.id, period)?.id ? ` · ${C.current}` : ''}
                    </small>
                  </span>
                  <button type="button" className="link" onClick={() => dispatch({ type: 'dropCardLeft', ...at, id: m.id })}>
                    {C.drop}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  );
}
