/**
 * Hỏi đáp về tiền: app tự tính sẵn các con số (không gửi từng giao dịch) rồi nhờ AI tư vấn.
 * AI chỉ tư vấn, không sửa dữ liệu.
 */
import { cashflow } from '../domain/cashflow';
import { accountBalance, budgetReport, installmentActive, installmentMine, monthOf, payables, receivables, shiftPeriod } from '../domain/calc';
import { personName } from '../domain/split';
import { repaidTwice } from '../domain/match';
import type { AppData, ISODate } from '../domain/types';
import { AiError } from './extract';
import { getApiKey, getGeminiModel, getProvider } from './key';
import { redact } from './redact';
import { L } from '../labels';
import { t } from '../i18n';

export interface ChatMsg {
  role: 'user' | 'ai';
  text: string;
}

// Không dùng `money` của app: chế độ ẩn số sẽ thay số bằng ***.
const nf = new Intl.NumberFormat('vi-VN');
const vnd = (n: number) => `${nf.format(Math.round(n))}đ`;
const dm = (d: ISODate) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Bảng số liệu gửi cho AI: số dư, khả năng thanh toán, ngân sách, thẻ, trả góp, ai nợ ai. */
export function moneyContext(data: AppData, today: ISODate): string {
  const cat = (id: string) => data.categories.find((c) => c.id === id)?.name ?? id;
  const who = (id: string) => personName(data.settings, id);
  const month = monthOf(today);
  const lines: string[] = [`Hôm nay: ${today}. Tháng đang xét: ${month}.`];

  lines.push('', '## Số dư từng nguồn');
  for (const a of data.accounts) {
    const b = accountBalance(data, a.id, today);
    lines.push(`- ${a.name} (${a.kind === 'credit' ? 'thẻ tín dụng, số âm = đang nợ thẻ' : 'tiền có'}): ${vnd(b)}`);
  }

  // Một bộ tính tiền chung với màn hình (domain/cashflow.ts): trợ lý nói đúng số app đang hiện.
  const cf = cashflow(data, today);
  lines.push('', `## Dòng tiền tới ${dm(cf.monthEnd)} (app đã tính, KHÔNG tự tính lại)`);
  lines.push(`- Tiền đang có thật (ví + tài khoản): ${vnd(cf.cash)}`);
  lines.push(`- Chừa: cố định còn phải chi ${vnd(cf.fixed)}; nợ thẻ ${vnd(cf.cards)}${cf.overdue ? ` (quá hạn ${vnd(cf.overdue)})` : ''}; để dành còn thiếu ${vnd(cf.saving)}${cf.setAway ? `; đã cất vào mục tiêu ${vnd(cf.setAway)}` : ''}`);
  lines.push(`- Tiền rảnh: ${vnd(cf.free)}${cf.budgetLeft !== undefined ? `; ngân sách ăn tiêu còn ${vnd(cf.budgetLeft)}` : ''}`);
  lines.push(`- Còn tiêu được cả tháng: ${vnd(cf.amount)}; có thể chi hôm nay: ${vnd(cf.perDay)} (còn ${cf.daysLeft} ngày)${cf.pending.length ? `; thẻ ${cf.pending.map((a) => a.name).join(', ')} chưa xác nhận sao kê` : ''}`);
  lines.push('- Quy tắc: lương chưa về, tiền người khác còn nợ (kể cả đã hẹn), hạn mức thẻ KHÔNG tính vào tiền tiêu được.');
  for (const f of cf.flows)
    lines.push(`- ${dm(f.date)}: ${f.out ? 'trả' : 'nhận'} ${f.kind === 'salary' ? 'lương' : f.kind === 'card' ? `thẻ ${f.label}${f.overdue ? ` (QUÁ HẠN từ ${dm(f.due!)})` : ''}` : f.label} ${vnd(f.amount)}`);
  if (cf.shortage) lines.push(`- CẢNH BÁO: thiếu ${vnd(cf.shortage.amount)} ngày ${dm(cf.shortage.date)} (do ${cf.shortage.cause.kind === 'card' ? `trả thẻ ${cf.shortage.cause.label}` : cf.shortage.cause.label})`);
  for (const p of cf.promised) lines.push(`- Kịch bản: ${who(p.person!)} hẹn trả ${vnd(p.amount)} ngày ${dm(p.date)} (chỉ là kịch bản, không tính)`);
  if (cf.promised.length) lines.push(`- Nếu mọi người trả đúng hẹn: ${cf.shortageIfPromised ? `vẫn thiếu ${vnd(cf.shortageIfPromised.amount)} ngày ${dm(cf.shortageIfPromised.date)}` : 'hết thiếu'}`);
  lines.push(`- Dự kiến cuối tháng: ${vnd(cf.endOfMonth)} (đã cộng lương đúng ngày, trừ ngân sách ăn tiêu còn lại)`);

  const rep = budgetReport(data, month);
  const kind = (id: string) => data.categories.find((c) => c.id === id)?.kind;
  const kindName = (id: string) => (kind(id) === 'fixed' ? 'cố định' : kind(id) === 'spend' ? 'ăn tiêu' : kind(id) === 'installment' ? 'trả góp' : 'khác');
  lines.push('', `## Ngân sách tháng ${month}`, `- Lương dự kiến: ${vnd(rep.income)}; trả góp phần mình tháng này: ${vnd(rep.installments)}; chưa chia: ${vnd(rep.unallocated)}${rep.unallocated < 0 ? ' (đặt lố)' : ''}`);
  // Trả góp nằm riêng ở phần dưới.
  for (const x of [...rep.rows, ...rep.unbudgeted].filter((x) => kind(x.categoryId) !== 'installment'))
    lines.push(`- ${cat(x.categoryId)} [${kindName(x.categoryId)}]: đặt ${vnd(x.limit)}, đã chi ${vnd(x.spent)}, ${x.remaining >= 0 ? 'còn' : 'lố'} ${vnd(Math.abs(x.remaining))}`);

  const insts = data.installments.filter((i) => installmentActive(i, month) || i.firstPeriod > month);
  if (insts.length) {
    lines.push('', '## Trả góp');
    for (const i of insts) {
      const until = i.months ? `tới ${shiftPeriod(i.firstPeriod, i.months - 1)}` : 'chưa rõ ngày hết';
      lines.push(`- ${i.name}: phần mình ${vnd(installmentMine(i, i.firstPeriod > month ? i.firstPeriod : month))}/tháng, từ ${i.firstPeriod} ${until}`);
    }
  }

  const rec = receivables(data);
  const pay = payables(data);
  if (rec.byPerson.length || pay.byPerson.length) {
    lines.push('', '## Nợ qua lại');
    for (const p of rec.byPerson) lines.push(`- ${who(p.id)} nợ mình ${vnd(p.amount)} (${p.count} khoản)`);
    for (const p of pay.byPerson) lines.push(`- Mình nợ ${who(p.id)} ${vnd(p.amount)}`);
  }

  // Ví lệch: lần đối chiếu sao kê gần nhất + khoản thu nghi cộng trùng (app đã dò sẵn).
  lines.push('', '## Đối chiếu số dư với sao kê (app đã dò)');
  const checked = data.accounts.filter((a) => a.checked);
  for (const a of checked) {
    const c = a.checked!;
    lines.push(
      `- ${a.name}: sao kê ${dm(c.date)} ${vnd(c.bank)}, app lúc đó ${vnd(c.app)}, ${c.app === c.bank ? 'khớp' : `lệch ${vnd(c.app - c.bank)}${c.from ? `, bắt đầu lệch ${dm(c.from)}` : ''}`}`,
    );
  }
  if (!checked.length) lines.push('- Chưa đối chiếu lần nào (nhập sao kê có cột số dư ở Nhập tự động để app dò).');
  const twice = repaidTwice(data);
  if (twice.length) {
    lines.push('- Khoản thu nghi cộng 2 lần (tiền người khác trả lại đã ghi ở Chia tiền, lại có thêm khoản thu):');
    for (const r of twice) lines.push(`  - ${dm(r.tx.date)} "${r.tx.merchant}" ${vnd(r.tx.amount)} = ${who(r.person)} trả`);
    lines.push(`  - Tổng: ${vnd(twice.reduce((x, r) => x + r.tx.amount, 0))}`);
  } else lines.push('- Không thấy khoản thu nào cộng trùng.');
  return lines.join('\n');
}

