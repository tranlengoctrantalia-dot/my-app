/**
 * Trang "Hôm nay" (TASK-0021 Đợt 3a): số to Có thể chi hôm nay → Tiền hiện có · Dự kiến cuối tháng
 * → Cần xử lý (gộp cảnh báo trùng, tối đa 3) → Ngân sách 4 mục ghim → Gần đây 3 khoản.
 * Các ô cũ (Tài sản, Nợ, Mục tiêu, Lịch, Xu hướng) chuyển sang Kế hoạch / Tôi.
 */
import { useEffect, useRef, useState } from 'react';
import { budgetReport, monthOf, shiftPeriod, todayISO, txInPeriod } from '../domain/calc';
import { oddTransactions, type Odd } from '../domain/insights';
import { RecapSheet } from '../components/Recap';
import { dm, money, moneyShort, periodLabel } from '../domain/format';
import { personName } from '../domain/split';
import type { Account, PeriodKey, Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { WalletSheet } from '../components/Wallets';
import { Info, Sheet } from '../components/ui';
import { PayPlanSheet, flowName } from '../components/PayPlan';
import { cashflow } from '../domain/cashflow';
import { endOfMonthParts, salaryMissing, todoList, todoTone, type Todo } from '../domain/home';
import { SpendSheet } from '../components/Reserve';
import { CatBadge, Icon } from '../components/icons';
import type { Tab } from '../App';
import { DriveBanner } from '../sync/DriveCard';
import { TxRow } from './Transactions';
import { L } from '../labels';
import { t as tr, Rich } from '../i18n';

const T = L.today;
const cardName = (a: Account) => a.name.replace(/^thẻ\s+/i, '');
const monthNo = (p: PeriodKey) => Number(p.slice(5, 7));

/** Số chạy từ 0 lên khi mở màn hình (tắt nếu máy bật "giảm chuyển động"). */
function useCountUp(value: number, ms = 700) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value);
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** Nhớ trên máy (danh sách id): khoản lạ đã bỏ qua, tháng đã xem tổng kết, danh mục đã ghim. */
function useStored(key: string) {
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
    } catch {
      return [];
    }
  };
  const [list, setList] = useState(read);
  const save = (next: string[]) => {
    setList(next);
    try {
      localStorage.setItem(key, JSON.stringify(next.slice(-200)));
    } catch {
      /* bỏ qua */
    }
  };
  return [list, save] as const;
}

