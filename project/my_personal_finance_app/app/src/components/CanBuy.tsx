/**
 * "Mua được không?" (TASK-0021 Đợt 3b): nhập số tiền + danh mục + trả bằng + phần mình chịu (+ trả góp nếu thẻ).
 * Chỉ giả lập (`canBuy`), không lưu. Một kết luận duy nhất + bảng trước / sau. "Ghi khoản này" mở Ghi nhanh điền sẵn.
 */
import { useState, type ReactNode } from 'react';
import { INSTALLMENT_TERMS, monthOf, salaryState, todayISO } from '../domain/calc';
import { buyAccounts, canBuy, canInstall } from '../domain/canbuy';
import { modulesOf, showInstallments } from '../domain/modules';
import { dm, money, moneyShort } from '../domain/format';
import { useLookups, useStore } from '../store';
import { forecastName } from './PayPlan';
import type { ForecastFlow, ShortPoint } from '../domain/forecast';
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
  const sal = salaryState(data, today);
  const catName = category(categoryId)?.name ?? '';
  const cardName = accounts.find((a) => a.id === accountId)?.name ?? '';

  const cause = (f: ForecastFlow) => forecastName(f, data.settings);
  const inst = !!input.months;
  let line = '';
  let line2 = '';
  if (r) {
    const a = r.after;
    const s = a.firstShort;
    const w = a.worstShort;
    if (r.reason === 'limit') line = t(B.limitLine, { card: cardName, amount: money(-(a.limitLeft ?? 0)), left: money(r.before.limitLeft ?? 0) });
    else if (r.reason === 'source') line = t(B.sourceLine, { name: cardName, amount: money(-(a.sourceLeft ?? 0)), left: money(r.before.sourceLeft ?? 0) });
    else if (r.reason === 'goal') line = t(B.goalLine, { amount: money(r.gap?.added ?? 0) });
    else if (r.reason === 'srcUnknown') line = t(B.srcUnknownLine, { name: cardName });
    else if (r.reason === 'short' && s) {
      line = t(inst ? B.instShortLine : B.shortLine, {
        n: input.months ?? 0,
        amount: money(s.amount),
        date: dm(s.date),
        cause: cause(s.cause),
      });
      if (w && w.date !== s.date)
        line2 = t(B.worstLine, {
          amount: money(w.amount),
          date: dm(w.date),
          cause: cause(w.cause),
        });
    } else if (r.reason === 'shortWorse' && r.before.firstShort && w) {
      const same = a.deficit === r.before.deficit;
      const now = r.before.firstShort.date === today;
      line = same
        ? t(now ? B.shortSameToday : B.shortSameLine, {
            first: money(r.before.firstShort.amount),
            date: dm(r.before.firstShort.date),
            amount: money(w.amount),
            worstDate: dm(w.date),
          })
        : t(now ? B.shortWorseToday : B.shortWorseLine, {
            first: money(r.before.firstShort.amount),
            date: dm(r.before.firstShort.date),
            after: money(w.amount),
            worstDate: dm(w.date),
          });
    } else if (r.reason === 'cap') line = t(B.capLine, { card: cardName, amount: money(-(a.capLeft ?? 0)) });
    else if (r.reason === 'cat') line = t(B.catLine, { cat: catName, amount: money(-(a.catLeft ?? 0)) });
    else if (r.reason === 'flex') line = t(B.flexLine, { amount: money(-(a.flexLeft ?? 0)) });
    else if (r.reason === 'saving') line = t(B.savingLine, { amount: money(a.savingShort?.amount ?? 0) });
    else if (r.reason === 'verify') line = t(B.verifyLine, { goals: r.verify!.map((g) => g.name).join(', ') });
    else line = t(B.okLine, { amount: money(a.spendable) });
  }
  const promisedHelps = r?.verdict === 'no' && r.after.ifPromisedShort === undefined;
  const salaryNote = r?.verdict === 'no' && (sal.status === 'unconfirmed' || sal.status === 'pendingUnknown');
  // Quẹt thẻ: tiền chưa ra trong tháng → cuối tháng "cao hơn", phần đó dồn sang khoản đến hạn tháng sau (không cộng trùng).
  const shift = r && r.card && !inst && r.after.endOfMonth > r.before.endOfMonth ? r.after.nextMonthDue - r.before.nextMonthDue : 0;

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
          : (r.reason === 'source' || r.reason === 'goal') && r.before.sourceLeft !== undefined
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
  const cell = (n: number | undefined) => (n === undefined ? B.none : money(n));
  const shortCell = (x?: ShortPoint) =>
    x ? (
      <>
        {money(x.amount)}
        <small>{dm(x.date)}</small>
      </>
    ) : (
      B.none
    );
  const rows: { label: string; a: ReactNode; b: ReactNode; neg?: boolean }[] = r
    ? [
        {
          label: B.rowSpend,
          a: cell(r.before.spendable),
          b: cell(r.after.spendable),
        },
        ...(r.before.catLeft !== undefined
          ? [
              {
                label: t(B.rowCat, { cat: catName }),
                a: cell(r.before.catLeft),
                b: cell(r.after.catLeft),
                neg: (r.after.catLeft ?? 0) < 0,
              },
            ]
          : []),
        ...(r.before.capLeft !== undefined
          ? [
              {
                label: t(B.rowCap, { card: cardName }),
                a: cell(r.before.capLeft),
                b: cell(r.after.capLeft),
                neg: (r.after.capLeft ?? 0) < 0,
              },
            ]
          : []),
        ...(r.before.limitLeft !== undefined
          ? [
              {
                label: B.rowLimit,
                a: cell(r.before.limitLeft),
                b: cell(r.after.limitLeft),
                neg: (r.after.limitLeft ?? 0) < 0,
              },
            ]
          : []),
        ...(r.before.firstShort || r.after.firstShort
          ? [
              {
                label: B.rowFirst,
                a: shortCell(r.before.firstShort),
                b: shortCell(r.after.firstShort),
                neg: !!r.after.firstShort,
              },
              {
                label: B.rowWorst,
                a: shortCell(r.before.worstShort),
                b: shortCell(r.after.worstShort),
                neg: !!r.after.worstShort,
              },
            ]
          : []),
        {
          label: B.rowEom,
          a: cell(r.before.endOfMonth),
          b: cell(r.after.endOfMonth),
          neg: r.after.endOfMonth < 0,
        },
        ...(r.before.nextMonthDue || r.after.nextMonthDue
          ? [
              {
                label: B.rowNext,
                a: cell(r.before.nextMonthDue),
                b: cell(r.after.nextMonthDue),
              },
            ]
          : []),
      ]
    : [];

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
            {salaryNote && <p className="muted">{t(B.noSalary, { m: Number(monthOf(today).slice(5, 7)) })}</p>}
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
              {r.card && r.due && r.verdict !== 'no' && !r.monthly && <p className="muted">{t(B.cardLine, { date: dm(r.due) })}</p>}
              {shift > 0 && r.due && <p className="muted">{t(B.cardShift, { amount: money(shift), date: dm(r.due) })}</p>}
              {promisedHelps && <p className="muted">{B.promised}</p>}
              <table className="buy-res__table">
                <thead>
                  <tr>
                    <th />
                    <th>{B.before}</th>
                    <th>{B.after}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => (
                    <tr key={x.label}>
                      <th>{x.label}</th>
                      <td className="num">{x.a}</td>
                      <td className={`num ${x.neg ? 'neg' : ''}`}>{x.b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {r.monthly && (
                <div className="buy-res__months">
                  <h4>{B.monthly}</h4>
                  <table className="buy-res__table buy-res__table--months">
                    <thead>
                      <tr>
                        <th />
                        <th>{B.colInst}</th>
                        <th>{B.colRoom}</th>
                        <th>{B.colEnd}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.monthly.map((m) => (
                        <tr key={m.period}>
                          <th>{t(B.monthlyRow, { date: dm(m.due) })}</th>
                          <td className="num">{moneyShort(m.mine)}</td>
                          <td className={`num ${(m.room ?? 0) < 0 ? 'neg' : ''}`}>{m.room === undefined ? B.none : moneyShort(m.room)}</td>
                          <td className={`num ${(m.end ?? 0) < 0 ? 'neg' : ''}`}>{m.end === undefined ? B.none : moneyShort(m.end)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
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
