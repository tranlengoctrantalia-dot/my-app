/**
 * Màn chính — gọn: một thẻ lớn (còn tiêu được), dải thẻ nhỏ vuốt ngang, và các khoản gần đây.
 * Chi tiết nằm ở màn khác (Báo cáo, Ví, Thẻ, Chia tiền), chạm vào thẻ là mở.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  budgetReport,
  incomeIn,
  netWorth,
  payables,
  monthOf,
  receivables,
  shiftPeriod,
  todayISO,
  txInPeriod,
} from '../domain/calc';
import { goalStatus } from '../domain/goals';
import { nextEvent, oddTransactions, type Odd } from '../domain/insights';
import { RecapSheet } from '../components/Recap';
import { eventIcon, eventLabels } from './Calendar';
import { dm, money, periodLabel } from '../domain/format';
import { lastPeriods, trend } from '../domain/report';
import { personName } from '../domain/split';
import type { Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { WalletSheet } from '../components/Wallets';
import { Sheet } from '../components/ui';
import { PayPlanSheet, flowName } from '../components/PayPlan';
import { owedIncoming } from '../domain/advice';
import { cashflow } from '../domain/cashflow';
import { ReserveRows, SpendSheet } from '../components/Reserve';
import { Art, CatBadge, Icon, type IconName } from '../components/icons';
import type { Tab } from '../App';
import { DriveBanner } from '../sync/DriveCard';
import { TxRow } from './Transactions';
import { L } from '../labels';
import { t as tr, Rich } from '../i18n';

const H = L.home;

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

/** Vòng tròn % đã tiêu trên thẻ lớn. */
function Ring({ pct }: { pct: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <svg className="ring" viewBox="0 0 72 72" aria-hidden>
      <circle cx="36" cy="36" r={r} className="ring__track" />
      <circle cx="36" cy="36" r={r} className="ring__bar" strokeDasharray={`${p * c} ${c}`} transform="rotate(-90 36 36)" />
      <text x="36" y="40" textAnchor="middle">
        {Math.round(pct * 100)}%
      </text>
    </svg>
  );
}

/** Đường xu hướng nhỏ (6 tháng). */
function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const w = 100;
  const h = 32;
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <polyline points={`0,${h} ${pts} ${w},${h}`} className="spark__fill" />
      <polyline points={pts} className="spark__line" />
    </svg>
  );
}

/** Thẻ nhỏ trong dải vuốt ngang. */
function Tile({
  icon,
  label,
  value,
  sub,
  tone,
  wide,
  onClick,
  children,
}: {
  /** Ô quan trọng nhất: chiếm cả hàng. */
  wide?: boolean;
  icon: IconName;
  label: string;
  value: string;
  sub?: ReactNode;
  tone?: 'neg' | 'pos';
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button className={`tile${wide ? ' tile--wide' : ''}`} onClick={onClick}>
      <span className="tile__head">
        <span className="tile__icon">
          <Art name={icon} size={24} />
        </span>
        {label}
      </span>
      <b className={`tile__value ${tone ?? ''}`}>{value}</b>
      {sub && <small className="tile__sub">{sub}</small>}
      {children}
    </button>
  );
}

/** Nhớ trên máy: các khoản lạ đã bấm "Bỏ qua", các tháng đã xem tổng kết. */
function useSeen(key: string) {
  const read = () => {
    try {
      return new Set<string>(JSON.parse(localStorage.getItem(key) ?? '[]'));
    } catch {
      return new Set<string>();
    }
  };
  const [seen, setSeen] = useState(read);
  const add = (id: string) => {
    const next = new Set(seen).add(id);
    setSeen(next);
    try {
      localStorage.setItem(key, JSON.stringify([...next].slice(-200)));
    } catch {
      /* bỏ qua */
    }
  };
  return [seen, add] as const;
}

/** Các ô ở màn chính người dùng bật / tắt được (nhớ trên máy). */
type Block = 'wealth' | 'owed' | 'owe' | 'goals' | 'calendar' | 'recap' | 'trend' | 'recent';
const BLOCKS: Block[] = ['wealth', 'owed', 'owe', 'goals', 'calendar', 'recap', 'trend', 'recent'];
const HIDDEN_KEY = 'vi-cua-nang/home-hidden';

