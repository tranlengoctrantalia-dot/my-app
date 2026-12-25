/** Mục tiêu tiết kiệm: đặt số tiền + hạn, bỏ thêm dần, xem còn thiếu và mỗi tháng cần bỏ bao nhiêu. */
import { useState } from 'react';
import { isTouch } from '../viewport';
import { todayISO } from '../domain/calc';
import { dm, money, uid } from '../domain/format';
import { moveGoal, sortGoals } from '../domain/goalBook';
import { fitGoals } from '../domain/goalFit';
import { goalStatus } from '../domain/goals';
import { goalPlaces, heldForGoals, linkChoices, NEEDS_CHECK } from '../domain/goalMoney';
import type { AppData, Goal, GoalDeposit } from '../domain/types';
import { useStore } from '../store';
import { Card, Empty, MoneyInput, Progress, Sheet, Info } from '../components/ui';
import { FitLine, GoalPlanSheet } from '../components/GoalPlanSheet';
import { Icon } from '../components/icons';
import { NewTip } from '../components/WhatsNew';
import { L } from '../labels';
import { t } from '../i18n';

const G = L.goals;
export const goalIcons = ['flag', 'flight_takeoff', 'beach_access', 'phone', 'laptop_mac', 'directions_car', 'home_repair_service', 'school', 'diamond', 'emergency', 'gift', 'heart'];

