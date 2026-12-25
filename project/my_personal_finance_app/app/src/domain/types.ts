/** Ngày dạng 'YYYY-MM-DD'. */
export type ISODate = string;
/** Kỳ dạng 'YYYY-MM' — tháng đến hạn trả thẻ (vd. '2026-11' = kỳ trả 25/11). */
export type PeriodKey = string;

export type AccountKind = 'credit' | 'ewallet' | 'bank' | 'cash';

/**
 * Một lần xác nhận số dư. Bản cũ (v ≤ 3) không có `id`, `after`, `endOfDay`…: cùng ngày mốc thì so giờ ghi như trước.
 * v4 (TASK-0023): cùng ngày mốc mà chưa rõ trước hay sau thì hỏi (`calc.txScope`).
 */
export interface BalanceMark {
  id?: string;
  /** Ngày hiệu lực. */
  date: ISODate;
  amount: number;
  /** Đã phản ánh trong số này: id giao dịch, hoặc `người:giờ ghi` của một lần nhận tiền trả lại. */
  seen: string[];
  /** Cùng ngày nhưng xảy ra SAU lúc xác nhận (người dùng trả lời). */
  after?: string[];
  /** Phần đã trả lại CHƯA có ngày nhận (`TxSplit.log`) của từng khoản, lúc nhập số dư. */
  paid?: Record<string, number>;
  v?: number;
  /** Giờ hiệu lực (ms). */
  ts?: number;
  /** Giờ nhập vào app (ms). */
  enteredAt?: number;
  /** Số cuối ngày trên sao kê: mọi khoản trong ngày đã phản ánh. */
  endOfDay?: boolean;
  /** Nguồn xác nhận. */
  source?: 'user' | 'statement' | 'quick';
  /** `balanceAdjust` ngay trước khi xác nhận, để hoàn tác. */
  wasAdjust?: number;
  /** Phần chênh: để sau / thôi không tìm nữa. */
  later?: boolean;
  closed?: boolean;
  /** Nguyên nhân người dùng đã nhận ra. `amount` = phần app tính dư (+) / thiếu (−) vì nó. */
  causes?: { key: string; amount: number }[];
}

