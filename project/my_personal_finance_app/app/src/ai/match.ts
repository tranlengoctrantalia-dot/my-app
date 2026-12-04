/**
 * Bước 2 khi nhập sao kê: các dòng app chưa tự khớp được thì nhờ AI đoán —
 * tiền vào là ai trả lại khoản nào, tiền chuyển đi là cho vay hay chi, dòng nào trùng khoản đã ghi.
 * AI chỉ gợi ý; người dùng bấm ✓ mới áp dụng. Số tiền vẫn do app tính.
 */
import { z } from 'zod';
import { isIncome, isTransfer, live } from '../domain/calc';
import type { Suggest } from '../domain/match';
import { personName, splitsOf } from '../domain/split';
import type { AppData, ISODate, Transaction } from '../domain/types';
import { askStructured } from './extract';
import { redact } from './redact';

const schema = z.object({
  items: z.array(
    z.object({
      i: z.number().describe('Số thứ tự dòng cần xử lý'),
      action: z.enum(['repay', 'lend', 'skip', 'keep']),
      person: z.string().nullable().describe('Mã người (p:…) khi action là repay / lend'),
      txId: z.string().nullable().describe('Mã khoản (t:…) khi repay cho đúng một khoản, hoặc khoản bị trùng khi skip'),
      reason: z.string().describe('Lý do, 1 câu ngắn tiếng Việt'),
    }),
  ),
});

const SYSTEM = `Bạn giúp app quản lý chi tiêu khớp các dòng sao kê ví / ngân hàng vừa đọc với dữ liệu đã có, để tiền không bị cộng 2 lần.
Với mỗi dòng chưa khớp, chọn:
- "repay": tiền VÀO là một người trả lại tiền chia bill / tiền đã cho vay. Ghi person (mã p:…) và txId (mã t:… của khoản đang nợ) nếu chắc đúng khoản; trả một cục cho nhiều khoản thì txId = null.
- "lend": tiền RA chuyển cho một người, có dấu hiệu là cho mượn (sau đó người đó chuyển lại, hoặc tên gợi ý). Ghi person.
- "skip": dòng này trùng một khoản đã ghi (vd. tổng vài lần chuyển vào bằng một lần "đã nhận" đã ghi, gần ngày). Ghi txId nếu biết.
- "keep": không chắc, giữ nguyên là khoản thu / chi bình thường.
Chỉ chọn repay / lend / skip khi có căn cứ rõ từ số tiền + ngày. Không chắc thì "keep". Không bịa mã.`;

const nf = new Intl.NumberFormat('vi-VN');
const vnd = (n: number) => `${nf.format(n)}đ`;
const near = (a: ISODate, b: ISODate, d: number) => Math.abs(Date.parse(a) - Date.parse(b)) <= d * 86_400_000;

/** Hỏi AI cho các dòng `rows` (đã đánh số `i`). Lỗi / không có key thì trả về rỗng. */
export async function aiSuggest(data: AppData, rows: { i: number; tx: Transaction }[]): Promise<Map<number, Suggest>> {
  const out = new Map<number, Suggest>();
  if (!rows.length) return out;
  const words = (data.settings.privacyWords ?? '').split(',');
  const hide = (s: string) => (data.settings.aiRedact === false ? s : redact(s, words));
  const from = rows.reduce((m, r) => (r.tx.date < m ? r.tx.date : m), rows[0].tx.date);
  const recent = (d: ISODate) => d >= new Date(Date.parse(from) - 45 * 86_400_000).toISOString().slice(0, 10);

  // Mã ngắn thay cho id thật.
  const people = data.settings.people ?? [];
  const pid = new Map(people.map((p, k) => [`p:${k + 1}`, p.id]));
  const pcode = (id: string) => [...pid.entries()].find(([, v]) => v === id)?.[0] ?? '';
  const tid = new Map<string, string>();
  const tcode = (id: string) => {
    let c = [...tid.entries()].find(([, v]) => v === id)?.[0];
    if (!c) tid.set((c = `t:${tid.size + 1}`), id);
    return c;
  };

  const lines: string[] = ['## Người', ...people.map((p) => `- ${pcode(p.id)}: ${hide(personName(data.settings, p.id))}`)];
  const open = live(data).filter((t) => !isIncome(t) && !isTransfer(t) && t.kind !== 'borrow' && recent(t.date));
  lines.push('', '## Khoản người khác còn nợ (chưa trả đủ)');
  for (const t of open)
    for (const x of splitsOf(t))
      if (x.amount > x.paid) lines.push(`- ${tcode(t.id)} ${t.date} "${hide(t.merchant)}" ${pcode(x.person)} còn nợ ${vnd(x.amount - x.paid)}`);
  lines.push('', '## Các lần "đã nhận tiền" đã ghi (gần ngày)');
  for (const t of open)
    for (const x of splitsOf(t))
      for (const e of x.log ?? [])
        if (rows.some((r) => near(r.tx.date, e.date, 3))) lines.push(`- ${tcode(t.id)} ${e.date} ${pcode(x.person)} trả ${vnd(e.amount + (e.extra ?? 0))} (khoản "${hide(t.merchant)}")`);
  lines.push('', '## Giao dịch chuyển tiền gần đây đã có trong app');
  for (const t of live(data).filter((t) => recent(t.date) && (isIncome(t) || t.kind === 'lend' || /[A-ZĐ]{2,} [A-ZĐ]{2,}/.test(t.merchant))).slice(-60))
    lines.push(`- ${t.date} ${isIncome(t) ? 'VÀO' : 'RA'} ${vnd(t.amount)} "${hide(t.merchant)}"${t.kind === 'lend' ? ' (cho vay)' : ''}`);
  lines.push('', '## Dòng cần xử lý');
  for (const r of rows) lines.push(`- ${r.i}: ${r.tx.date} ${isIncome(r.tx) ? 'VÀO' : 'RA'} ${vnd(Math.abs(r.tx.amount))} "${hide(r.tx.merchant)}"`);

  try {
    const res = await askStructured({ system: SYSTEM, images: [], texts: [lines.join('\n')], schema });
    for (const it of res.items) {
      const row = rows.find((r) => r.i === it.i);
      if (!row || it.action === 'keep') continue;
      const person = it.person ? pid.get(it.person) : undefined;
      const txId = it.txId ? tid.get(it.txId) : undefined;
      const inc = isIncome(row.tx);
      if (it.action === 'repay' && inc && person) out.set(it.i, { kind: 'repay', person, txId, ai: true, reason: it.reason });
      else if (it.action === 'lend' && !inc && person) out.set(it.i, { kind: 'lend', person, ai: true, reason: it.reason });
      else if (it.action === 'skip') out.set(it.i, { kind: 'skip', txId, ai: true, reason: it.reason });
    }
  } catch {
    // AI lỗi: vẫn dùng kết quả app tự khớp.
  }
  return out;
}
