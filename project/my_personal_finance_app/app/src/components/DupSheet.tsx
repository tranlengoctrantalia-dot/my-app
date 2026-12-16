/**
 * Rà soát giao dịch trùng (TASK-0021 Đợt 3d.3, P0-3). App không tự xoá: người dùng chọn Giữ cũ / Giữ mới / Gộp / Giữ cả hai.
 * Hoàn tác: khoản giữ mang `mergeLog`, bấm Hoàn tác khôi phục đúng khoản bị bỏ và khoản giữ như trước.
 */
import { findDuplicates, fromStatement, keepBoth, resolveDup, undoDup, type DupChoice, type DupPair } from '../domain/dedupe';
import { todayISO } from '../domain/calc';
import { dm, money } from '../domain/format';
import type { Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const D = L.dup;

/** Nguồn ghi: email, sao kê, nhập tay (giúp chọn giữ khoản nào). */
const srcLabel = (t: Transaction) =>
  !t.source ? D.srcManual : t.source.startsWith('gmail:') ? D.srcGmail : fromStatement(t) ? D.srcStatement : D.srcOther;

/** Một dòng giao dịch trong cặp: tên, ngày, nguồn tiền, số tiền. */
export function DupTx({ tx, label }: { tx: Transaction; label: string }) {
  const { account } = useLookups();
  return (
    <div className="dup-tx">
      <small className="muted">{label}</small>
      <span>
        <b>{tx.merchant}</b>
        <small>
          {dm(tx.date)}
          {tx.postedDate && tx.postedDate !== tx.date ? ` → ${dm(tx.postedDate)}` : ''} · {account(tx.accountId)?.name ?? ''}
          {tx.ref ? ` · ${tx.ref}` : ''} · {srcLabel(tx)}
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