/** Một lần người dùng xác nhận ngân hàng báo kỳ này CÒN phải trả bao nhiêu (P0-11). */
export interface LeftMark {
  id: string;
  date: ISODate;
  ts: number;
  left: number;
  /** Lần trả / hoàn tiền của thẻ đã ghi tới ngày này (id → số tiền): đã nằm trong `left`, không trừ lại. */
  seen: Record<string, number>;
  /** Cùng ngày, người dùng trả lời là xảy ra SAU lúc xác nhận: trừ một lần. */
  after?: string[];
  /** Căn cứ lúc xác nhận, để biết khi nào phải xem lại. `conv` = các khoản chuyển trả góp của kỳ. */
  was: { confirmed?: number; app: number; outside: number; conv: string };
}

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  /**
   * Bật theo dõi số dư: số dư = balanceAdjust + tiền vào/ra của nguồn này.
   * Khi người dùng nhập "số dư hiện tại", app tính lại balanceAdjust cho khớp. Thẻ tín dụng: số âm = đang nợ.
   */
  balanceAdjust?: number;
  /**
   * Mốc số dư: ngày nhập + số dư thật lúc đó + id các khoản cùng ngày đã có lúc nhập.
   * Có mốc thì số dư = số lúc nhập + các khoản SAU mốc; khoản ghi lùi ngày (nhập sao kê, ghi bù) không trừ lần nữa.
   */
  balanceAt?: BalanceMark;
  /** Các mốc số dư trước mốc hiện tại (TASK-0023), cũ → mới. Dùng để xem lịch sử, tính phần chênh, hoàn tác. */
  marks?: BalanceMark[];
  /** Lần đối chiếu số dư với sao kê gần nhất (lúc nhập sao kê có cột số dư). */
  checked?: { date: ISODate; bank: number; app: number; from?: ISODate; at: number };
  /** Thẻ tín dụng: số phải trả trên sao kê ngân hàng mà người dùng đã xác nhận, theo kỳ. Chưa có = "Chưa chốt". */
  confirmed?: Record<PeriodKey, number>;
  /** Thẻ: tiền đã trả ở ngân hàng mà không ghi trong app, theo kỳ. Không trừ ví, không đổi số sao kê; xoá = hoàn tác. */
  paidOutside?: Record<PeriodKey, number>;
  /** Từng lần người dùng XÁC NHẬN đã trả ngoài app (P0-11). Phần `paidOutside` không có ở đây là ghi từ bản cũ, chưa rõ nguồn. */
  outsideLog?: { period: PeriodKey; amount: number; date: ISODate; ts: number }[];
  /** Thẻ: các lần xác nhận "còn phải trả" theo kỳ (P0-11), cũ → mới; mốc cuối đang dùng. Không phải số sao kê, không phải khoản trả. */
  leftAt?: Record<PeriodKey, LeftMark[]>;
  /**
   * Thẻ: người dùng xác nhận ngân hàng báo đã tất toán mọi kỳ tới `through` (TASK-0021 Đợt 3d.2). Các kỳ ≤ `through` còn 0;
   * các lần trả trong `pays` (id giao dịch) là tiền đã trả cho các kỳ đó, không chia cho kỳ nào khác.
   * Không tạo / sửa giao dịch, không đổi số dư ví, không đổi lịch trả góp. Xoá = hoàn tác.
   */
  history?: { through: PeriodKey; pays: string[]; at: ISODate };
  /** Thẻ: người dùng báo các kỳ góp có trước khi ghi thẻ trong app vẫn còn nợ (mặc định coi như đã trả, xem `assumedPaid`). */
  oldDue?: boolean;
  /** Thẻ: các dòng sao kê ngân hàng đã đọc theo kỳ (để mở lại đối soát). */
  stmtLines?: Record<PeriodKey, { date: ISODate; merchant: string; amount: number }[]>;
  /** Thẻ: số app tự tính lúc bắt đầu đối soát kỳ đó (để biết đã xử lý bao nhiêu). */
  stmtStart?: Record<PeriodKey, number>;
  /** Thẻ: trần quẹt tự đặt cho mỗi kỳ (không phải hạn mức ngân hàng). */
  spendCap?: number;
  /** Thẻ: hạn mức tín dụng ngân hàng cấp (khác hạn mức chi tự đặt `spendCap`). */
  creditLimit?: number;
  /** Thẻ tín dụng: ngày chốt sao kê / ngày hạn trả riêng của thẻ này (bỏ trống = dùng ngày chung trong Cài đặt). */
  cutoffDay?: number;
  dueDay?: number;
}

/**
 * spend: chi tiêu linh hoạt; fixed: khoản cố định phải chi bằng tiền mặt/chuyển khoản
 * (gửi mẹ, gym, góp quỹ, tiết kiệm); installment: trả góp, tự tính từ danh sách trả góp;
 * income: khoản thu (lương, thưởng…).
 */
export type CategoryKind = 'spend' | 'fixed' | 'installment' | 'income';

export interface Category {
  id: string;
  name: string;
  icon: string;
  kind: CategoryKind;
  /** Tên icon Material Symbols và màu do người dùng chọn (danh mục tự tạo). */
  iconName?: string;
  color?: string;
  /** Khoản cố định: ngày trả hằng tháng (1–31). Bỏ trống = chưa rõ, dự báo ghi rõ là giả định. */
  dueDay?: number;
}

/** Ai chịu phần còn lại của giao dịch ngoài phần của mình. */
/** Id của người chia tiền cùng (trong Cài đặt → Cách chia tiền → Người hay chia tiền cùng). */
export type Counterparty = string;

/** Phần của một người trong khoản chia tiền: phải trả bao nhiêu, đã trả lại bao nhiêu. */
export interface TxSplit {
  person: Counterparty;
  amount: number;
  paid: number;
  /** Từng lần trả (hoặc sửa bớt): ngày nhận + số tiền chênh. Bản cũ không có; phần `paid` ngoài log là chưa rõ ngày. */
  log?: PaidEntry[];
}

/** Một lần người khác trả lại tiền. `ts` = giờ ghi (ms), để so với mốc số dư cùng ngày. */
export interface PaidEntry {
  date: ISODate;
  amount: number;
  /** Phần trả dư (vượt số nợ) trong lần này: không tính vào nợ, vẫn cộng vào ví. */
  extra?: number;
  ts: number;
  /** "Để riêng trả thẻ": tiền này vào ví nhưng giữ để trả thẻ (id thẻ), không tính là tiền tiêu được. */
  forCard?: string;
  /** Tiền về ví nào (TASK-0023). Bỏ trống = app đoán theo nguồn của khoản chi. */
  to?: string;
}

