/** Dòng trả góp (Ngân sách + Thẻ): tên → số trả mỗi tháng → kỳ hạn, tổng còn lại → thanh tiến độ. Chỉ hiển thị, không đổi cách tính. */
import { installmentAmount, installmentProgress, shiftPeriod } from '../domain/calc';
import { money, periodLabel } from '../domain/format';
import type { Installment, PeriodKey } from '../domain/types';
import { CatBadge } from './icons';
import { L } from '../labels';
import { t } from '../i18n';

const I = L.inst;

export function InstallmentRow({ item, period, onClick }: { item: Installment; period: PeriodKey; onClick: () => void }) {
  const prog = installmentProgress(item, period);
  const notYet = period < item.firstPeriod;
  const done = !!prog && prog.left <= 0;
  const end = prog ? `${prog.end.slice(5, 7)}/${prog.end.slice(0, 4)}` : '';
  return (
    <button className="inst-row" onClick={onClick}>
      <CatBadge id={item.categoryId} size={36} />
      <div className="inst-row__body">
        <div className="inst-row__head">
          <b>{item.name}</b>
          {prog && !notYet && prog.left === 1 && <span className="tag tag--ok">{I.almostDone}</span>}
        </div>
        <div className="inst-row__amt">{t(I.monthly, { amount: money(installmentAmount(item, period) || item.monthly) })}</div>
        {!prog ? (
          <small className="neg">{L.card.tapToSetTerm}</small>
        ) : done ? (
          <small>{t(L.card.paidOff, { period: periodLabel(shiftPeriod(item.firstPeriod, item.months! - 1)) })}</small>
        ) : (
          <>
            <small>
              {notYet ? t(I.starts, { period: periodLabel(item.firstPeriod), end }) : t(I.term, { left: prog.left, months: item.months!, end })}
              {item.ratePerYear ? ` · ${t(L.card.rate, { rate: item.ratePerYear })}` : ''}
            </small>
            <small>{t(I.totalLeft, { amount: money(prog.amountLeft) })}</small>
          </>
        )}
        <div className="bars__track">
          <div style={{ width: `${prog ? (prog.paid / item.months!) * 100 : 0}%`, background: 'var(--accent)' }} />
        </div>
      </div>
    </button>
  );
}
