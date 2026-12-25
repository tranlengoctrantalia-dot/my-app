/** Cập nhật nhanh (TASK-0023): số dư các ví, thẻ còn phải trả, tiền mục tiêu, công nợ trong một lượt. Ô trống = giữ số cũ. */
import { useState } from 'react';
import { accountBalance, payables, receivables, todayISO } from '../domain/calc';
import { cardReserve } from '../domain/reserve';
import { goalSaved } from '../domain/goals';
import { accountState } from '../domain/marks';
import { dm, parseMoney, plain } from '../domain/format';
import { personName } from '../domain/split';
import type { FigureCheck } from '../domain/types';
import { useStore } from '../store';
import { isHidden } from '../privacy';
import { L } from '../labels';
import { t } from '../i18n';
import { Icon } from './icons';
import { Sheet } from './ui';

const Q = L.quickUpdate;

interface Row {
  key: string;
  label: string;
  sub?: string;
  /** Số app đang có; undefined = chưa có. */
  app?: number;
}

/** Ô tiền phân biệt "để trống" (giữ số cũ) với số 0 (ví đã hết tiền). Đang ẩn số tiền: số app điền thì che, số tự gõ thì thấy. */
export function Cell({ label, value, placeholder, onChange }: { label: string; value?: number; placeholder: string; onChange: (n?: number) => void }) {
  const [typed, setTyped] = useState<number>();
  const shown = value === undefined ? '' : value === 0 ? '0' : plain(value);
  return (
    <div className="money-input">
      <input
        aria-label={label}
        inputMode="numeric"
        placeholder={placeholder}
        value={isHidden() && value !== undefined && value !== typed ? L.privacy.mask : shown}
        onChange={(e) => {
          const n = /\d/.test(e.target.value) ? Math.abs(parseMoney(e.target.value)) : undefined;
          setTyped(n);
          onChange(n);
        }}
      />
      <span>{L.common.currency}</span>
    </div>
  );
}

export function QuickUpdateSheet({ onClose, only }: { onClose: () => void; only?: string }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const [values, setValues] = useState<Record<string, number | undefined>>({});
  const set = (k: string, v: number | undefined) => setValues((x) => ({ ...x, [k]: v }));

  const wallets: Row[] = data.accounts
    .filter((a) => (only ? a.id === only : a.kind !== 'credit' || a.balanceAdjust !== undefined))
    .map((a) => {
      const b = accountBalance(data, a.id);
      const st = accountState(data, a.id, today);
      return {
        key: `bal:${a.id}`,
        label: a.kind === 'credit' ? t(Q.cardDebt, { card: a.name }) : a.name,
        sub: st.date ? dm(st.date) : undefined,
        app: a.balanceAdjust === undefined ? undefined : a.kind === 'credit' ? Math.max(0, -b) : b,
      };
    });
  const cards: Row[] = only
    ? []
    : data.accounts
        .filter((a) => a.kind === 'credit')
        .flatMap((a) => cardReserve(data, a, today).periods.filter((p) => p.status !== 'running').map((p) => ({ key: `card:${a.id}:${p.period}`, label: a.name, sub: t(Q.due, { date: dm(p.due) }), app: p.left })));
  const goals: Row[] = only ? [] : (data.goals ?? []).filter((g) => g.deposits.length).map((g) => ({ key: `goal:${g.id}`, label: g.name, app: goalSaved(g) }));
  const people = (list: { id: string; amount: number }[], kind: 'owed' | 'owe'): Row[] =>
    only ? [] : list.filter((p) => p.amount > 0).map((p) => ({ key: `${kind}:${p.id}`, label: t(kind === 'owed' ? Q.owed : Q.owe, { name: personName(data.settings, p.id) }), app: p.amount }));
  const debts = [...people(receivables(data).byPerson, 'owed'), ...people(payables(data).byPerson, 'owe')];
  const all = [...wallets, ...cards, ...goals, ...debts];
  const filled = all.filter((r) => values[r.key] !== undefined);

  const save = () => {
    const val = (r: Row) => values[r.key]!;
    const of = (rows: Row[]) => rows.filter((r) => values[r.key] !== undefined);
    dispatch({
      type: 'quickUpdate',
      date: today,
      ts: Date.now(),
      balances: of(wallets).map((r) => {
        const id = r.key.slice(4);
        return { accountId: id, balance: data.accounts.find((a) => a.id === id)!.kind === 'credit' ? -val(r) : val(r) };
      }),
      cards: of(cards).map((r) => {
        const cut = r.key.lastIndexOf(':');
        return { accountId: r.key.slice(5, cut), period: r.key.slice(cut + 1), left: val(r) };
      }),
      checks: [...of(goals), ...of(debts)].map((r): FigureCheck => {
        const cut = r.key.indexOf(':');
        return { kind: r.key.slice(0, cut) as FigureCheck['kind'], ref: r.key.slice(cut + 1), amount: val(r), app: r.app! };
      }),
    });
    onClose();
  };

  const group = (title: string, rows: Row[]) =>
    rows.length > 0 && (
      <fieldset className="quick" key={title}>
        <legend>{title}</legend>
        {rows.map((r) => {
          const v = values[r.key];
          return (
            <div key={r.key} className="quick__row">
              <span className="quick__name">
                <b>{r.label}</b>
                {r.sub && <small>{r.sub}</small>}
              </span>
              <Cell label={r.label} value={v} placeholder={r.app === undefined ? Q.empty : isHidden() ? L.privacy.mask : plain(r.app) || '0'} onChange={(n) => set(r.key, n)} />
              <button
                type="button"
                className="quick__ok"
                aria-label={t(Q.sameAria, { name: r.label })}
                aria-pressed={v !== undefined}
                onClick={() => set(r.key, v !== undefined ? undefined : (r.app ?? 0))}
              >
                <Icon name="check" size={20} />
              </button>
            </div>
          );
        })}
      </fieldset>
    );

  return (
    <Sheet title={Q.title} info={Q.info} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (filled.length) save();
        }}
      >
        {group(Q.wallets, wallets)}
        {group(Q.cards, cards)}
        {group(Q.goals, goals)}
        {group(Q.debts, debts)}
        <button className="btn btn--primary btn--block" type="submit" disabled={!filled.length}>
          {filled.length ? t(Q.save, { n: filled.length }) : Q.saveNone}
        </button>
      </form>
    </Sheet>
  );
}
