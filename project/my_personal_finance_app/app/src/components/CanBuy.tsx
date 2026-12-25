/**
 * "Mua được không?" (TASK-0021 Đợt 3b): nhập số tiền + danh mục + trả bằng + phần mình chịu (+ trả góp nếu thẻ).
 * Chỉ giả lập (`canBuy`), không lưu. Một kết luận duy nhất + bảng trước / sau. "Ghi khoản này" mở Ghi nhanh điền sẵn.
 */
import { useState } from 'react';
import { INSTALLMENT_TERMS, todayISO } from '../domain/calc';
import { buyAccounts, canBuy, canInstall } from '../domain/canbuy';
import { modulesOf, showInstallments } from '../domain/modules';
import { dm, money } from '../domain/format';
import { useLookups, useStore } from '../store';
import { BuyDetail, buyLines } from './buyText';
import { AmountDisplay, Keypad } from './Keypad';
import { MoneyInput, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const B = L.buy;

export interface BuyFill {
  amount: number;
  merchant: string;
  categoryId: string;
  accountId: string;
  myShare?: number;
  months?: number;
  /** Kỳ góp mục tiêu đồng ý dời (màn 2.0): chỉ lưu khi xác nhận riêng sau khi đã ghi khoản. */
  delay?: { goalId: string; date: string; before: number; after: number; reachBefore?: string; reachAfter?: string; less: Record<string, number> };
}

export function CanBuySheet({ onClose, onRecord }: { onClose: () => void; onRecord: (fill: BuyFill) => void }) {
  const { data } = useStore();
  const { category } = useLookups();
  const today = todayISO();
  const [amount, setAmount] = useState(0);
  const [pad, setPad] = useState(true);
  const [system, setSystem] = useState(false);
  // Danh mục hay dùng lên đầu (8 mục ăn tiêu).
  const [cats] = useState(() => {
    const uses = new Map<string, number>();
    for (const x of data.transactions) uses.set(x.categoryId, (uses.get(x.categoryId) ?? 0) + 1);
    return data.categories
      .filter((c) => c.kind === 'spend')
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))
      .slice(0, 8);
  });
  const [categoryId, setCategoryId] = useState(cats[0]?.id ?? '');
  // Tắt Thẻ: chỉ trả bằng ví / tài khoản. Tắt Trả góp: thẻ chỉ quẹt một lần.
  const accounts = buyAccounts(data);
  const instOk = showInstallments(data);
  const [accountId, setAccountId] = useState((accounts.find((a) => a.kind !== 'credit') ?? accounts[0])?.id ?? '');
  const [mineMode, setMineMode] = useState<'all' | 'half' | 'custom'>('all');
  const [mineCustom, setMineCustom] = useState(0);
  const [months, setMonths] = useState(0);
  const card = canInstall(data, accountId);
  // Tắt Chia tiền: không có "Phần mình chịu", mình trả hết.
  const splitOn = modulesOf(data).split;
  const myShare = !splitOn || mineMode === 'all' ? amount : mineMode === 'half' ? Math.round(amount / 2) : Math.min(amount, mineCustom);
  const input = {
    amount,
    categoryId,
    accountId,
    myShare,
    months: card && instOk && months > 1 ? months : undefined,
  };
  const r = amount > 0 && categoryId && accountId ? canBuy(data, today, input) : undefined;
  const catName = category(categoryId)?.name ?? '';
  const cardName = accounts.find((a) => a.id === accountId)?.name ?? '';

  const { line, line2, promisedHelps, noSalary, shift } = buyLines(data, today, input, r, cardName, catName);

  const added = !r
    ? ''
    : r.added.kind === 'inst'
      ? t(B.addedInst, {
          amount: money(r.added.perMonth),
          n: r.added.months,
          from: dm(r.added.from),
          to: dm(r.added.to),
        })
      : r.added.kind === 'card'
        ? t(B.addedCard, {
            amount: money(r.added.amount),
            date: dm(r.added.due),
          })
        : t(B.addedCash, { amount: money(r.added.amount) });
  // Tác động chính (luôn hiện): có thể chi hôm nay + một dòng quan trọng nhất theo kết luận.
  const keyRows: { label: string; a: string; b: string; neg?: boolean }[] = !r
    ? []
    : [
        {
          label: B.rowSpend,
          a: money(r.before.spendable),
          b: money(r.after.spendable),
        },
        r.reason === 'limit'
          ? {
              label: B.rowLimit,
              a: money(r.before.limitLeft ?? 0),
              b: money(r.after.limitLeft ?? 0),
              neg: true,
            }
          : (r.reason === 'source' || r.reason === 'lock' || r.reason === 'goal') && r.before.sourceLeft !== undefined
          ? {
              label: t(B.rowSource, { name: cardName }),
              a: money(r.before.sourceLeft),
              b: money(r.after.sourceLeft ?? 0),
              neg: (r.after.sourceLeft ?? 0) < 0,
            }
          : r.after.worstShort || r.before.worstShort
          ? {
              label: B.keyWorst,
              a: r.before.worstShort ? money(r.before.worstShort.amount) : B.none,
              b: r.after.worstShort ? money(r.after.worstShort.amount) : B.none,
              neg: !!r.after.worstShort,
            }
          : r.reason === 'cap'
            ? {
                label: t(B.rowCap, { card: cardName }),
                a: money(r.before.capLeft ?? 0),
                b: money(r.after.capLeft ?? 0),
                neg: true,
              }
            : r.before.catLeft !== undefined
              ? {
                  label: t(B.rowCat, { cat: catName }),
                  a: money(r.before.catLeft),
                  b: money(r.after.catLeft ?? 0),
                  neg: (r.after.catLeft ?? 0) < 0,
                }
              : {
                  label: B.rowEom,
                  a: money(r.before.endOfMonth),
                  b: money(r.after.endOfMonth),
                  neg: r.after.endOfMonth < 0,
                },
        ...(r.card && r.after.nextMonthDue !== r.before.nextMonthDue
          ? [
              {
                label: B.keyNext,
                a: money(r.before.nextMonthDue),
                b: money(r.after.nextMonthDue),
              },
            ]
          : []),
      ];
  return (
    <Sheet title={B.title} info={B.info} onClose={onClose}>
      <div className="form buy">
        <AmountDisplay value={amount} onChange={setAmount} system={system} onTap={() => setPad(true)} autoFocus />

        <div className="buy__group">
          <span className="buy__label">{B.category}</span>
          <div className="chips chips--scroll">
            {cats.map((c) => (
              <button type="button" key={c.id} className="chip" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="buy__group">
          <span className="buy__label">{B.payWith}</span>
          <div className="chips chips--scroll">
            {accounts.map((a) => (
              <button type="button" key={a.id} className="chip" aria-pressed={accountId === a.id} onClick={() => setAccountId(a.id)}>
                {a.name}
              </button>
            ))}
          </div>
        </div>

        {card && instOk && (
          <div className="buy__group">
            <div className="chips chips--scroll">
              <button type="button" className="chip" aria-pressed={months <= 1} onClick={() => setMonths(0)}>
                {B.once}
              </button>
              {INSTALLMENT_TERMS.map((n) => (
                <button type="button" key={n} className="chip" aria-pressed={months === n} onClick={() => setMonths(n)}>
                  {t(B.months, { n })}
                </button>
              ))}
            </div>
          </div>
        )}

        {splitOn && (
        <div className="buy__group">
          <span className="buy__label">{B.mine}</span>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={mineMode === 'all'} onClick={() => setMineMode('all')}>
              {B.mineAll}
            </button>
            <button type="button" className="chip" aria-pressed={mineMode === 'half'} onClick={() => setMineMode('half')}>
              {B.mineHalf}
            </button>
            <button type="button" className="chip" aria-pressed={mineMode === 'custom'} onClick={() => setMineMode('custom')}>
              {B.mineCustom}
            </button>
          </div>
          {mineMode === 'custom' && <MoneyInput value={mineCustom} onChange={setMineCustom} placeholder="0" aria-label={B.mine} />}
        </div>
        )}

        {!r ? (
          <p className="muted buy__empty">{B.enter}</p>
        ) : (
          <section className={`buy-res buy-res--${r.verdict}`} aria-live="polite">
            <h3>{r.verdict === 'ok' ? B.ok : r.verdict === 'consider' ? B.consider : B.no}</h3>
            <p>{line}</p>
            {line2 && <p>{line2}</p>}
            {r.gap && r.gap.had > 0 && r.gap.added > 0 && <p>{t(B.gapSplit, { had: money(r.gap.had), added: money(r.gap.added) })}</p>}
            {r.shortByGoal && <p>{B.shortByGoal}</p>}
            {r.switchTo && (
              <div className="chips" data-buy-switch>
                {r.switchTo.map((a) => (
                  <button type="button" key={a.id} className="chip" onClick={() => setAccountId(a.id)}>
                    {t(B.switchTo, { name: a.name })}
                  </button>
                ))}
              </div>
            )}
            {r.scenarios && (
              <dl className="buy-res__key" data-buy-scenarios>
                {r.scenarios.map((x) => (
                  <div key={x.where}>
                    <dt>{t(x.where === 'out' ? B.ifOut : B.ifHeld, { amount: money(x.held) })}</dt>
                    <dd>
                      <b className={x.verdict === 'no' ? 'neg' : ''}>{x.verdict === 'ok' ? B.ok : x.verdict === 'consider' ? B.consider : B.no}</b>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="buy-res__added">{added}</p>
            {noSalary && <p className="muted">{noSalary}</p>}
            {r.pace && (
              <p className="muted buy-res__pace">
                {t(B.pace, {
                  cat: catName,
                  allowance: money(r.pace.allowance),
                  over: money(r.pace.over),
                })}
              </p>
            )}
            <dl className="buy-res__key">
              {keyRows.map((x) => (
                <div key={x.label}>
                  <dt>{x.label}</dt>
                  <dd className="num">
                    <span className="muted">{x.a}</span> → <b className={x.neg ? 'neg' : ''}>{x.b}</b>
                  </dd>
                </div>
              ))}
            </dl>
            <details className="buy-res__more">
              <summary>{B.more}</summary>
              <BuyDetail r={r} cardName={cardName} catName={catName} shift={shift} promisedHelps={promisedHelps} />
            </details>
          </section>
        )}

        {!(pad && !system) && (
          <button
            type="button"
            className="btn btn--primary btn--block"
            disabled={!r}
            onClick={() =>
              onRecord({
                amount,
                merchant: '',
                categoryId,
                accountId,
                myShare: myShare < amount ? myShare : undefined,
                months: input.months,
              })
            }
          >
            {B.record}
          </button>
        )}
      </div>
      {pad && !system && (
        <Keypad
          action={
            <button type="button" className="btn btn--primary btn--block" disabled={!amount} onClick={() => setPad(false)}>
              {B.see}
            </button>
          }
          onChange={setAmount}
          onClose={() => setPad(false)}
          onSystem={() => {
            setSystem(true);
            setPad(false);
          }}
        />
      )}
    </Sheet>
  );
}