/** Người hay chia tiền cùng: người yêu, bạn bè, gia đình, công ty… */
export interface Person {
  id: string;
  name: string;
}

/** Cách chia tiền: mình chịu `mine` phần, bên kia chịu `other` phần (vd. hẹn hò 1:2). */
export interface SplitPreset {
  id: string;
  name: string;
  mine: number;
  other: number;
  counterparty?: Counterparty;
}

export interface Transaction {
  id: string;
  /** Đơn đã huỷ: vẫn hiện trong Sổ chi (gạch ngang) nhưng không tính vào đâu cả. */
  cancelled?: boolean;
  /** Đối soát (Đợt 3d.4): bỏ khỏi sổ vì ghi nhận nhầm (khác với đơn đã huỷ). Chỉ đi kèm `cancelled`. */
  cancelReason?: 'wrong';
  /**
   * Khoản Thu này chính là lần trả lại `person:ts` (TASK-0023): đi kèm `cancelled`, ví chỉ cộng một lần qua lần trả lại.
   * `was` = ngày + ví nhận cũ của từng dòng, để bỏ nối.
   */
  linked?: { person: string; ts: number; was: { txId: string; date: ISODate; to?: string }[] };
  /** Đối soát (Đợt 3d.4): khoản dư trên sao kê, người dùng đang chờ xác minh (vẫn tính, chưa xử lý xong). */
  hold?: boolean;
  date: ISODate;
  merchant: string;
  /** Tổng tiền giao dịch; âm nếu là hoàn tiền. */
  amount: number;
  categoryId: string;
  accountId: string;
  /** Phần mình chịu. Bằng amount nếu tự trả hết. */
  myShare: number;
  counterparty?: Counterparty;
  /**
   * Chia với nhiều người: phần từng người + đã trả. Có splits thì bỏ qua counterparty / reimbursed
   * (hai trường đó là cách lưu cũ, chỉ chia được với 1 người).
   */
  splits?: TxSplit[];
  /** Số tiền bên kia đã hoàn lại cho mình. */
  reimbursed: number;
  note?: string;
  /** Đóng trước cho nhiều tháng (vd. quỹ T10 + T11): ví / thẻ trừ đủ ngày ghi, ngân sách chia đều cho từng tháng. */
  spreadMonths?: number;
  /**
   * Đã chuyển thành trả góp (id khoản trả góp): không tính chi tiêu / sao kê / số dư nữa (trả góp tính thay),
   * chỉ giữ lại để theo dõi phần người khác còn nợ.
   */
  installmentId?: string;
  /**
   * 'income' = khoản thu; 'transfer' = chuyển tiền giữa hai nguồn của mình (từ accountId sang toAccountId,
   * không tính là chi hay thu); 'lend' = cho người khác vay (tiền ra, splits[0] = người vay + đã trả lại);
   * 'borrow' = mình đi vay (tiền vào, splits[0] = người cho vay + mình đã trả lại);
   * bỏ trống = khoản chi (hoặc hoàn tiền nếu amount âm).
   */
  kind?: 'income' | 'transfer' | 'lend' | 'borrow';
  /** Nguồn nhận tiền khi kind = 'transfer'. */
  toAccountId?: string;
  /** Nguồn nhập tự động, vd. 'gmail:<message id>' — để không nhập trùng. */
  source?: string;
  /** Hoàn tiền đang theo dõi cho khoản chi này (TASK-0021 Đợt 2). Đã về thì thành một khoản hoàn (`refundOf`) và bỏ trường này. `expect` = ngày dự kiến về. */
  /**
   * `approved` (Đợt 3d.5) = ngày shop / ngân hàng xác nhận sẽ hoàn. Chỉ khoản đã duyệt + có ngày dự kiến mới tính vào dự báo.
   * Chưa có `approved` = Chờ hoàn (mới yêu cầu, có thể bị từ chối / tranh chấp): không tính.
   */
  refund?: { amount: number; status: 'pending' | 'failed'; date: ISODate; expect?: ISODate; approved?: ISODate };
  /** Khoản hoàn tiền của khoản chi `refundOf`. */
  refundOf?: string;
  /** Hoàn về thẻ: ngân hàng trừ vào kỳ nào (chọn tay). Bỏ trống = app tự đoán như cũ. */
  refundPeriod?: PeriodKey;
  /**
   * Người dùng đã xem sao kê kỳ `period` và trả lời: số ngân hàng `total` đã trừ khoản hoàn này chưa (Đợt 3d.6).
   * Chỉ có hiệu lực khi số đã xác nhận vẫn đúng bằng `total`; đổi số sao kê thì hỏi lại.
   */
  refundStated?: { period: PeriodKey; total: number; included: boolean };
  /**
   * Ngoại lệ (Đợt 3d.6.1): người dùng xác nhận ngân hàng vẫn trừ khoản hoàn về ngày `date` vào kỳ `period` đã quá hạn trả.
   * Chỉ có hiệu lực khi đúng cả kỳ lẫn ngày; đổi một trong hai thì phải xác nhận lại.
   */
  refundPastDue?: { period: PeriodKey; date: ISODate };
  /**
   * Khoản hoàn từng khớp dòng sao kê (hoặc đã chọn tay kỳ trừ) nhưng mất căn cứ đó do sửa / đổi nguồn tiền (Đợt 3d.6.3, 3d.6.4): tính theo ngày, không tự đoán sang kỳ khác,
   * nhắc xác nhận lại. Hết khi khớp lại, hoặc người dùng chọn kỳ / Tự động ở form Hoàn tiền.
   */
  refundRecheck?: true;
  /** Thẻ: kỳ sao kê thực tế của khoản này sau đối soát (ngân hàng chốt lệch ngày). Bỏ trống = theo ngày giao dịch + ngày chốt. */
  statementPeriod?: PeriodKey;
  /** Ngày hạch toán (ngân hàng ghi sổ), có thể sau ngày giao dịch. Chỉ để đối soát / nhận diện trùng. */
  postedDate?: ISODate;
  /** Mã giao dịch / mã tham chiếu ngân hàng nếu có (nhận diện trùng chắc nhất). */
  ref?: string;
  /** Người dùng đã xác nhận khoản này KHÔNG trùng với các khoản này (Giữ cả hai). */
  distinctFrom?: string[];
  /** Đã gộp khoản trùng vào khoản này: giữ bản cũ để hoàn tác. */
  mergeLog?: { dropped: Transaction; prev: Transaction; at: ISODate; relinked?: string[] }[];
  /** Đã đối soát khớp với dòng sao kê (khoá dòng `${kỳ}|${ngày}|${số}|${tên}`). */
  reconciled?: string;
}