export function Overview({
  go,
  onEdit,
  onHelp,
  onTransfer,
  onAdd,
  onIncome,
  onPay,
  remindToday,
}: {
  go: (t: Tab) => void;
  onEdit: (t: Transaction) => void;
  onHelp: () => void;
  onTransfer: () => void;
  onAdd: () => void;
  onIncome: () => void;
  onPay: (amount: number, cardId: string, period: PeriodKey) => void;
  remindToday: boolean;
}) {
  const { data } = useStore();
  const { category } = useLookups();
  const [wallet, setWallet] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [spendOpen, setSpendOpen] = useState(false);
  const [eomOpen, setEomOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [oddOpen, setOddOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [allTodo, setAllTodo] = useState(false);
  const [oddSeenList, setOddSeen] = useStored('vi-cua-nang/odd-seen');
  const [recapSeenList, setRecapSeen] = useStored('vi-cua-nang/recap-seen');
  const [pins, setPins] = useStored('vi-cua-nang/home-pins');
  const today = todayISO();
  const period = monthOf(today);
  const sp = cashflow(data, today);
  const eom = endOfMonthParts(sp);
  const hero = useCountUp(sp.perDay);

  // Tổng kết tháng trước: nằm trong Cần xử lý cho tới khi xem.
  const lastPeriod = shiftPeriod(period, -1);
  const showRecap = !recapSeenList.includes(lastPeriod) && txInPeriod(data, lastPeriod).length > 0;
  const openRecap = () => {
    setRecapSeen([...recapSeenList, lastPeriod]);
    setRecapOpen(true);
  };
  const odd = oddTransactions(data, period).filter((o) => !oddSeenList.includes(o.tx.id));
  const todos = todoList(data, sp, today, { remind: remindToday, recap: showRecap ? lastPeriod : undefined, odd: odd.length });
  const shownTodos = allTodo ? todos : todos.slice(0, 3);

  // Ngân sách ăn tiêu: 4 mục ghim (chưa ghim → 4 mục ngân sách lớn nhất).
  const report = budgetReport(data, period);
  const flex = report.rows.filter((r) => category(r.categoryId)?.kind === 'spend' && r.limit > 0);
  const pinned = pins.map((id) => flex.find((r) => r.categoryId === id)).filter((r): r is (typeof flex)[number] => !!r);
  const budgetRows = (pinned.length ? pinned : [...flex].sort((a, b) => b.limit - a.limit)).slice(0, 4);
  const recent = [...txInPeriod(data, period)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  return (
    <div className="stack home today">
      <DriveBanner onOpen={() => go('settings')} />
      {data.transactions.length < 5 && (
        <button className="tip" onClick={onHelp}>
          <Icon name="help" size={22} />
          <span>
            <Rich text={L.home.newTip} />
          </span>
          <Icon name="right" size={18} />
        </button>
      )}

      {/* Số to: chạm xem cách tính. Hai ô dưới: tiền hiện có (mở ví), dự kiến cuối tháng (mở từng phần). */}
      <section className="today-hero">
        <button className="today-hero__main" onClick={() => setSpendOpen(true)}>
          <span className="today-hero__label">
            {T.title}
            {sp.pending.length > 0 && <span className="today-hero__est">{L.reserve.estimate}</span>}
          </span>
          <b className="today-hero__amount">{money(hero)}</b>
        </button>
        <div className="today-hero__two">
          <button onClick={() => setWallet(true)}>
            <small>{T.cash}</small>
            <b>{money(sp.cash)}</b>
          </button>
          <button onClick={() => setEomOpen(true)}>
            <small>{T.eom}</small>
            <b>{money(sp.endOfMonth)}</b>
          </button>
        </div>
      </section>

      {todos.length > 0 && (
        <section className="today-sec">
          <header className="today-sec__head">
            <h2>{T.todo}</h2>
          </header>
          <ul className="todo">
            {shownTodos.map((x, i) => (
              <TodoRow
                key={i}
                x={x}
                onTap={() => {
                  if (x.kind === 'overdue' || x.kind === 'statement') go('card');
                  else if (x.kind === 'short' || x.kind === 'saving') setPlanOpen(true);
                  else if (x.kind === 'salary') onIncome();
                  else if (x.kind === 'late') go('split');
                  else if (x.kind === 'remind') onAdd();
                  else if (x.kind === 'recap') openRecap();
                  else if (x.kind === 'odd') setOddOpen(true);
                }}
                onPay={onPay}
                onIncome={onIncome}
              />
            ))}
          </ul>
          {todos.length > 3 && (
            <button className="link today-sec__more" onClick={() => setAllTodo(!allTodo)}>
              {allTodo ? T.less : tr(T.more, { n: todos.length - 3 })}
            </button>
          )}
        </section>
      )}

      <section className="today-sec">
        <header className="today-sec__head">
          <h2>{tr(T.budget, { m: monthNo(period) })}</h2>
          {flex.length > 0 && (
            <button className="link" onClick={() => setPinOpen(true)}>
              {T.pin}
            </button>
          )}
          <button className="link" onClick={() => go('budget')}>
            {T.budgetSee}
          </button>
        </header>
        {budgetRows.length ? (
          <div className="pins">
            {budgetRows.map((r) => {
              const over = r.remaining < 0;
              const perDay = r.remaining > 0 ? Math.floor(r.remaining / sp.daysLeft / 1000) * 1000 : 0;
              return (
                <button key={r.categoryId} className="pin" onClick={() => go('budget')}>
                  <span className="pin__name">{category(r.categoryId)?.name ?? r.categoryId}</span>
                  <b className={over ? 'warn' : ''}>{tr(over ? T.over : T.left, { amount: moneyShort(Math.abs(r.remaining)) })}</b>
                  <span className="pin__bar">
                    <span className={over ? 'pin__bar--over' : ''} style={{ width: `${Math.min(100, r.limit ? (r.spent / r.limit) * 100 : 0)}%` }} />
                  </span>
                  <small>{perDay > 0 ? tr(T.perDay, { amount: moneyShort(perDay) }) : ' '}</small>
                </button>
              );
            })}
          </div>
        ) : (
          <button className="today-empty" onClick={() => go('budget')}>
            <span>{T.budgetEmpty}</span>
            <b>{T.budgetSet}</b>
          </button>
        )}
      </section>

      {recent.length > 0 && (
        <section className="today-sec">
          <header className="today-sec__head">
            <h2>{T.recent}</h2>
            <button className="link" onClick={() => go('tx')}>
              {T.seeAll}
            </button>
          </header>
          <ul className="tx-list card card--flush">
            {recent.map((t) => (
              <TxRow key={t.id} t={t} onClick={() => onEdit(t)} />
            ))}
          </ul>
        </section>
      )}

      {spendOpen && (
        <SpendSheet
          sp={sp}
          onClose={() => setSpendOpen(false)}
          onBudget={() => go('budget')}
          onCards={() => go('card')}
          onPlan={() => {
            setSpendOpen(false);
            setPlanOpen(true);
          }}
        />
      )}
      {eomOpen && <EomSheet eom={eom} onClose={() => setEomOpen(false)} />}
      {planOpen && <PayPlanSheet onClose={() => setPlanOpen(false)} onCards={() => go('card')} />}
      {recapOpen && <RecapSheet period={lastPeriod} onClose={() => setRecapOpen(false)} />}
      {oddOpen && (
        <OddSheet
          odd={odd}
          onEdit={(t) => {
            setOddOpen(false);
            onEdit(t);
          }}
          onDismiss={(id) => setOddSeen([...oddSeenList, id])}
          onClose={() => setOddOpen(false)}
        />
      )}
      {pinOpen && (
        <PinSheet
          options={flex.map((r) => r.categoryId)}
          pins={pinned.map((r) => r.categoryId)}
          onSave={(next) => {
            setPins(next);
            setPinOpen(false);
          }}
          onClose={() => setPinOpen(false)}
        />
      )}
      {wallet && (
        <WalletSheet
          onClose={() => setWallet(false)}
          onTransfer={() => {
            setWallet(false);
            onTransfer();
          }}
        />
      )}
    </div>
  );
}

/** Một dòng Cần xử lý: chấm màu theo mức (đỏ rủi ro / cam cảnh báo / xám nhắc), nút hành động nếu có. */
function TodoRow({ x, onTap, onPay, onIncome }: { x: Todo; onTap: () => void; onPay: (amount: number, cardId: string, period: PeriodKey) => void; onIncome: () => void }) {
  const { data } = useStore();
  const D = T.todos;
  let title = '';
  let sub = '';
  let action: { label: string; run: () => void } | undefined;
  switch (x.kind) {
    case 'overdue':
      title = tr(D.overdue, { card: cardName(x.card), amount: money(x.amount) });
      sub = x.short ? tr(D.overdueShort, { amount: money(x.short) }) : tr(D.overdueDue, { date: dm(x.due) });
      action = { label: D.pay, run: () => onPay(x.amount, x.card.id, x.period) };
      break;
    case 'short':
      title = tr(D.short, { amount: money(x.shortage.amount), date: dm(x.shortage.date) });
      sub = flowName(x.shortage.cause, data.settings);
      break;
    case 'salary':
      title = tr(D.salary, { m: Number(x.date.slice(5, 7)) });
      sub = tr(D.salarySub, { amount: money(x.amount), date: dm(x.date) });
      action = { label: D.salaryAdd, run: onIncome };
      break;
    case 'statement':
      title = D.statement;
      sub = x.cards.map(cardName).join(' · ');
      break;
    case 'late':
      title = tr(D.late, { person: personName(data.settings, x.person), amount: money(x.amount) });
      sub = tr(D.lateSub, { date: dm(x.date) });
      break;
    case 'saving':
      title = tr(D.saving, { amount: money(x.shortage.amount) });
      sub = flowName(x.shortage.cause, data.settings);
      break;
    case 'remind':
      title = D.remind;
      break;
    case 'recap':
      title = tr(D.recap, { month: periodLabel(x.period) });
      break;
    case 'odd':
      title = tr(D.odd, { n: x.n });
      break;
  }
  return (
    <li className={`todo__row todo__row--${todoTone(x)}`}>
      <button className="todo__main" onClick={onTap}>
        <span className="todo__dot" />
        <span className="todo__text">
          <b>{title}</b>
          {sub && <small>{sub}</small>}
        </span>
        {!action && <Icon name="right" size={18} />}
      </button>
      {action && (
        <button className="btn todo__act" onClick={action.run}>
          {action.label}
        </button>
      )}
    </li>
  );
}

/** Chạm "Dự kiến cuối tháng": từng phần cộng / trừ, tổng = số trên trang chủ. */
function EomSheet({ eom, onClose }: { eom: ReturnType<typeof endOfMonthParts>; onClose: () => void }) {
  const { data } = useStore();
  const S = T.eomSheet;
  const today = todayISO();
  const sal = salaryMissing(data, today);
  const row = (label: string, amount: number, sign: 1 | -1, info?: string) =>
    amount !== 0 && (
      <div className="eom__row">
        <dt>
          {label}
          {info && <Info>{info}</Info>}
        </dt>
        <dd className="num">{sign < 0 ? `−${money(amount)}` : money(amount)}</dd>
      </div>
    );
  return (
    <Sheet title={S.title} info={S.info} onClose={onClose}>
      <dl className="ledger eom">
        {row(S.cash, eom.cash, 1)}
        {row(S.setAway, eom.setAway, -1)}
        {row(S.income, eom.income, 1)}
        {row(S.fixed, eom.fixed, -1)}
        {row(S.cards, eom.cards, -1)}
        {eom.cardFlows.map((f, i) => (
          <div key={i} className="eom__row eom__row--sub">
            <dt>{tr(f.overdue ? S.cardOverdue : S.cardDue, { card: f.label, date: dm(f.due ?? f.date) })}</dt>
            <dd className="num">{money(f.amount)}</dd>
          </div>
        ))}
        {row(S.saving, eom.saving, -1)}
        {row(S.other, eom.other, -1)}
        {row(S.flex, eom.flex, -1, S.flexInfo)}
        <div className="eom__row eom__row--total">
          <dt>{S.total}</dt>
          <dd className={`num ${eom.total < 0 ? 'neg' : ''}`}>{money(eom.total)}</dd>
        </div>
      </dl>
      {sal && <p className="eom__note">{tr(S.salaryMissing, { m: Number(sal.date.slice(5, 7)), amount: money(sal.amount) })}</p>}
    </Sheet>
  );
}

function OddSheet({ odd, onEdit, onDismiss, onClose }: { odd: Odd[]; onEdit: (t: Transaction) => void; onDismiss: (id: string) => void; onClose: () => void }) {
  const { data } = useStore();
  const { category } = useLookups();
  const text = (o: Odd) =>
    o.kind === 'duplicate'
      ? tr(L.odd.duplicate, { date: dm(o.other.date) })
      : o.kind === 'twice'
        ? L.odd.twice
        : o.kind === 'big'
          ? tr(L.odd.big, { n: o.times, category: category(o.tx.categoryId)?.name ?? '' })
          : o.kind === 'repaid'
            ? tr(L.odd.repaid, { person: personName(data.settings, o.person) })
            : L.odd[o.kind];
  return (
    <Sheet title={L.odd.title} onClose={onClose}>
      <ul className="plain-list">
        {odd.map((o) => (
          <li key={o.tx.id} className="odd-row">
            <button className="row-btn row-btn--icon" onClick={() => onEdit(o.tx)}>
              <CatBadge id={o.tx.categoryId} size={36} />
              <span>
                <b>
                  {o.tx.merchant} · {money(o.tx.amount)}
                </b>
                <small>{text(o)}</small>
              </span>
            </button>
            <button className="link" onClick={() => onDismiss(o.tx.id)}>
              {L.odd.dismiss}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Chọn tối đa 4 danh mục ăn tiêu hiện ở trang Hôm nay (nhớ trên máy). */
function PinSheet({ options, pins, onSave, onClose }: { options: string[]; pins: string[]; onSave: (ids: string[]) => void; onClose: () => void }) {
  const { category } = useLookups();
  const [picked, setPicked] = useState(pins);
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < 4 ? [...picked, id] : picked);
  return (
    <Sheet title={T.pinTitle} info={T.pinInfo} onClose={onClose}>
      <div className="form">
        <div className="chips">
          {options.map((id) => (
            <button key={id} type="button" className="chip" aria-pressed={picked.includes(id)} onClick={() => toggle(id)}>
              {category(id)?.name ?? id}
            </button>
          ))}
        </div>
        <button className="btn btn--primary btn--block" onClick={() => onSave(picked)}>
          {L.common.done}
        </button>
      </div>
    </Sheet>
  );
}