const SYSTEM = `Bạn là trợ lý tài chính cá nhân trong app Ví Gọn, nói tiếng Việt, xưng "mình", gọi người dùng là "bạn".
Quy tắc:
- Chỉ dùng số liệu trong phần <so_lieu>. Không bịa số. Cần cộng trừ thì ghi rõ phép tính từ các số đó.
- Trả lời NGẮN, đi thẳng vào việc. Có số tiền thì trình bày dạng bảng markdown 2–3 cột (Khoản | Số tiền), dòng tổng in đậm.
- Gợi ý phải cụ thể, có số: giảm mục nào bao nhiêu, nhắc ai trả bao nhiêu, hoãn khoản nào, ăn tiêu tối đa bao nhiêu/ngày.
- Thứ tự ưu tiên khi thiếu tiền: 1) đòi tiền người khác đang nợ, 2) giảm các mục ăn tiêu còn dư, 3) hoãn tiết kiệm, 4) cuối cùng mới tính chuyển trả góp hoặc vay.
- Bạn chỉ tư vấn, không sửa được dữ liệu trong app. Muốn đổi thì chỉ người dùng vào đâu bấm gì (Ngân sách, Chia tiền, Sổ chi, Ví).
- Hỏi "sao ví lệch", "sao số dư sai": chỉ dựa vào phần "Đối chiếu số dư với sao kê" — nêu khoản nghi trùng và chỉ vào màn chính → "Cần xem lại" để xoá; chưa đối chiếu thì hướng dẫn nhập sao kê có cột số dư. Không đoán nguyên nhân khác.
- Câu hỏi ngoài chuyện tiền bạc thì trả lời ngắn và lái về tài chính.`;

/** Gửi câu hỏi kèm lịch sử chat; trả về câu trả lời của AI. `onText`: chữ hiện dần; `onStatus`: báo trạng thái (đổi mô hình…). */
export async function askMoney(
  data: AppData,
  history: ChatMsg[],
  today: ISODate,
  onText?: (s: string) => void,
  onStatus?: (s: string) => void,
): Promise<string> {
  const provider = getProvider();
  const apiKey = getApiKey(provider);
  if (!apiKey) throw new AiError(t(L.errors.noApiKey, { provider: provider === 'gemini' ? 'Gemini' : 'Claude' }));
  const words = (data.settings.privacyWords ?? '').split(',');
  const hide = (s: string) => (data.settings.aiRedact === false ? s : redact(s, words));
  const system = `${SYSTEM}\n\n<so_lieu>\n${hide(moneyContext(data, today))}\n</so_lieu>`;
  const msgs = history.map((m) => ({ ...m, text: m.role === 'user' ? hide(m.text) : m.text }));
  return provider === 'gemini'
    ? (await import('./gemini')).chatWithGemini(apiKey, getGeminiModel(), system, msgs, onText, onStatus)
    : (await import('./claude')).chatWithClaude(apiKey, system, msgs);
}