export interface Installment {
  id: string;
  name: string;
  accountId: string;
  categoryId: string;
  monthly: number;
  /** Kỳ đầu tiên phải trả. */
  firstPeriod: PeriodKey;
  /** Số kỳ; null nếu chưa rõ (coi như đang chạy). */
  months: number | null;
  /** Số tiền gốc mua trả góp. */
  principal?: number;
  /** Lãi suất %/năm (0 = trả góp 0%). */
  ratePerYear?: number;
  /** Phí chuyển đổi trả góp, tính một lần vào kỳ đầu. */
  fee?: number;
  /** Phần mình chịu (0–1) khi khoản mua có chia tiền: sao kê tính đủ, ngân sách chỉ tính phần này. Bỏ trống = 1. */
  share?: number;
  /**
   * Tiền gốc từng hợp đồng khi gộp nhiều khoản (Đợt 3d.3). Ngân hàng làm tròn từng hợp đồng: các kỳ sau = phần nguyên,
   * kỳ đầu gánh phần lẻ. Tổng các kỳ = đúng tiền gốc. Bỏ trống = chia đều `monthly`.
   */
  parts?: number[];
  /** Số thực tế theo sao kê ngân hàng của từng kỳ (gồm phí nếu có), người dùng nhập khi đối soát. */
  actual?: Record<PeriodKey, number>;
  /** Lịch sử sửa số thực tế (để biết và hoàn tác). */
  actualLog?: { period: PeriodKey; from?: number; to?: number; at: ISODate }[];
}

export interface BudgetLine {
  categoryId: string;
  limit: number;
}

export interface Budget {
  period: PeriodKey;
  income: number;
  lines: BudgetLine[];
}