export function Goals() {
  const { data } = useStore();
  const [edit, setEdit] = useState<Goal | 'new' | null>(null);
  const [move, setMove] = useState<{ goal: Goal; sign: 1 | -1 } | null>(null);
  const [planning, setPlanning] = useState<string | null>(null);
  const goals = sortGoals(data.goals ?? []);
  const today = todayISO();
  const held = heldForGoals(data, today);
  const fits = fitGoals(data, today);
  const planGoal = goals.find((g) => g.id === planning);

  return (
    <div className="stack">
      {goals.length === 0 && (
        <Card>
          <Empty art="bullseye">{G.empty}</Empty>
        </Card>
      )}
      {held.over.map((o) => (
        <p key={o.accountId ?? ''} className="refund-status refund-status--failed" data-goal-over>
          {t(G.over, { held: money(o.held), balance: money(o.balance), amount: money(o.missing), name: data.accounts.find((a) => a.id === o.accountId)?.name ?? G.allWallets })}
        </p>
      ))}
      {goals.map((g) => {
        const st = goalStatus(g, today);
        return (
          <section key={g.id} className={`card goal${st.done ? ' goal--done' : ''}`}>
            <button className="goal__head" onClick={() => setEdit(g)}>
              <span className="goal__icon">
                <Icon name={g.icon ?? 'flag'} size={22} />
              </span>
              <span className="goal__name">
                <b>
                  {g.pinned && <Icon name="star" size={16} className="goal__pin" />}
                  {g.name}
                </b>
                <small>
                  {st.done
                    ? G.done
                    : st.late
                      ? t(G.late, { date: dm(g.deadline!), amount: money(st.left) })
                      : st.monthly
                        ? t(G.monthly, { amount: money(st.monthly), date: dm(g.deadline!) })
                        : t(G.noDeadline, { amount: money(st.left) })}
                </small>
              </span>
              <span className="goal__pct">{Math.round(st.pct * 100)}%</span>
            </button>
            <Progress value={st.saved} max={g.target} />
            {!st.done && (
              <button type="button" className="goal__plan" data-goal-plan onClick={() => setPlanning(g.id)}>
                <FitLine data={data} goal={g} fit={fits[g.id]} />
                <span className="link">{g.plan || g.extras?.length ? G.planEdit : G.planSet}</span>
              </button>
            )}
            {held.states[g.id]?.some((x) => NEEDS_CHECK.includes(x)) && held.byGoal[g.id].low !== held.byGoal[g.id].high && (
              <button type="button" className="link" data-goal-verify onClick={() => setEdit(g)}>
                <span className="tag tag--warn">{held.states[g.id].some((x) => x === 'broken' || x === 'gone') ? L.refund.tagCheck : held.states[g.id].some((x) => x === 'unsure' || x === 'guess') ? G.state.unsure : G.state.opening}</span> {G.verify}
              </button>
            )}
            <div className="goal__foot">
              <span>
                <b>{money(st.saved)}</b> <span className="muted">/ {money(g.target)}</span>
              </span>
              <span className="goal__actions">
                {st.saved > 0 && (
                  <button className="chip" onClick={() => setMove({ goal: g, sign: -1 })}>
                    {G.withdraw}
                  </button>
                )}
                <button className="chip chip--accent" onClick={() => setMove({ goal: g, sign: 1 })}>
                  <Icon name="plus" size={16} /> {G.deposit}
                </button>
              </span>
            </div>
          </section>
        );
      })}
      <button className="btn btn--block add-btn" onClick={() => setEdit('new')}>
        <Icon name="plus" size={20} /> {G.add}
      </button>
      {goals.some((g) => !goalStatus(g, today).done) && <NewTip id="goalPlan" target="[data-goal-plan]" />}
      {planGoal && <GoalPlanSheet goal={planGoal} onClose={() => setPlanning(null)} />}
      {edit && <GoalForm goal={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {move && <DepositForm goal={move.goal} sign={move.sign} onClose={() => setMove(null)} />}
    </div>
  );
}

/** Chọn nơi giữ tiền (và giao dịch đã trừ ví khi đã chuyển ra ngoài). Chỉ ghi thông tin, không tạo giao dịch (P0-09). */
function PlacePick({ data, value, onChange }: { data: AppData; value: GoalDeposit; onChange: (d: GoalDeposit) => void }) {
  const wallets = data.accounts.filter((a) => a.kind !== 'credit');
  const set = (at: string, txId = '') => {
    const { at: _a, txId: _t, ...rest } = value;
    onChange({ ...rest, ...(at ? { at } : {}), ...(at === 'out' && txId ? { txId } : {}) });
  };
  const gone = !!value.at && value.at !== 'out' && !wallets.some((a) => a.id === value.at);
  const txs = value.at === 'out' && value.amount > 0 ? linkChoices(data, value) : [];
  return (
    <>
      <select aria-label={value.amount < 0 ? G.placeFrom : G.place} value={value.at ?? ''} onChange={(e) => set(e.target.value)}>
        <option value="">{G.placeUnsure}</option>
        {wallets.map((a) => (
          <option key={a.id} value={a.id}>
            {t(G.placeIn, { name: a.name })}
          </option>
        ))}
        <option value="out">{G.placeOut}</option>
        {gone && <option value={value.at}>{G.placeGone}</option>}
      </select>
      {(txs.length > 0 || value.txId) && (
        <select aria-label={G.link} value={value.txId ?? ''} onChange={(e) => set('out', e.target.value)}>
          <option value="">{G.linkNone}</option>
          {value.txId && !txs.some((x) => x.tx.id === value.txId) && <option value={value.txId}>{G.linkGone}</option>}
          {txs.map((x) => (
            <option key={x.tx.id} value={x.tx.id}>
              {t(G.linkOption, { date: dm(x.tx.date), name: x.tx.merchant, amount: money(x.left) })}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal?.target ?? 0);
  const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const [icon, setIcon] = useState(goal?.icon ?? 'flag');
  const [start, setStart] = useState(0);
  const [startAt, setStartAt] = useState<GoalDeposit>({ date: todayISO(), amount: 0 });
  const [deps, setDeps] = useState(goal?.deposits ?? []);
  const valid = name.trim() && target > 0;
  const act = (a: Parameters<typeof dispatch>[0]) => {
    dispatch(a);
    onClose();
  };
  // Tính trên bản đang sửa để nhãn đổi ngay khi chọn nơi giữ.
  const draft: AppData = goal ? { ...data, goals: (data.goals ?? []).map((g) => (g.id === goal.id ? { ...g, deposits: deps } : g)) } : data;
  const held = heldForGoals(draft, todayISO());
  const keep = goal ? held.byGoal[goal.id]?.est ?? 0 : 0;
  return (
    <Sheet title={goal ? G.formEdit : G.formNew} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          // Ô "Đã có sẵn" lúc tạo mới là tiền có từ trước: không tính vào tháng này.
          const deposits = goal ? deps : start > 0 ? [{ ...startAt, amount: start, opening: true }] : [];
          dispatch({ type: 'upsertGoal', goal: { ...goal, id: goal?.id ?? uid(), name: name.trim(), target, deadline: deadline || undefined, icon, deposits } });
          onClose();
        }}
      >
        <label className="field">
          <span>{G.name}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={G.namePlaceholder} autoFocus={!goal && !isTouch} />
        </label>
        <label className="field field--big">
          <span>{G.target}</span>
          <MoneyInput value={target} onChange={setTarget} />
        </label>
        {!goal && (
          <label className="field">
            <span>{G.startSaved}</span>
            <MoneyInput value={start} onChange={setStart} />
          </label>
        )}
        {!goal && start > 0 && (
          <div className="field">
            <span>
              {G.place}
              <Info>{G.placeInfo}</Info>
            </span>
            <PlacePick data={data} value={{ ...startAt, amount: start }} onChange={setStartAt} />
          </div>
        )}
        {goal && deps.length > 0 && (
          <div className="field">
            <span>
              {G.history}
              <Info>{G.placeInfo}</Info>
            </span>
            <ul className="plain-list deposit-list">
              {deps.map((d, i) => (
                <li key={i} className="deposit-row">
                  <span>
                    <b className={d.amount < 0 ? 'neg' : ''}>{money(d.amount)}</b>
                    <small>{dm(d.date)}</small>
                    <PlacePick data={draft} value={d} onChange={(n) => setDeps((xs) => xs.map((x, j) => (j === i ? n : x)))} />
                    {d.amount > 0 && G.state[held.states[goal.id]?.[i] ?? 'held'] && <small className="deposit-row__state">{G.state[held.states[goal.id][i]]}</small>}
                  </span>
                  {d.amount > 0 && (
                    <label className="deposit-row__opening">
                      <small>{G.openingShort}</small>
                      <input
                        type="checkbox"
                        checked={!!d.opening}
                        onChange={(e) => setDeps((xs) => xs.map((x, j) => (j === i ? { ...x, opening: e.target.checked || undefined } : x)))}
                      />
                    </label>
                  )}
                  <button type="button" className="link" onClick={() => setDeps((xs) => xs.filter((_, j) => j !== i))}>
                    {G.historyDelete}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <label className="field">
          <span>{G.deadline}</span>
          <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        <div className="field">
          <span>{G.icon}</span>
          <div className="icon-grid">
            {goalIcons.map((i) => (
              <button type="button" key={i} className="icon-pick" aria-pressed={icon === i} onClick={() => setIcon(i)}>
                <Icon name={i} size={22} />
              </button>
            ))}
          </div>
        </div>
        {goal && (
          <div className="field">
            <span>{G.order}</span>
            <div className="goal-order">
              <button type="button" className="chip" aria-pressed={!!goal.pinned} onClick={() => act({ type: 'upsertGoal', goal: { ...goal, pinned: goal.pinned ? undefined : true } })}>
                <Icon name="star" size={16} /> {goal.pinned ? G.unpin : G.pin}
              </button>
              <button type="button" className="chip" onClick={() => act({ type: 'orderGoals', goals: moveGoal(data.goals ?? [], goal.id, -1) })}>
                {G.up}
              </button>
              <button type="button" className="chip" onClick={() => act({ type: 'orderGoals', goals: moveGoal(data.goals ?? [], goal.id, 1) })}>
                {G.down}
              </button>
            </div>
          </div>
        )}
        <button className="btn btn--primary btn--block" type="submit" disabled={!valid}>
          {G.save}
        </button>
        {goal && (
          <button
            type="button"
            className="btn btn--danger-ghost btn--block"
            onClick={() => {
              if (confirm([t(G.confirmDelete, { name: goal.name }), ...(keep > 0 ? [t(G.confirmDeleteHeld, { amount: money(keep) })] : [])].join(' '))) {
                dispatch({ type: 'deleteGoal', id: goal.id });
                onClose();
              }
            }}
          >
            {G.delete}
          </button>
        )}
      </form>
    </Sheet>
  );
}

/** `preset`: số gợi ý điền sẵn (góp tiền dư cuối kỳ), vẫn phải bấm góp mới ghi. */
export function DepositForm({ goal, sign, preset = 0, onClose }: { goal: Goal; sign: 1 | -1; preset?: number; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const st = goalStatus(goal, todayISO());
  const [amount, setAmount] = useState(preset);
  const [opening, setOpening] = useState(false);
  // Góp: gợi ý nơi giữ của lần góp gần nhất. Rút: chỉ rút ở nơi đang có tiền, tối đa số đang có ở đó.
  const places = goalPlaces(goal);
  const last = goal.deposits.filter((d) => d.amount > 0).at(-1)?.at;
  const [dep, setDep] = useState<GoalDeposit>(() => {
    const at = sign < 0 ? places[0]?.at : last !== 'out' && data.accounts.some((a) => a.id === last) ? last : undefined;
    return { date: todayISO(), amount: 0, ...(at ? { at } : {}) };
  });
  const max = sign < 0 ? Math.min(st.saved, places.find((p) => p.at === (dep.at ?? ''))?.amount ?? 0) : Infinity;
  const quick = sign > 0 ? [st.monthly, st.left].filter((x, i, a) => x > 0 && a.indexOf(x) === i) : [max];
  return (
    <Sheet title={t(sign > 0 ? G.depositTitle : G.withdrawTitle, { name: goal.name })} info={G.depositHint} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (amount <= 0) return;
          const n = Math.min(amount, max) * sign;
          const opened = sign > 0 && opening ? { opening: true } : {};
          dispatch({ type: 'upsertGoal', goal: { ...goal, deposits: [...goal.deposits, { ...dep, amount: n, ...opened }] } });
          onClose();
        }}
      >
        <label className="field field--big">
          <span>{G.amount}</span>
          <MoneyInput value={amount} onChange={setAmount} autoFocus={!isTouch} />
        </label>
        {quick.length > 0 && (
          <div className="chips">
            {quick.map((q) => (
              <button type="button" key={q} className="chip" onClick={() => setAmount(q)}>
                {money(q)}
              </button>
            ))}
          </div>
        )}
        <div className="field" data-tour="goal-place">
          <span>
            {sign > 0 ? G.place : G.placeFrom}
            <Info>{G.placeInfo}</Info>
          </span>
          {sign > 0 ? (
            <PlacePick data={data} value={{ ...dep, amount }} onChange={setDep} />
          ) : (
            <select
              aria-label={G.placeFrom}
              value={dep.at ?? ''}
              onChange={(e) => {
                const { at: _a, ...rest } = dep;
                setDep({ ...rest, ...(e.target.value ? { at: e.target.value } : {}) });
              }}
            >
              {places.map((p) => (
                <option key={p.at} value={p.at}>
                  {`${p.at === '' ? G.placeUnsure : p.at === 'out' ? G.placeOut : t(G.placeIn, { name: data.accounts.find((a) => a.id === p.at)?.name ?? G.placeGone })} · ${money(p.amount)}`}
                </option>
              ))}
            </select>
          )}
        </div>
        <NewTip id="goalPlace" target=".sheet [data-tour='goal-place']" />
        {sign > 0 && (
          <label className="switch-row" data-tour="opening">
            <span>
              {G.opening}
              <Info>{G.openingHint}</Info>
            </span>
            <input type="checkbox" checked={opening} onChange={(e) => setOpening(e.target.checked)} />
          </label>
        )}
        {sign > 0 && <NewTip id="opening" target=".sheet [data-tour='opening']" />}
        <button className="btn btn--primary btn--block" type="submit" disabled={amount <= 0}>
          {sign > 0 ? G.deposit : G.withdraw}
        </button>
      </form>
    </Sheet>
  );
}
