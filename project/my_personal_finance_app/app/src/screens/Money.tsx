/** Tab "Tiền" (TASK-0025): tiền thật từng nơi, thẻ phải trả theo hạn, và đường vào Sổ chi, thẻ, trả góp, công nợ, hoàn tiền. */
import { useState } from 'react';
import { accountBalance, payables, receivables, todayISO } from '../domain/calc';
import { cashflow } from '../domain/cashflow';
import { dm, money } from '../domain/format';
import { cardScreenReachable, modulesOf } from '../domain/modules';
import { refundLate, refundPending, refundsOpen } from '../domain/refund';
import type { Account, PeriodKey, Transaction } from '../domain/types';
import { AskList, StateTag } from '../components/BalanceCheck';
import { LeftRow } from '../components/CardLeft';
import { FlowSheet } from '../components/FlowSheet';
import { Icon } from '../components/icons';
import { LineIcon } from '../components/LineIcon';
import { QuickUpdateSheet } from '../components/QuickUpdate';
import { Card, Sheet } from '../components/ui';
import { AccountLedger, WalletSheet } from '../components/Wallets';
import { useStore } from '../store';
import type { Tab } from '../App';
import { L } from '../labels';
import { t } from '../i18n';

const M = L.moneyTab;

/** Hàng bấm được: icon · tên, chú thích ngắn · số bên phải. */
export function LinkRow({ icon, label, sub, value, onClick }: { icon: string; label: string; sub?: string; value?: string; onClick: () => void }) {
  return (
    <li>
      <button className="me-row" onClick={onClick}>
        <span className="me-row__icon">
          <Icon name={icon} size={22} />
        </span>
        <span className="me-row__text">
          <b>{label}</b>
          {sub && <small>{sub}</small>}
        </span>
        {value && <span className="num">{value}</span>}
        <Icon name="right" size={18} />
      </button>
    </li>
  );
}

export function Money({ go, onEdit, onTransfer, onPay }: { go: (t: Tab) => void; onEdit: (t: Transaction) => void; onTransfer: () => void; onPay: (amount: number, cardId: string, period: PeriodKey) => void }) {
  const { data } = useStore();
  const today = todayISO();
  const sp = cashflow(data, today);
  const [open, setOpen] = useState<'update' | 'wallet' | 'refunds' | 'forecast' | null>(null);
  const [ledger, setLedger] = useState<Account | null>(null);
  const wallets = data.accounts.filter((a) => a.kind !== 'credit');
  const mods = modulesOf(data);
  const rec = receivables(data).total;
  const owe = payables(data).total;
  const refunds = refundsOpen(data);
  const cardLeft = sp.reserves.reduce((a, r) => a + r.left, 0);
  const split = [rec > 0 && t(L.me.splitOwed, { amount: money(rec) }), owe > 0 && t(L.me.splitOwe, { amount: money(owe) })].filter(Boolean).join(' · ');

  return (
    <div className="stack money-tab">
      <Card>
        <button className="money-tab__total" onClick={() => setOpen('wallet')}>
          <small>{L.today.cash}</small>
          <b className="num">{money(sp.cash)}</b>
        </button>
        <ul className="wallet__list">
          {wallets.map((a) => (
            <li key={a.id}>
              <button className="wallet__row" onClick={() => (a.balanceAdjust === undefined ? setOpen('update') : setLedger(a))}>
                <LineIcon name="wallet" />
                <span className="wallet__name">
                  {a.name}
                  <StateTag accountId={a.id} />
                </span>
                <span className={a.balanceAdjust === undefined ? 'muted' : 'num'}>{a.balanceAdjust === undefined ? L.wallet.notSet : money(accountBalance(data, a.id, today))}</span>
              </button>
            </li>
          ))}
        </ul>
        <AskList />
        <div className="form__actions">
          <button className="btn" onClick={onTransfer}>
            {M.transfer}
          </button>
          <button className="btn btn--primary" data-quick-update onClick={() => setOpen('update')}>
            {L.wallet.edit}
          </button>
        </div>
      </Card>

      {sp.reserves.some((r) => r.periods.length || r.credit > 0) && (
        <Card title={M.cards} info={M.cardsInfo}>
          <ul className="due-list">
            {sp.reserves.flatMap((r) =>
              r.periods.map((p) => (
                <li key={r.card.id + p.period} className={p.overdue ? 'is-late' : ''}>
                  <span>
                    <b>{r.card.name}</b>
                    <small>
                      {t(p.overdue ? M.late : M.due, { date: dm(p.due) })}
                      {p.status === 'running' && ` · ${M.running}`}
                      {p.status === 'unconfirmed' && ` · ${L.reserve.estimate}`}
                    </small>
                    {p.paid > 0 && <small>{t(M.paid, { amount: money(p.paid) })}</small>}
                  </span>
                  <b className="num">{money(p.left)}</b>
                  {p.status !== 'running' ? (
                    <button className="btn btn--sm" onClick={() => onPay(p.left, r.card.id, p.period)}>
                      {L.today.todos.pay}
                    </button>
                  ) : (
                    <span />
                  )}
                  {p.status !== 'running' && <LeftRow card={r.card} period={p.period} />}
                </li>
              )),
            )}
          </ul>
          <div className="mb-rows">
            <div>
              <span>{M.afterCards}</span>
              <b className={`num ${sp.cash < cardLeft ? 'neg' : ''}`}>{money(sp.cash - cardLeft)}</b>
            </div>
          </div>
        </Card>
      )}

      <ul className="me-list card card--flush">
        <LinkRow icon="receipt" label={L.nav.tabs.tx} onClick={() => go('tx')} />
        {/* Tắt Thẻ / Chia tiền mà còn nghĩa vụ cũ thì vẫn giữ đường vào. */}
        {cardScreenReachable(data) && <LinkRow icon="card" label={M.cardInst} onClick={() => go('card')} />}
        {(mods.split || rec > 0 || owe > 0) && <LinkRow icon="handshake" label={L.me.split} sub={split || undefined} onClick={() => go('split')} />}
        {refunds.length > 0 && <LinkRow icon="undo" label={M.refunds} sub={t(M.refundsSub, { amount: money(refundPending(data)) })} onClick={() => setOpen('refunds')} />}
        <LinkRow icon="trending_up" label={L.flow.title} onClick={() => setOpen('forecast')} />
      </ul>

      {open === 'update' && <QuickUpdateSheet onClose={() => setOpen(null)} />}
      {open === 'wallet' && (
        <WalletSheet
          onClose={() => setOpen(null)}
          onTransfer={() => {
            setOpen(null);
            onTransfer();
          }}
        />
      )}
      {open === 'forecast' && <FlowSheet onPay={onPay} onClose={() => setOpen(null)} />}
      {open === 'refunds' && (
        <Sheet title={M.refunds} onClose={() => setOpen(null)}>
          <ul className="me-list">
            {refunds.map((x) => (
              <LinkRow
                key={x.id}
                icon="undo"
                label={x.merchant}
                sub={
                  x.refund!.status === 'failed'
                    ? L.refund.tagFailed
                    : x.refund!.expect
                      ? t(refundLate(x, today) ? M.refundLate : M.refundExpect, { date: dm(x.refund!.expect) })
                      : x.refund!.approved
                        ? L.refund.tagApproved
                        : L.refund.tagPending
                }
                value={money(x.refund!.amount)}
                onClick={() => {
                  setOpen(null);
                  onEdit(x);
                }}
              />
            ))}
          </ul>
        </Sheet>
      )}
      {ledger && <AccountLedger account={ledger} onClose={() => setLedger(null)} />}
    </div>
  );
}