export interface Settings {
  /** Giao dịch có ngày <= cutoffDay thuộc kỳ trả tháng này; sau đó sang kỳ tháng sau. */
  cutoffDay: number;
  /** Kỳ thẻ người dùng đánh dấu "đã trả hết ở ngân hàng" ('<id thẻ>:<kỳ>'): coi như đã trả đủ. */
  cardSettled?: string[];
  dueDay: number;
  salaryDay: number;
  partnerName: string;
  /** Tiền đang có trong tài khoản, dùng để kiểm tra đủ trả thẻ. */
  cashOnHand: number;
  /** Quỹ tiết kiệm riêng — bản cũ, không còn dùng (tiết kiệm / tiền đệm nằm ở Mục tiêu). */
  savingsFund: number;
  /** Bộ lọc Gmail để tìm email thông báo giao dịch. */
  gmailQuery?: string;
  /** Giới hạn khi quét Gmail: khoảng thời gian, số email, ngân hàng. */
  gmailLimits?: { range: 'since' | 7 | 30 | 90; max: number; banks?: string[] };
  /** Ngày đọc Gmail gần nhất (YYYY-MM-DD), cho lựa chọn "từ lần trước". */
  gmailLastRead?: string;
  /** Cách chia tiền do người dùng tự thêm. */
  splitPresets?: SplitPreset[];
  /** Những người hay chia tiền cùng. */
  people?: Person[];
  /** Đã chuyển các cách chia cố định của bản cũ thành danh sách sửa được. */
  splitV2?: boolean;
  /** Che thông tin cá nhân trước khi gửi AI (mặc định bật). */
  aiRedact?: boolean;
  /** Họ tên / từ riêng cần che, cách nhau bằng dấu phẩy. */
  privacyWords?: string;
  reminders?: Reminders;
  /** Ngày người khác hẹn trả lại tiền cho mình (id người → ngày). */
  promises?: Record<string, ISODate>;
  /** Khoản cố định không đóng (hoặc đã đóng xong) trong tháng: thôi chừa phần còn lại. */
  fixedSkip?: Record<PeriodKey, string[]>;
  /** Đã trả lời "Còn nợ" sau lần trả thẻ ('<thẻ>:<kỳ>:<id lần trả>'): không hỏi lại. */
  stillOwed?: string[];
  /**
   * Khoản chi được người khác cho tiền để trả (id khoản chi → id khoản thu); '' = đã trả lời "Không".
   * Hai giao dịch gốc giữ nguyên, ví / thẻ không đổi; chỉ thôi tính vào ngân sách, chi tiêu, thu nhập.
   */
  covered?: Record<string, string>;
  /** Xác nhận lương theo tháng (YYYY-MM): chưa về (+ ngày dự kiến) / đã nằm trong số dư / không có, lương thực tế. */
  salaryCheck?: Record<PeriodKey, { status?: 'pending' | 'inBalance' | 'none'; date?: ISODate; actual?: number }>;
  /**
   * Nhóm tính năng bật / tắt (Tôi › Cá nhân hoá). Thiếu một nhóm = suy từ dữ liệu đang có.
   * Tắt chỉ ẩn giao diện, không xoá dữ liệu, không đổi cách tính tiền.
   */
  modules?: Partial<Record<ModuleId, boolean>>;
}

export type ModuleId = 'card' | 'installment' | 'split' | 'goals' | 'shared';

/** Khoản lặp lại hàng tháng (tiền nhà, Netflix, lương…): app tự ghi khi tới ngày. */
export interface Recurring {
  id: string;
  merchant: string;
  amount: number;
  categoryId: string;
  accountId: string;
  /** Ngày trong tháng (1–31; tháng ngắn hơn thì lấy ngày cuối tháng). */
  day: number;
  kind?: 'income';
  /** Cách chia (id trong Cài đặt → Cách chia tiền); bỏ trống = mình trả. */
  splitId?: string;
  /** Chia với ai (id người). */
  counterparty?: Counterparty;
  /** Chia với nhiều người (id người). */
  people?: Counterparty[];
  /** Bắt đầu từ ngày này. */
  startDate: ISODate;
  /** Lần gần nhất đã tự ghi. */
  lastDate?: ISODate;
  /** Tạm dừng thì không tự ghi nữa. */
  paused?: boolean;
}

