/** Câu kết luận và bảng trước / sau của "Mua được không?", dùng chung cho màn cũ và màn 2.0. Không tính số, chỉ diễn đạt kết quả `canBuy`. */
import type { ReactNode } from 'react';
import { monthOf, salaryState } from '../domain/calc';
import type { BuyInput, BuyResult } from '../domain/canbuy';
import type { ForecastFlow, ShortPoint } from '../domain/forecast';
import { dm, money, moneyShort } from '../domain/format';
import type { AppData, ISODate } from '../domain/types';
import { forecastName } from './PayPlan';
import { L } from '../labels';
import { t } from '../i18n';

const B = L.buy;

export function buyLines(data: AppData, today: ISODate, input: BuyInput, r: BuyResult | undefined, cardName: string, catName: string) {
  const sal = salaryState(data, today);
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
    else if (r.reason === 'lock') line = t(B.lockLine, { amount: money(r.gap?.added ?? 0), goals: r.locked!.join(', ') });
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

  const noSalary = salaryNote ? t(B.noSalary, { m: Number(monthOf(today).slice(5, 7)) }) : '';
  return { line, line2, promisedHelps, noSalary, shift };
}

/** Phần "xem chi tiết": trước / sau từng chỉ số, trả góp từng tháng. */
export function BuyDetail({ r, cardName, catName, shift, promisedHelps }: { r: BuyResult; cardName: string; catName: string; shift: number; promisedHelps: boolean }) {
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
  const rows: { label: string; a: ReactNode; b: ReactNode; neg?: boolean }[] = [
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
      ];

  return (
    <>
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
    </>
  );
}
