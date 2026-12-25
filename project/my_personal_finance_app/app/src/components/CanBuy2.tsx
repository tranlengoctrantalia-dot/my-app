/**
 * "Mua được không?" bản 2.0 (TASK-0022 22A, bố cục V3): số tiền → nguồn trả → một kết luận, chi tiết mở khi cần.
 * Chỉ mô phỏng (`goalImpact`, `tryDelay`), không ghi gì. "Ghi khoản này" mở bảng ghi điền sẵn; dời kỳ góp phải xác nhận riêng sau khi đã ghi.
 */
import { useEffect, useMemo, useState } from 'react';
import { accountBalance, INSTALLMENT_TERMS, todayISO } from '../domain/calc';
import { buyAccounts, canInstall, type BuyInput } from '../domain/canbuy';
import { overUntil, untilPayday } from '../domain/payday';
import { goalImpact, maxKeep, runAfter, tryDelay, type PlannedGoal } from '../domain/goalImpact';
import { plannedGoals } from '../domain/goalFit';
import type { BudgetLink } from '../domain/goalPlan';
import { dm, dmy, money, periodLabel, plain } from '../domain/format';
import { modulesOf, showInstallments } from '../domain/modules';
import { useLookups, useStore } from '../store';
import { lockScroll } from '../viewport';
import type { BuyFill } from './CanBuy';
import { BuyDetail, buyLines } from './buyText';
import { pressKey } from './Keypad';
import { Icon } from './icons';
import { LineCat, LineIcon } from './LineIcon';
import { forecastName } from './PayPlan';
import { Info, MoneyInput, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const B = L.buy;
const N = L.buy2;
const QUICK = [200_000, 500_000, 1_000_000];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back'];
type Pop = 'type' | 'source' | 'cats' | 'opts' | 'goals' | 'calc';

export function CanBuyScreen({ onClose, onRecord }: { onClose: () => void; onRecord: (fill: BuyFill) => void }) {
  const { data } = useStore();
  const { category } = useLookups();
  const today = todayISO();
  const [amount, setAmountState] = useState(0);
  /** Vừa chọn số nhanh: bấm phím tiếp theo là nhập số mới. */
  const [fresh, setFresh] = useState(false);
  const setAmount = (n: number, isFresh = false) => {
    setAmountState(n);
    setFresh(isFresh);
  };
  const press = (k: string) => {
    setAmountState((v) => pressKey(fresh && k !== 'back' ? 0 : v, k));
    setFresh(false);
  };
  const [cats] = useState(() => {
    const uses = new Map<string, number>();
    for (const x of data.transactions) uses.set(x.categoryId, (uses.get(x.categoryId) ?? 0) + 1);
    return data.categories.filter((c) => c.kind === 'spend').sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
  });
  const [categoryId, setCategoryId] = useState(cats[0]?.id ?? '');
  const accounts = buyAccounts(data);
  const wallets = accounts.filter((a) => a.kind !== 'credit');
  const cards = accounts.filter((a) => a.kind === 'credit');
  const [accountId, setAccountId] = useState((wallets[0] ?? cards[0])?.id ?? '');
  // Nhớ ví / thẻ chọn gần nhất của từng bên để bấm qua lại không mất lựa chọn.
  const [last, setLast] = useState({ wallet: wallets[0]?.id ?? '', card: cards[0]?.id ?? '' });
  const isCard = cards.some((a) => a.id === accountId);
  const pickAccount = (id: string) => {
    setAccountId(id);
    setLast((v) => (cards.some((a) => a.id === id) ? { ...v, card: id } : { ...v, wallet: id }));
  };
  const instOk = showInstallments(data) && canInstall(data, accountId);
  const splitOn = modulesOf(data).split;
  const [mineMode, setMineMode] = useState<'all' | 'half' | 'custom'>('all');
  const [mineCustom, setMineCustom] = useState(0);
  const [months, setMonths] = useState(0);
  const myShare = !splitOn || mineMode === 'all' ? amount : mineMode === 'half' ? Math.round(amount / 2) : Math.min(amount, mineCustom);
  const input: BuyInput = { amount, categoryId, accountId, myShare, months: instOk && months > 1 ? months : undefined };
  const key = JSON.stringify(input);

  /** Trả lời "trong ngân sách hay khoản riêng" chỉ cho lần thử này; muốn nhớ thì đặt ở Lịch góp. */
  const [links, setLinks] = useState<Record<string, BudgetLink>>({});
  const goals: PlannedGoal[] = useMemo(() => plannedGoals(data, today).map((g) => ({ ...g, link: g.link ?? links[g.id] })), [data, today, links]);
  const goalName = (id: string) => data.goals?.find((g) => g.id === id)?.name ?? '';
  const ready = amount > 0 && !!categoryId && !!accountId;
  const impact = useMemo(() => (ready ? goalImpact(data, today, input, goals) : undefined), [data, today, key, goals, ready]);
  // Đổi giá, nguồn, danh mục thì phải chọn lại mục tiêu muốn dời.
  const [pick, setPick] = useState<{ key: string; id: string }>();
  const picked = pick?.key === key ? pick.id : undefined;
  const trial = useMemo(() => (picked && impact ? tryDelay(data, today, input, goals, picked, impact) : undefined), [data, today, key, goals, picked, impact]);
  const delayed = trial?.solved ? trial : undefined;
  // Không giữ được kế hoạch: nói luôn mức mua tối đa còn giữ được. Phải thử nhiều mức nên chờ ngừng gõ mới tính.
  const [most, setMost] = useState<number>();
  useEffect(() => {
    setMost(undefined);
    if (!impact || !(impact.status === 'blocked' || impact.status === 'tradeoff' || impact.buy.reason === 'goal')) return;
    const id = setTimeout(() => setMost(maxKeep(data, today, input, goals)), 300);
    return () => clearTimeout(id);
  }, [data, today, key, goals, impact]);

  const [pop, setPop] = useState<Pop | null>(null);
  useEffect(() => lockScroll(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pop || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') onClose();
      else if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') {
        e.preventDefault();
        press('back');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const until = useMemo(() => untilPayday(data, today), [data, today]);
  /** Vẫn mua được nhưng phải chờ lương: nói rõ để khớp với số "Tiêu được tới ngày lương" ở Hôm nay. */
  const over = useMemo(() => (impact && impact.status !== 'blocked' ? overUntil(data, today, input) : undefined), [data, today, key, impact]);
  const accName = accounts.find((a) => a.id === accountId)?.name ?? '';
  const catName = category(categoryId)?.name ?? '';
  const r = impact?.buy;
  const { line, line2, promisedHelps, noSalary, shift } = buyLines(data, today, input, r, accName, catName);

  let tone: 'ok' | 'warn' | 'bad' | '' = '';
  let title = '';
  let desc: string[] = [];
  const need = (impact?.gap?.had ?? 0) + (impact?.gap?.added ?? 0);
  const asking = impact?.status === 'verify' && impact.ask.length ? impact.ask[0] : undefined;
  // Lấn tiền mục tiêu đang giữ là chuyện của số dư, dời kỳ góp sắp tới không giải quyết được.
  const trade = impact?.status === 'tradeoff' && r?.reason !== 'goal';
  if (!impact || !r) {
    title = isCard ? N.tryCard : t(N.canSpend, { amount: money(until.room), date: dm(until.date) });
    desc = [isCard ? N.tryCardHint : N.enter];
  } else if (impact.status === 'blocked') {
    tone = 'bad';
    title = r.reason === 'limit' ? N.overLimit : B.no;
    desc = [line, r.reason === 'lock' && r.gap!.had > 0 ? t(B.gapSplit, { had: money(r.gap!.had), added: money(r.gap!.added) }) : '', r.shortByGoal ? B.shortByGoal : '', noSalary];
  } else if (impact.status === 'verify') {
    tone = 'warn';
    title = N.unsure;
    desc = [asking ? t(N.askLink, { goal: goalName(asking) }) : line];
  } else if (trade && delayed) {
    tone = 'warn';
    title = N.delayed;
    const d = delayed.delay;
    desc = [
      d.reachBefore && d.reachAfter ? t(N.delayReach, { goal: goalName(picked!), from: dmy(d.reachBefore), to: dmy(d.reachAfter) }) : goalName(picked!),
      t(N.delayLess, { date: dm(d.date), before: money(d.before), after: money(d.after) }),
    ];
  } else if (trade) {
    tone = 'warn';
    title = N.trade;
    desc = [t(N.cut, { amount: money(need), date: dm(impact.shortOn!) }), impact.gap!.had > 0 ? t(B.gapSplit, { had: money(impact.gap!.had), added: money(impact.gap!.added) }) : ''];
  } else if (r.verdict === 'consider') {
    tone = 'warn';
    title = N.trade;
    desc = [line];
  } else {
    tone = 'ok';
    title = B.ok;
    desc = [line + (impact.status === 'ok' ? ` ${N.goalsKept}` : '')];
  }
  // Vừa đụng mục tiêu vừa vượt ngân sách / hạn mức tự đặt: vẫn nói đủ.
  if (trade && r && r.verdict === 'consider' && r.reason !== 'saving') desc.push(line);
  if (over) desc.push(t(N.overUntil, { amount: money(over.amount), date: dm(over.date) }));
  if (most && !delayed) desc.push(t(N.maxKeep, { amount: money(most) }));

  const canMove = trade && impact!.goals.some((g) => g.delay);
  const opts = [input.months ? t(B.months, { n: input.months }) : '', splitOn && myShare < amount ? t(N.mine, { amount: money(myShare) }) : ''].filter(Boolean).join(' · ');
  const hasOpts = instOk || splitOn;
  const top = cats.slice(0, 3);
  const inTop = top.some((c) => c.id === categoryId);

  const record = () =>
    onRecord({
      amount,
      merchant: '',
      categoryId,
      accountId,
      myShare: myShare < amount ? myShare : undefined,
      months: input.months,
      ...(delayed ? { delay: { goalId: picked!, date: delayed.delay.date, before: delayed.delay.before, after: delayed.delay.after, reachBefore: delayed.delay.reachBefore, reachAfter: delayed.delay.reachAfter, less: delayed.less } } : {}),
    });

  const segment = (kind: 'wallet' | 'card') => {
    const list = kind === 'card' ? cards : wallets;
    if (!list.length) return null;
    const on = (kind === 'card') === isCard;
    const name = list.find((a) => a.id === last[kind])?.name ?? list[0].name;
    return (
      <button type="button" aria-pressed={on} aria-haspopup={on && list.length > 1 ? 'dialog' : undefined} onClick={() => (on ? list.length > 1 && setPop('source') : pickAccount(last[kind] || list[0].id))}>
        <LineIcon name={kind} size={20} />
        <span>{name}</span>
        {on && list.length > 1 && <Icon name="right" size={16} className="mb__down" />}
      </button>
    );
  };

  return (
    <div className="mb" role="dialog" aria-modal="true" aria-label={B.title}>
      <div className="mb__in">
        <header className="mb__head">
          <h1>
            {B.title}
            <Info>{B.info}</Info>
          </h1>
          <button type="button" className="mb__round" aria-label={L.common.close} onClick={onClose}>
            <Icon name="x" size={20} />
          </button>
        </header>
        <Plane faded={amount >= 10_000_000} />

        <button type="button" className={`mb__amount ${amount ? '' : 'is-empty'} ${amount >= 1e9 ? 'is-xs' : amount >= 1e7 ? 'is-sm' : ''}`} aria-label={`${N.price} ${plain(amount)}`} onClick={() => setPop('type')}>
          {plain(amount)}đ
        </button>

        <div className="mb__pay" role="group" aria-label={B.payWith}>
          {segment('wallet')}
          {segment('card')}
        </div>

        <div className="mb__cats" role="group" aria-label={B.category}>
          {top.map((c) => (
            <button type="button" key={c.id} aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
              <LineCat id={c.id} />
              <span>{c.name}</span>
            </button>
          ))}
          <button type="button" aria-pressed={!inTop} onClick={() => setPop('cats')}>
            <LineCat id={inTop ? 'other' : categoryId} />
            <span>{inTop ? N.more : catName}</span>
          </button>
        </div>

        <section className={`mb__answer ${tone && `is-${tone}`}`} aria-live="polite">
          {(r?.due || hasOpts) && (
            <div className="mb__tag">
              {r?.due && <span>{t(N.due, { date: dm(r.due) })}</span>}
              {hasOpts && (
                <button type="button" className="link" onClick={() => setPop('opts')}>
                  {opts || N.options}
                </button>
              )}
            </div>
          )}
          <h2>{title}</h2>
          {desc.filter(Boolean).map((x) => (
            <p key={x}>{x}</p>
          ))}
          {asking && (
            <div className="mb__ask">
              <button type="button" onClick={() => setLinks((v) => ({ ...v, [asking]: 'inBudget' }))}>
                {L.goalPlan.inBudget}
              </button>
              <button type="button" onClick={() => setLinks((v) => ({ ...v, [asking]: 'separate' }))}>
                {L.goalPlan.separate}
              </button>
            </div>
          )}
          {r && (
            <div className="mb__links">
              {canMove && (
                <button type="button" className="link" onClick={() => setPop('goals')}>
                  {delayed ? N.change : N.tryMove}
                </button>
              )}
              {r.switchTo?.slice(0, 1).map((a) => (
                <button type="button" key={a.id} className="link" onClick={() => pickAccount(a.id)}>
                  {t(B.switchTo, { name: a.name })}
                </button>
              ))}
              <button type="button" className="link" onClick={() => setPop('calc')}>
                {N.how}
              </button>
            </div>
          )}
        </section>

        {r && !fresh ? (
          <button type="button" className="mb__record" onClick={record}>
            {B.record}
          </button>
        ) : (
          <div className="mb__quick">
            {QUICK.map((n) => (
              <button type="button" key={n} aria-pressed={amount === n} onClick={() => setAmount(n, true)}>
                {n >= 1_000_000 ? t(N.million, { n: n / 1_000_000 }) : `${n / 1000}k`}
              </button>
            ))}
          </div>
        )}
        <div className="mb__pad keypad" role="group" aria-label={L.keypad.title}>
          {KEYS.map((k) => (
            <button type="button" key={k} aria-label={k === 'back' ? L.keypad.back : k} onClick={() => press(k)}>
              {k === 'back' ? <Icon name="backspace" size={22} /> : k}
            </button>
          ))}
        </div>
      </div>

      {pop === 'type' && <TypeAmount value={amount} onDone={(n) => (setAmount(n), setPop(null))} onClose={() => setPop(null)} />}
      {pop === 'source' && (
        <Sheet title={B.payWith} onClose={() => setPop(null)}>
          <div className="mb-list">
            {(isCard ? cards : wallets).map((a) => (
              <button type="button" key={a.id} aria-pressed={a.id === accountId} onClick={() => (pickAccount(a.id), setPop(null))}>
                <LineIcon name={isCard ? 'card' : 'wallet'} />
                <b>{a.name}</b>
                {!isCard && a.balanceAdjust !== undefined && <span className="num muted">{money(accountBalance(data, a.id, today))}</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {pop === 'cats' && (
        <Sheet title={B.category} onClose={() => setPop(null)}>
          <div className="mb-list">
            {cats.map((c) => (
              <button type="button" key={c.id} aria-pressed={c.id === categoryId} onClick={() => (setCategoryId(c.id), setPop(null))}>
                <LineCat id={c.id} />
                <b>{c.name}</b>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {pop === 'opts' && (
        <Sheet title={N.options} onClose={() => setPop(null)}>
          <div className="form buy">
            {instOk && (
              <div className="buy__group">
                <span className="buy__label">{N.inst}</span>
                <div className="chips">
                  {[0, ...INSTALLMENT_TERMS].map((n) => (
                    <button type="button" key={n} className="chip" aria-pressed={n ? months === n : months <= 1} onClick={() => setMonths(n)}>
                      {n ? t(B.months, { n }) : B.once}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {splitOn && (
              <div className="buy__group">
                <span className="buy__label">{B.mine}</span>
                <div className="chips">
                  {(['all', 'half', 'custom'] as const).map((m) => (
                    <button type="button" key={m} className="chip" aria-pressed={mineMode === m} onClick={() => setMineMode(m)}>
                      {{ all: B.mineAll, half: B.mineHalf, custom: B.mineCustom }[m]}
                    </button>
                  ))}
                </div>
                {mineMode === 'custom' && <MoneyInput value={mineCustom} onChange={setMineCustom} placeholder="0" aria-label={B.mine} />}
              </div>
            )}
            <button type="button" className="btn btn--primary btn--block" onClick={() => setPop(null)}>
              {B.see}
            </button>
          </div>
        </Sheet>
      )}
      {pop === 'goals' && trade && (
        <MoveGoal
          data={data}
          input={input}
          goals={goals}
          impact={impact!}
          need={need}
          nameOf={goalName}
          onPick={(id) => {
            setPick(id ? { key, id } : undefined);
            setPop(null);
          }}
          onClose={() => setPop(null)}
        />
      )}
      {pop === 'calc' && r && (
        <Sheet title={N.howTitle} info={t(N.howInfo, { month: periodLabel(r.until) })} onClose={() => setPop(null)}>
          <Calc
            {...{ data, input }}
            until={r.until}
            goals={delayed ? goals.map((g) => (g.id === picked ? { ...g, state: { ...g.state, less: delayed.less } } : g)) : goals}
            nameOf={goalName}
          />
          {line2 && <p className="muted">{line2}</p>}
          {r.scenarios && (
            <div className="mb-rows">
              {r.scenarios.map((x) => (
                <div key={x.where}>
                  <span>{t(x.where === 'out' ? B.ifOut : B.ifHeld, { amount: money(x.held) })}</span>
                  <b>{x.verdict === 'ok' ? B.ok : x.verdict === 'no' ? B.no : N.trade}</b>
                </div>
              ))}
            </div>
          )}
          <details className="buy-res__more">
            <summary>{B.more}</summary>
            <BuyDetail r={r} cardName={accName} catName={catName} shift={shift} promisedHelps={promisedHelps} />
          </details>
        </Sheet>
      )}
    </div>
  );
}

function TypeAmount({ value, onDone, onClose }: { value: number; onDone: (n: number) => void; onClose: () => void }) {
  const [n, setN] = useState(value);
  return (
    <Sheet title={N.price} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          onDone(n);
        }}
      >
        <MoneyInput value={n} onChange={setN} autoFocus placeholder="0" aria-label={N.price} />
        <button type="submit" className="btn btn--primary btn--block">
          {B.see}
        </button>
      </form>
    </Sheet>
  );
}

/** Mỗi mục tiêu xét riêng, tính lại cả kế hoạch. Khoá hoặc không đủ bù thì không chọn được. App không tự chọn giúp. */
function MoveGoal({
  data,
  input,
  goals,
  impact,
  need,
  nameOf,
  onPick,
  onClose,
}: {
  data: ReturnType<typeof useStore>['data'];
  input: BuyInput;
  goals: PlannedGoal[];
  impact: ReturnType<typeof goalImpact>;
  need: number;
  nameOf: (id: string) => string;
  onPick: (id?: string) => void;
  onClose: () => void;
}) {
  const today = todayISO();
  const list = impact.goals.filter((g) => !g.locked && goals.find((x) => x.id === g.id)?.state.plan);
  return (
    <Sheet title={N.moveTitle} info={N.moveInfo} onClose={onClose}>
      <div className="mb-list mb-list--tall">
        {list.map((g) => {
          const trial = tryDelay(data, today, input, goals, g.id, impact);
          const d = g.delay;
          const note =
            !d || (!d.ok && d.reason !== 'tooSmall')
              ? t(N.noTurn, { date: dm(impact.shortOn!) })
              : !d.ok
                ? t(N.tooSmall, { max: money(d.max) })
                : trial?.solved
                  ? `${money(d.before)} → ${money(d.after)}${d.reachAfter ? ` · ${t(N.reach, { date: dmy(d.reachAfter) })}` : ''}`
                  : N.stillShort;
          return (
            <button type="button" key={g.id} disabled={!trial?.solved} onClick={() => onPick(g.id)}>
              <LineIcon name="target" />
              <span>
                <b>{nameOf(g.id)}</b>
                <small>{note}</small>
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn btn--primary btn--block mb-cta" onClick={() => onPick()}>
        {t(N.keep, { amount: money(need) })}
      </button>
    </Sheet>
  );
}

function Calc({ data, input, until, goals, nameOf }: { data: ReturnType<typeof useStore>['data']; input: BuyInput; until: string; goals: PlannedGoal[]; nameOf: (id: string) => string }) {
  const run = runAfter(data, todayISO(), input, until, goals);
  return (
    <div className="mb-rows">
      <div>
        <span>{N.lowest}</span>
        <b className={`num ${run.low < 0 ? 'neg' : ''}`}>{money(run.low)}</b>
      </div>
      <div>
        <span>{N.start}</span>
        <b className="num">{money(run.start)}</b>
      </div>
      {run.rows.map(({ flow, left }, i) => (
        <div key={i}>
          <span>
            <small>{dm(flow.date)}</small>
            {flow.goalId !== undefined ? t(N.goalFlow, { goal: nameOf(flow.goalId) }) : forecastName(flow, data.settings)}
          </span>
          <b className="num">
            {flow.out ? '−' : '+'}
            {money(flow.amount)}
            <small className={left < 0 ? 'neg' : ''}>{t(N.left, { amount: money(left) })}</small>
          </b>
        </div>
      ))}
    </div>
  );
}

/** Xác nhận riêng: chỉ sau khi khoản mua đã ghi mới hỏi, và chỉ khi bấm mới đổi lịch góp. */
export function DelayConfirm({ delay, name, onYes, onClose }: { delay: NonNullable<BuyFill['delay']>; name: string; onYes: () => void; onClose: () => void }) {
  return (
    <Sheet title={t(N.confirmTitle, { goal: name })} info={N.moveInfo} onClose={onClose}>
      <div className="mb-rows">
        <div>
          <span>{t(N.turn, { date: dm(delay.date) })}</span>
          <b className="num">
            {money(delay.before)} → {money(delay.after)}
          </b>
        </div>
        {delay.reachBefore && delay.reachAfter && (
          <div>
            <span>{N.reachRow}</span>
            <b className="num">
              {dmy(delay.reachBefore)} → {dmy(delay.reachAfter)}
            </b>
          </div>
        )}
      </div>
      <div className="form__actions">
        <button type="button" className="btn" onClick={onClose}>
          {N.keepPlan}
        </button>
        <button type="button" className="btn btn--primary" onClick={onYes}>
          {N.confirm}
        </button>
      </div>
    </Sheet>
  );
}

const Plane = ({ faded }: { faded: boolean }) => (
  <svg className={`mb__art ${faded ? 'is-off' : ''}`} viewBox="0 0 160 120" aria-hidden>
    <defs>
      <linearGradient id="mb-a" x2="1" y2="1">
        <stop stopColor="#ffb5ca" />
        <stop offset="1" stopColor="#ff377d" />
      </linearGradient>
      <linearGradient id="mb-b" x2="1" y2=".6">
        <stop stopColor="#ff5892" />
        <stop offset="1" stopColor="#941147" />
      </linearGradient>
    </defs>
    <path fill="none" stroke="#e882a7" strokeDasharray="2 4" d="M4 81Q58 121 52 89Q44 68 29 99Q21 132 85 62" />
    <g transform="rotate(-9 92 55)">
      <path fill="url(#mb-b)" d="M11 55L93 51 129 33 107 71 40 98 75 65Z" />
      <path fill="url(#mb-a)" d="M94 55L42 4 106 31 118 53Z" />
      <path fill="#bb175c" d="M42 4L105 44 94 55Z" />
      <path fill="url(#mb-a)" d="M72 66L134 25 149 30 133 34 111 62Z" />
      <path fill="url(#mb-b)" d="M72 66L110 45 94 81 55 112Z" />
      <path fill="#ff91b4" d="M55 112L85 71 110 45Z" />
    </g>
    <path fill="#ff709d" d="M16 18l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM135 69l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
  </svg>
);