/** Mục tiêu tiết kiệm: du lịch, mua điện thoại… */
export interface Goal {
  id: string;
  name: string;
  icon?: string;
  target: number;
  /** Hạn muốn đạt (để tính mỗi tháng cần để dành bao nhiêu). */
  deadline?: ISODate;
  /** Các lần bỏ tiền vào (số âm = rút ra). `opening` = tiền có từ trước: không tính vào tháng nào. */
  deposits: GoalDeposit[];
  /** Lịch góp mỗi tháng (TASK-0024). `onSalary` = góp đúng ngày lương, bỏ qua `day`. Bỏ trống = chưa có lịch: không đoán ngày đạt. */
  plan?: { amount: number; day: number; from: ISODate; onSalary?: boolean };
  /** Góp thêm dự kiến, một lần (thưởng, tiền dư…). Chưa góp thật. */
  extras?: { date: ISODate; amount: number }[];
  /** Kỳ góp người dùng đã đồng ý góp ít đi: ngày → số bớt. Không tự góp bù. */
  less?: Record<ISODate, number>;
  /** Lịch góp nằm trong ngân sách Để dành hay là khoản riêng. Bỏ trống = chưa chọn. */
  link?: 'inBudget' | 'separate';
  /** Có thể nhường một kỳ góp khi cần. Bỏ trống = khoá, app không đề xuất động tới. */
  flexible?: boolean;
  pinned?: boolean;
  /** Thứ tự ưu tiên, nhỏ trước. */
  rank?: number;
}

export interface GoalDeposit {
  date: ISODate;
  amount: number;
  opening?: boolean;
  /** Tiền đang ở đâu (P0-09): id ví / tài khoản, hoặc 'out' = ngoài các ví app đang cộng. Bỏ trống = chưa rõ. Số âm: rút từ đâu. */
  at?: string;
  /** `at: 'out'`: giao dịch đã trừ ví cho lần góp này, do người dùng chọn. */
  txId?: string;
}

/** Nhắc nhở / thông báo (lưu theo dữ liệu, đồng bộ cùng sao lưu). */
export interface Reminders {
  /** Nhắc ghi chi tiêu mỗi tối (giờ 0–23); bỏ trống = tắt. */
  dailyHour?: number;
  /** Nhắc trước hạn trả thẻ bao nhiêu ngày; bỏ trống = tắt. */
  cardDays?: number;
  /** Báo khi danh mục / tổng ngân sách chạm ngưỡng %; bỏ trống = tắt. */
  budgetPct?: number;
}

export interface AppData {
  version: 1;
  /** Thời điểm sửa gần nhất (ms), dùng khi đồng bộ Google Drive. */
  updatedAt?: number;
  /** Người mới mở app lần đầu, chưa qua bước cài đặt ban đầu. */
  setupPending?: boolean;
  settings: Settings;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  installments: Installment[];
  budgets: Budget[];
  recurring?: Recurring[];
  goals?: Goal[];
  /** Các lần Cập nhật nhanh (TASK-0023), mới nhất đầu tiên. */
  reviews?: Review[];
  /** Cách chia lương đã xác nhận theo từng kỳ (TASK-0026). Chỉ là kế hoạch: không tạo giao dịch, không đổi số dư. */
  salaryPlans?: SalaryPlan[];
}

export interface SalaryPlan {
  /** Tháng của ngày lương. */
  period: PeriodKey;
  date: ISODate;
  /** Ngày lương kế tiếp (không gồm). */
  to: ISODate;
  pay: number;
  must: number;
  want: number;
  ts: number;
}

/** Số thực tế người dùng nhập để so (mục tiêu, công nợ). Không sửa mục tiêu / nợ; `app` = số app tính lúc đó. */
export interface FigureCheck {
  kind: 'goal' | 'owed' | 'owe';
  ref: string;
  amount: number;
  app: number;
}

/** Một lượt Cập nhật nhanh, đủ để hoàn tác. */
export interface Review {
  id: string;
  date: ISODate;
  ts: number;
  marks: { accountId: string; markId: string }[];
  /** `markId` (P0-11) = mốc còn phải trả. Lượt cũ có `was` / `now`: app từng tự ghi phần chênh thành trả ngoài app. */
  cards: { accountId: string; period: PeriodKey; markId?: string; was?: { confirmed?: number; outside?: number }; now?: { confirmed?: number; outside?: number } }[];
  checks: FigureCheck[];
}
