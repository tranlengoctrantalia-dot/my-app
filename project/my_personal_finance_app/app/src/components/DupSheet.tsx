/**
 * Rà soát giao dịch trùng (TASK-0021 Đợt 3d.3, P0-3). App không tự xoá: người dùng chọn Giữ cũ / Giữ mới / Gộp / Giữ cả hai.
 * Hoàn tác: khoản giữ mang `mergeLog`, bấm Hoàn tác khôi phục đúng khoản bị bỏ và khoản giữ như trước.
 */
import { findDuplicates, fromStatement, keepBoth, resolveDup, undoDup, type DupChoice, type DupPair } from '../domain/dedupe';
import { todayISO } from '../domain/calc';
import { dm, money } from '../domain/format';
import { personName, splitsOf } from '../domain/split';
import type { Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const D = L.dup;

/** Nguồn ghi (Đợt 3d.4): Gmail, AI đọc sao kê, đọc trên máy, thêm khi đối soát, nhập tay… kèm lúc nhập nếu biết. */
export function srcLabel(tx: Transaction): string {
  const s = tx.source;
  if (!s) return D.srcManual;
  if (s.startsWith('gmail:')) return D.srcGmail;
  if (s.startsWith('statement:')) return D.srcCheck;
  if (s.startsWith('recurring:')) return D.srcRecurring;
  if (s.startsWith('shared:')) return D.srcShared;
  if (s.startsWith('cardpay:')) return D.srcCardpay;
  const file = s.match(/^([a-z]+):file(?::(.+))?$/);
  if (file) {
    const name = file[1] === 'ai' ? D.srcAi : file[1] === 'local' ? D.srcLocal : D.srcStatement;
    const at = file[2] ? new Date(parseInt(file[2], 36)) : undefined;
    const when = at && !isNaN(+at) ? `${String(at.getDate()).padStart(2, '0')}/${String(at.getMonth() + 1).padStart(2, '0')} ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}` : '';
    return when ? `${name} · ${t(D.srcAt, { date: when })}` : name;
  }
  return fromStatement(tx) ? D.srcStatement : D.srcOther;
}

/** Một khoản trong cặp nghi trùng: nơi chi, ngày, nguồn tiền, nguồn nhập, danh mục, công nợ, số tiền. */
export function DupTx({ tx, label }: { tx: Transaction; label: string }) {
  const { data } = useStore();
  const { account, category } = useLookups();
  const debt = splitsOf(tx).filter((x) => x.amount - x.paid > 0);
  return (
    <div className="dup-tx">
      <small className="muted">{label}</small>
      <span>
        <b>{tx.merchant}</b>
        <small>
          {dm(tx.date)}
          {tx.postedDate && tx.postedDate !== tx.date ? ` → ${dm(tx.postedDate)}` : ''} · {account(tx.accountId)?.name ?? ''}
          {tx.ref ? ` · ${tx.ref}` : ''}
        </small>
        <small>
          <span className="tag">{srcLabel(tx)}</span> {category(tx.categoryId)?.name ?? ''}
          {debt.length > 0 && ` · ${t(D.debt, { who: debt.map((x) => `${personName(data.settings, x.person)} ${money(x.amount - x.paid)}`).join(', ') })}`}
        </small>
      </span>
      <b className={tx.amount < 0 ? 'pos' : ''}>{money(tx.amount)}</b>
    </div>
  );
}

export function DupSheet({ onClose }: { onClose: () => void }) {
  const { data, dispatch } = useStore();
  const pairs = findDuplicates(data);
  const today = todayISO();

  const act = (p: DupPair, c: DupChoice) => {
    const r = resolveDup(data, p, c, today);
    dispatch({ type: 'upsertTx', tx: r.keep });
    for (const x of r.relink) dispatch({ type: 'upsertTx', tx: x });
    dispatch({ type: 'deleteTx', id: r.removeId });
  };
  const both = (p: DupPair) => {
    for (const x of keepBoth(p.a, p.b)) dispatch({ type: 'upsertTx', tx: x });
  };
  const undo = (id: string) => {
    const keep = data.transactions.find((x) => x.id === id);
    const u = keep && undoDup(data, keep);
    if (!u) return;
    dispatch({ type: 'upsertTx', tx: u.restore });
    dispatch({ type: 'upsertTx', tx: u.keep });
    for (const x of u.relink) dispatch({ type: 'upsertTx', tx: x });
  };
  // Các lần đã gộp trong lịch sử (kể cả lần trước): hoàn tác được.
  const merged = data.transactions.filter((x) => x.mergeLog?.length).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Sheet title={D.title} info={D.info} onClose={onClose}>
      <div className="form">
        <p className="muted">{pairs.length ? t(D.count, { n: pairs.length }) : D.none}</p>
        {pairs.map((p) => (
          <section key={`${p.a.id}-${p.b.id}`} className="dup-pair card">
            <span className={`tag ${p.level === 'strong' ? 'tag--warn' : ''}`}>{D[p.level]}</span>
            <DupTx tx={p.a} label={D.first} />
            <DupTx tx={p.b} label={D.second} />
            <span className="rec-acts">
              <button className="chip" onClick={() => act(p, 'old')}>
                {D.old}
              </button>
              <button className="chip" onClick={() => act(p, 'new')}>
                {D.new}
              </button>
              <button className="chip" onClick={() => act(p, 'merge')}>
                {D.merge}
              </button>
              <button className="chip" onClick={() => both(p)}>
                {D.both}
              </button>
            </span>
          </section>
        ))}
        {merged.length > 0 && (
          <section className="rec-group">
            <header>
              <b>{t(D.done, { n: merged.length })}</b>
            </header>
            <ul className="plain-list">
              {merged.map((m) => {
                const last = m.mergeLog![m.mergeLog!.length - 1];
                return (
                  <li key={m.id} className="rec-row">
                    <span>
                      <b>{m.merchant}</b>
                      <small>
                        {dm(m.date)} · {dm(last.dropped.date)} {last.dropped.merchant}
                      </small>
                    </span>
                    <b>{money(m.amount)}</b>
                    <button className="link" onClick={() => undo(m.id)}>
                      {D.undo}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
}
