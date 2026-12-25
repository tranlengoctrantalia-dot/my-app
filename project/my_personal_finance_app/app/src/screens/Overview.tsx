/**
 * Trang "Hôm nay" (TASK-0021 Đợt 3a): số to Có thể chi hôm nay → Tiền hiện có · Dự kiến cuối tháng
 * → 1 cảnh báo quan trọng nhất → Ngân sách 4 mục ghim → Cần xử lý còn lại (dòng gọn, tối đa 3) → Gần đây 3 khoản.
 * Các ô cũ (Tài sản, Nợ, Mục tiêu, Lịch, Xu hướng) chuyển sang Kế hoạch / Tôi.
 */
import { cardReserves, creditAvailable } from '../domain/reserve';
import { CardLeftSheet } from '../components/CardLeft';
import { DupSheet } from '../components/DupSheet';
import { useEffect, useRef, useState } from 'react';
import { budgetReport, cardSettings, monthOf, periodInfo, salaryCategoryIds, salaryState, shiftPeriod, todayISO, txInPeriod, type SalaryNote, type SalaryState } from '../domain/calc';
import { owedIncoming } from '../domain/advice';
import { MoneyInput } from '../components/ui';
import { oddTransactions, type Odd } from '../domain/insights';
import { RecapSheet } from '../components/Recap';
import { dm, money, moneyShort, periodLabel } from '../domain/format';
import { personName } from '../domain/split';
import type { Account, PeriodKey, Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { WalletSheet } from '../components/Wallets';
import { setupSteps } from '../domain/modules';
import { Info, Sheet } from '../components/ui';
import { NewTip } from '../components/WhatsNew';
import { flowName, forecastName } from '../components/PayPlan';
import { refundBacks, refundChecks } from '../domain/refund';
import { cashflow, type Cashflow } from '../domain/cashflow';
import { atLeastNext, forecast, shortToday } from '../domain/forecast';
import { AssumedNote, ShortRows, Simulate } from '../components/Forecast';
import { CoverSheet, FixedSheet, SettledSheet } from '../components/Asks';
import { FlowSheet } from '../components/FlowSheet';
import { GoalHero, SplitSheet, SurplusCard, UntilCard, UntilSheet } from '../components/HomeToday';
import { activePlan, surplus, type SalaryWindow, windowOfPlan } from '../domain/payday';
import { endOfMonthParts, homeAnswers, homeTodos, moneyAside, moneyBack, shortGap, shortKind, todoList, todoTone, type BackItem, type Todo } from '../domain/home';
import { PaySheet, SpendSheet } from '../components/Reserve';
import type { CardReserve } from '../domain/reserve';
import { CatBadge, Icon } from '../components/icons';
import type { Tab } from '../App';
import { DriveBanner } from '../sync/DriveCard';
import { TxRow } from './Transactions';
import { useUi2 } from '../ui2';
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
  onCanBuy,
  remindToday,
}: {
  go: (t: Tab) => void;
  onEdit: (t: Transaction) => void;
  onHelp: () => void;
  onTransfer: () => void;
  onAdd: () => void;
  onIncome: (fill: { amount: number; merchant: string; categoryId?: string }) => void;
  onCanBuy: () => void;
  onPay: (amount: number, cardId: string, period: PeriodKey) => void;
  remindToday: boolean;
}) {
  const { data, dispatch } = useStore();
  const { category } = useLookups();
  const ui2 = useUi2();
  const [salaryOpen, setSalaryOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [paying, setPaying] = useState<CardReserve | null>(null);
  const [wallet, setWallet] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [spendOpen, setSpendOpen] = useState(false);
  const [eomOpen, setEomOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [oddOpen, setOddOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [allTodo, setAllTodo] = useState(false);
  const [untilOpen, setUntilOpen] = useState(false);
  const [cardLeft, setCardLeft] = useState<Extract<Todo, { kind: 'cardLeft' }> | null>(null);
  const [asking, setAsking] = useState<Extract<Todo, { kind: 'settled' | 'fixed' | 'cover' }> | null>(null);
  const [splitting, setSplitting] = useState<SalaryWindow | null>(null);
  const [keptList, setKept] = useStored('vi-cua-nang/surplus-kept');
  const [oddSeenList, setOddSeen] = useStored('vi-cua-nang/odd-seen');
  const [recapSeenList, setRecapSeen] = useStored('vi-cua-nang/recap-seen');
  const [pins, setPins] = useStored('vi-cua-nang/home-pins');
  const today = todayISO();
  const period = monthOf(today);
  const sp = cashflow(data, today);
  const eom = endOfMonthParts(sp);
  const hero = useCountUp(sp.perDay);
  const ask = homeAnswers(sp);

  // Tổng kết tháng trước: nằm trong Cần xử lý cho tới khi xem.
  const lastPeriod = shiftPeriod(period, -1);
  const showRecap = !recapSeenList.includes(lastPeriod) && txInPeriod(data, lastPeriod).length > 0;
  const openRecap = () => {
    setRecapSeen([...recapSeenList, lastPeriod]);
    setRecapOpen(true);
  };
  const odd = oddTransactions(data, period).filter((o) => !oddSeenList.includes(o.tx.id));
  const todos = (ui2 ? homeTodos : todoList)(data, sp, today, { remind: remindToday, recap: showRecap ? lastPeriod : undefined, odd: odd.length });
  // Cảnh báo quan trọng nhất (đỏ / cam) nằm ngay dưới số to; phần còn lại xuống dưới ngân sách.
  const top = todos[0] && (todoTone(todos[0]) !== 'info' || todos[0].kind === 'split') ? todos[0] : undefined;
  const rest = top ? todos.slice(1) : todos;
  const shownTodos = allTodo ? rest : rest.slice(0, 3);
  const sal = salaryState(data, today);
  const salaryCheck = (v: SalaryNote | undefined) => {
    const next = { ...(data.settings.salaryCheck ?? {}) };
    if (v && (v.status || v.actual !== undefined)) next[period] = v;
    else delete next[period];
    dispatch({ type: 'settings', patch: { salaryCheck: next } });
  };
  const tapTodo = (x: Todo) => {
    if (x.kind === 'settled' || x.kind === 'fixed' || x.kind === 'cover') setAsking(x);
    else if (x.kind === 'due') setPaying(x.reserve);
    else if (x.kind === 'confirm') setWallet(true);
    else if (x.kind === 'cardLeft') setCardLeft(x);
    else if (x.kind === 'split') setSplitting(x.window);
    else if (x.kind === 'overdue' || x.kind === 'statement') go('card');
    else if (x.kind === 'short' || x.kind === 'saving') setPlanOpen(true);
    else if (x.kind === 'salary') setSalaryOpen(true);
    else if (x.kind === 'late') go('split');
    else if (x.kind === 'remind') onAdd();
    else if (x.kind === 'recap') openRecap();
    else if (x.kind === 'odd') setOddOpen(true);
  };
  const payTodo = (x: Extract<Todo, { kind: 'overdue' }>) => (x.periods > 1 ? setPaying(x.reserve) : onPay(x.amount, x.card.id, x.period));
  const todoRow = (x: Todo, key: number) => <TodoRow key={key} x={x} onTap={() => tapTodo(x)} onPay={payTodo} />;

  // Ngân sách ăn tiêu: 4 mục ghim (chưa ghim → 4 mục ngân sách lớn nhất).
  const report = budgetReport(data, period);
  const flex = report.rows.filter((r) => category(r.categoryId)?.kind === 'spend' && r.limit > 0);
  const pinned = pins.map((id) => flex.find((r) => r.categoryId === id)).filter((r): r is (typeof flex)[number] => !!r);
  const budgetRows = (pinned.length ? pinned : [...flex].sort((a, b) => b.limit - a.limit)).slice(0, 4);
  const recent = [...txInPeriod(data, period)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  const extra = ui2 ? surplus(data, today, sp) : undefined;
  const plan = activePlan(data, today);
  const setup = setupSteps(data);
  const heroFc = sp.amount <= 0 ? forecast(data, todayISO(), atLeastNext(todayISO())) : undefined;

  return (
    <div className="stack home today">
      <DriveBanner onOpen={() => go('settings')} />
      {setup.show && (
        <section className="setup card" data-setup>
          <h2 className="setup__title">{L.home.setup.title}</h2>
          <button className="setup__step" aria-pressed={setup.balance} onClick={() => setWallet(true)}>
            <Icon name={setup.balance ? 'check' : 'wallet'} size={20} />
            <span>{L.home.setup.balance}</span>
            <Icon name="right" size={18} />
          </button>
          <button className="setup__step" aria-pressed={setup.budget} onClick={() => go('budget')}>
            <Icon name={setup.budget ? 'check' : 'target'} size={20} />
            <span>{L.home.setup.budget}</span>
            <Icon name="right" size={18} />
          </button>
        </section>
      )}
      {data.transactions.length < 5 && (
        <button className="tip" onClick={onHelp}>
          <Icon name="help" size={22} />
          <span>
            <Rich text={L.home.newTip} />
          </span>
          <Icon name="right" size={18} />
        </button>
      )}

      {ui2 ? (
        <>
          {top && <FocusCard x={top} onTap={() => tapTodo(top)} onPay={payTodo} />}
          <GoalHero onOpen={() => go('goals')} />
          <UntilCard
            sp={sp}
            onHow={() => setUntilOpen(true)}
            onWallet={() => setWallet(true)}
            onBudget={() => go('budget')}
            onEom={() => setEomOpen(true)}
            onBalance={() => setBalanceOpen(true)}
            onPlan={() => plan && setSplitting(windowOfPlan(plan, today))}
          />
          <NewTip id="nav2" target=".nav [data-tour='money']" />
        </>
      ) : (
        <>
          {/* Số to: chạm xem cách tính. Hai ô dưới: tiền hiện có (mở ví), dự kiến cuối tháng (mở từng phần). */}
          <section className="today-hero">
            <button className="today-hero__main" onClick={() => setSpendOpen(true)}>
              <span className="today-hero__label">
                {T.title}
                {sp.pending.length > 0 && <span className="today-hero__est">{L.reserve.estimate}</span>}
              </span>
              <b className="today-hero__amount">{money(hero)}</b>
            </button>
            {sp.amount <= 0 && (
              <button className="today-hero__balance" onClick={() => setBalanceOpen(true)}>
                {heroFc && shortToday(heroFc)
                  ? tr(T.balanceToday, { amount: money(shortToday(heroFc)!.amount) })
                  : heroFc?.firstShort
                    ? tr(T.balanceSoon, { amount: money(heroFc.firstShort.amount), date: dm(heroFc.firstShort.date) })
                  : sp.limitedBy === 'budget'
                    ? T.balanceBudget
                    : sp.amount < 0
                      ? tr(T.balanceCash, { amount: money(-sp.amount) })
                      : T.balance}
                <Icon name="right" size={16} />
              </button>
            )}
            <div className="today-hero__two" data-home-ask>
              <button onClick={() => setWallet(true)}>
                <small>{T.cash}</small>
                <b>{money(ask.cash)}</b>
              </button>
              <button onClick={() => go('budget')}>
                <small>{T.budgetLeft}</small>
                <b>
                  {ask.budget === undefined ? T.budgetNone : ask.budget < 0 ? tr(T.budgetOver, { amount: money(-ask.budget) }) : money(ask.budget)}
                </b>
              </button>
              <button onClick={() => setSpendOpen(true)}>
                <small>{T.room}</small>
                <b>{money(ask.room)}</b>
              </button>
              <button onClick={() => setEomOpen(true)}>
                <small>{T.eom}</small>
                <b>{money(sp.endOfMonth)}</b>
                {(sal.status === 'unconfirmed' || sal.status === 'pendingUnknown') && <span className="today-hero__tag">{L.today.salary.tagNoSalary}</span>}
              </button>
            </div>
          </section>
          <NewTip id="homeAsk" target="[data-home-ask]" />
        </>
      )}

      <div className="today-acts">
        <button className="btn btn--primary" data-tour="quick" onClick={onAdd}>
          <Icon name="plus" size={18} />
          {T.quickAdd}
        </button>
        <button className="btn" data-tour="canbuy" onClick={onCanBuy}>
          {T.canBuy}
        </button>
      </div>

      {!ui2 && top && <ul className="todo todo--top">{todoRow(top, -1)}</ul>}
      {extra && !keptList.includes(extra.date) && <SurplusCard s={extra} onKeep={() => setKept([...keptList, extra.date])} />}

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

      {rest.length > 0 && (
        <section className="today-sec">
          <header className="today-sec__head">
            <h2>{T.todo}</h2>
          </header>
          <ul className="todo">{shownTodos.map(todoRow)}</ul>
          {rest.length > 3 && (
            <button className="link today-sec__more" onClick={() => setAllTodo(!allTodo)}>
              {allTodo ? T.less : tr(T.more, { n: rest.length - 3 })}
            </button>
          )}
        </section>
      )}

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

      {untilOpen && (
        <UntilSheet
          sp={sp}
          onByDay={() => {
            setUntilOpen(false);
            setSpendOpen(true);
          }}
          onClose={() => setUntilOpen(false)}
        />
      )}
      {asking?.kind === 'settled' && <SettledSheet ask={asking.ask} onClose={() => setAsking(null)} />}
      {asking?.kind === 'fixed' && <FixedSheet ask={asking.ask} onClose={() => setAsking(null)} />}
      {asking?.kind === 'cover' && <CoverSheet ask={asking.ask} onClose={() => setAsking(null)} />}
      {cardLeft && <CardLeftSheet card={cardLeft.card} period={cardLeft.period} onClose={() => setCardLeft(null)} />}
      {splitting && <SplitSheet window={splitting} onClose={() => setSplitting(null)} />}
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
      {eomOpen && (
        <EomSheet
          eom={eom}
          sp={sp}
          sal={sal}
          onSalary={() => {
            setEomOpen(false);
            setSalaryOpen(true);
          }}
          onFlow={() => {
            setEomOpen(false);
            setPlanOpen(true);
          }}
          onClose={() => setEomOpen(false)}
        />
      )}
      {salaryOpen && (
        <SalarySheet
          sal={sal}
          onRecord={(actual) => {
            setSalaryOpen(false);
            salaryCheck(actual !== undefined ? { actual } : undefined);
            const salaryCat = [...salaryCategoryIds(data)][0];
            onIncome({ amount: Math.max(0, (actual ?? sal.expected) - sal.got), merchant: tr(L.today.salary.merchant, { m: monthNo(period) }), categoryId: salaryCat });
          }}
          onPick={(v) => {
            salaryCheck(v);
            setSalaryOpen(false);
          }}
          onClose={() => setSalaryOpen(false)}
        />
      )}
      {balanceOpen && (
        <BalanceSheet
          sal={sal}
          onClose={() => setBalanceOpen(false)}
          go={(x) => {
            setBalanceOpen(false);
            if (x === 'salary') setSalaryOpen(true);
            else if (x === 'plan') setPlanOpen(true);
            else go(x);
          }}
        />
      )}
      {paying && (
        <PaySheet
          r={paying}
          onPay={(amount, p) => {
            setPaying(null);
            onPay(amount, paying.card.id, p);
          }}
          onClose={() => setPaying(null)}
        />
      )}
      {planOpen && <FlowSheet onPay={onPay} onClose={() => setPlanOpen(false)} />}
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

/**
 * Một dòng Cần xử lý, gọn 1–2 dòng: chấm màu theo mức (đỏ rủi ro / cam cảnh báo / xám nhắc).
 * Chạm dòng = xem chi tiết; chữ bên phải = việc làm ngay (Trả / Kiểm tra / Xem).
 */
interface TodoProps {
  x: Todo;
  onTap: () => void;
  onPay: (x: Extract<Todo, { kind: 'overdue' }>) => void;
}

function useTodoText({ x, onTap, onPay }: TodoProps) {
  const { data } = useStore();
  const D = T.todos;
  let title = '';
  let sub = '';
  let act = D.see;
  let run = onTap;
  switch (x.kind) {
    case 'overdue':
      title = tr(D.overdue, { card: cardName(x.card), amount: money(x.amount) });
      sub = x.short ? tr(D.overdueShort, { amount: money(x.short) }) : x.periods > 1 ? tr(D.overdueMany, { n: x.periods }) : tr(D.overdueDue, { date: dm(x.due) });
      act = D.pay;
      run = () => onPay(x);
      break;
    case 'short':
      title = tr(D.short, { amount: money(x.shortage.amount), date: dm(x.shortage.date) });
      sub = flowName(x.shortage.cause, data.settings);
      break;
    case 'salary': {
      const m = Number(x.date.slice(5, 7));
      title =
        x.state === 'unknown'
          ? tr(D.salaryUnknown, { m })
          : x.state === 'late'
            ? tr(D.salaryLate, { m })
            : x.got > 0
              ? tr(D.salaryPart, { m, got: money(x.got) })
              : tr(D.salary, { m });
      sub = tr(D.salarySub, { amount: money(x.amount), date: dm(x.date) });
      act = D.check;
      break;
    }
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
    case 'due':
      title = x.due === todayISO() ? tr(L.home2.dueToday, { card: x.card.name }) : tr(L.home2.due, { card: x.card.name, date: dm(x.due) });
      sub = tr(L.home2.dueSub, { amount: money(x.amount) });
      act = D.pay;
      break;
    case 'settled':
      title = tr(L.asks.settledTodo, { card: cardName(x.ask.card), date: dm(x.ask.due) });
      sub = tr(L.asks.settledTodoSub, { amount: money(x.ask.left) });
      act = L.asks.answer;
      break;
    case 'fixed':
      title = tr(L.asks.fixedTodo, { name: x.ask.category.name, m: Number(todayISO().slice(5, 7)) });
      sub = money(x.ask.amount);
      act = L.asks.answer;
      break;
    case 'cover':
      title = tr(L.asks.coverTodo, { amount: money(x.ask.tx.amount) });
      sub = x.ask.tx.merchant;
      act = L.asks.answer;
      break;
    case 'confirm':
      title = x.asks ? tr(L.home2.confirmAsk, { n: x.asks }) : L.wallet.edit;
      sub = x.accounts.length ? tr(L.home2.confirmSub, { names: x.accounts.join(', ') }) : '';
      act = L.home2.confirmAct;
      break;
    case 'split':
      title = tr(L.home2.split, { m: Number(x.window.period.slice(5)) });
      sub = x.window.arrived ? tr(L.home2.splitGot, { amount: money(x.window.pay) }) : tr(L.home2.splitSub, { amount: money(x.window.pay), date: dm(x.window.date) });
      act = L.home2.splitAct;
      break;
    case 'cardLeft':
      title = tr(L.cardLeft.todo, { card: cardName(x.card) });
      sub = tr(L.moneyTab.due, { date: dm(periodInfo(x.period, cardSettings(data, x.card.id)).due) });
      act = D.check;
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
  return { title, sub, act, run };
}

/** Việc quan trọng nhất hôm nay: một câu, một nút (Giao diện 2.0). */
function FocusCard(p: TodoProps) {
  const { title, sub, act, run } = useTodoText(p);
  return (
    <section className={`card focus focus--${todoTone(p.x)}`} data-focus={p.x.kind}>
      <button className="focus__main" onClick={p.onTap}>
        <b>{title}</b>
        {sub && <span>{sub}</span>}
      </button>
      <button className="btn btn--primary" data-split={p.x.kind === 'split' || undefined} onClick={run}>
        {act}
      </button>
    </section>
  );
}

function TodoRow(p: TodoProps) {
  const { x, onTap } = p;
  const { title, sub, act, run } = useTodoText(p);
  return (
    <li className={`todo__row todo__row--${todoTone(x)}`}>
      <button className="todo__main" onClick={onTap}>
        <span className="todo__dot" />
        <span className="todo__text">
          <b>{title}</b>
          {sub && <small>{sub}</small>}
        </span>
      </button>
      <button className="todo__act" onClick={run}>
        {act}
        <Icon name="right" size={16} />
      </button>
    </li>
  );
}

/**
 * Hỏi lương khi đã qua ngày lương mà chưa ghi đủ: sửa lương thực tế tháng này, rồi chọn 1 trong 4.
 * "Chưa nhận" thì chọn ngày dự kiến hoặc "Chưa rõ ngày" (không tự giả định ngày nào). Tránh cộng lương hai lần.
 */
function SalarySheet({ sal, onRecord, onPick, onClose }: { sal: SalaryState; onRecord: (actual?: number) => void; onPick: (v: SalaryNote | undefined) => void; onClose: () => void }) {
  const S = L.today.salary;
  const [actual, setActual] = useState(sal.expected);
  const [asking, setAsking] = useState(sal.status === 'pending' || sal.status === 'pendingUnknown');
  const [when, setWhen] = useState(sal.note?.date ?? '');
  const today = todayISO();
  const changed = actual !== sal.expected || sal.note?.actual !== undefined ? actual : undefined;
  const rest = Math.max(0, actual - sal.got);
  const opt = (label: string, sub: string, run: () => void, on = false) => (
    <li>
      <button className="row-btn" aria-pressed={on} onClick={run}>
        <span>
          <b>{label}</b>
          <small>{sub}</small>
        </span>
        <Icon name={on ? 'check' : 'right'} size={18} />
      </button>
    </li>
  );
  const pick = (status: SalaryNote['status'], date?: string) => onPick({ status, date: date || undefined, actual: changed });
  return (
    <Sheet title={tr(S.title, { m: Number(sal.date.slice(5, 7)) })} info={S.info} onClose={onClose}>
      <div className="form">
        <p className="muted">
          {tr(S.expected, { amount: money(sal.expected), date: dm(sal.date) })}
          {sal.got > 0 && (
            <>
              <br />
              {tr(S.got, { got: money(sal.got), rest: money(rest) })}
            </>
          )}
        </p>
        <label className="field">
          <span>
            {S.actual}
            <Info>{S.actualInfo}</Info>
          </span>
          <MoneyInput value={actual} onChange={setActual} />
        </label>
        <ul className="plain-list salary-opts">
          {opt(S.record, tr(S.recordSub, { amount: money(rest) }), () => onRecord(changed))}
          {opt(S.inBalance, S.inBalanceSub, () => pick('inBalance'), sal.status === 'inBalance')}
          {opt(
            sal.got > 0 ? S.restPending : S.pending,
            sal.status === 'pending' && sal.note?.date ? tr(S.pendingOn, { date: dm(sal.note.date) }) : sal.status === 'pendingUnknown' ? S.pendingUnknown : S.pendingSub,
            () => setAsking(!asking),
            sal.status === 'pending' || sal.status === 'pendingUnknown',
          )}
          {asking && (
            <li className="salary-when">
              <label className="field">
                <span>{S.when}</span>
                <input type="date" value={when} min={today} onChange={(e) => setWhen(e.target.value)} />
              </label>
              <div className="salary-when__btns">
                <button className="btn btn--primary" disabled={!when || when < today} onClick={() => pick('pending', when)}>
                  {S.whenSave}
                </button>
                <button className="btn" onClick={() => pick('pending')}>
                  {S.whenUnknown}
                </button>
              </div>
            </li>
          )}
          {sal.got > 0
            ? opt(S.noMore, tr(S.noMoreSub, { amount: money(sal.got) }), () => onPick({ actual: sal.got }))
            : opt(S.none, S.noneSub, () => pick('none'), sal.status === 'none')}
        </ul>
        {sal.note && (
          <button className="link" onClick={() => onPick(undefined)}>
            {S.reset}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** Khi Có thể chi hôm nay = 0: vì sao, và những việc giúp cân lại (không tự làm gì). */
function BalanceSheet({ sal, onClose, go }: { sal: SalaryState; onClose: () => void; go: (x: 'salary' | 'plan' | 'split' | 'budget' | 'card') => void }) {
  const { data } = useStore();
  const C = L.balance;
  const today = todayISO();
  const sp = cashflow(data, today);
  const owed = owedIncoming(data, today).reduce((a, x) => a + x.amount, 0);
  // Danh mục ăn tiêu còn ngân sách nhiều nhất: giải thích vì sao vẫn còn ngân sách mà Có thể chi = 0.
  const budgetTop = budgetReport(data, monthOf(today))
    .rows.filter((r) => r.remaining > 0 && data.categories.find((c) => c.id === r.categoryId)?.kind === 'spend')
    .sort((a, b) => b.remaining - a.remaining)
    .map((r) => ({ name: data.categories.find((c) => c.id === r.categoryId)?.name ?? '', left: r.remaining }))[0];
  // Hạn mức thẻ còn lại: hiện riêng, không bao giờ cộng vào tiền chi được.
  const creditLeft = cardReserves(data, today).reduce((a, r) => a + Math.max(0, creditAvailable(r) ?? 0), 0);
  // Đợt 3d.5: chỉ khoản chưa tính (Chờ hoàn, chưa rõ ngày, quá hẹn); Đã duyệt có ngày đã nằm trong dự báo.
  const pendingRefund = refundBacks(data, todayISO()).filter((b) => b.status !== 'counted' && b.status !== 'inBank').reduce((a, b) => a + b.amount, 0)
    + refundChecks(data, today).filter((c) => c.arrived && c.status !== 'recheck').reduce((a, c) => a + c.amount, 0);
  const items: { key: string; title: string; sub: string; run?: () => void; tone?: string }[] = [];
  // Đầu sheet: nguyên nhân + số tiền cần cân đối; sau đó mới tới các hướng xử lý (kèm số tiền).
  // Cùng bộ dự báo với "Mua được không" (tới hết tháng sau): thiếu lần đầu và thiếu nhiều nhất tách riêng.
  const until = atLeastNext(today);
  const fc = forecast(data, today, until);
  const first = fc.firstShort;
  const now = shortToday(fc);
  const why = first
    ? tr(C.whyShort, { amount: money(first.amount), date: dm(first.date), cause: forecastName(first.cause, data.settings) })
    : sp.limitedBy === 'budget'
      ? C.whyBudget
      : C.whyCash;
  // Trang chủ ưu tiên số thiếu HÔM NAY; thiếu nhiều nhất về sau nằm ở phần "Sắp tới".
  const need = now ? now.amount : first ? first.amount : Math.max(0, -sp.amount);
  if (first) items.push({ key: 'short', title: C.plan, sub: C.planSub, run: () => go('plan'), tone: 'risk' });
  if (sal.status === 'unconfirmed' || sal.status === 'pendingUnknown')
    items.push({ key: 'salary', title: tr(C.salary, { m: Number(sal.date.slice(5, 7)) }), sub: tr(C.salarySub, { amount: money(sal.rest) }), run: () => go('salary') });
  if (owed > 0) items.push({ key: 'owed', title: tr(C.owed, { amount: money(owed) }), sub: C.owedSub, run: () => go('split') });
  if (sp.saving > 0) items.push({ key: 'saving', title: C.saving, sub: tr(C.savingSub, { amount: money(sp.saving) }), run: () => go('budget') });
  if (pendingRefund > 0) items.push({ key: 'refund', title: tr(C.refund, { amount: money(pendingRefund) }), sub: C.refundSub, run: () => go('card') });
  // Thiếu tiền đã có dòng Kế hoạch trả; không thiếu thì gợi ý xem lại ngân sách.
  if (!first) items.push({ key: 'budget', title: C.budget, sub: C.budgetSub, run: () => go('budget') });
  return (
    <Sheet title={C.title} info={C.info} onClose={onClose}>
      <div className={`balance-head ${first ? 'balance-head--risk' : ''}`}>
        <small>{C.cause}</small>
        <b>{why}</b>
        {need > 0 && (
          <p>
            {now ? C.needToday : first ? tr(C.needSoon, { date: dm(first.date) }) : C.need} <b className="num">{money(need)}</b>
          </p>
        )}
        {sp.limitedBy !== 'budget' && budgetTop && sp.amount <= 0 && (
          <p className="balance-note">
            {tr(C.budgetLeft, { category: budgetTop.name, amount: money(budgetTop.left) })}
            {creditLeft > 0 && <Info>{tr(C.creditLeft, { amount: money(creditLeft) })}</Info>}
          </p>
        )}
      </div>
      {first && fc.worstShort && fc.worstShort.date !== first.date && (
        <>
          <h3 className="balance-sub">{C.future}</h3>
          <ShortRows fc={fc} worstOnly />
        </>
      )}
      <AssumedNote fc={fc} />
      <h3 className="balance-sub">{C.ways}</h3>
      <ul className="todo balance-list">
        {items.map((x) => (
          <li key={x.key} className={`todo__row todo__row--${x.tone ?? (x.run ? 'warn' : 'info')}`}>
            <button className="todo__main" onClick={x.run} disabled={!x.run}>
              <span className="todo__dot" />
              <span className="todo__text">
                <b>{x.title}</b>
                {x.sub && <small>{x.sub}</small>}
              </span>
            </button>
            {x.run && (
              <button className="todo__act" onClick={x.run}>
                <Icon name="right" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <Simulate until={until} />
      <button className="link fc-open" onClick={() => go('plan')}>
        {L.fc.open} ›
      </button>
    </Sheet>
  );
}

/** Chạm "Dự kiến cuối tháng": từng phần cộng / trừ, tổng = số trên trang chủ. */
function EomSheet({ eom, sp, sal, onSalary, onFlow, onClose }: { onFlow: () => void; eom: ReturnType<typeof endOfMonthParts>; sp: Cashflow; sal: SalaryState; onSalary: () => void; onClose: () => void }) {
  const S = T.eomSheet;
  const SS = L.today.salary;
  const { data } = useStore();
  const today = todayISO();
  // Đợt 3d.2: quỹ để riêng, tiền ứng hộ, chờ hoàn — hiện riêng, không cộng; loại thiếu tiền.
  const aside = moneyAside(data, today);
  const short = shortKind(sp, aside, data);
  const gap = short ? shortGap(sp, short) : undefined;
  // Đợt 3d.5: tiền có thể về ví / dự kiến giảm tiền trả thẻ, từng khoản một.
  const back = moneyBack(data, today);
  const approvedSum = [...back.wallet, ...back.card].filter((b) => b.txId && b.status !== 'requested').reduce((a, b) => a + b.amount, 0);
  const requested = short && short.requestedRefund > 0 ? ` ${tr(S.shortRequested, { amount: money(short.requestedRefund) })}` : '';
  const backStatus = (b: BackItem, wallet: boolean) =>
    b.used !== undefined
      ? tr(S.backSt.countedPart, { amount: money(b.used) })
      : b.status === 'counted' && wallet && b.date
      ? tr(S.backSt.countedOn, { date: dm(b.date) })
      : b.status === 'promised'
        ? tr(S.backSt.promised, { date: b.date ? dm(b.date) : '—' })
        : S.backSt[b.status === 'counted' ? 'counted' : b.status];
  const backTone = (st: BackItem['status']) => (st === 'late' || st === 'recheck' || st === 'check' || st === 'unsure' ? 'neg' : st === 'counted' || st === 'inBank' ? 'pos' : 'muted');
  const gapOut = gap?.after.filter((f) => f.out) ?? [];
  // Vì sao số thiếu khác số âm cuối tháng: nằm sau (i), không hiện chữ trên màn.
  const gapText =
    short && gap && (gapOut.length > 0 || gap.flex > 0) && eom.total < 0 && -eom.total !== short.amount
      ? tr(S.shortGap, {
          date: dm(short.date),
          items: [
            ...gapOut.map((f) => tr(S.shortGapItem, { name: flowName(f, data.settings), amount: money(f.amount), date: dm(f.date) })),
            ...(gap.flex > 0 ? [`${S.flex} ${money(gap.flex)}`] : []),
          ].join(', '),
          total: money(eom.total),
        })
      : undefined;
  const next = shiftPeriod(monthOf(today), 1);
  // Thẻ quẹt tháng này (sau ngày chốt) và trả góp: đến hạn tháng sau, không trừ vào cuối tháng này — chỉ để biết.
  const nextDue = forecast(data, today, next)
    .flows.filter((f) => f.month === next && f.out && (f.kind === 'card' || f.kind === 'installment'))
    .reduce((a, f) => a + f.amount, 0);
  const asked = sal.status === 'unconfirmed' || sal.status === 'pending' || sal.status === 'pendingUnknown' || sal.status === 'inBalance' || sal.status === 'none' || !!sal.note;
  const state =
    sal.status === 'unconfirmed'
      ? SS.unconfirmed
      : sal.status === 'pending'
        ? tr(SS.pendingOn, { date: dm(sal.flowDate) })
        : sal.status === 'pendingUnknown'
          ? SS.pendingUnknown
          : sal.status === 'inBalance'
            ? SS.inBalance
            : sal.status === 'none'
              ? SS.none
              : money(sal.got);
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
        {row(S.refundWallet, eom.refundWallet, 1)}
        {row(S.fixed, eom.fixed, -1)}
        {row(S.cards, eom.cards, -1)}
        {eom.cardFlows.map((f, i) => (
          <div key={i} className="eom__row eom__row--sub">
            <dt>{tr(f.overdue ? S.cardOverdue : S.cardDue, { card: f.label, date: dm(f.due ?? f.date) })}</dt>
            <dd className="num">{money(f.amount)}</dd>
          </div>
        ))}
        {row(S.refundCard, eom.refundCard, 1, S.refundCardInfo)}
        {row(S.saving, eom.saving, -1)}
        {row(S.other, eom.other, -1)}
        {row(S.flex, eom.flex, -1, S.flexInfo)}
        <div className="eom__row eom__row--total">
          <dt>{S.total}</dt>
          <dd className={`num ${eom.total < 0 ? 'neg' : ''}`}>{money(eom.total)}</dd>
        </div>
      </dl>
      {short && (
        <p className={`eom__short ${short.kind === 'now' ? 'neg' : 'warn'}`}>
          {short.kind === 'now' ? tr(S.shortNow, { amount: money(short.amount) }) : tr(S.shortLater, { amount: money(short.amount), date: dm(short.date) })}
          {gapText && <Info>{gapText}</Info>}
          {short.cover === 'timed' && (
            <span className="tag tag--warn">
              {S.shortTemp}
              <Info>
                {tr(S.shortTempInfo, { amount: money(short.timedIn), date: dm(short.date) })}
                {requested}
              </Info>
            </span>
          )}
          {short.cover === 'undated' && (
            <span className="tag tag--warn">
              {S.shortUndated}
              <Info>
                {tr(S.shortUndatedInfo, { amount: money(short.possible), date: dm(short.date) })}
                {requested}
              </Info>
            </span>
          )}
          {short.cover === 'late' && (
            <span className="tag tag--neg">
              {S.shortLate}
              <Info>
                {tr(S.shortLateInfo, { amount: money(short.lateRefund + short.lateOwed) })}
                {requested}
              </Info>
            </span>
          )}
          {short.cover === 'review' && (
            <span className="tag tag--warn">
              {S.shortReview}
              <Info>
                {tr(S.shortReviewInfo, { amount: money(short.reviewRefund) })}
                {requested}
              </Info>
            </span>
          )}
          {short.cover === 'after' && (
            <span className="tag tag--neg">
              {S.shortAfter}
              <Info>
                {tr(S.shortAfterInfo, {
                  items: [
                    short.afterOwed > 0 ? tr(S.shortAfterOwed, { amount: money(short.afterOwed), from: short.afterDate ? dm(short.afterDate) : '—' }) : '',
                    short.afterRefund > 0 ? tr(S.shortAfterRefund, { amount: money(short.afterRefund) }) : '',
                  ]
                    .filter(Boolean)
                    .join(', '),
                  date: dm(short.date),
                })}
                {requested}
              </Info>
            </span>
          )}
          {short.cover === 'none' && (
            <span className="tag tag--neg">
              {S.shortNone}
              <Info>
                {tr(S.shortNoneInfo, { owed: money(aside.owed), refund: money(approvedSum) })}
                {requested}
              </Info>
            </span>
          )}
        </p>
      )}
      {!short && sp.savingShort && (
        <p className="eom__short warn">
          {tr(S.shortLater, { amount: money(sp.savingShort.amount), date: dm(sp.savingShort.date) })}
          <span className="tag">
            {S.shortSaving}
            <Info>{S.shortSavingInfo}</Info>
          </span>
        </p>
      )}
      {aside.fund > 0 && (
        <>
          <h3 className="section-title">
            {S.asideTitle}
            <Info>{S.asideInfo}</Info>
          </h3>
          <dl className="ledger eom eom--if">{row(S.fund, aside.fund, 1)}</dl>
        </>
      )}
      {back.wallet.length > 0 && (
        <>
          <h3 className="section-title">
            {S.backWallet}
            <Info>{S.backWalletInfo}</Info>
          </h3>
          <dl className="ledger eom eom--if">
            {back.wallet.map((b) => (
              <div key={b.key} className="eom__row eom__row--back">
                <dt>
                  <span>{b.person ? personName(data.settings, b.person) : b.label}</span>
                  <small className={backTone(b.status)}>{backStatus(b, true)}</small>
                </dt>
                <dd className="num">{money(b.amount)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {back.card.length > 0 && (
        <>
          <h3 className="section-title">
            {S.backCard}
            <Info>{S.backCardInfo}</Info>
          </h3>
          <dl className="ledger eom eom--if">
            {back.card.map((b) => {
              const card = data.accounts.find((a) => a.id === b.cardId)?.name ?? '';
              return (
                <div key={b.key} className="eom__row eom__row--back">
                  <dt>
                    <span>{b.label}</span>
                    <small>
                      {b.period && b.date ? tr(S.backCardLine, { card, period: `${b.period.slice(5)}/${b.period.slice(0, 4)}`, date: dm(b.date) }) : tr(S.backCardNoPeriod, { card })}
                      {b.estimated && b.period ? ` · ${S.backEstimated}` : ''}
                    </small>
                    <small className={backTone(b.status)}>{backStatus(b, false)}</small>
                    {!!b.unallocated && <small className="neg">{tr(L.refund.unallocated, { amount: money(b.unallocated) })}</small>}
                  </dt>
                  <dd className="num">{money(b.amount)}</dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
      {(sal.status === 'unconfirmed' || sal.status === 'pendingUnknown') && (
        <dl className="ledger eom eom--if">
          <div className="eom__row">
            <dt>{tr(S.salaryIf, { amount: money(sal.rest) })}</dt>
            <dd className={`num ${eom.total + sal.rest < 0 ? 'neg' : ''}`}>{money(eom.total + sal.rest)}</dd>
          </div>
        </dl>
      )}
      {nextDue > 0 && (
        <dl className="ledger eom eom--if">
          <div className="eom__row">
            <dt>
              {S.nextDue}
              <Info>{S.nextDueInfo}</Info>
            </dt>
            <dd className="num">{money(nextDue)}</dd>
          </div>
        </dl>
      )}
      {asked && (
        <button className="row-btn eom__salary" onClick={onSalary}>
          <span>
            <b>{tr(S.salaryState, { m: Number(sal.date.slice(5, 7)) })}</b>
            <small>{state}</small>
          </span>
          <span className="link">{sal.status === 'unconfirmed' ? T.todos.check : S.salaryChange}</span>
        </button>
      )}
      <button className="link fc-open" onClick={() => onFlow()}>
        {L.fc.open} ›
      </button>
    </Sheet>
  );
}

function OddSheet({ odd, onEdit, onDismiss, onClose }: { odd: Odd[]; onEdit: (t: Transaction) => void; onDismiss: (id: string) => void; onClose: () => void }) {
  const { data } = useStore();
  const { category } = useLookups();
  const [dups, setDups] = useState(false);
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
      {odd.some((o) => o.kind === 'duplicate') && (
        <button className="btn btn--block" onClick={() => setDups(true)}>
          {L.dup.open}
        </button>
      )}
      {dups && <DupSheet onClose={() => setDups(false)} />}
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