function useHiddenBlocks() {
  const [hidden, setHidden] = useState<Set<Block>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]'));
    } catch {
      return new Set();
    }
  });
  const toggle = (b: Block) => {
    const next = new Set(hidden);
    if (next.has(b)) next.delete(b);
    else next.add(b);
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
    } catch {
      /* bỏ qua */
    }
  };
  return [hidden, toggle] as const;
}

function CustomizeSheet({ hidden, toggle, onClose }: { hidden: Set<Block>; toggle: (b: Block) => void; onClose: () => void }) {
  return (
    <Sheet title={H.customizeTitle} onClose={onClose}>
      <div className="form">
        {BLOCKS.map((b) => (
          <label key={b} className="switch-row">
            <span>{H.blocks[b]}</span>
            <input type="checkbox" checked={!hidden.has(b)} onChange={() => toggle(b)} />
          </label>
        ))}
      </div>
    </Sheet>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? H.greetMorning : h < 14 ? H.greetNoon : h < 18 ? H.greetAfternoon : H.greetEvening;
};

export function Overview({
  go,
  onEdit,
  onHelp,
  onTransfer,
  onAdd,
  remindToday,
}: {
  go: (t: Tab) => void;
  onEdit: (t: Transaction) => void;
  onHelp: () => void;
  onTransfer: () => void;
  onAdd: () => void;
  remindToday: boolean;
}) {
  const { data } = useStore();
  const { category } = useLookups();
  const [wallet, setWallet] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [hidden, toggleBlock] = useHiddenBlocks();
  const show = (b: Block) => !hidden.has(b);
  const [customizing, setCustomizing] = useState(false);
  // Bấm ô Trả thẻ: bảng "Đủ tiền không?" tính cả các thẻ.
  const [enoughOpen, setEnoughOpen] = useState(false);
  const [oddSeen, dismissOdd] = useSeen('vi-cua-nang/odd-seen');
  const [recapSeen, markRecap] = useSeen('vi-cua-nang/recap-seen');
  const today = todayISO();
  const s = data.settings;

  const period = monthOf(today);
  const report = budgetReport(data, period);
  const flex = [...report.rows, ...report.unbudgeted].filter((r) => category(r.categoryId)?.kind === 'spend');
  const limit = flex.reduce((a, r) => a + r.limit, 0);
  const spent = flex.reduce((a, r) => a + r.spent, 0);
  const earned = incomeIn(data, period);
  // TASK-0019: còn tiêu được = min(tiền rảnh thật, ngân sách ăn tiêu còn).
  const sp = cashflow(data, today);
  const [spendOpen, setSpendOpen] = useState(false);
  const pending = sp.pending.length > 0;
  const hero = useCountUp(sp.perDay);

  const hasCard = data.accounts.some((a) => a.kind === 'credit');
  // Người cần đòi sớm nhất (tiền người khác trả lại trong tháng này).
  const nextOwed = owedIncoming(data, today).filter((i) => i.date <= sp.monthEnd).sort((a, b) => a.date.localeCompare(b.date))[0];

  const rec = receivables(data);
  const owe = payables(data);
  const goals = (data.goals ?? []).map((g) => ({ g, st: goalStatus(g, today) }));
  // Mục tiêu đang làm dở, gần xong nhất lên trước.
  const topGoal = goals.filter((x) => !x.st.done).sort((a, b) => b.st.pct - a.st.pct)[0] ?? goals[0];
  const nw = netWorth(data);
  const spark = trend(data, lastPeriods(today, s, 6)).map((x) => x.spent);
  // Tổng kết tháng trước: nhắc trên màn chính cho tới khi xem.
  const lastPeriod = shiftPeriod(period, -1);
  const hasLast = txInPeriod(data, lastPeriod).length > 0;
  const showRecapBanner = !recapSeen.has(lastPeriod) && hasLast;
  const openRecap = () => {
    markRecap(lastPeriod);
    setRecapOpen(true);
  };
  const odd = oddTransactions(data, period).filter((o) => !oddSeen.has(o.tx.id));
  const next = nextEvent(data, today, eventLabels);
  const oddText = (o: Odd) =>
    o.kind === 'duplicate'
      ? tr(L.odd.duplicate, { date: dm(o.other.date) })
      : o.kind === 'twice'
        ? L.odd.twice
        : o.kind === 'big'
          ? tr(L.odd.big, { n: o.times, category: category(o.tx.categoryId)?.name ?? '' })
          : o.kind === 'repaid'
            ? tr(L.odd.repaid, { person: personName(data.settings, o.person) })
            : L.odd[o.kind];
  // Chỉ 3 khoản mới nhất: xem nhanh vừa ghi đúng chưa; muốn xem hết thì vào Sổ chi.
  const recent = [...txInPeriod(data, period)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  return (
    <div className="stack home">
      <DriveBanner onOpen={() => go('settings')} />
      {data.transactions.length < 5 && (
        <button className="tip" onClick={onHelp}>
          <Icon name="help" size={22} />
          <span>
            <Rich text={H.newTip} />
          </span>
          <Icon name="right" size={18} />
        </button>
      )}

      {remindToday && (
        <button className="tip tip--remind" onClick={onAdd}>
          <Icon name="notifications" size={22} />
          <span>{L.remind.bannerDaily}</span>
          <b>{L.remind.bannerAdd}</b>
        </button>
      )}

      {showRecapBanner && (
        <button className="tip tip--recap" onClick={openRecap}>
          <Icon name="celebration" size={22} />
          <span>{tr(L.recap.banner, { month: periodLabel(lastPeriod) })}</span>
          <Icon name="right" size={18} />
        </button>
      )}

      {/* Thẻ lớn: còn tiêu được (hoặc đã tiêu nếu chưa đặt ngân sách) */}
      <button className="hero2" onClick={() => setSpendOpen(true)}>
        <span className="hero2__text">
          <small>{greeting()}</small>
          <span className="hero2__label">
            {L.reserve.today}
            {/* Sao kê chưa xác nhận: vẫn hiện số, dùng nợ thẻ app tạm tính (TASK-0021). */}
            {pending && <span className="hero2__est">{L.reserve.estimate}</span>}
          </span>
          <b className="hero2__amount">{money(hero)}</b>
          <span className="hero2__stats">
            <span>
              {H.spent} <b>{money(spent)}</b>
            </span>
            <span>
              {H.earned} <b>{money(earned)}</b>
            </span>
          </span>
          <span className="hero2__hint">
            {tr(L.reserve.daysLeft, { n: sp.daysLeft })} ·{' '}
            {sp.budgetLeft === undefined
              ? L.reserve.noBudget
              : sp.budgetLeft < 0
                ? tr(L.reserve.overBudget, { amount: money(-sp.budgetLeft) })
                : sp.amount <= 0
                  ? L.reserve.noRoom
                  : L.reserve.inBudget}
          </span>
        </span>
        {limit > 0 && <Ring pct={spent / limit} />}
      </button>

      {/* Sắp thiếu tiền: ưu tiên báo ngay dưới số chính. */}
      {sp.shortage && (
        <button className="tip tip--danger" onClick={() => setEnoughOpen(true)}>
          <Icon name="warning" size={22} />
          <span>
            <b>{tr(L.plan.flowShort, { amount: money(sp.shortage.amount), date: dm(sp.shortage.date) })}</b>
            <small>{flowName(sp.shortage.cause, data.settings)}</small>
          </span>
          <Icon name="right" size={18} />
        </button>
      )}
      {sp.savingShort && (
        <button className="tip tip--warn-soft" onClick={() => setEnoughOpen(true)}>
          <Icon name="flag" size={22} />
          <span>
            <b>{tr(L.plan.savingShort, { amount: money(sp.savingShort.amount) })}</b>
            <small>{flowName(sp.savingShort.cause, data.settings)}</small>
          </span>
          <Icon name="right" size={18} />
        </button>
      )}

      {/* Tiền thẻ cần chừa + Để dành tháng: luôn hiện, không tắt được. */}
      <ReserveRows sp={sp} hasCard={hasCard} onCards={() => go('card')} />

      {/* Lưới ô nhỏ 2 cột (bật / tắt được từng ô) */}
      <div className="tiles">
        {show('wealth') && (
          <Tile
            icon="wallet"
            label={H.tileWealth}
            value={nw.rows.length ? money(nw.total) : s.cashOnHand ? money(s.cashOnHand) : H.tileWealthEmpty}
            sub={nw.rows.length ? tr(H.tileWealthSub, { n: nw.rows.length }) : s.cashOnHand ? H.tileWealthCash : H.tileWealthHint}
            tone={nw.total < 0 ? 'neg' : undefined}
            onClick={() => setWallet(true)}
          />
        )}
        {rec.total > 0 && show('owed') && (
          <Tile
            icon="heart"
            label={rec.byPerson.length === 1 ? tr(H.partnerOwes, { name: personName(s, rec.byPerson[0].id) }) : H.manyOwe}
            value={money(rec.total)}
            sub={
              nextOwed
                ? tr(nextOwed.late ? L.coach.owedLate : L.coach.owedSoon, { date: dm(nextOwed.date) })
                : rec.byPerson.length === 1
                  ? tr(H.owedCount, { n: rec.open.length })
                  : tr(H.manyOweSub, { n: rec.byPerson.length, k: rec.open.length })
            }
            onClick={() => go('split')}
          />
        )}
        {owe.total > 0 && show('owe') && (
          <Tile
            icon="call_received"
            label={L.loan.tileOwe}
            value={money(owe.total)}
            sub={tr(L.loan.tileOweSub, { n: owe.byPerson.length })}
            tone="neg"
            onClick={() => go('split')}
          />
        )}
        {/* Chưa ai nợ ai: vẫn chừa lối vào để ghi cho vay / đi vay. */}
        {rec.total === 0 && owe.total === 0 && show('owed') && (
          <Tile icon="call_made" label={L.loan.tileEmpty} value={money(0)} sub={L.loan.tileEmptySub} onClick={() => go('split')} />
        )}
        {show('goals') && (
          <Tile
            icon="flag"
            label={L.goals.tile}
            value={topGoal ? money(topGoal.st.saved) : L.goals.tileEmpty}
            sub={topGoal ? tr(L.goals.tileSub, { pct: Math.round(topGoal.st.pct * 100), name: topGoal.g.name }) : L.goals.tileEmptySub}
            onClick={() => go('goals')}
          >
            {topGoal && (
              <span className="tile__bar">
                <span style={{ width: `${Math.round(topGoal.st.pct * 100)}%` }} />
              </span>
            )}
          </Tile>
        )}
        {show('calendar') && (
          <Tile
            icon={next ? eventIcon[next.kind] : 'calendar_month'}
            label={L.calendar.tile}
            value={next ? (next.amount ? money(next.amount) : next.title) : L.calendar.tileEmpty}
            sub={next ? tr(L.calendar.tileSub, { date: dm(next.date), name: next.title }) : L.calendar.tileEmptySub}
            onClick={() => go('calendar')}
          />
        )}
        {hasLast && !showRecapBanner && show('recap') && <Tile icon="celebration" label={L.recap.button} value={periodLabel(lastPeriod)} sub={H.recapSub} onClick={openRecap} />}
        {show('trend') && (
          <Tile icon="target" label={H.tileTrend} value={money(spark[spark.length - 1] ?? 0)} sub={H.reportLink} onClick={() => go('report')}>
            <Sparkline values={spark} />
          </Tile>
        )}
      </div>
      <button className="link customize-link" onClick={() => setCustomizing(true)}>
        <Icon name="edit" size={16} /> {H.customize}
      </button>

      {odd.length > 0 && (
        <section className="card card--flush odd-card">
          <header className="card__head card__head--pad">
            <h2 className="card-title">
              <Icon name="warning" size={18} /> {L.odd.title}
            </h2>
          </header>
          <ul className="plain-list">
            {odd.slice(0, 5).map((o) => (
              <li key={o.tx.id} className="odd-row">
                <button className="row-btn row-btn--icon" onClick={() => onEdit(o.tx)}>
                  <CatBadge id={o.tx.categoryId} size={36} />
                  <span>
                    <b>
                      {o.tx.merchant} · {money(o.tx.amount)}
                    </b>
                    <small>{oddText(o)}</small>
                  </span>
                </button>
                <button className="link" onClick={() => dismissOdd(o.tx.id)}>
                  {L.odd.dismiss}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && show('recent') && (
        <section className="card card--flush">
          <header className="card__head card__head--pad">
            <h2 className="card-title">{H.recentTitle}</h2>
            <button className="link" onClick={() => go('tx')}>
              {H.seeAll}
            </button>
          </header>
          <ul className="tx-list">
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
            setEnoughOpen(true);
          }}
        />
      )}
      {enoughOpen && <PayPlanSheet onClose={() => setEnoughOpen(false)} onCards={() => go('card')} />}
      {customizing && <CustomizeSheet hidden={hidden} toggle={toggleBlock} onClose={() => setCustomizing(false)} />}
      {recapOpen && <RecapSheet period={lastPeriod} onClose={() => setRecapOpen(false)} />}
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
