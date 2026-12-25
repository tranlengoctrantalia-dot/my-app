/**
 * ===================== CÂU CHỮ TRONG APP =====================
 * Sửa chữ ở file này rồi build lại app (npm run build) là xong.
 *
 * Cách sửa:
 *  - Chỉ sửa phần chữ nằm trong dấu nháy '...'. Không đổi tên bên trái dấu hai chấm.
 *  - Trong chữ có dấu nháy đơn ' thì viết là \'  (vd. 'Bấm \'Lưu\'').
 *  - {ten} là chỗ app tự điền (số tiền, ngày, tên…): giữ nguyên chữ trong ngoặc nhọn,
 *    nhưng đổi vị trí trong câu thì được. Vd. 'Trả thẻ {date}' → 'Hạn trả thẻ: {date}'.
 *  - **chữ** = in đậm.
 *  - Dòng bắt đầu bằng // hoặc /* là ghi chú cho biết chữ nằm ở đâu trên màn hình, app không hiện.
 * ==============================================================
 */
export const L = {
  /* ============ CHỮ DÙNG CHUNG ============ */
  /* Chữ dùng chung ở nhiều chỗ */
  common: {
    info: 'Giải thích',
    // Nút chung
    close: 'Đóng',
    done: 'Xong',
    back: 'Quay lại',
    loading: 'Đang tải…',
    // Đơn vị tiền, hiện sau ô nhập tiền
    currency: 'đ',
    // Nút chuyển kỳ (tháng) trước / sau
    prevPeriod: 'Kỳ trước',
    nextPeriod: 'Kỳ sau',
  },

  /* ============ THANH DƯỚI, THANH TRÊN, TÊN MÀN HÌNH ============ */
  /* Thanh điều hướng + thanh trên cùng */
  nav: {
    // Tên app cạnh logo (màn hình rộng)
    brand: 'Ví Gọn',
    // Tên đọc cho thanh điều hướng (trình đọc màn hình)
    navAria: 'Điều hướng chính',
    // Các ô ở thanh dưới
    tabs: {
      home: 'Hôm nay',
      tx: 'Sổ chi',
      budget: 'Kế hoạch',
      card: 'Thẻ',
      split: 'Chia tiền',
      report: 'Báo cáo',
      // Giao diện 2.0
      money: 'Tiền',
      explore: 'Khám phá',
    },
    // Nút + to ở giữa thanh dưới
    add: 'Thêm khoản chi',
    // Tiêu đề trên cùng của từng màn hình
    titles: {
      tx: 'Sổ chi',
      card: 'Thẻ',
      budget: 'Kế hoạch',
      me: 'Tôi',
      split: 'Chia tiền & vay nợ',
      settings: 'Cài đặt',
      shared: 'Sổ chung',
      report: 'Báo cáo',
      money: 'Tiền',
      explore: 'Khám phá',
    },
    // Các nút tròn góc trên
    account: 'Tôi',
    ai: 'Hỏi AI',
    darkMode: 'Nền tối',
    shared: 'Sổ chung',
    settings: 'Cài đặt',
  },

  /* ============ TRANG HÔM NAY (TASK-0021 Đợt 3a) ============ */
  today: {
    title: 'Có thể chi hôm nay',
    cash: 'Tiền đang có',
    eom: 'Dự kiến cuối tháng',
    // Đợt 3d.5 B-3: ba câu hỏi riêng.
    budgetLeft: 'Ngân sách còn',
    budgetNone: 'Chưa đặt',
    budgetOver: 'Lố {amount}',
    room: 'Tiêu thêm được',
    quickAdd: 'Ghi nhanh',
    canBuy: 'Mua được không?',
    balance: 'Xem cách cân đối',
    balanceToday: 'Thiếu hôm nay {amount} · xem cách cân đối',
    balanceSoon: 'Sắp thiếu {amount} ngày {date}',
    balanceBudget: 'Hết ngân sách ăn tiêu tháng này',
    balanceCash: 'Tiền chưa đủ khoản bắt buộc · cần cân đối {amount}',
    todo: 'Cần xử lý',
    more: 'Xem thêm {n}',
    less: 'Thu gọn',
    budget: 'Ngân sách tháng {m}',
    budgetSee: 'Xem',
    budgetEmpty: 'Chưa đặt ngân sách tháng này',
    budgetSet: 'Đặt ngân sách',
    pin: 'Ghim',
    pinTitle: 'Ghim danh mục',
    pinInfo: 'Chọn tối đa 4 danh mục ăn tiêu hiện ở trang Hôm nay. Chưa chọn thì app lấy 4 mục có ngân sách lớn nhất.',
    left: 'Còn {amount}',
    over: 'Vượt {amount}',
    perDay: '{amount}/ngày',
    recent: 'Gần đây',
    seeAll: 'Sổ chi',
    todos: {
      overdue: '{card} quá hạn {amount}',
      overdueShort: 'Còn thiếu {amount} để thanh toán',
      overdueDue: 'Hạn {date}',
      overdueMany: '{n} kỳ quá hạn · chọn kỳ khi trả',
      pay: 'Trả',
      check: 'Kiểm tra',
      see: 'Xem',
      short: 'Thiếu {amount} ngày {date}',
      salary: 'Chưa xác nhận lương tháng {m}',
      salaryPart: 'Lương tháng {m} mới ghi {got}',
      salaryLate: 'Lương tháng {m} chưa về như hẹn',
      salaryUnknown: 'Lương tháng {m} chưa về · chưa rõ ngày',
      salarySub: 'Dự kiến {amount} · ngày {date}',
      statement: 'Sao kê chưa xác nhận',
      late: '{person} trễ hẹn trả {amount}',
      lateSub: 'Hẹn {date}',
      saving: 'Chưa đủ để dành {amount}',
      remind: 'Hôm nay chưa ghi chi tiêu',
      recap: 'Tổng kết {month} đã có',
      odd: '{n} khoản cần xem lại',
    },
    eomSheet: {
      title: 'Dự kiến cuối tháng',
      info: 'Tiền hiện có + thu nhập dự kiến − các khoản phải trả tới cuối tháng − ngân sách ăn tiêu còn lại (coi như sẽ tiêu hết). Không tính: kỳ thẻ đến hạn tháng sau, tiền người khác hẹn trả, lương đã qua ngày mà chưa xác nhận. Chỉ khoản thu thuộc danh mục Lương mới tính là lương.',
      cash: 'Tiền hiện có',
      setAway: 'Đã cất vào mục tiêu',
      income: 'Thu nhập dự kiến',
      fixed: 'Chi cố định chưa trả',
      cards: 'Thẻ đến hạn trong tháng',
      cardDue: '{card} · hạn {date}',
      cardOverdue: '{card} · quá hạn {date}',
      saving: 'Để dành',
      other: 'Khoản khác',
      flex: 'Chi tiêu dự kiến',
      flexInfo: 'Phần ngân sách ăn tiêu còn lại của tháng, coi như sẽ tiêu hết.',
      total: 'Cuối tháng',
      nextDue: 'Thẻ đến hạn tháng sau',
      nextDueInfo: 'Khoản quẹt thẻ sau ngày chốt và các kỳ trả góp sẽ ra khỏi tài khoản vào tháng sau, nên chưa trừ vào cuối tháng này. Số này để bạn biết trước, không cộng trùng.',
      salaryIf: 'Nếu nhận thêm lương {amount}',
      salaryState: 'Lương tháng {m}',
      salaryChange: 'Đổi',
      // Đợt 3d.2: tiền để riêng / chưa về, hiện cho biết, không cộng vào cuối tháng.
      asideTitle: 'Chưa tính vào',
      asideInfo: 'Quỹ đã để riêng: không cộng vào tiền hiện có hay cuối tháng.',
      fund: 'Quỹ dự phòng (để riêng)',
      // Đợt 3d.5: thay "Nếu thu hồi đủ" bằng hai danh sách, từng khoản có ngày · thẻ · kỳ · trạng thái.
      refundWallet: 'Hoàn tiền đã duyệt về ví',
      refundCard: 'Giảm tiền trả thẻ (hoàn đã duyệt)',
      refundCardInfo: 'Hoàn tiền về thẻ không vào ví: làm giảm số phải trả của kỳ thẻ đến hạn trong tháng.',
      backWallet: 'Tiền có thể về ví',
      backWalletInfo: 'Tiền người khác còn nợ mình và tiền hoàn về ví / tài khoản. Chỉ hoàn tiền Đã duyệt, có ngày dự kiến chưa qua mới tính vào cuối tháng. Tiền ứng hộ, Chờ hoàn, chưa rõ ngày, đã quá hẹn: không cộng.',
      backCard: 'Dự kiến giảm tiền trả thẻ',
      backCardInfo: 'Hoàn tiền về thẻ không vào ví: làm giảm số phải trả của kỳ thẻ bị trừ. Kỳ "Ước tính" là app đoán theo ngày dự kiến hoàn, chọn lại ở khoản hoàn nếu ngân hàng trừ kỳ khác. Kỳ đã có số ngân hàng: mở khoản hoàn, chọn sao kê đã trừ hay chưa; chưa chọn thì giữ nguyên số ngân hàng, không trừ thêm.',
      backCardLine: '{card} · kỳ {period} · hạn {date}',
      backCardNoPeriod: '{card} · chưa rõ kỳ',
      backEstimated: 'Ước tính',
      backSt: {
        requested: 'Chờ hoàn · chưa tính',
        counted: 'Đã duyệt · đã tính',
        countedOn: 'Đã duyệt · về {date} · đã tính',
        countedPart: 'Đã duyệt · tính {amount}',
        undated: 'Chưa rõ ngày về',
        late: 'Đã quá hẹn',
        promised: 'Hẹn {date} · chưa tính',
        inBank: 'Sao kê đã gồm',
        unsure: 'Chưa rõ sao kê đã trừ chưa · chưa tính',
        check: 'Cần kiểm tra lại kỳ · chưa tính',
        recheck: 'Mất khớp sao kê · cần xác nhận lại kỳ',
      },
      shortNow: 'Thiếu ngay hôm nay {amount}',
      shortLater: 'Dự kiến thiếu {amount} ngày {date}',
      shortTemp: 'Thiếu tạm do chờ thu hồi',
      shortTempInfo: 'Tiền ứng hộ {amount} đã hẹn trả trước ngày {date}, đủ bù phần thiếu.',
      shortUndated: 'Chưa rõ ngày thu về',
      shortUndatedInfo: 'Thu hồi đủ {amount} thì bù được, nhưng chưa có ngày hẹn trước {date}. App vẫn coi là thiếu. Nhập ngày hẹn trả / ngày dự kiến của khoản hoàn đã duyệt để app tính lại.',
      shortLate: 'Hoàn tiền quá ngày dự kiến',
      shortLateInfo: 'Chỉ đủ bù nếu tính cả {amount} đã quá ngày hẹn / ngày dự kiến hoàn mà chưa về. App không coi khoản này là chắc chắn: hỏi lại người nợ / nơi bán / ngân hàng, hoặc sửa ngày.',
      shortReview: 'Có khoản hoàn cần kiểm tra',
      shortReviewInfo: 'Có {amount} hoàn tiền cần kiểm tra lại kỳ hoặc sao kê. App chưa tính. Mở khoản hoàn để trả lời thì app tính lại.',
      shortAfter: 'Thu hồi về sau ngày thiếu',
      shortAfterInfo: 'Thu hồi đủ thì bù được, nhưng {items}. Ngày {date} vẫn thiếu: cần nguồn khác hoặc hẹn trả sớm hơn.',
      shortAfterOwed: 'tiền ứng hộ {amount} hẹn trả từ ngày {from}',
      shortAfterRefund: 'hoàn tiền đã duyệt {amount} về sau ngày thiếu',
      shortRequested: 'Chờ hoàn {amount} chưa được duyệt: không tính là nguồn bù.',
      shortNone: 'Vẫn thiếu dù thu hồi đủ',
      shortNoneInfo: 'Kể cả thu hết tiền ứng hộ {owed} và hoàn tiền đã duyệt {refund} vẫn không đủ.',
      shortSaving: 'Do khoản để dành, dời được',
      shortSavingInfo: 'Khoản bắt buộc vẫn đủ; chỉ thiếu khi tính cả để dành. Dời hoặc giảm khoản để dành là hết thiếu. Thử ở Xem cách cân đối.',
      shortGap: 'Số thiếu ngày {date} chỉ tính khoản bắt buộc, chưa tính {items}. Tính cả thì cuối tháng {total}.',
      shortGapItem: '{name} {amount} ({date})',
    },
    /** Hỏi lương khi đã qua ngày lương mà chưa thấy khoản thu thuộc danh mục Lương. */
    salary: {
      title: 'Bạn đã nhận lương tháng {m} chưa?',
      got: 'Đã ghi {got} · còn {rest}',
      actual: 'Lương thực tế tháng này',
      actualInfo: 'Khác số ở Ngân sách (tăng ca, nghỉ phép…) thì sửa ở đây. Chỉ áp cho tháng này.',
      restPending: 'Phần còn lại chưa nhận',
      noMore: 'Không nhận thêm tháng này',
      noMoreSub: 'Coi lương tháng này là {amount}',
      when: 'Dự kiến nhận ngày',
      whenSave: 'Lưu ngày',
      whenUnknown: 'Chưa rõ ngày',
      pendingOn: 'Chưa nhận · dự kiến {date}',
      pendingUnknown: 'Chưa nhận · chưa rõ ngày',
      info: 'Chỉ khoản thu thuộc danh mục Lương mới được tính là đã nhận lương. Thưởng, thu khác, tiền người khác trả lại, hoàn tiền không tính.',
      expected: 'Lương đặt ở Ngân sách: {amount} · ngày {date}',
      record: 'Đã nhận, chưa ghi giao dịch',
      recordSub: 'Mở form ghi thu, điền sẵn {amount}',
      inBalance: 'Đã nhận, số dư đã gồm lương',
      inBalanceSub: 'Không cộng thêm vào dự báo',
      pending: 'Chưa nhận',
      pendingSub: 'Chọn ngày dự kiến, hoặc chưa rõ ngày',
      none: 'Tháng này không có lương',
      noneSub: 'Không cộng, không hỏi lại tháng này',
      reset: 'Hỏi lại',
      merchant: 'Lương tháng {m}',
      unconfirmed: 'Chưa xác nhận',
      tagNoSalary: 'Chưa gồm lương',
    },
  },

  keypad: {
    title: 'Bàn phím số',
    amount: 'Số tiền',
    system: 'Bàn phím máy',
    close: 'Đóng',
    back: 'Xoá',
  },

  /* Ghi nhanh (TASK-0021 Đợt 3b) */
  quick: {
    other: 'Khác',
    more: 'Thêm chi tiết',
    /** Gợi ý dưới "Thêm chi tiết": chỉ kể phần đang bật (Chia tiền / Trả góp tắt thì không nhắc). */
    moreSub: { split: 'Chia tiền', inst: 'Trả góp', note: 'Ghi chú', repeat: 'Lặp lại' },
    allCats: 'Thêm',
    fewerCats: 'Thu gọn',
    saveLeft: 'Lưu · {cat} còn {amount}',
    saveOver: 'Lưu · {cat} vượt {amount}',
    saved: 'Đã lưu {amount}',
    savedLeft: 'Đã lưu · {cat} còn {amount}',
    undo: 'Hoàn tác',
    again: 'Ghi tiếp',
    undone: 'Đã hoàn tác',
    loan: 'Cho vay / Đi vay',
  },

  /* Mua được không? (TASK-0021 Đợt 3b) — chỉ giả lập, không lưu */
  buy: {
    title: 'Mua được không?',
    info: 'App thử thêm khoản này vào dòng tiền, ngân sách, hạn mức chi tự đặt và hạn mức khả dụng ước tính của thẻ rồi so trước / sau. Không lưu gì. Trả bằng ví / tài khoản: phải đủ số dư ở đúng nguồn đã chọn cho cả khoản, kể cả phần ứng hộ; app không tự lấy ví khác hay tiền mục tiêu để bù. Hạn mức khả dụng trừ đủ tổng số tiền giao dịch (trả góp: cả gốc; quẹt hộ: cả phần người khác). Dự báo đi tới hết kỳ trả cuối (trả góp: hết các kỳ), gồm lương và chi cố định theo ngân sách từng tháng. Trả bằng thẻ: tiền ra khỏi tài khoản vào ngày đến hạn, nên số dư cuối tháng này chưa trừ mà khoản đến hạn tháng sau tăng. Ngân sách còn = phần ngân sách tháng chưa dùng; Số dư cuối tháng = tiền dự kiến còn lại sau mọi khoản. Hoàn tiền đang chờ và tiền người khác hẹn trả không được tính.',
    category: 'Danh mục',
    payWith: 'Trả bằng',
    mine: 'Phần mình chịu',
    mineAll: 'Mình trả hết',
    mineHalf: 'Một nửa',
    mineCustom: 'Tự nhập',
    once: 'Một lần',
    months: '{n} tháng',
    enter: 'Nhập số tiền để xem',
    ok: 'Mua được',
    consider: 'Cân nhắc',
    no: 'Chưa nên mua',
    okLine: 'Sau khi mua, hôm nay còn chi được {amount}.',
    cardLine: 'Tiền ra khỏi tài khoản ngày {date} (hạn kỳ sao kê).',
    shortLine: 'Mua xong sẽ thiếu {amount} ngày {date} ({cause}).',
    shortWorseLine: 'Dự kiến thiếu {first} vào {date} dù chưa mua khoản này. Mua thêm → thiếu nhiều nhất {after} ({worstDate}).',
    shortSameLine: 'Dự kiến thiếu {first} vào {date} dù chưa mua khoản này (nhiều nhất {amount} ngày {worstDate}). Cần cân đối trước khi mua thêm.',
    shortWorseToday: 'Hôm nay đã thiếu {first} dù chưa mua khoản này. Mua thêm → thiếu nhiều nhất {after} ({worstDate}).',
    shortSameToday: 'Hôm nay đã thiếu {first} dù chưa mua khoản này (nhiều nhất {amount} ngày {worstDate}). Cần cân đối trước khi mua thêm.',
    limitLine: 'Vượt hạn mức khả dụng ước tính của {card} {amount} (còn {left}).',
    rowLimit: 'Hạn mức khả dụng ước tính',
    addedInst: 'Nghĩa vụ thêm {amount}/tháng × {n} kỳ ({from} → {to})',
    addedCard: 'Nghĩa vụ thêm {amount} vào hạn thẻ {date}',
    addedCash: 'Trừ ngay {amount} khỏi tiền hiện có',
    more: 'Xem phân tích chi tiết',
    keyWorst: 'Thiếu nhiều nhất',
    keyNext: 'Thẻ đến hạn tháng sau',
    worstLine: 'Thiếu nhiều nhất {amount} ngày {date} ({cause}).',
    instShortLine: 'Không đủ trả hết {n} kỳ góp: thiếu {amount} ngày {date} ({cause}).',
    causeFlex: 'chi ăn tiêu theo ngân sách',
    causeInst: 'trả góp {card}',
    cardShift: 'Cuối tháng chưa trừ {amount}: tiền thẻ ra ngày {date}, cộng vào khoản đến hạn tháng sau.',
    pace: 'Tham khảo: {cat} hôm nay bình quân {allowance}, khoản này vượt {over}.',
    capLine: 'Vượt hạn mức chi tự đặt {card} {amount}.',
    catLine: 'Vượt ngân sách {cat} {amount}.',
    flexLine: 'Vượt ngân sách ăn tiêu tháng này {amount}.',
    savingLine: 'Đủ tiền khoản bắt buộc, nhưng chưa đủ để dành {amount}.',
    // Nguồn trả không đủ / lấn tiền mục tiêu (P0-10)
    sourceLine: '{name} thiếu {amount} (đang có {left}).',
    lockLine: 'Lấn {amount} tiền của {goals} đang khoá. App không tự lấy.',
    goalLine: 'Cần đánh đổi {amount} tiền mục tiêu đang giữ. App không tự lấy.',
    srcUnknownLine: 'Chưa nhập số dư {name} nên chưa biết có đủ trả không.',
    gapSplit: 'Đã thiếu sẵn {had}, mua thêm thì thiếu thêm {added}.',
    shortByGoal: 'Thiếu vì đang giữ tiền mục tiêu. App không tự lấy phần này để bù.',
    switchTo: 'Trả bằng {name}',
    rowSource: 'Số dư {name}',
    // Tiền mục tiêu chưa rõ nơi giữ làm đổi kết luận (P0-09)
    verifyLine: 'Chưa kết luận được: chưa rõ tiền của {goals} đang ở đâu. Vào Mục tiêu để xác minh.',
    ifOut: 'Nếu đã ra khỏi ví (giữ {amount})',
    ifHeld: 'Nếu còn trong ví (giữ {amount})',
    promised: 'Nếu người đã hẹn trả lại tiền trả đúng hẹn thì đủ.',
    noSalary: 'Chưa gồm lương tháng {m} (chưa xác nhận).',
    before: 'Trước',
    after: 'Sau',
    rowSpend: 'Có thể chi hôm nay',
    rowCat: 'Ngân sách {cat}',
    rowFlex: 'Ngân sách ăn tiêu',
    rowCap: 'Hạn mức chi {card}',
    rowFirst: 'Thiếu lần đầu',
    rowWorst: 'Thiếu nhiều nhất',
    rowEom: 'Số dư dự kiến cuối tháng',
    rowNext: 'Thẻ đến hạn tháng sau',
    none: '—',
    monthly: 'Trả góp từng tháng',
    monthlyRow: 'Hạn {date}',
    colInst: 'Góp',
    colRoom: 'Ngân sách còn',
    colEnd: 'Số dư cuối tháng',
    record: 'Ghi khoản này',
    see: 'Xem kết quả',
  },

  /* Trang Hôm nay 2.0 (TASK-0026) */
  home2: {
    until: 'Tiêu được tới ngày lương {date}',
    untilSub: 'Còn {days} ngày · khoảng {perDay}/ngày',
    untilShort: 'Thiếu {amount} tới ngày lương',
    untilShortLate: 'Có lương vẫn thiếu {amount} trả thẻ',
    how: 'Xem cách tính',
    byDay: 'Xem theo ngày',
    balance: 'Xem cách cân đối',
    untilTitle: 'Tới ngày lương {date}',
    untilInfo: 'Chỉ dùng tiền đang có thật: lương sắp tới, tiền người khác nợ và hoàn tiền đang chờ không được cộng. Chỉ trừ khoản phải trả trước ngày lương và tiền đang giữ cho mục tiêu. Khoản tới hạn sau đó, và chi cố định chưa đặt ngày của tháng sau, trả bằng lương; lương không đủ thì app giữ lại phần thiếu.',
    room: 'Tiêu thêm được',
    assumed: 'giả định ngày',
    result: 'Tiêu được tới ngày lương',
    short: 'Thiếu tới ngày lương',
    shortLate: 'Có lương vẫn thiếu',
    lateNeed: 'Giữ lại vì lương không đủ trả',
    eom: 'Cuối tháng',
    goalNext: 'Kỳ tới {amount} · {date}',
    goalTarget: 'Đích {amount}',
    dueToday: '{card} đến hạn hôm nay',
    due: '{card} đến hạn {date}',
    dueSub: 'Còn phải trả {amount}',
    confirmAsk: '{n} khoản cần xác nhận',
    confirmSub: 'Số dư: {names}',
    confirmAct: 'Cập nhật',
    split: 'Chia lương tháng {m}',
    splitSub: 'Dự kiến {amount} · {date}',
    splitGot: 'Đã nhận {amount}',
    splitAct: 'Chia',
    splitInfo: 'Đề xuất theo thẻ, trả góp, chi cố định, để dành và lịch góp mục tiêu tới trước ngày lương sau. Lưu chỉ là kế hoạch: không tạo giao dịch, không đổi số dư hay lịch góp. Lịch thật = các khoản phải trả và kỳ góp app đang chừa; Tiêu được, Kế hoạch và Mua được không luôn tính theo lịch thật. Muốn góp khác thì sửa lịch ở mục tiêu hoặc ngân sách Để dành.',
    notYet: 'Lương chưa về · dự kiến {date}',
    pay: 'Lương thực nhận',
    must: 'Khoản phải trả',
    want: 'Để dành và mục tiêu',
    paid: 'Đã trả từ ngày lương',
    saved: 'Đã góp từ ngày lương',
    living: 'Còn để sinh hoạt',
    livingShort: 'Thiếu để giữ kế hoạch',
    save: 'Lưu kế hoạch',
    drop: 'Bỏ kế hoạch',
    planRow: 'Sinh hoạt theo kế hoạch lương',
    planOff: 'Khác lịch thật',
    real: 'Lịch thật {amount}',
    planMore: 'kế hoạch nhiều hơn {amount}',
    planLess: 'kế hoạch ít hơn {amount}',
    useReal: 'Theo lịch',
    end: 'Cuối kỳ có thể dư {amount}',
    endInfo: 'Tiền tiêu được tới ngày lương, trừ ngân sách ăn tiêu còn lại tới hôm đó. App không tự chuyển tiền: chọn góp thì vẫn phải xác nhận ở bước sau.',
    endGive: 'Góp vào {goal}',
    endGoal: '{goal} đạt {from} → {to}',
    keep: 'Giữ lại',
  },

  /* Tab Tiền, Khám phá (TASK-0025) */
  moneyTab: {
    transfer: 'Chuyển tiền',
    cards: 'Thẻ phải trả',
    cardsInfo: 'Mỗi dòng là một kỳ thẻ còn phải trả, kèm hạn. Đang quẹt = kỳ chưa chốt, số còn đổi. Số lớn là phần còn phải trả, đã trừ phần đã thanh toán.',
    due: 'Hạn {date}',
    late: 'Quá hạn {date}',
    running: 'đang quẹt',
    paid: 'Đã trả {amount}',
    afterCards: 'Sau khi chừa tiền thẻ',
    cardInst: 'Thẻ & Trả góp',
    refunds: 'Hoàn tiền',
    refundsSub: 'Đang chờ {amount}',
    refundExpect: 'Dự kiến {date}',
    refundLate: 'Quá ngày dự kiến {date}',
  },
  explore: {
    over: 'Đang vượt ngân sách',
    overSub: '{spent} / {limit}',
  },

  /* Mua được không? bản 2.0 (TASK-0022 22A) */
  buy2: {
    price: 'Giá món đồ',
    canSpend: 'Tiêu được tới ngày lương {date}: {amount}',
    overUntil: 'Vượt {amount} so với tiêu được tới ngày lương {date}: phải chờ lương về mới đủ.',
    enter: 'Nhập giá để xem kế hoạch thay đổi thế nào.',
    tryCard: 'Nhập giá để thử thẻ',
    tryCardHint: 'Kiểm tra cả hạn mức và tiền trả thẻ.',
    more: 'Thêm',
    options: 'Tuỳ chọn',
    inst: 'Trả góp',
    mine: 'mình chịu {amount}',
    due: 'Trả thẻ {date}',
    million: '{n} triệu',
    overLimit: 'Vượt hạn mức thẻ',
    unsure: 'Chưa kết luận được',
    askLink: 'Tiền góp {goal} lấy từ đâu?',
    trade: 'Cần đánh đổi',
    cut: 'Cần giảm chi {amount} trước {date} để giữ kế hoạch.',
    maxKeep: 'Mua tối đa {amount} thì giữ nguyên kế hoạch.',
    goalsKept: 'Mục tiêu vẫn đúng hẹn.',
    delayed: 'Lùi mục tiêu',
    delayReach: '{goal}: đạt {from} → {to}',
    delayLess: 'Kỳ {date} góp {before} → {after}.',
    tryMove: 'Thử dời mục tiêu',
    change: 'Đổi phương án',
    how: 'Xem cách tính',
    howTitle: 'Cách tính',
    howInfo: 'Tính tới hết {month}. Lương, chi cố định và ăn tiêu theo ngân sách là dự kiến. Hoàn tiền đang chờ và tiền người khác nợ không được cộng. Tiền mục tiêu đang giữ đã trừ khỏi tiền ban đầu.',
    lowest: 'Còn lại ít nhất',
    start: 'Tiền ban đầu, sau khi mua',
    left: 'còn {amount}',
    goalFlow: 'Góp {goal}',
    moveTitle: 'Chọn kỳ góp muốn dời',
    moveInfo: 'Chỉ giảm một kỳ góp. Các kỳ sau giữ mức cũ, không tự góp bù. App không tự chọn mục tiêu nào.',
    noTurn: 'Không có kỳ góp trước {date}',
    tooSmall: 'Chỉ góp {max}, chưa đủ bù',
    stillShort: 'Góp ít đi vẫn thiếu',
    reach: 'đạt {date}',
    keep: 'Giữ mục tiêu, giảm chi {amount}',
    confirmTitle: 'Dời kỳ góp {goal}?',
    turn: 'Kỳ góp {date}',
    reachRow: 'Ngày đạt',
    keepPlan: 'Giữ lịch góp',
    confirm: 'Dời kỳ góp',
    doneBoth: 'Đã ghi và dời kỳ góp',
  },

  /* Xem cách cân đối (khi Có thể chi hôm nay = 0) */
  /* Dự báo dòng tiền nhiều tháng + thử cân đối (TASK-0021 Đợt 3c) */
  /* Dòng tiền dạng sổ */
  flow: {
    title: 'Dòng tiền',
    info: 'Mỗi dòng một khoản, cột cuối là tiền còn lại sau khoản đó. Chạm một dòng để xử lý. Ước tính: chưa có ngày trả, hoặc kỳ thẻ còn đang quẹt. Để dành và ăn tiêu lấy theo Ngân sách, trừ ở cuối. Tiền người khác nợ và hoàn tiền chưa duyệt không tính.',
    short: 'Thiếu {amount}',
    ok: 'Đủ tiền tới {date}',
    many: '{n} khoản',
    colDate: 'Ngày',
    colName: 'Khoản',
    colAmount: 'Tiền',
    colLeft: 'Còn lại',
    now: 'Đang có',
    away: 'Tiền mục tiêu',
    estimate: 'ước tính',
    saving: 'Để dành, góp quỹ',
    flex: 'Ăn tiêu dự tính',
    more: 'Xem tháng {m}',
    paid: 'Đã trả rồi',
    day: 'Đổi ngày',
    fix: 'Sửa số',
    skipped: '{name}: xong tháng này',
    limitTitle: '{name} tháng {m}',
    limit: 'Số tiền',
    limitSave: 'Lưu',
  },

  /* Hỏi đúng lúc: hết nợ thẻ chưa, đã đóng khoản cố định chưa */
  asks: {
    answer: 'Trả lời',
    settledTodo: 'Đã trả hết {card} kỳ {date} chưa?',
    settledTodoSub: 'App tính còn {amount}',
    settledTitle: '{card} · hạn {date}',
    settledInfo: 'App tính số phải trả từ giao dịch đã ghi nên có thể lệch với ngân hàng. Bấm Hết rồi khi ngân hàng báo kỳ này không còn nợ: kỳ này về 0, ví và giao dịch giữ nguyên, phần lệch vẫn lưu ở Chi tiết thẻ và bỏ được.',
    settledAsk: 'Ngân hàng báo hết nợ kỳ này chưa?',
    total: 'App tính phải trả',
    paid: 'Đã trả',
    left: 'App tính còn',
    settledYes: 'Hết rồi',
    settledNo: 'Còn nợ',
    fixedTodo: 'Đã đóng {name} tháng {m} chưa?',
    fixedTitle: '{name} tháng {m}',
    fixedInfo: 'Đã đóng: ghi một khoản chi và trừ ví. Không đóng: app thôi chừa tiền tháng này, hoàn tác ở Dòng tiền.',
    fixedAmount: 'Số tiền',
    fixedFrom: 'Từ',
    fixedDate: 'Ngày',
    fixedYes: 'Đã đóng',
    fixedNo: 'Tháng này không đóng',
    coverTodo: 'Có người cho tiền đóng khoản này?',
    coverTitle: 'Có người cho tiền đóng khoản này?',
    coverInfo: 'Có: không tính vào ngân sách và thu nhập của bạn. Ví và giao dịch giữ nguyên. Đổi lại ở Ngân sách, cuối danh sách của mục đó.',
    coverIn: '{date} · {name}',
    coverYes: 'Có',
    coverNo: 'Không, tiền của mình',
  },

  fc: {
    title: 'Dòng tiền các tháng',
    info: 'Tháng này bắt đầu từ tiền thật đang có. Các tháng sau là dự kiến: lương và chi cố định theo Ngân sách từng tháng, đúng ngày; ăn tiêu theo ngân sách (tính hết vào cuối tháng); trả góp đúng hạn kỳ thẻ. Số dư cuối tháng chuyển sang đầu tháng sau. Hoàn tiền đang chờ và tiền người khác nợ không được cộng.',
    open: 'Xem dòng tiền các tháng',
    now: '{month} · đang chạy',
    later: '{month} · dự kiến',
    start: 'Đầu tháng',
    startNow: 'Tiền hiện có',
    income: 'Thu',
    fixed: 'Chi cố định',
    cards: 'Thẻ và trả góp',
    saving: 'Để dành',
    flex: 'Ăn tiêu theo ngân sách',
    end: 'Cuối tháng',
    items: 'Từng khoản',
    actual: 'thật',
    expected: 'dự kiến',
    assumed: 'giả định ngày',
    shortToday: 'Thiếu hôm nay',
    shortFirst: 'Thiếu lần đầu',
    shortWorst: 'Thiếu nhiều nhất',
    noShort: 'Không thiếu khoản bắt buộc',
    assumedNote: 'Giả định: {names} chưa có ngày trả, đang tính trả hôm nay (tháng sau: ngay sau ngày lương).',
    setDay: 'Đặt ngày',
    simTitle: 'Thử cân đối',
    simInfo: 'Bật thử từng phương án để xem còn thiếu bao nhiêu. Khoản chưa có ngày phải chọn ngày mới tính. Hoàn về thẻ chỉ giảm số phải trả kỳ thẻ đó, không cộng tiền ví. Hoàn đã duyệt có ngày đã nằm sẵn trong dự báo. Chỉ mô phỏng, không ghi giao dịch, không đổi kết luận chính.',
    simSalary: 'Nếu nhận lương ngày {date}',
    simSalaryToday: 'Nếu nhận lương hôm nay',
    simSalaryDate: 'Ngày nhận lương (thử)',
    simOwedOne: '{name} trả nợ · {when}',
    simRefundWallet: 'Hoàn {name} về ví · {when}',
    simRefundCard: 'Hoàn {name} · giảm tiền trả thẻ {card} · {when}',
    simToday: 'hôm nay',
    simUndated: 'chưa rõ ngày về',
    simLate: 'đã quá hẹn',
    simNeedDate: 'Chưa có ngày: chọn ngày để tính thử.',
    simPickToday: 'Hôm nay',
    simToCardNoDate: 'Trừ vào thẻ (chọn ngày)',
    shortWorstIn: 'Thiếu nhiều nhất tháng {m}',
    simCardDue: 'Phải trả {card} · hạn {date}',
    simDate: 'Ngày về (thử)',
    simAmount: 'Số tiền (tối đa {max})',
    simTo: 'Về đâu',
    simToWallet: 'Về ví / tài khoản',
    simToCard: 'Trừ vào thẻ · hạn {date}',
    simSaving: 'Tạm dời để dành tháng này',
    simEnd: 'Cuối tháng này',
    causeRefund: 'hoàn tiền',
    causeOwed: 'tiền được trả nợ',
  },

  balance: {
    title: 'Xem cách cân đối',
    info: 'Vì sao hôm nay chưa chi thêm được, và những việc giúp cân lại. App không tự làm gì, bạn chọn.',
    whyCash: 'Tiền hiện có chưa đủ cho các khoản bắt buộc',
    whyBudget: 'Ngân sách ăn tiêu tháng này đã hết',
    budgetLeft: 'Bạn vẫn còn ngân sách {category} {amount}, nhưng dòng tiền hiện tại chưa đủ cho các khoản bắt buộc, nên Có thể chi = 0.',
    creditLeft: 'Thẻ còn hạn mức {amount}: là tiền vay, không phải thu nhập. Quẹt thêm thì kỳ sau phải trả.',
    whyShort: 'Thiếu {amount} ngày {date} · {cause}',
    cause: 'Nguyên nhân',
    needToday: 'Cần cân đối hôm nay',
    needSoon: 'Sắp thiếu ngày {date}',
    future: 'Sắp tới',
    worst: 'Thiếu nhiều nhất {amount} ngày {date}',
    need: 'Cần cân đối',
    ways: 'Hướng xử lý',
    salary: 'Xác nhận lương tháng {m}',
    salarySub: 'Nếu chưa nhận: +{amount} khi lương về',
    owed: 'Người khác đang nợ bạn {amount}',
    owedSub: 'Nhắc trả hoặc ghi đã nhận',
    saving: 'Tạm dời để dành tháng này',
    savingSub: '{amount} chưa bắt buộc, dời được',
    refund: 'Hoàn tiền chưa tính {amount}',
    refundSub: 'Chờ hoàn, chưa rõ ngày hoặc cần kiểm tra: chưa tính',
    plan: 'Kế hoạch trả các khoản sắp tới',
    planSub: 'Ngày nào thiếu, thiếu bao nhiêu',
    budget: 'Xem lại ngân sách',
    budgetSub: 'Giảm mục chưa cần để chừa tiền',
  },

  /* Trang Tôi (avatar) */
  me: {
    title: 'Tôi',
    profile: 'Hồ sơ cá nhân',
    wallet: 'Tài sản & Ví',
    split: 'Chia tiền & Công nợ',
    splitOwed: 'Người khác nợ {amount}',
    splitOwe: 'Mình nợ {amount}',
    report: 'Báo cáo',
    look: 'Cá nhân hoá',
    lookSub: 'Tính năng, nền, màu, hình đại diện',
    settings: 'Cài đặt',
    settingsSub: 'Tiền, nhắc, khoá, AI',
    backup: 'Sao lưu & Đồng bộ',
    shared: 'Sổ chung',
  },

  /* Tôi › Cá nhân hoá (TASK-0021 Đợt 3d) */
  personalize: {
    featuresTitle: 'Tính năng',
    featuresInfo: 'Tắt chỉ ẩn màn hình và nút của tính năng đó. Dữ liệu giữ nguyên, bật lại là thấy đủ. Tiền thẻ, trả góp, công nợ đang có vẫn được tính vào Có thể chi hôm nay và cảnh báo thiếu tiền.',
    modules: {
      card: 'Thẻ tín dụng',
      installment: 'Trả góp',
      split: 'Chia tiền & cho vay',
      goals: 'Tiết kiệm & mục tiêu',
      shared: 'Sổ chung',
    },
    noCard: 'Chưa có thẻ, thêm ở Tài sản & Ví',
    lookTitle: 'Giao diện',
    tourAgain: 'Xem lại hướng dẫn 3 bước',
    welcomeTitle: 'Bạn muốn quản lý gì?',
  },

  /* Kế hoạch: các mục con */
  planTabs: {
    budget: 'Ngân sách',
    goals: 'Mục tiêu',
    calendar: 'Lịch',
  },

  /* ============ MÀN CHÀO (lần đầu mở app) ============ */
  /* Màn chào (lần đầu mở app) */
  welcome: {
    // Bước 1: chào + chọn giao diện
    hello: 'Chào bạn!',
    intro: 'Ghi chi tiêu, theo dõi thẻ, chia tiền với bạn bè.',
    start: 'Bắt đầu',
    restore: 'Khôi phục từ Google Drive',
    // Bước 2: vài con số cơ bản
    setupTitle: 'Vài con số cơ bản',
    hasCard: 'Có dùng thẻ tín dụng',
    cardName: 'Tên thẻ',
    defaultCardName: 'Thẻ tín dụng',
    cutoffDay: 'Ngày chốt sao kê',
    dueDay: 'Hạn trả thẻ',
    salaryDay: 'Ngày nhận lương',
    cash: 'Tiền đang có',
  },

  /* ============ HƯỚNG DẪN NHANH CHỈ TỪNG NÚT (màn chính) ============ */
  /* Hướng dẫn nhanh từng bước (khoanh sáng từng nút) */
  tour: {
    // Các nút dưới thẻ giải thích
    skip: 'Bỏ qua',
    next: 'Tiếp',
    done: 'Xong',
    // Các bước trên màn hình Tổng quan
    // Tour 3 bước (Đợt 3d): số to · Ghi nhanh · Mua được không
    three: {
      hero: { title: 'Có thể chi hôm nay', text: 'Số tiền tiêu được hôm nay sau khi đã chừa thẻ đến hạn, chi cố định và để dành. Chạm vào để xem cách tính.' },
      quick: { title: 'Ghi nhanh', text: 'Gõ số tiền, chọn danh mục là xong. Chia tiền, trả góp, ghi chú nằm trong Thêm chi tiết.' },
      canbuy: { title: 'Mua được không?', text: 'Nhập món định mua, app thử trước xem có làm thiếu tiền ngày nào hoặc vượt hạn mức thẻ không. Không lưu gì.' },
      heroNoCard: { title: 'Có thể chi hôm nay', text: 'Số tiền tiêu được hôm nay sau khi đã chừa chi cố định và để dành. Chạm vào để xem cách tính.' },
      quickNoSplit: { title: 'Ghi nhanh', text: 'Gõ số tiền, chọn danh mục là xong. Ghi chú, lặp lại nằm trong Thêm chi tiết.' },
      until: { title: 'Tiêu được tới ngày lương', text: 'Tổng tiền tiêu được từ nay tới ngày lương, sau khi chừa các khoản phải trả. Chạm để xem cách tính.' },
      canbuyNoCard: { title: 'Mua được không?', text: 'Nhập món định mua, app thử trước xem có làm thiếu tiền ngày nào không. Không lưu gì.' },
    },
    home: {
      add: { title: 'Ghi khoản chi / thu', text: 'Mỗi lần tiêu tiền hay nhận lương thì bấm nút này. Trong đó có nút AI quét để đọc email ngân hàng, ảnh chụp, sao kê giúp bạn.' },
      hero: { title: 'Tiêu được bao nhiêu', text: 'Số tiền tháng này đã tiêu, hoặc còn được tiêu nếu bạn đặt ngân sách. Chạm vào để đặt ngân sách.' },
      pills: { title: 'Vuốt ngang để xem thêm', text: 'Tài sản, tiền thẻ phải trả, ai đang nợ bạn, chi tiêu tháng này. Chạm vào ô nào để xem chi tiết ô đó.' },
      tx: { title: 'Sổ chi', text: 'Mọi khoản đã ghi theo từng ngày. Chạm vào một khoản để sửa hoặc xoá.' },
      budget: { title: 'Ngân sách', text: 'Đặt số tiền định tiêu cho từng mục (ăn uống, mua sắm…) — app báo khi sắp lố.' },
      card: { title: 'Thẻ tín dụng', text: 'Kỳ này phải trả thẻ bao nhiêu, hạn ngày nào, các khoản trả góp.' },
      split: { title: 'Chia tiền', text: 'Ai đang nợ bạn từ những lần đi chung. Họ trả rồi thì đánh dấu ở đây.' },
      shared: { title: 'Sổ chung', text: 'Ghi chung với bạn bè, người yêu — app tự tính ai nợ ai.' },
      account: { title: 'Tài khoản', text: 'Đăng nhập / đăng xuất Google, sao lưu dữ liệu.' },
      settings: { title: 'Cài đặt', text: 'Đổi màu, thêm thẻ / ví, danh mục… và Hướng dẫn sử dụng chi tiết nếu cần.' },
    },
  },

  /* ============ TỔNG QUAN (màn chính) ============ */
  /* Tổng quan (màn hình chính) */
  home: {
    // Chọn ô hiện ở màn chính
    customize: 'Chọn ô hiện ở đây',
    customizeTitle: 'Màn chính hiện gì?',
    customizeHint: 'Tắt bớt những ô bạn ít xem cho gọn. Bật lại lúc nào cũng được.',
    blocks: {
      wealth: 'Tài sản',
      card: 'Khả năng thanh toán',
      owed: 'Người khác nợ bạn',
      owe: 'Bạn đang nợ',
      goals: 'Mục tiêu tiết kiệm',
      calendar: 'Sắp tới (lịch tiền)',
      recap: 'Tổng kết tháng trước',
      trend: 'Tổng chi & báo cáo',
      recent: 'Giao dịch gần đây',
    },
    recapSub: 'Tháng trước tiêu vào đâu',
    // Dòng gợi ý cho người mới (in đậm phần giữa ** **)
    newTip: '**Mới dùng?** Xem hướng dẫn 1 phút',
    setup: { title: 'Bắt đầu trong 2 bước', balance: 'Nhập số dư ví / tài khoản đang có', budget: 'Đặt ngân sách tháng này' },
    // Ô lớn trên cùng — khi đã đặt ngân sách
    heroLeft: 'Còn tiêu được',
    heroOver: 'Tiêu lố',
    heroPerDay: '≈ {amount}/ngày cho {n} ngày còn lại',
    // Ô lớn trên cùng — khi chưa đặt ngân sách
    heroSpent: 'Đã tiêu tháng này',
    heroHint: 'Chạm để đặt ngân sách →',
    // Dòng trả thẻ
    cardDue: 'Trả thẻ {date}',
    cardDaysLeft: 'còn {n} ngày',
    cardOverdue: 'quá hạn',
    cardPaid: 'Đã trả xong kỳ này',
    // Dòng người khác đang nợ mình
    partnerOwes: '{name} nợ',
    companyOwes: 'Công ty nợ',
    owedCount: '{n} khoản',
    manyOwe: 'Mọi người nợ bạn',
    manyOweSub: '{n} người · {k} khoản',
    // Dòng đã chi / đã thu
    spent: 'Chi linh hoạt',
    spentCount: '{n} giao dịch',
    earned: 'Đã thu',
    earnedCount: '{n} khoản',
    earnedNone: 'chưa có',
    // Khung biểu đồ chi tiêu
    reportLink: 'Báo cáo →',
    breakdownTitle: 'Tháng này chi vào đâu',
    donutTotal: 'Tổng',
    // Lời chào trên thẻ lớn (theo giờ trong ngày)
    greetMorning: 'Chào buổi sáng ☀️',
    greetNoon: 'Trưa rồi, nghỉ ngơi chút nha',
    greetAfternoon: 'Chào buổi chiều',
    greetEvening: 'Chào buổi tối 🌙',
    // Các ô nhỏ vuốt ngang
    tileWealth: 'Tài sản',
    tileWealthEmpty: 'Nhập số dư',
    tileWealthHint: 'Biết mình đang có bao nhiêu',
    tileWealthCash: 'Trong ví',
    tileWealthSub: '{n} ví / tài khoản',
    tileTrend: 'Tổng chi tháng này',
    // Khung các khoản gần đây
    recentTitle: 'Gần đây',
    seeAll: 'Xem hết →',
  },

  /* ============ BẢNG THÊM / SỬA KHOẢN CHI, THU, HOÀN ============ */
  /* Bảng thêm / sửa khoản chi (nút + ở giữa, hoặc chạm vào một khoản trong Sổ chi) */
  txForm: {
    // Tiêu đề bảng
    titleEdit: 'Sửa',
    titleIncome: 'Khoản thu',
    titleRefund: 'Hoàn tiền',
    titleExpense: 'Khoản chi',

    // Ba nút trên cùng + nút AI
    kindExpense: 'Chi',
    kindIncome: 'Thu',
    kindRefund: 'Hoàn',
    aiScan: 'AI quét',
    instLabel: 'Trả góp',
    instConvert: 'Chuyển thành trả góp',
    instNeedCard: 'Chỉ khoản quẹt thẻ tín dụng',
    instFee: 'Phí chuyển đổi (1 lần)',
    instFeeFirst: 'phí {amount} tính vào {period}',
    instTerm: 'Số kỳ (tháng)',
    instResult: '{monthly}/tháng · xong {period}',
    instOver: 'lố ngân sách {amount}',
    pickTerm: 'Chọn số kỳ',
    dupInst: 'Trùng trả góp {name}: app đã tự tính mỗi tháng.',
    dupInstDrop: 'Bỏ khoản này',
    looksInst: 'Khoản trả góp? Bật để app tự tính mỗi tháng.',
    looksInstOn: 'Bật trả góp',
    refundHint: 'Tiền được trả lại. Trừ vào chi tiêu.',

    // Nút "Chuyển": chuyển tiền giữa các ví / tài khoản của mình
    kindTransfer: 'Chuyển',
    titleTransfer: 'Chuyển tiền',
    transferHint: 'Trả thẻ, nạp Momo, rút tiền… Không tính là chi.',
    fromLabel: 'Từ',
    toLabel: 'Sang',
    notePlaceholderTransfer: 'Trả nợ thẻ, nạp Momo…',
    defaultNameTransfer: 'Chuyển tiền',
    // Ghi nhầm trả nợ thẻ thành khoản chi
    cardPayWarn: 'Trả thẻ thì dùng **Chuyển**, không dùng Chi.',
    cardPaySwitch: 'Đổi sang Chuyển',
    cardPayName: 'Trả thẻ',
    sameAccount: 'Chọn hai nguồn khác nhau',

    // Công tắc lặp lại (chỉ khi thêm khoản mới)
    repeatLabel: 'Lặp lại hàng tháng',
    // Nhãn khoản cũ đã chia nhiều tháng
    spreadN: '{n} tháng',
    repeatHint: 'Tự ghi ngày {day} mỗi tháng.',

    // Ô số tiền
    amountPlaceholder: '0',
    amountAria: 'Số tiền',

    // Phần danh mục
    categoryLabel: 'Danh mục',
    categoryLabelRefund: 'Hoàn tiền cho mục',
    categoryAria: 'Danh mục',
    addCategory: 'Thêm',

    // Phần ghi chú (gợi ý trong ô trống)
    noteLabel: 'Ghi chú',
    notePlaceholderIncome: 'Lương T11, thưởng…',
    notePlaceholderRefund: 'Shopee trả hàng…',
    notePlaceholderExpense: 'Mua ở đâu? (Shopee, Grab…)',

    // Tên khoản tự đặt khi bỏ trống ghi chú và không có danh mục
    defaultNameIncome: 'Khoản thu',
    defaultNameRefund: 'Hoàn tiền',
    defaultNameExpense: 'Chi tiêu',

    // Ngày & nguồn tiền
    dateLabel: 'Ngày',
    dateAria: 'Ngày',
    accountLabelIncome: 'Nhận vào',
    accountLabelRefund: 'Hoàn về',
    accountLabelExpense: 'Trả bằng',
    accountAria: 'Nguồn tiền',
    addAccount: '+ Thêm thẻ / ví…',

    // Phần chia tiền
    splitLabel: 'Ai chịu khoản này?',
    splitAria: 'Ai chịu khoản này',
    addSplit: '+ Tỉ lệ riêng',
    splitCustom: 'Tự nhập',
    myPart: 'Phần mình',
    company: 'Công ty',
    // Dòng giải thích dưới các lựa chọn chia
    hintAllMine: 'Bạn trả hết, tính cả vào chi tiêu của bạn.',
    // Dòng "Với ai?" hiện khi chọn cách chia có người khác
    withWho: 'Với ai?',
    addPerson: '+ Người khác',
    personPlaceholder: 'Tên (vd. Lan, Mẹ, Công ty)',
    addPersonOk: 'Thêm',
    needPerson: 'Chọn người chia cùng',
    someone: 'người kia',
    // Gợi ý khi chia với nhiều người ({others} = "Lan trả lại 150.000đ, Minh trả lại 150.000đ")
    hintPerson: '{name} trả lại {amount}',
    hintMulti: 'Phần bạn {mine} tính vào chi tiêu · {others}.',
    hintAllTheirsMulti: 'Không tính vào chi tiêu của bạn · {others}.',
    customOver: 'Phần người khác nhiều hơn tổng tiền {amount}',
    // "Tự nhập": ô số tiền của từng người
    theirPart: 'Phần {name}',
    hintAllTheirs: '{other} trả lại bạn đủ {amount}, không tính vào chi tiêu của bạn.',
    hintShared: 'Phần bạn {mine} tính vào chi tiêu · {other} trả lại {theirs}.',

    // Nút dưới cùng
    save: 'Lưu',
    pickCategory: 'Chọn danh mục',
    enterAmount: 'Nhập số tiền',
    delete: 'Xóa',
    cancelled: 'Đã huỷ',
    cancelledHint: 'Giữ trong Sổ chi nhưng không tính tiền',
    cancelRefundConfirm: 'Có khoản hoàn {amount} ngày {date}. Huỷ luôn?',
    confirmDelete: 'Xóa khoản này?',

    // Hướng dẫn lần đầu mở bảng
    tour: {
      kind: { title: 'Chi, Thu, Hoàn hay Chuyển', text: 'Chi: tiêu tiền. Thu: nhận lương, thưởng. Hoàn: tiền được trả lại khi trả hàng, huỷ đơn. Chuyển: chuyển giữa các ví của bạn (trả nợ thẻ, nạp Momo).' },
      amount: { title: 'Số tiền', text: 'Gõ số tiền, app tự thêm dấu chấm.' },
      category: { title: 'Danh mục', text: 'Chọn khoản này thuộc mục nào. Thiếu thì bấm Thêm để tạo mục mới.' },
      dateAccount: { title: 'Ngày & trả bằng gì', text: 'Mặc định hôm nay. Chọn thẻ / ví / tiền mặt đã dùng — chưa có thì chọn "+ Thêm thẻ / ví…".' },
      split: { title: 'Ai chịu khoản này?', text: 'Bạn trả hết thì để "Mình trả". Đi chung thì chọn Chia đều (hoặc Trả hộ, Tự nhập) rồi chọn những người đi cùng — app tự ghi mỗi người nợ bạn bao nhiêu.' },
      ai: { title: 'Lười gõ?', text: 'Bấm AI quét để đọc email ngân hàng (biến động số dư, sao kê), ảnh chụp màn hình hay file PDF — app điền giúp, bạn chỉ cần duyệt lại.' },
      save: { title: 'Lưu', text: 'Xong thì bấm Lưu. Ghi nhầm cứ vào Sổ chi chạm vào sửa lại.' },
    },
  },

  /* ============ SỔ CHI ============ */
  /* Sổ chi (danh sách giao dịch) */
  tx: {
    // Ô tìm kiếm
    search: 'Tìm',
    searchAria: 'Tìm giao dịch',
    // Khi không có khoản nào
    empty: 'Chưa có khoản nào',
    emptyAdd: 'Ghi khoản đầu tiên',
    // Trên từng dòng giao dịch có chia tiền
    sharedTag: 'chia',
    // Dòng người khác trả lại tiền
    paidBack: '{name} trả lại',
    paidBackN: '{n} khoản',
    mergeStart: 'Gộp trả góp',
    mergeHint: 'Chọn các khoản chuyển trả góp cùng lúc',
    mergeBar: 'Đã chọn {n} khoản · {amount}',
    mergeNext: 'Tiếp',
    mergeCancel: 'Huỷ',
    mergeTitle: 'Gộp thành trả góp',
    mergeName: 'Tên khoản trả góp',
    mergeOneCard: 'Các khoản phải cùng một thẻ',
    mergeSave: 'Lưu trả góp',
    myShare: 'mình {amount}',
    instTag: 'đã chuyển trả góp',
    cancelledTag: 'Đã huỷ',
    // Dòng chuyển tiền giữa hai nguồn
    transferMeta: '{from} → {to}',
  },

  /* ============ AI QUÉT: ĐỌC EMAIL, ẢNH, PDF ============ */
  /* Bảng "Nhập tự động" (AI quét ảnh / PDF / email ngân hàng) */
  importer: {
    title: 'Nhập tự động',

    // Chọn cách đọc (hai nút trên cùng) + dòng ghi chú riêng tư bên dưới
    modeAria: 'Cách đọc',
    modeAi: 'Dùng AI',
    modeLocal: 'Trên máy',
    privacyLocal: 'Đọc ngay trên điện thoại, không gửi dữ liệu đi đâu. Đọc được email và PDF (ảnh chụp cần AI).',
    privacyAiRedact: 'Che họ tên, số thẻ, số tài khoản, sđt trước khi gửi AI. Ảnh chụp gửi nguyên ảnh — nên cắt bớt phần thông tin cá nhân.',
    privacyAiNoRedact: 'Đang tắt che thông tin cá nhân — bật lại trong Cài đặt → AI nhập tự động.',

    // Khi chưa có API key
    needKey: 'Cần API key (Gemini hoặc Claude) để AI đọc ảnh và email.',
    enterKey: 'Nhập API key',

    // Nút quét ảnh / PDF
    fileAi: 'Quét ảnh / file PDF',
    fileLocal: 'Mở file sao kê PDF',
    fileAiSub: 'Ảnh thông báo, file sao kê PDF',
    fileLocalSub: 'File PDF tải từ ngân hàng',

    // Nút đọc email
    gmail: 'Đọc email ngân hàng',
    gmailSubAccount: 'Biến động số dư, sao kê · {account}',
    gmailSubNone: 'Biến động số dư, sao kê — chọn hộp thư',
    switchGmail: 'Đổi tài khoản Gmail',
    openGmailApi: 'Mở trang bật Gmail API',

    // Dòng "đang làm…" và lỗi
    busyFile: 'Đang đọc file…',
    busyOpen: 'Đang mở {name}…',
    busyAi: 'AI đang đọc…',
    busyGmail: 'Đang mở Gmail…',
    busyAiEmails: 'AI đang đọc {n} email…',
    localPdfOnly: 'Chế độ "Trên máy" chỉ đọc được file PDF. Ảnh chụp cần chuyển sang "Dùng AI".',

    // Không tìm thấy gì
    empty: 'Không tìm thấy giao dịch mới',
    emptyTryAi: 'Thử "Dùng AI" nếu ngân hàng của bạn có định dạng lạ.',
    retry: 'Thử lại',

    // Danh sách chờ duyệt
    source: 'Nguồn',
    pickRow: 'Chọn khoản này',
    tagShared: 'chia',
    tagDup: 'trùng?',
    tagOdd: 'số lạ?',
    mine: 'mình {amount}',
    edit: 'Sửa',
    add: 'Thêm {n} khoản',
    hideSent: 'Ẩn nội dung đã gửi AI',
    showSent: 'Xem nội dung đã gửi AI',

    // Khớp với dữ liệu đã có (tag nhỏ trên mỗi dòng)
    tagSame: 'đã có',
    tagPaid: '{person} trả, đã ghi',
    // Gợi ý (chạm ✓ để dùng)
    sugRepay: '{person} trả lại',
    sugRepayTx: '{person} trả · {merchant}',
    sugLend: 'Cho {person} vay',
    sugSkip: 'Trùng, bỏ qua',
    sugUse: 'Dùng gợi ý',
    inAnchor: 'Có trong số dư {date}',
    inAnchorInfo: 'Ngày này bạn đã nhập số dư ví. Nếu lúc nhập số dư đã gồm khoản này thì chạm ✓ để app không cộng / trừ lần nữa.',
    busyMatch: 'AI đang khớp…',
    matchInfo:
      'App tự bỏ các dòng đã có: tiền bạn bè trả đã bấm "Đã trả", khoản đã ghi tay / đọc Gmail (cùng số tiền, lệch ≤ 2 ngày). ' +
      'Dòng còn lại AI đoán ai trả, cho vay hay trùng — chạm ✓ mới dùng.',

    // Ô đối chiếu số dư (sao kê có cột số dư)
    balance: {
      ok: 'Số dư khớp sao kê {date} ✓',
      off: 'Lệch {amount} so với sao kê {date}',
      from: 'Bắt đầu lệch {date}',
      bank: 'Sao kê',
      app: 'App',
      suspects: 'Khoản nghi',
      noAnchor: 'Số dư sao kê {date}: {amount}',
      reanchor: 'Lưu xong lấy số dư sao kê làm số dư {name}',
      info:
        'App tính số dư sau khi thêm các dòng đã chọn, so với cột số dư trên sao kê từng ngày. ' +
        'Lệch thì xem các khoản nghi trong ngày bắt đầu lệch (khoản đúng bằng phần lệch đứng đầu). ' +
        'Hết nghi mà vẫn lệch thì tick "lấy số dư sao kê".',
    },

    // Ô "Giới hạn" khi quét Gmail
    limits: {
      rangeSince: 'Từ lần trước',
      rangeDays: '{n} ngày',
      sinceDate: 'từ {date}',
      sinceNever: '30 ngày (chưa đọc lần nào)',
      allBanks: 'mọi ngân hàng',
      customQuery: 'Đang dùng bộ lọc tự gõ trong Cài đặt',
      summary: '{range} · tối đa {max} email · {banks}',
      done: 'Xong',
      open: 'Giới hạn',
      timeLabel: 'Thời gian',
      maxLabel: 'Tối đa mỗi lần',
      maxOption: '{n} email',
      banksLabel: 'Chỉ đọc email của (không chọn = tất cả)',
      customHint: 'Đang dùng bộ lọc tự gõ trong Cài đặt nên giới hạn này chưa có tác dụng.',
    },
  },

  /* ============ NGÂN SÁCH (và chữ ngày tháng dùng khắp app) ============ */
  /* Ngân sách (tab Ngân sách) */
  budget: {
    // Khi tháng này chưa lập ngân sách
    empty: 'Chưa có ngân sách',
    reusePrev: 'Dùng lại tháng trước',
    createNew: 'Lập mới',

    // Thanh "Lương" trên đầu; {amount} là số tiền
    incomeBar: 'Lương **{amount}**',
    unallocated: 'chưa chia {amount}',
    overAllocated: 'lố {amount}',
    exact: 'Vừa khít ✓',
    fitBtn: 'Giảm ăn tiêu cho vừa',
    fitConfirm: 'Giảm đều các mục ăn tiêu cho vừa lương:\n\n{lines}\n\nLưu ngân sách mới?',
    editBudget: 'Sửa ngân sách',

    // Tên nhóm khi xem ngân sách
    viewSpend: 'Chi tiêu',
    viewFixed: 'Cố định',

    // Chữ nhỏ bên phải mỗi mục
    over: 'lố {amount}',
    left: 'còn {amount}',
    perDay: 'Bình quân ngân sách {amount}/ngày',

    // Bảng sửa nhanh một mục (chạm vào mục)
    title: 'Ngân sách',
    spent: 'Đã chi **{amount}**',
    limitThisMonth: 'Ngân sách tháng này',
    save: 'Lưu',
    markPaid: 'Ghi đã chi {amount}',
    // Tên giao dịch khi bấm "Ghi đã chi" mà mục không có tên
    fixedTxName: 'Khoản cố định',
    removeLine: 'Bỏ khỏi ngân sách',
    // Danh sách khoản đã chi của mục (chạm 1 dòng để sửa)
    txsTitle: 'Đã chi gì · {n}',
    fullPrice: 'giá {amount}',
    // Khoản người khác chịu hết, gom ở cuối danh sách
    fronted: 'Ứng giùm · {n} khoản · {amount}',
    covered: 'Người khác cho · {amount}',
    coveredUndo: 'Tính là tiền của mình',
    frontedInfo: 'Không tính vào ngân sách. Khoản quẹt thẻ vẫn cộng đủ vào nợ thẻ.',
    txsEmpty: 'Chưa có khoản nào',

    // Bảng lập / sửa cả ngân sách
    incomeThisMonth: 'Thu nhập tháng này',
    groupFixed: 'Khoản cố định',
    groupSpend: 'Chi tiêu linh hoạt',
    groupInstallment: 'Trả góp',
    allocated: 'Đã phân bổ {amount}',
    allocatedLeft: 'còn {amount}',
    allocatedOver: 'vượt {amount}',

    // Chữ ngày tháng dùng khắp app (tên kỳ, "Hôm nay", thứ trong tuần)
    dates: {
      month: 'Tháng {m}',
      monthYear: 'Tháng {m}/{y}',
      today: 'Hôm nay',
      yesterday: 'Hôm qua',
      // Thứ + ngày, vd "T2, 03/11"
      weekdayDate: '{wd}, {date}',
      sun: 'CN',
      mon: 'T2',
      tue: 'T3',
      wed: 'T4',
      thu: 'T5',
      fri: 'T6',
      sat: 'T7',
    },
  },

  /* ============ THẺ TÍN DỤNG, TRẢ GÓP (và tên cột trong file Excel) ============ */
  /* Sao kê thẻ tín dụng (tab Thẻ) + bảng thêm / sửa trả góp */
  coach: {
    // Khi ghi khoản chi (theo Ngân sách)
    txCatLeft: '{name} còn {amount}',
    txCatOver: '{name} lố {amount}',
    txFlexLeft: 'chi linh hoạt tháng {m} còn {amount}',
    txFlexOver: 'chi linh hoạt tháng {m} lố {amount}',
    // Khi thêm trả góp
    instOk: 'Trả góp {monthly}/tháng → còn được chi linh hoạt {room}/tháng (ngân sách đang đặt {planned})',
    instTight: 'Trả góp {monthly}/tháng → chỉ còn được chi linh hoạt {room}/tháng, ngân sách đang đặt {planned}: phải giảm',
    instOver: 'Trả góp {monthly}/tháng → lương không đủ, thiếu {amount}/tháng',
    // Nhắc đòi tiền
    owedSoon: 'Đòi trước {date}',
    owedLate: 'Trễ hẹn {date}',
    // Tab Ngân sách: cân đối
    balanceTitle: 'Ngân sách có cân không?',
    income: 'Lương',
    fixed: 'Khoản cố định',
    installments: 'Trả góp',
    room: 'Được chi linh hoạt',
    planned: 'Đang đặt chi linh hoạt',
    nextTitle: '3 tháng tới được chi linh hoạt',
    nextRow: 'Tháng {m}',
    bufferTitle: 'Tiền đệm khẩn cấp',
    bufferSuggest: 'Nên có {target} · gom {monthly}/tháng',
    bufferCreate: 'Tạo mục tiêu Tiền đệm',
    bufferName: 'Tiền đệm khẩn cấp',
    bufferHave: 'Tiền đệm đang có {have} / {target} · bỏ thêm ở Mục tiêu',
  },
  plan: {
    title: 'Khả năng thanh toán tháng {month}',
    tile: 'Khả năng thanh toán',
    tileShort: 'Thiếu {amount}',
    tileOk: 'Đủ tiền',
    tileSubShort: 'Chưa bỏ tiết kiệm thì {result}',
    tileSubOk: 'Ăn tiêu tối đa {amount}/ngày',
    tileSurplus: 'dư {amount}',
    tileStill: 'vẫn thiếu {amount}',
    short: '👉 Thiếu {amount}',
    surplus: '👉 Dư {amount}',
    noSavingOk: 'Tháng này chưa bỏ tiết kiệm ({saving}) → dư {amount}',
    noSavingShort: 'Tháng này chưa bỏ tiết kiệm ({saving}) → vẫn thiếu {amount}',
    perDay: 'Từ hôm nay ăn tiêu mỗi ngày: {amount}',
    perDayAria: 'Ăn tiêu mỗi ngày',
    backToBudget: 'Về ngân sách {amount}',
    maxPerDay: 'Tối đa {amount}/ngày',
    noRoom: 'Không tiêu gì vẫn thiếu.',
    flexOver: 'Ăn tiêu đã lố {amount} tháng này.',
    have: '💰 Tiền có',
    cash: 'Đang có trong ví',
    salary: 'Lương {date}',
    paysBack: '{name} trả lại',
    needBy: 'nhận trước {date} ✎',
    late: 'trễ hẹn {date} · không tính',
    haveTotal: 'Tổng có',
    pay: '💸 Tiền phải trả',
    card: '{card} ({date})',
    spend: 'Ăn tiêu {perDay} × {days} ngày',
    payTotal: 'Tổng phải trả',
    conditions: '⚠️ Điều kiện',
    remind: 'Đòi {name} {amount} trước {date}',
    dip: 'Tiền trả lại về sau {date} thì đúng ngày trả {card} hụt {amount} (cuối tháng vẫn đủ)',
    lateNote: 'Ai trễ hẹn thì không tính vào Tiền có.',
    stillShort: 'Thiếu {amount}: rút tiết kiệm cũ, bớt khoản cố định, hoặc trả thẻ tối thiểu (lãi ~2–3%/tháng).',
    useBuffer: 'Dùng tiền đệm (đang có {amount}) trước khi đụng tiết kiệm.',
    promiseLabel: 'Hẹn trả ngày',
    // Dòng tiền theo ngày (TASK-0021)
    flowTitle: 'Dòng tiền',
    flowInfo: 'Đi từng ngày: tiền đang có, trừ nợ thẻ đúng hạn (quá hạn tính hôm nay), cố định, để dành; cộng lương đúng ngày. Tiền người khác còn nợ không tính, kể cả đã hẹn.',
    flowShort: 'Thiếu {amount} ngày {date}',
    savingShort: 'Chưa đủ để dành {amount}',
    flowOk: 'Đủ tiền cho các khoản sắp tới',
    flowWorst: 'Chưa có tiền vào thì thiếu dồn tới {amount}',
    flowEnd: 'Dự kiến cuối tháng {amount}',
    flowStart: 'Đang có ({date})',
    flowSalary: 'Lương',
    flowCard: 'Trả thẻ {card}',
    flowCardOverdue: 'Trả thẻ {card} · quá hạn {date}',
    flowSaving: 'Để dành · {name}',
    flowPromise: '{name} trả (đã hẹn)',
    flowRefund: 'Hoàn {name} (đã duyệt)',
    flowRefundCard: 'Giảm trả thẻ · hoàn {name} (đã duyệt)',
    flowFlex: 'Ăn tiêu theo ngân sách ({days} ngày)',
    flowEndLine: 'Còn lại {date}',
    flowLater: 'Sau cuối tháng',
    flowOwed: 'Người khác còn nợ · không tính',
    flowPromiseOn: 'hẹn {date} ✎',
    flowNoPromise: 'chưa hẹn ✎',
    flowIfStill: 'Nếu mọi người trả đúng hẹn: vẫn thiếu {amount} ngày {date}',
    flowIfOk: 'Nếu mọi người trả đúng hẹn: đủ tiền',
    flowIfFine: 'Mọi người trả đúng hẹn thì càng dư',
  },
  card: {
    paidLine: 'Đã trả',
    refundsAfter: 'Hoàn sau ngày chốt',
    refundsCheck: 'Hoàn cần kiểm tra',
    refundsCheckInfo: 'Tiền hoàn chưa rõ sao kê đã trừ chưa, về sau hạn của kỳ này, hoặc mất khớp sao kê do vừa sửa. Mở khoản hoàn ở Hoàn tiền cần theo dõi để trả lời.',
    unsettle: 'Bỏ đánh dấu',
    personOwes: '{name} còn nợ',
    personPaid: '{name} đã trả',
    allCards: 'Tất cả',
    mineLine: 'Phần bạn tiêu',
    // Tên kỳ ở tab Thẻ (khác "tháng" của ngân sách)
    cycleLabel: 'Kỳ trả {date}',
    cycleRange: 'Quẹt thẻ {range}',
    // Khung "Đủ tiền trả không?"
    enough: {
      seeCards: 'Xem từng thẻ',
    },
    // Ô chọn thẻ khi có nhiều thẻ
    chooseCard: 'Chọn thẻ',
    addCard: 'Thêm thẻ',
    editCard: 'Sửa thẻ',
    details: 'Chi tiết',

    // Thẻ lớn trên cùng
    due: 'Hạn trả {date}',
    txCount: 'Giao dịch ({count})',
    refunds: 'Hoàn tiền',
    installmentLine: 'Trả góp {name}',

    // Mục "Theo danh mục"
    payButton: 'Đã trả thẻ',
    txUnit: '{count} giao dịch',

    // Mục "Trả góp"
    installments: 'Trả góp',
    add: '+ Thêm',
    empty: 'Chưa có',
    paidOff: 'Đã trả xong {period}',
    tapToSetTerm: 'Thiếu kỳ hạn · chạm để nhập',
    rate: 'lãi {rate}%/năm',

    // Nút ẩn / xem danh sách giao dịch
    hide: 'Ẩn',
    show: 'Xem',

    // Bảng thêm / sửa trả góp
    editTitle: 'Sửa trả góp',
    // Tên danh mục tự tạo cho mỗi khoản trả góp
    categoryName: 'Góp {name}',
    name: 'Tên',
    namePlaceholder: 'Điện thoại, laptop…',
    principal: 'Số tiền gốc',
    principalPlaceholder: 'Giá mua trả góp',
    term: 'Kỳ hạn (tháng)',
    termOther: 'Khác',
    termOtherAria: 'Số tháng khác',
    ratePerYear: 'Lãi suất %/năm',
    fee: 'Phí chuyển đổi',
    monthly: 'Mỗi kỳ trả',
    monthlyManual: '(đã sửa tay)',
    monthlyAuto: '(tự tính)',
    useAuto: 'Dùng số tự tính {amount}',
    actual: 'Ngân hàng thu kỳ {period}',
    actualInfo: 'Mỗi kỳ có thể lệch vài đồng do làm tròn, phí chỉ thu một kỳ. Nhập đúng số trên sao kê kỳ này; các kỳ khác giữ nguyên. Lịch sử sửa được lưu, bỏ được.',
    actualSave: 'Lưu số kỳ này',
    actualUndo: 'Bỏ số đã sửa, dùng {amount}',
    actualLog: '{period}: {from} → {to} ({date})',
    actualAuto: 'tự tính',
    firstPeriod: 'Kỳ trả đầu tiên',
    card: 'Thẻ',
    totalPay: 'Tổng phải trả {amount}',
    interestFee: 'tiền lãi + phí {amount}',
    paidOffBy: 'trả xong {period}',
    save: 'Lưu',
    delete: 'Xóa',
    deleteConfirm: 'Xóa trả góp {name}?',

    // Tên trang và tên cột trong file Excel xuất ra (Cài đặt → Xuất Excel)
    excel: {
      sheetTx: 'Giao dịch',
      sheetBudget: 'Ngân sách',
      sheetInstallment: 'Trả góp',
      sheetLists: 'Danh mục & nguồn',
      colDate: 'Ngày',
      colPeriod: 'Kỳ',
      colMerchant: 'Nội dung',
      colCategory: 'Danh mục',
      colType: 'Loại',
      colAccount: 'Nguồn tiền',
      colAmount: 'Số tiền',
      colMyShare: 'Mình chịu',
      colOtherShare: 'Bên kia chịu',
      colOther: 'Bên kia',
      colReimbursed: 'Đã hoàn',
      colNote: 'Ghi chú',
      colBudget: 'Ngân sách',
      colName: 'Tên',
      colCard: 'Thẻ',
      colPrincipal: 'Tiền gốc',
      colMonths: 'Số kỳ',
      colRate: 'Lãi %/năm',
      colFee: 'Phí chuyển đổi',
      colMonthly: 'Mỗi kỳ',
      colFirstPeriod: 'Kỳ đầu',
      colGroup: 'Nhóm',
      typeIncome: 'Thu',
      typeRefund: 'Hoàn tiền',
      typeSpend: 'Chi',
      typeTransfer: 'Chuyển tiền',
      typeLend: 'Cho vay',
      typeBorrow: 'Đi vay',
      company: 'Công ty',
      incomeRow: 'Lương (thu nhập)',
      groupAccount: 'Nguồn tiền',
      groupCategory: 'Danh mục',
      kindCredit: 'Thẻ tín dụng',
      kindEwallet: 'Ví điện tử',
      kindBank: 'Ngân hàng',
      kindCash: 'Tiền mặt',
      catSpend: 'Chi tiêu',
      catFixed: 'Cố định',
      catInstallment: 'Trả góp',
      catIncome: 'Khoản thu',
    },
  },

  /* ============ CHIA TIỀN ============ */
  /* Chia tiền (tab người yêu / công ty trả lại) */
  // Robot hỏi đáp về tiền
  // Dòng trả góp (Ngân sách + Thẻ)
  inst: {
    monthly: '{amount}/tháng',
    term: 'Còn {left}/{months} kỳ · Kết thúc {end}',
    starts: 'Bắt đầu góp {period} · Kết thúc {end}',
    totalLeft: 'Tổng còn lại {amount}',
    almostDone: 'Sắp hoàn tất',
    chart: 'Lịch trả góp',
    sumNow: 'Đang trả góp mỗi tháng',
    sumDrop: 'Từ tháng {month} giảm',
    sumDropAmount: '{amount}/tháng',
    sumRest: 'Còn phải góp mỗi tháng',
    sumEnd: 'Kết thúc toàn bộ',
    sumOpen: 'Chưa rõ (có khoản chưa nhập số kỳ)',
    chartInfo: 'Mỗi cột là tổng trả góp đến hạn trong tháng (tiền ra khỏi tài khoản vào ngày hạn thẻ). Chạm một cột để xem từng khoản và số dư dự kiến cuối tháng đó.',
    r6: '6 tháng',
    r12: '12 tháng',
    rAll: 'Tất cả',
    monthTotal: '{month} · tổng {amount}',
    item: 'Kỳ {k}/{n} · hạn {date}',
    itemOpen: 'Kỳ {k} · hạn {date}',
    end: 'Số dư dự kiến cuối tháng',
    none: 'Không có kỳ góp',
  },
  bot: {
    open: 'Hỏi trợ lý tiền',
    title: 'Trợ lý tiền',
    hello: 'Chào bạn! Hỏi mình gì về tiền cũng được, mình xem số liệu trong app rồi trả lời.',
    suggestions: ['Tháng này thiếu tiền thì làm sao?', 'Sao ví lệch?', 'Tháng này tiêu lố ở đâu?', 'Ai còn nợ mình?'],
    privacy: 'Chỉ gửi số tổng, không gửi từng giao dịch. Đóng là xoá chat.',
    thinking: 'Đang xem số liệu…',
    placeholder: 'Hỏi gì đó…',
    send: 'Gửi',
  },
  split: {
    // Tên bên kia khi là công ty (tên người yêu lấy trong Cài đặt)
    company: 'Công ty',

    // Thẻ lớn trên cùng
    owes: '{name} còn nợ',
    // Xem theo tháng của giao dịch (TASK-0020)
    monthAll: 'Tất cả',
    monthPick: 'Xem tháng',
    monthChip: 'T{m}',
    monthChipYear: 'T{m}/{y}',
    owesMonth: '{name} còn nợ · tháng {m}',
    allTotal: 'Tất cả: {amount}',
    // Khi chưa chia tiền với ai
    empty: 'Chưa chia tiền với ai. Lúc ghi khoản chi, chọn Chia đều rồi chọn những người đi cùng.',
    settleAll: 'Đã trả đủ',
    settleAllConfirm: '{name} đã trả đủ {amount}?',
    // Nhận một cục tiền: trừ vào khoản cũ nhất trước
    receive: 'Nhận tiền',
    receiveTitle: '{name} trả tiền',
    receiveAmount: 'Số tiền nhận',
    receiveHint: 'Trừ vào khoản cũ nhất trước.',
    receiveFull: 'Trả đủ {n} khoản',
    receivePartial: '{merchant} còn {left}',
    receiveExtra: 'dư {amount} vào ví',
    receiveSave: 'Lưu',
    receiveInto: 'Về ví',
    receiveDate: 'Ngày nhận',
    // Lịch sử nhận tiền
    history: 'Lịch sử nhận tiền',
    historyLine: '{n} khoản',
    historyAll: 'Tất cả',
    historyMeta: '{time} · vào {wallet} · {n} khoản',
    historyTitle: '{date} · {amount}',
    historyUndo: 'Xoá lần nhận này',
    historyUndoConfirm: 'Xoá lần nhận {amount} ngày {date}?',

    // Danh sách đang chờ trả
    pending: 'Đang chờ ({count})',
    noDebt: 'Hết nợ',
    pendingLine: '{date} · tổng {amount}',
    paidSoFar: 'đã trả {amount}',
    withOthers: 'chia cùng {n} người khác',

    // Danh sách đã trả xong
    done: 'Đã trả ({count})',
    hide: 'Ẩn',
    show: 'Xem',
    paidMark: '{amount} ✓',

    // Bảng nhập số tiền đã trả lại
    owed: 'Cần trả: **{amount}**',
    paid: 'Đã trả',
    overHint: 'Trả dư {amount}: khoản này tính đủ, phần dư vẫn cộng vào ví.',
    payFull: 'Trả đủ',
    notPaid: 'Chưa trả',
    save: 'Lưu',
  },

  /* ============ SỔ CHUNG ============ */
  /* Sổ chung */
  shared: {
    // Chữ chờ khi đang tải
    loading: 'Đang tải…',

    // Màn chưa đăng nhập
    eyebrow: 'Sổ chung',
    intro: 'Ghi chung với người yêu, bạn bè, gia đình. Ai trả, ai nợ — app tự tính.',
    opening: 'Đang mở…',
    login: 'Đăng nhập Google',
    joinHint: 'Đăng nhập để vào sổ được mời.',
    privacyHint: 'Chỉ những khoản ghi trong sổ chung mới được chia sẻ. Ví riêng của bạn vẫn chỉ mình bạn thấy.',

    // Danh sách sổ, tạo sổ mới, đăng xuất
    newLedgerChip: 'Sổ mới',
    noLedger: 'Chưa có sổ chung nào',
    createLedger: 'Tạo sổ chung',
    logout: 'Đăng xuất sổ chung ({email})',
    newLedgerTitle: 'Sổ chung mới',
    newLedgerPlaceholder: 'VD: Hai đứa mình, Nhà mình, Đà Lạt 12/2026',

    // Tên người trong sổ
    you: 'Bạn',
    formerMember: 'Người cũ',

    // Lời mời gửi kèm link
    inviteText: 'Vào sổ chung "{name}" với mình nha',

    // Thẻ số dư đầu sổ
    youGet: 'Bạn được nhận lại',
    youOwe: 'Bạn đang nợ',
    settled: 'Hết nợ',
    groupSummary: 'Cả nhóm chi {group} · phần bạn {mine}',
    addEntry: 'Thêm khoản chung',

    // Thẻ "Cần trả"
    toPayTitle: 'Cần trả',
    tapWhenPaid: 'Chạm khi đã chuyển tiền',

    // Thẻ thành viên
    rename: 'Đổi tên',
    linkCopied: 'Đã chép link',
    invite: 'Mời',
    renameTitle: 'Đổi tên sổ',

    // Danh sách khoản đã ghi
    noEntries: 'Chưa có khoản nào',
    settleLine: '{from} trả {to}',
    settleMeta: 'Trả nợ',
    paidBy: '{name} trả',
    yourShare: 'phần bạn {amount}',

    // Rời sổ
    leaveConfirm: 'Rời sổ "{name}"? Các khoản đã ghi vẫn còn cho người khác xem.',
    leave: 'Rời sổ này',

    // Bảng xem một lần trả nợ
    settleSheetTitle: 'Trả nợ',
    settleDetail: '{from} đã trả {to} **{amount}** ngày {day}',
    deleteSettleConfirm: 'Xoá lần trả nợ này?',
    delete: 'Xoá',

    // Bảng thêm / sửa khoản chung
    form: {
      titleEdit: 'Sửa khoản chung',
      titleNew: 'Khoản chung',
      amountAria: 'Số tiền',
      titlePlaceholder: 'Khoản gì? (Ăn tối, tiền nhà…)',
      dateAria: 'Ngày',
      whoPaid: 'Ai trả',
      splitFor: 'Chia cho',
      splitEqual: 'Chia đều',
      splitCustom: 'Tự nhập',
      left: 'Còn {amount} chưa chia',
      over: 'Dư {amount}',
      perPerson: 'Mỗi người {amount}',
      perPersonMine: ' · phần bạn {amount}',
      toWallet: 'Ghi vào ví của mình',
      toWalletSub: 'Phần của bạn tính vào ngân sách',
      accountAria: 'Nguồn tiền',
      categoryAria: 'Danh mục',
      save: 'Lưu',
      deleteConfirm: 'Xoá khoản này khỏi sổ chung? Mọi người sẽ không thấy nữa.',
      delete: 'Xoá',
      // Ghi chú tự thêm vào giao dịch trong ví riêng
      walletNote: 'Sổ chung: {name}',
    },

    // Bảng ghi đã trả nợ
    settleForm: {
      entryTitle: 'Trả nợ',
      sent: 'Đã chuyển',
      submit: 'Ghi đã trả',
    },

    // Bảng đặt tên sổ
    ledgerName: 'Tên sổ',
    save: 'Lưu',
  },

  /* ============ CÀI ĐẶT ============ */
  /* Cài đặt */
  settings: {
    // Danh sách mục ở màn Cài đặt (tiêu đề + dòng nhỏ bên dưới)
    menu: {
      account: 'Tài khoản & đăng xuất',
      accountNoLogin: 'Chưa đăng nhập Google',
      help: 'Hướng dẫn sử dụng',
      helpSub: 'Ghi chi tiêu, chia tiền, ngân sách, sao lưu…',
      look: 'Cá nhân hoá',
      lookSub: 'Tính năng, nền, màu, hình đại diện',
      money: 'Tiền & ngày trong tháng',
      moneySub: 'Đang có {cash} · lương ngày {day}',
      sources: 'Nguồn tiền',
      sourcesSub: '{n} thẻ / ví / tài khoản',
      categories: 'Danh mục',
      categoriesSub: '{n} danh mục',
      split: 'Chia tiền',
      splitSub: '{n} người hay chia cùng · {k} tỉ lệ riêng',
      ai: 'AI nhập tự động',
      aiUsing: 'Đang dùng {provider}',
      aiNoKey: 'Chưa nhập API key',
      data: 'Sao lưu & dữ liệu',
      dataDrive: 'Drive: {email}',
      dataSub: 'Xuất Excel, sao lưu',
    },

    // Tên 4 nhóm ở màn Cài đặt
    groups: { money: 'Tiền', remind: 'Nhắc nhở & khóa', look: 'Giao diện', data: 'Dữ liệu' },

    // Mục "Tiền & ngày trong tháng"
    money: {
      cashOnHand: 'Tiền đang có',
      savingsFund: 'Quỹ tiết kiệm riêng',
      partnerName: 'Người hay chia tiền cùng',
      daysTitle: 'Ngày trong tháng',
      cutoffDay: 'Chốt thẻ',
      dueDay: 'Hạn trả',
      salaryDay: 'Lương',
    },

    // Mục "Nguồn tiền" và "Danh mục"
    addSource: 'Thêm nguồn tiền',
    groupSpend: 'Chi tiêu',
    groupFixed: 'Cố định',
    groupIncome: 'Khoản thu',
    addCategory: 'Thêm danh mục',

    // Mục "Cách chia tiền": dòng mô tả từng cách chia
    split: {
      company: 'công ty',
      someone: 'người kia',
      meAll: 'mình trả hết',
      otherAll: '{other} trả hết',
      ratio: 'bạn {mine} phần : mỗi người {otherPart} phần',
      meNote: '{desc} — luôn có, không chia',
      add: 'Thêm tỉ lệ riêng',
    },

    // Mục "Cách chia tiền": danh sách người hay chia cùng
    people: {
      title: 'Người hay chia tiền cùng',
      hint: 'Cũng thêm được ngay lúc ghi khoản, ở dòng "Với ai?".',
      empty: 'Chưa có ai',
      add: 'Thêm người',
      formNew: 'Thêm người',
      formEdit: 'Sửa tên',
      name: 'Tên',
      namePlaceholder: 'Lan, Mẹ, Công ty…',
      save: 'Lưu',
      delete: 'Xóa',
      confirmDelete: 'Xóa "{name}" khỏi danh sách? Các khoản đã chia với người này vẫn giữ nguyên.',
    },
    ratiosTitle: 'Tỉ lệ riêng',
    ratiosHint: 'Hay chia lệch thì thêm tỉ lệ riêng, vd. 1:2.',
    ratiosEmpty: 'Chưa có tỉ lệ riêng',

    // Bảng thêm / sửa cách chia
    splitForm: {
      titleNew: 'Thêm tỉ lệ riêng',
      titleEdit: 'Sửa cách chia',
      name: 'Tên',
      namePlaceholder: 'Đi nhóm 1:3, Ăn chung 2:1…',
      withPartner: 'Với {name}',
      withCompany: 'Với công ty',
      minePart: 'Phần mình',
      otherPart: 'Mỗi người khác',
      example: 'Ví dụ {total} chia với 1 người: bạn {mine}, người kia {back}.',
      save: 'Lưu',
      delete: 'Xóa',
    },

    // Mục "AI nhập tự động"
    ai: {
      chooseAria: 'Chọn AI',
      apiKey: '{provider} API key',
      checking: 'Đang thử…',
      check: 'Kiểm tra',
      getKeyAt: 'Lấy key tại',
      keyLocal: '. Key chỉ lưu trên máy này.',
      model: 'Mô hình Gemini',
      modelOther: 'Tên khác…',
      privacyTitle: 'Bảo vệ thông tin',
      redact: 'Che thông tin cá nhân trước khi gửi AI',
      redactSub: 'Họ tên, số thẻ, số tài khoản, sđt, email, địa chỉ',
      privacyWords: 'Tên cần che (cách nhau dấu phẩy)',
      privacyWordsPlaceholder: 'Họ tên của bạn, tên người thân…',
      privacyHint: 'Riêng tư tuyệt đối: chọn "Trên máy" khi quét.',
      gmailTitle: 'Gmail nhận sao kê',
      gmailPick: 'Chọn khi đọc email lần đầu',
      gmailChange: 'Đổi',
      gmailQuery: 'Bộ lọc Gmail',
      gmailQueryPlaceholder: 'Để trống: biến động số dư + sao kê 30 ngày',
      gmailHint: 'Để trống là app tự tìm email biến động số dư, biên lai, sao kê của các ngân hàng / ví phổ biến.',
    },

    // Mục "Tài khoản & đăng xuất"
    account: {
      wipeConfirm: 'Đăng xuất mọi tài khoản và XOÁ toàn bộ dữ liệu trên máy này?\n\n',
      wipeHasDrive: 'Bản sao lưu trên Google Drive vẫn còn — đăng nhập lại là khôi phục được.',
      wipeNoDrive: 'Bạn CHƯA sao lưu Google Drive — dữ liệu sẽ mất hẳn.',
      driveTitle: 'Sao lưu Google Drive',
      notLoggedIn: 'Chưa đăng nhập',
      driveLogoutConfirm: 'Đăng xuất Google Drive? Máy này sẽ ngừng tự sao lưu.',
      logout: 'Đăng xuất',
      login: 'Đăng nhập',
      gmailTitle: 'Gmail đọc sao kê',
      borrowedTitle: 'Dùng máy mượn / đưa máy cho người khác',
      borrowedHint: 'Đăng xuất và xoá dữ liệu trên máy này.',
      wipeButton: 'Đăng xuất & xoá dữ liệu trên máy',
    },

    // Mục "Sao lưu & dữ liệu"
    data: {
      restoreConfirm: 'Thay toàn bộ dữ liệu hiện tại bằng file sao lưu?',
      badFile: 'File không đúng định dạng sao lưu của app.',
      viewTitle: 'Xem dữ liệu',
      viewHint: 'Giao dịch, ngân sách, trả góp.',
      exporting: 'Đang tạo file…',
      exportExcel: 'Xuất file Excel',
      jsonTitle: 'File sao lưu (.json)',
      jsonHint: 'Để chuyển máy hoặc khôi phục, không để xem.',
      download: 'Tải về',
      restore: 'Khôi phục',
      resetTitle: 'Làm lại từ đầu',
      resetAllConfirm: 'Xóa mọi thứ (cả danh mục, nguồn tiền) và cài đặt lại như mới?',
      resetAll: 'Như mới',
      clearConfirm: 'Xóa toàn bộ giao dịch, trả góp và ngân sách?',
      clear: 'Xóa hết',
    },
  },

  /* ============ THÊM / SỬA NGUỒN TIỀN, DANH MỤC ============ */
  /* Bảng thêm / sửa nguồn tiền và danh mục (Cài đặt, hoặc nút Thêm trong bảng ghi khoản) */
  manage: {
    // Tên các loại nguồn tiền
    kindCredit: 'Thẻ tín dụng',
    kindEwallet: 'Ví điện tử',
    kindBank: 'Ngân hàng',
    kindCash: 'Tiền mặt',

    // Bảng nguồn tiền (thẻ / ví)
    accountTitleEdit: 'Sửa nguồn tiền',
    accountTitleNew: 'Thêm nguồn tiền',
    accountName: 'Tên',
    accountNamePlaceholder: 'Vietcombank, ZaloPay, Ví tiền mặt…',
    spendCap: 'Hạn mức chi tự đặt mỗi kỳ',
    spendCapInfo: 'Mức bạn tự giới hạn để không quẹt quá tay mỗi kỳ sao kê. Không phải hạn mức ngân hàng cấp. Để trống = không đặt.',
    creditLimit: 'Hạn mức tín dụng (ngân hàng cấp)',
    creditLimitInfo: 'Tổng dư nợ tối đa ngân hàng cho phép trên thẻ. Chỉ để biết còn quẹt được bao nhiêu, không phải mức nên chi. Để trống = không theo dõi.',
    fixedDueDayUnset: 'Chưa đặt ngày',
    fixedDueDay: 'Ngày trả hằng tháng',
    fixedDueDayInfo: 'Ngày khoản này ra khỏi tài khoản mỗi tháng. Để trống = chưa rõ: dự báo giả định trả hôm nay (tháng sau: ngay sau ngày lương) và ghi rõ là giả định.',
    cardCutoff: 'Ngày chốt sao kê',
    cardDue: 'Ngày hạn trả',
    accountKindAria: 'Loại',
    accountInUseTitle: 'Đang có giao dịch dùng nguồn này',
    confirmDeleteAccount: 'Xóa {name}?',
    confirmMergeGoals: 'Tiền mục tiêu giữ ở {name} cũng chuyển sang {to}.',
    confirmMergeAccount: 'Xóa {name}? Các giao dịch của {name} sẽ chuyển sang {to}.',
    moveTo: 'Chuyển giao dịch sang',
    deleteAndMove: 'Xóa (chuyển giao dịch sang nguồn khác)',

    // Loại danh mục (ba nút)
    catKindSpend: 'Chi tiêu',
    catKindFixed: 'Cố định',
    catKindIncome: 'Khoản thu',

    // Bảng danh mục
    categoryTitleEdit: 'Sửa danh mục',
    categoryTitleNew: 'Thêm danh mục',
    categoryNamePlaceholder: 'Tên danh mục',
    colorAria: 'Màu',
    iconAria: 'Biểu tượng',
    confirmDeleteCategory: 'Xóa danh mục {name}?',

    // Nút dưới cùng (dùng chung cho hai bảng)
    save: 'Lưu',
    delete: 'Xóa',
    inUseCannotDelete: 'Đang có giao dịch, không xóa được',
  },

  /* ============ SAO LƯU GOOGLE DRIVE ============ */
  /* Sao lưu Google Drive */
  drive: {
    // Hỏi khi đăng nhập Drive mà bản trên Drive nhiều dữ liệu hơn máy này (máy mới / vừa xoá sạch)
    remoteHasMore: 'Google Drive đang có bản sao lưu {n} giao dịch (sửa lúc {remote}). Máy này chỉ có {m} giao dịch.\n\nTải bản trên Drive về máy này?',
    overwriteConfirm: 'Ghi đè bản trên Google Drive bằng dữ liệu của máy này?\n\nBản trên Drive ({n} giao dịch) sẽ bị thay thế và không lấy lại được.',
    keptRemote: 'Đã giữ nguyên bản trên Google Drive. Máy này chưa sao lưu.',
    // Trạng thái sao lưu (thẻ Google Drive ở mục Sao lưu & dữ liệu)
    status: {
      off: 'Chưa bật',
      syncing: 'Đang sao lưu…',
      ok: 'Đã sao lưu',
      needLogin: 'Cần đăng nhập lại',
      error: 'Lỗi sao lưu',
    },

    // Thẻ Google Drive
    title: 'Google Drive',
    notConfigured: 'Chưa cấu hình Google.',
    intro: 'Tự lưu vào Drive mỗi khi có thay đổi.',
    login: 'Đăng nhập Google',
    account: 'Tài khoản',
    statusLabel: 'Trạng thái',
    lastSync: 'Lần cuối',
    relogin: 'Đăng nhập lại',
    syncNow: 'Sao lưu ngay',
    logoutConfirm: 'Ngừng sao lưu và đăng xuất Google? Bản trên Drive vẫn được giữ.',
    logout: 'Đăng xuất',

    // Dải nhắc ở trang Tổng quan khi sao lưu bị ngắt
    bannerNeedLogin: 'Drive tạm dừng sao lưu · chạm để đăng nhập',
    bannerError: 'Drive lỗi sao lưu · chạm để xem',

    // Thông báo khi đăng nhập hết hạn
    sessionExpired: 'Phiên đăng nhập hết hạn. Bấm "Đăng nhập lại" để tiếp tục sao lưu.',

    // Hỏi khi Drive có bản sao lưu mới hơn máy này
    unknownTime: 'chưa rõ',
    newerConfirm: 'Google Drive có bản sao lưu mới hơn (sửa lúc {remote}).\nBản trên máy này sửa lúc {local}.\n\nTải bản trên Drive về máy này?',
  },

  /* ============ GIAO DIỆN: MÀU, HÌNH ĐẠI DIỆN ============ */
  /* Chọn giao diện (màu chủ đạo + hình đại diện) */
  look: {
    accentLabel: 'Màu chủ đạo',
    avatarLabel: 'Hình đại diện',
    // Tên các màu chủ đạo
    accents: {
      rose: 'Hồng',
      ocean: 'Xanh biển',
      forest: 'Xanh lá',
      violet: 'Tím',
      amber: 'Cam',
      slate: 'Xám',
    },
    // Tên các hình đại diện
    avatars: {
      girl: 'Nữ',
      boy: 'Nam',
      person: 'Ẩn',
      initial: 'Chữ cái',
    },
    nickname: 'Tên gọi (chỉ lưu trên máy này)',
    theme: 'Nền',
    themes: { light: 'Sáng', dark: 'Tối', system: 'Theo hệ thống' },
    ui2: 'Giao diện 2.0',
    ui2Info: 'Tắt để dùng màn hình cũ. Dữ liệu không đổi.',
  },

  /* ============ HƯỚNG DẪN SỬ DỤNG (Cài đặt → Hướng dẫn sử dụng) ============ */
  /*
   * Hướng dẫn sử dụng (Cài đặt → Hướng dẫn sử dụng). Mỗi mục: q = câu hỏi, a = câu trả lời.
   * Cách viết câu trả lời:
   *   - Dòng trống (\n\n) = sang đoạn mới.
   *   - Các dòng bắt đầu bằng "1. ", "2. "… = danh sách đánh số.
   *   - Các dòng bắt đầu bằng "- " = danh sách gạch đầu dòng.
   *   - **chữ** = in đậm.
   */
  guide: {
    /* Nút trên cùng: chạy lại phần hướng dẫn chỉ từng nút */
    replayTour: '**Xem lại hướng dẫn nhanh** — chỉ từng nút trên màn hình',

    addExpense: {
      q: 'Ghi một khoản chi',
      a:
        '1. Bấm nút **+** to ở giữa thanh dưới.\n' +
        '2. Nhập số tiền, chọn danh mục (Ăn uống, Mua sắm…).\n' +
        '3. Ghi chú nếu muốn (Shopee, Grab…).\n' +
        '4. **Ngày**: mặc định hôm nay, chạm để đổi. **Trả bằng**: thẻ / ví / tiền mặt nào — chọn **+ Thêm thẻ / ví…** nếu chưa có.\n' +
        '5. **Ai chịu khoản này?** — để **Mình trả** nếu bạn trả hết (xem mục chia tiền bên dưới).\n' +
        '6. Bấm **Lưu**.',
    },

    loan: {
      q: 'Cho vay, đi vay',
      a:
        'Bấm **+** → **Chuyển** → **Cho ai vay / vay của ai?** (hoặc vào màn **Chia tiền & vay nợ** → **Cho vay** / **Đi vay**). Chọn người, số tiền, ví → **Lưu**.\n\n' +
        'Khoản vay không tính là chi tiêu, chỉ cộng trừ vào số dư ví. Khi trả: chạm vào khoản đó → gõ số **Đã trả lại**.',
    },

    reconcile: {
      q: 'Đối chiếu sao kê thẻ',
      a: 'Tab **Thẻ** → **Đối chiếu sao kê** → chọn file sao kê PDF ngân hàng gửi. App chỉ ra khoản **chưa ghi** (bấm Thêm), khoản **lệch số tiền** (bấm Sửa), và khoản có trong app mà sao kê không có (nghi ghi trùng / nhầm thẻ) — chỉ xét khoản trong kỳ chốt đang xem.',
    },

    extras: {
      q: 'Lịch tiền, tổng kết tháng, ẩn số tiền',
      a: '**Lịch tiền**: màn chính → ô **Sắp tới**, xem ngày lương, hạn thẻ, khoản định kỳ trong tháng. **Tổng kết tháng**: đầu tháng app tự nhắc, hoặc vào Báo cáo → **Tổng kết tháng**. **Ẩn số tiền**: chạm hình con mắt góc trên. **Gợi ý ngân sách**: Ngân sách → Sửa ngân sách → **Gợi ý theo các tháng trước**.',
    },

    goals: {
      q: 'Để dành cho mục tiêu (du lịch, mua máy…)',
      a: 'Màn chính → thẻ **Mục tiêu** → **Thêm mục tiêu**: tên, số tiền cần, hạn. App tính mỗi tháng cần bỏ bao nhiêu. Mỗi lần để dành được thì bấm **Bỏ thêm**.\n\n' +
        'Tiền đã để dành từ trước thì bật **Tiền có từ trước**: vẫn cộng vào mục tiêu nhưng không tính là tiết kiệm của tháng này. Lỡ ghi rồi: **Sửa** mục tiêu → bật **Có từ trước** ở dòng đó.',
    },

    migrate: {
      q: 'Chuyển dữ liệu từ Money Lover, Misa',
      a: 'Trong app cũ, xuất dữ liệu ra file CSV hoặc Excel. Rồi vào **Cài đặt → Sao lưu & dữ liệu → Nhập từ app khác** → chọn file. App tự dò cột, cho xem trước rồi mới nhập. Nhập lại cùng file thì không bị trùng.',
    },

    remind: {
      q: 'Nhắc ghi chi tiêu, nhắc hạn trả thẻ',
      a: '**Cài đặt → Nhắc nhở** → **Cho phép thông báo**, rồi bật các nhắc nhở và chọn giờ. iPhone phải thêm app ra màn hình chính trước. Hôm nào chưa ghi khoản nào, màn chính cũng hiện lời nhắc.',
    },

    lock: {
      q: 'Khoá app bằng vân tay / Face ID',
      a: '**Cài đặt → Khoá app** → bật, đặt mã PIN 4–6 số, rồi bật **Mở bằng vân tay / Face ID** nếu máy hỗ trợ. Quên mã PIN thì phải xoá dữ liệu trên máy và khôi phục từ Google Drive, nên nhớ bật sao lưu.',
    },

    income: {
      q: 'Ghi tiền lương, tiền thưởng',
      a: 'Bấm **+** → chọn **Thu** ở góc trên → nhập số tiền → **Lưu**. Tiền thu hiện màu xanh trong Sổ chi.',
    },

    refund: {
      q: 'Được hoàn tiền / trả hàng',
      a: 'Bấm **+** → chọn **Hoàn** → nhập số tiền được trả lại → chọn danh mục của món đó (vd. Mua sắm) và thẻ / ví nhận lại tiền → **Lưu**. Số này trừ bớt vào chi tiêu và vào tiền phải trả thẻ.',
    },

    edit: {
      q: 'Sửa hoặc xoá khoản đã ghi',
      a: 'Vào **Sổ chi**, chạm vào khoản cần sửa → sửa rồi **Lưu**, hoặc bấm **Xóa**. Nhập lố tay? Cứ chạm vào sửa lại.\n\n' +
        'Đơn bị huỷ: mở khoản đó → bật **Đã huỷ** → **Lưu**. Khoản vẫn nằm trong Sổ chi (gạch ngang) nhưng không tính vào ngân sách, ví, thẻ.',
    },

    split: {
      q: 'Chia tiền với người thân, bạn bè',
      a:
        'Lúc ghi khoản chi, chọn cách chia ở hàng cuối: **Chia đều** (chia đều cho bạn và những người đi cùng), **Trả hộ** (người khác trả hết), **Tự nhập** (gõ số tiền từng người). ' +
        'Rồi chọn **Với ai?** — chọn được nhiều người; chưa có ai thì bấm **+ Người khác** gõ tên (Lan, Mẹ, Công ty…). ' +
        'App chỉ tính phần của bạn vào ngân sách, phần còn lại ghi là người đó nợ.\n\n' +
        '**Tự nhập**: gõ phần từng người, hoặc gõ **Phần mình** để phần còn lại tự chia đều cho những người đi cùng.\n\n' +
        'Khi họ trả: tab **Chia tiền** (hoặc ô **… nợ** ở màn chính) → chọn người → chạm khoản → **Trả đủ**. Trả một cục cho nhiều khoản: bấm **Nhận tiền**, app trừ vào khoản cũ nhất trước; trả dư thì phần dư vẫn vào ví.\n\n' +
        'Nhập sai: **Lịch sử nhận tiền** → chạm lần nhận → **Xoá lần nhận này**.\n\n' +
        'Hay chia lệch (vd. 1:2, mỗi người trả gấp đôi bạn): bấm **+ Tỉ lệ riêng** ngay lúc ghi. Sửa tên / xoá người: **Cài đặt → Chia tiền**.',
    },

    /* Chỉ hiện khi app có bật sổ chung */
    shared: {
      q: 'Sổ chung với nhiều người',
      a:
        'Bấm biểu tượng **nhóm người** ở góc trên → đăng nhập Google → **Tạo sổ chung** → bấm **Mời** để gửi link cho mọi người.\n\n' +
        'Ai trả gì thì ghi vào sổ, app tự tính ai nợ ai và gợi ý chuyển tiền ít lần nhất. Ví riêng của bạn không ai thấy.',
    },

    wallet: {
      q: 'Biết mình đang có bao nhiêu tiền',
      a:
        'Ở màn chính, thẻ **Ví của bạn** → **Nhập số dư**: gõ số tiền đang có trong từng ví / tài khoản (thẻ tín dụng thì gõ số đang nợ). ' +
        'Từ đó app tự cộng trừ theo các khoản bạn ghi và hiện **Tổng tài sản**.\n\n' +
        'Chuyển tiền giữa các ví của mình (trả nợ thẻ từ tài khoản, nạp Momo, rút tiền mặt): bấm **+** → chọn **Chuyển**, ' +
        'hoặc nút **Chuyển tiền** trong thẻ Ví. Khoản chuyển không tính là chi hay thu.\n\n' +
        'Số dư lệch với thực tế? Bấm **Sửa số dư** nhập lại số đúng là xong.',
    },
    recurring: {
      q: 'Khoản lặp lại hằng tháng (tiền nhà, Netflix, lương)',
      a:
        'Lúc ghi khoản đó lần đầu, bật **Lặp lại hàng tháng**. Các tháng sau, tới đúng ngày app tự ghi vào Sổ chi (lúc bạn mở app).\n\n' +
        'Xem, sửa số tiền, tạm dừng hoặc xoá ở **Cài đặt → Khoản định kỳ**.',
    },
    report: {
      q: 'Xem chi tiêu tăng hay giảm',
      a:
        'Màn chính → thẻ **Chi tiêu** → **Báo cáo**: chi và thu 6 tháng gần đây, tháng này so với tháng trước, ' +
        'mục nào đang tăng mạnh, và xu hướng từng danh mục. Chạm vào cột tháng để xem số của tháng đó.',
    },
    budget: {
      q: 'Đặt ngân sách tháng',
      a:
        'Tab **Ngân sách** → **Lập mới** → nhập thu nhập và số tiền định tiêu cho từng mục (để trống mục nào không cần).\n\n' +
        'Màn Tổng quan sẽ báo **Còn tiêu được** bao nhiêu. Chạm từng mục trong Ngân sách để xem đã chi gì và sửa; khoản cố định (gửi gia đình, gym…) có nút **Ghi đã chi** cho nhanh.\n\n' +
        'Ngân sách vượt lương thì bấm **Giảm ăn tiêu cho vừa**: app giảm đều các mục ăn tiêu, cho xem trước rồi mới lưu.',
    },

    card: {
      q: 'Thẻ tín dụng: kỳ sao kê, ngày trả, trả góp',
      a:
        'Đặt **ngày chốt** và **hạn trả** ở **Cài đặt → Tiền & ngày**. Ngày chốt chỉ dùng cho **sao kê thẻ**: khoản quẹt sau ngày chốt nằm ở kỳ trả sau (xem khoảng ngày dưới tên kỳ ở tab Thẻ). Ngân sách, sổ chi, báo cáo luôn tính theo **tháng dương lịch** (1 → 30/31).\n\n' +
        'Tab **Thẻ** cho biết kỳ này phải trả bao nhiêu. Trả góp: lúc ghi khoản chi trên thẻ, bật công tắc **Trả góp** rồi chọn số kỳ — app tự tính mỗi tháng. Khoản đã ghi thì mở ra, bật **Chuyển thành trả góp** (nhập **Phí chuyển đổi** nếu ngân hàng tính). Lãi, phí: chạm vào khoản đó ở tab **Thẻ**.\n\n' +
        'Không dùng thẻ? Xoá thẻ ở **Cài đặt → Nguồn tiền**, phần thẻ sẽ tự ẩn.',
    },

    scan: {
      q: 'Đọc email ngân hàng, ảnh chụp, sao kê',
      a:
        'Bấm **+** → **AI quét**:\n\n' +
        '- **Đọc email ngân hàng**: app lấy cả **email biến động số dư** (mỗi lần trừ / cộng tiền) và **email sao kê** trong 30 ngày gần nhất. Hộp thư nhận sao kê có thể khác tài khoản đăng nhập app. Bấm **Giới hạn** bên dưới để chọn chỉ đọc 7 / 30 / 90 ngày hoặc **từ lần trước**, tối đa bao nhiêu email, và chỉ email của ngân hàng nào.\n' +
        '- **Quét ảnh / file PDF**: ảnh chụp màn hình giao dịch, file sao kê tải về.\n\n' +
        'Chưa nhận email biến động? Vào app ngân hàng, bật **thông báo biến động số dư qua email** (thường miễn phí, khác với SMS tốn phí).\n\n' +
        'App liệt kê các khoản tìm được. **Chạm vào từng dòng để sửa** danh mục, số tiền, cách chia…, bỏ tick dòng không muốn, rồi bấm **Thêm**. Khoản vừa có trong email biến động vừa có trong sao kê sẽ được đánh dấu **trùng?** và tự bỏ tick.\n\n' +
        '**Dùng AI** cần key Gemini miễn phí: **Cài đặt → AI nhập tự động**. Chế độ **Trên máy** không cần key, không gửi dữ liệu đi đâu, nhưng chỉ đọc được email và PDF (ảnh chụp cần AI).',
    },

    backup: {
      q: 'Sao lưu, đổi điện thoại',
      a:
        'Dữ liệu nằm trên máy bạn. Để không mất: **Cài đặt → Sao lưu & dữ liệu → Đăng nhập Google**, app tự lưu vào Google Drive của bạn mỗi lần sửa.\n\n' +
        'Đổi máy: mở app trên máy mới → **Khôi phục từ Google Drive**. Muốn xem bằng Excel: **Xuất file Excel**.',
    },

    install: {
      q: 'Cài app lên màn hình điện thoại',
      a:
        '- **Android:** mở link bằng Chrome → nút ⋮ → **Cài đặt ứng dụng**.\n' +
        '- **iPhone:** mở bằng **Safari** → nút Chia sẻ → **Thêm vào MH chính**.',
    },

    look: {
      q: 'Đổi màu, hình đại diện, nền sáng / tối, ẩn tính năng',
      a: 'Chạm hình đại diện → **Tôi → Cá nhân hoá**.\n\n- **Tính năng**: tắt những phần không dùng (thẻ, trả góp, chia tiền, mục tiêu, sổ chung). Tắt chỉ ẩn, không xoá dữ liệu.\n- **Nền**: Sáng, Tối hoặc Theo hệ thống.\n- **Màu chủ đạo** và **hình đại diện** (có kiểu chữ cái đầu tên).',
    },

    privacy: {
      q: 'Dữ liệu của tôi có ai xem được không?',
      /* {sharedNote} = câu sharedNote bên dưới (chỉ khi app có bật sổ chung), còn không thì bỏ trống */
      a: 'Không. Dữ liệu chỉ nằm trên máy bạn và Google Drive của chính bạn (thư mục ẩn, chỉ app này đọc được). Không có máy chủ nào lưu chi tiêu của bạn{sharedNote}.',
      sharedNote: ', trừ những khoản bạn tự ghi vào sổ chung',
    },
  },

  /* ============ THÔNG BÁO LỖI, TÊN MẶC ĐỊNH CHO NGƯỜI MỚI ============ */
  /* Thông báo lỗi / trạng thái (AI, Gmail, Google Drive, sổ chung) và tên mặc định cho người mới */
  errors: {
    /* --- Gemini: khi quét giao dịch bằng AI --- */
    geminiEmpty: 'Gemini không trả kết quả (có thể nội dung bị chặn), thử ảnh khác nhé.',
    geminiBadFormat: 'Gemini trả về kết quả không đúng định dạng, thử lại nhé.',
    geminiUnreadable: 'Gemini trả về kết quả không đọc được, thử lại nhé.',
    geminiBadKey: 'Gemini API key không đúng.',
    geminiNoPermission: 'API key không có quyền dùng Gemini API (kiểm tra project trong AI Studio).',
    geminiNoModel: 'Không tìm thấy mô hình "{model}". Sửa tên mô hình trong Cài đặt.',
    geminiQuota: 'Hết lượt miễn phí hôm nay hoặc gửi quá nhanh, thử lại sau nhé.',
    geminiBusy: 'Máy chủ Gemini đang quá tải (đã tự đổi mô hình). Đợi 1–2 phút rồi hỏi lại nhé.',
    geminiSlow: 'Gemini trả lời quá lâu (đã tự đổi mô hình). Kiểm tra mạng rồi hỏi lại nhé.',
    geminiSwitching: 'Gemini bận, đang đổi mô hình…',
    geminiStatus: 'Gemini báo lỗi {status}: {message}',
    geminiOffline: 'Không gửi được yêu cầu tới Gemini (mất mạng, hoặc trình chặn quảng cáo/VPN đang chặn googleapis.com).',
    geminiOther: 'Lỗi khi gọi Gemini: {message}',

    /* --- Gemini: nút "Thử kết nối" trong Cài đặt → AI nhập tự động --- */
    pingOk: 'Kết nối tốt ({model}).',
    pingEmpty: 'Gemini có trả lời nhưng rỗng.',
    pingBadKey: 'Key không đúng — copy lại key trong AI Studio.',
    pingNoPermission: 'Key không có quyền dùng Gemini API (kiểm tra project của key trong AI Studio).',
    pingNoModel: 'Không có mô hình "{model}" — chọn 3.8 Flash hoặc 3.5 Flash-Lite trong ô Mô hình.',
    pingQuota: 'Key đúng nhưng đã hết lượt miễn phí lúc này, thử lại sau.',
    pingStatus: 'Gemini báo lỗi {status}: {message}',
    pingOffline: 'Không gửi được yêu cầu: mất mạng, hoặc trình chặn quảng cáo / VPN / DNS chặn generativelanguage.googleapis.com.',
    pingOther: 'Lỗi: {message}',

    /* --- Claude: khi quét giao dịch bằng AI --- */
    claudeRefusal: 'AI từ chối xử lý nội dung này.',
    claudeUnreadable: 'AI trả về kết quả không đọc được, thử lại nhé.',
    claudeBadKey: 'Claude API key không đúng.',
    claudeNoPermission: 'API key không có quyền dùng mô hình này.',
    claudeRateLimit: 'Gửi quá nhiều yêu cầu, đợi chút rồi thử lại.',
    claudeOffline: 'Không kết nối được tới Claude. Kiểm tra mạng.',
    claudeStatus: 'Claude báo lỗi {status}: {message}',

    /* Khi bấm AI quét mà chưa nhập key ({provider} = Gemini hoặc Claude) */
    noApiKey: 'Chưa nhập {provider} API key trong Cài đặt.',

    /* --- File PDF có mật khẩu (hộp thoại hỏi mật khẩu) --- */
    pdfWrongPassword: 'Sai mật khẩu. ',
    pdfAskPassword: 'File "{filename}" có mật khẩu.\nNhập mật khẩu (thường ngân hàng ghi trong email gửi sao kê):',
    pdfSkipped: 'Đã bỏ qua {filename}',
    pdfTooManyTries: 'Sai mật khẩu quá nhiều lần, bỏ qua {filename}',

    /* --- Đọc email ngân hàng (Gmail) --- */
    gmailApiOff: 'Gmail API chưa được bật trong project Google Cloud. Bấm link dưới, chọn "Enable", đợi 1–2 phút rồi thử lại.',
    gmailNoScope: 'App chưa được cấp quyền đọc Gmail. Bấm đọc email lại và tick ô "Xem email của bạn".',
    gmailDenied: 'Gmail từ chối truy cập: {message}',
    gmailNoConfig: 'Chưa cấu hình Google.',
    gmailNotGranted: 'Không được cấp quyền Gmail.',
    gmailUnticked: 'Bạn chưa tick ô "Xem email của bạn" lúc đăng nhập. Bấm đọc email lại và nhớ tick ô đó nhé.',
    gmailExpired: 'Phiên Gmail hết hạn, thử lại.',
    gmailStatus: 'Gmail lỗi {status}',

    /* --- Đăng nhập Google / sao lưu Google Drive --- */
    popupClosed: 'Bạn đã đóng cửa sổ đăng nhập.',
    signInFailed: 'Đăng nhập thất bại.',
    googleScriptFailed: 'Không tải được Google Sign-In. Kiểm tra kết nối mạng.',
    driveNoConfig: 'Chưa cấu hình VITE_GOOGLE_CLIENT_ID.',
    driveStatus: 'Google Drive lỗi {status}: {message}',
    googleSessionExpired: 'Phiên đăng nhập Google đã hết hạn.',

    /* --- Sổ chung (Firebase) --- */
    firebaseGoogleOff: 'Firebase chưa bật đăng nhập Google (Authentication → Sign-in method → Google).',
    firebaseWrongProject: 'Firebase không nhận tài khoản này. Vào Firebase → Authentication → Sign-in method → Google → dán Client ID của app vào ô "Allowlist client IDs from external projects" rồi Save.',
    /* Tên hiện khi tài khoản Google không có tên */
    firebaseNoName: 'Bạn',
    inviteInvalid: 'Link mời không đúng, hoặc sổ đã bị xoá.',

    /* Tên mặc định cho người mới mở app lần đầu */
    starter: {
      categories: {
        shopping: 'Mua sắm',
        food: 'Ăn uống',
        dating: 'Hẹn hò',
        transport: 'Đi lại',
        gift: 'Quà tặng',
        beauty: 'Làm đẹp',
        bills: 'Hóa đơn',
        health: 'Sức khỏe',
        fun: 'Giải trí',
        other: 'Khác',
        family: 'Gia đình',
        gym: 'Gym',
        saving: 'Tiết kiệm',
        salary: 'Lương',
        bonus: 'Thưởng',
        giftIn: 'Được tặng',
        otherIn: 'Thu khác',
      },
      accounts: {
        card: 'Thẻ tín dụng',
        bank: 'Tài khoản lương',
        momo: 'Momo',
        cash: 'Tiền mặt',
      },
      /* Tên người hay chia tiền cùng (Cài đặt → Tiền & ngày) */
      partnerName: 'Người ấy',
      /* Cách chia tiền: "Mình trả" luôn có; hai cách sau là gợi ý cho người mới ({partner} = tên người chia cùng) */
      splitMe: 'Mình trả',
      splitHalf: 'Chia đều',
      splitPartner: 'Trả hộ',
      /* Tên khoản khi email ngân hàng không ghi nội dung giao dịch */
      unknownMerchant: 'Giao dịch',
    },
  },

  /* ============ VÍ CỦA BẠN: SỐ DƯ, TỔNG TÀI SẢN (màn chính) ============ */
  wallet: {
    // Sổ chi tiết từng ví (bấm vào 1 ví ở ô Tài sản)
    paidBack: 'trả lại',
    paidBackLater: 'trả lại thêm',
    ledgerStart: 'Số dư nhập {date}',
    ledgerStartOld: 'Số dư ban đầu',
    ledgerNow: 'Hiện có',
    // Một lần người khác chuyển trả nhiều khoản: gộp 1 dòng, chạm mở ra
    receiptGroup: '{name} trả lại · {n} khoản',
    ledgerEmpty: 'Chưa có khoản nào sau ngày nhập số dư.',
    staleAnchor: 'Số dư {names} nhập bằng bản cũ, có thể thiếu tiền bạn bè đã trả lại. Chạm để nhập lại số dư thật.',
    title: 'Ví của bạn',
    // Khi chưa nhập số dư nguồn nào
    emptyText: 'Nhập số dư từng ví / tài khoản để biết mình đang có bao nhiêu.',
    enter: 'Nhập số dư',
    // Khi đã có số dư
    edit: 'Cập nhật nhanh',
    stop: 'Thôi theo dõi số dư ví này',
    stopConfirm: 'Thôi theo dõi số dư {name}? Lịch sử xác nhận vẫn giữ.',
    total: 'Tổng tài sản',
    debt: 'nợ {amount}',
    notSet: 'chưa nhập',
    transfer: 'Chuyển tiền',
    // Bảng nhập số dư
    sheetTitle: 'Số dư hiện tại',
    sheetHint: 'Nhập số đang có, app tự cộng trừ tiếp.',
    balanceLabel: 'Đang có',
    debtLabel: 'Đang nợ',
    leaveEmpty: 'Để trống nếu không muốn theo dõi nguồn này',
    save: 'Lưu',
  },

  /* ============ LỊCH GÓP MỤC TIÊU (TASK-0024) ============ */
  goalPlan: {
    title: 'Lịch góp · {name}',
    info: 'Lịch chỉ để dự báo, app không tự chuyển tiền. Góp xong thì bấm Bỏ thêm. Kỳ nào bỏ lỡ app không tự góp bù.',
    amount: 'Góp mỗi tháng',
    forDeadline: '{amount} để kịp {date}',
    when: 'Ngày góp',
    byDay: 'Chọn ngày',
    bySalary: 'Ngày lương ({day})',
    dayN: 'Ngày {day}',
    link: 'Tiền góp lấy từ',
    linkInfo: 'Ngân sách Để dành: lịch này nằm trong số Để dành đã đặt, app chỉ chừa thêm phần vượt. Khoản riêng: cộng thêm ngoài ngân sách.',
    inBudget: 'Ngân sách Để dành',
    separate: 'Khoản riêng',
    askLink: 'Chọn một để tính đúng số cần chừa',
    flexible: 'Có thể nhường khi cần',
    flexibleInfo: 'Bật: khi mua lấn kế hoạch, app gợi ý góp ít đi một kỳ. Tắt: app không bao giờ đề xuất động tới mục tiêu này.',
    extras: 'Góp thêm một lần',
    extrasN: 'Góp thêm một lần ({n})',
    extraAmount: 'Số tiền',
    extraDate: 'Ngày dự kiến',
    extraAdd: 'Thêm',
    remove: 'Bỏ',
    less: '{date} góp ít đi {amount}',
    restore: 'Góp đủ lại',
    none: 'Chưa có lịch góp',
    reach: 'Dự kiến đạt {date}',
    noReach: 'Lịch này chưa đủ tới đích',
    next: 'Kỳ tới {amount} · {date}',
    short: 'Góp đủ lịch thì thiếu {amount} từ {date}',
    already: 'Đang thiếu tiền từ {date}, chưa kể mục tiêu',
    save: 'Lưu',
  },

  /* ============ CẬP NHẬT NHANH (TASK-0023) ============ */
  quickUpdate: {
    title: 'Cập nhật nhanh',
    info: 'Nhập số thật đang có. Chạm ✓ nếu số app đang đúng. Ô để trống giữ số cũ. Phần chênh được để riêng, app không tạo giao dịch bù.',
    wallets: 'Ví, tài khoản',
    cards: 'Thẻ còn phải trả',
    goals: 'Tiền mục tiêu thực có',
    debts: 'Nợ còn lại',
    cardDebt: '{card} · tổng nợ',
    due: 'hạn {date}',
    owed: '{name} nợ bạn',
    owe: 'Bạn nợ {name}',
    empty: 'chưa nhập',
    sameAria: '{name}: số app đang đúng',
    save: 'Lưu {n} số',
    saveNone: 'Lưu',
    undo: 'Hoàn tác',
    last: 'Cập nhật {date}',
    undoConfirm: 'Bỏ lần cập nhật {date}? Các ví, thẻ về số trước đó.',
    checkGoal: 'Mục tiêu {name}',
    checkDiff: 'thực tế {amount} · app {app}',
  },

  /* ============ THẺ CÒN PHẢI TRẢ (P0-11) ============ */
  cardLeft: {
    row: 'Ngân hàng báo còn {amount} · {date}',
    check: 'Cần xem lại',
    guessRow: 'Khoản trả ngoài app chưa rõ',
    title: '{card} · hạn {date}',
    info: 'Số ngân hàng báo còn phải trả là một mốc riêng: không đổi số sao kê, không ghi thành khoản đã trả. Trả sau mốc thì trừ một lần. Trả trước mốc mà ghi muộn thì không trừ lại. "Chưa rõ" là phần app chưa có giao dịch giải thích.',
    app: 'Sao kê (app tính)',
    statement: 'Sao kê đã xác nhận',
    paid: 'Đã trả trong app',
    outside: 'Đã trả ngoài app',
    unknown: 'Chưa rõ',
    more: 'Ngân hàng đòi thêm',
    left: 'Còn phải trả',
    guess: '{amount} "đã trả ngoài app" do app tự ghi khi Cập nhật nhanh {date}. Bạn có trả thật không?',
    guessNo: 'Không, bỏ đi',
    guessYes: 'Có trả',
    askPay: 'Trả thẻ {amount} ngày {date}: số ngân hàng báo đã trừ khoản này chưa?',
    askRefund: 'Hoàn tiền {amount} ngày {date}: số ngân hàng báo đã trừ khoản này chưa?',
    why: {
      statement: 'Số sao kê vừa xác nhận không khớp số còn phải trả.',
      payment: 'Một lần trả hoặc hoàn tiền đã tính trong số này bị sửa hoặc xoá.',
      less: 'Giao dịch của kỳ này đã bớt đi.',
      installment: 'Trả góp của kỳ này đã đổi.',
      outside: 'Khoản trả ngoài app đã bị bỏ.',
    },
    still: 'Vẫn còn {amount}',
    enter: 'Ngân hàng báo còn phải trả',
    save: 'Lưu số còn phải trả',
    history: 'Các lần xác nhận',
    current: 'đang dùng',
    drop: 'Bỏ',
    todo: 'Xem lại số còn phải trả {card}',
  },

  /* ============ ĐỐI SOÁT SỐ DƯ (TASK-0023) ============ */
  balanceCheck: {
    states: { confirmed: 'Đã xác nhận', estimate: 'Ước tính', open: 'Chưa đối soát', stale: 'Cần cập nhật', missing: 'Thiếu dữ liệu' },
    askTitle: 'Cần xác nhận ({n})',
    askInfo: 'Các khoản này cùng ngày bạn nhập số dư nên app chưa biết xảy ra trước hay sau. Chưa trả lời: tiền vào chưa cộng, tiền ra vẫn trừ.',
    askLine: '{wallet} {amount} lúc {time} đã gồm chưa?',
    askLineNoTime: '{wallet} {amount} đã gồm chưa?',
    askIn: 'Đã gồm',
    askAfter: 'Chưa gồm',
    gap: 'Chênh {amount}',
    gapDone: 'Chênh {amount} · đã xử lý',
    later: 'Để sau',
    gapTitle: 'Phần chênh',
    gapInfo: 'Số dư đang dùng là số bạn xác nhận. Phần chênh để riêng, không tính vào thu chi. Chạm một khoản nếu đó là nguyên nhân, chạm lại để bỏ. Ghi thêm khoản thiếu vào đúng ngày thì phần chênh tự nhỏ lại.',
    expected: 'App tính',
    confirmedAt: 'Xác nhận {date}',
    diff: 'Chênh',
    left: 'Còn chưa rõ',
    causes: 'Có thể do',
    kinds: {
      twice: 'có thể ghi 2 lần',
      guess: 'ví nhận do app đoán',
      receipt: 'tiền trả lại',
      goal: 'góp mục tiêu, ví chưa trừ',
      ask: 'chưa rõ đã gồm chưa',
      transfer: 'chuyển nội bộ',
      income: 'tiền vào',
      spend: 'tiền ra',
    },
    exact: 'đúng số chênh',
    more: 'Xem thêm {n}',
    fewer: 'Thu gọn',
    doLater: 'Để sau',
    close: 'Không tìm nữa',
    reopen: 'Tìm lại',
    into: 'Về ví',
    link: 'Là khoản Thu "{name}" {date}?',
    linked: 'Đã nối khoản Thu "{name}" · bỏ nối',
    history: 'Các lần xác nhận ({n})',
    endOfDay: 'cuối ngày',
    sources: { user: 'nhập tay', statement: 'sao kê', quick: 'cập nhật nhanh' },
    undo: 'Hoàn tác',
    remove: 'Bỏ',
    undoConfirm: 'Bỏ số {amount} ngày {date}? Ví về mốc trước đó.',
    removeOld: 'Bỏ số {amount} ngày {date} khỏi lịch sử?',
  },

  /* ============ KHOẢN ĐỊNH KỲ (Cài đặt → Khoản định kỳ) ============ */
  recurring: {
    // Dòng trong danh sách Cài đặt
    menuTitle: 'Khoản định kỳ',
    menuSub: '{n} khoản tự ghi mỗi tháng',
    menuEmpty: 'Tiền nhà, Netflix, lương… tự ghi mỗi tháng',
    // Danh sách
    hint: 'Tới ngày, app tự ghi vào Sổ chi (lúc bạn mở app).',
    empty: 'Chưa có khoản định kỳ nào',
    add: 'Thêm khoản định kỳ',
    rowMeta: 'Ngày {day} hằng tháng · lần tới {next}',
    paused: 'Đang tạm dừng',
    // Bảng thêm / sửa
    formNew: 'Khoản định kỳ mới',
    formEdit: 'Sửa khoản định kỳ',
    name: 'Tên',
    namePlaceholder: 'Tiền nhà, Netflix, Lương…',
    amount: 'Số tiền',
    kindExpense: 'Chi',
    kindIncome: 'Thu',
    category: 'Danh mục',
    account: 'Nguồn tiền',
    day: 'Ngày trong tháng',
    dayHint: 'Tháng nào ngắn hơn thì ghi vào ngày cuối tháng.',
    split: 'Cách chia',
    withWho: 'Với ai',
    pause: 'Tạm dừng',
    pauseHint: 'Không tự ghi nữa cho tới khi bật lại',
    save: 'Lưu',
    delete: 'Xóa',
    confirmDelete: 'Xóa khoản định kỳ "{name}"? Các khoản đã ghi trước đó vẫn giữ nguyên.',
  },

  /* ============ BÁO CÁO (màn chính → Chi tiêu → Báo cáo) ============ */
  report: {
    // Tiêu đề màn hình, nút điều hướng
    title: 'Báo cáo',

    // Thẻ tóm tắt kỳ hiện tại
    nowTitle: 'Tháng này (tạm tính)',
    spent: 'Tổng chi (cả cố định, trả góp)',
    income: 'Thu',
    saving: 'Để dành',
    overspent: 'Chi quá thu',
    savingRate: '{pct}% thu nhập',
    vsPrevMore: '+{pct}% so với tháng trước',
    vsPrevLess: '−{pct}% so với tháng trước',
    vsPrevSame: 'Ngang tháng trước',

    // Biểu đồ cột 6 tháng
    chartTitle: 'Chi 6 tháng gần đây',
    monthShort: 'T{m}',
    legendSpent: 'Chi',
    legendIncome: 'Thu',
    partial: 'đang chạy',
    chartAria: 'Biểu đồ chi và thu 6 tháng',
    barAria: '{month}: chi {spent}, thu {income}',

    // Điểm đáng chú ý
    insightsTitle: 'Điểm đáng chú ý',
    insightUp: '**{name}** tăng {pct}% so với trung bình {n} tháng trước',
    insightUpPrev: '**{name}** tăng {pct}% so với tháng trước',
    insightDown: '**{name}** giảm {pct}% so với trung bình {n} tháng trước',
    insightDownPrev: '**{name}** giảm {pct}% so với tháng trước',
    insightTop: 'Chi nhiều nhất: **{name}** ({amount}, {pct}%)',
    insightAvg: 'Trung bình {n} tháng trước chi **{amount}**/tháng',
    insightAvgPrev: 'Tháng trước chi **{amount}**',
    insightsNone: 'Chưa có gì đặc biệt, mọi thứ đều ổn.',

    // Xu hướng theo danh mục
    catTitle: 'Theo danh mục',
    catAvg: 'Trung bình {amount}/tháng',
    catAria: 'Biểu đồ chi {name} 6 tháng',
    otherCategory: 'Khác',

    // Chưa có dữ liệu
    emptyTitle: 'Chưa có gì để báo cáo',
    emptyText: 'Ghi vài khoản chi, báo cáo sẽ hiện ở đây.',
  },
  /* ============ KHI APP BỊ LỖI (thay cho màn trắng) ============ */
  crash: {
    title: 'Ví Gọn gặp lỗi',
    text: 'Dữ liệu của bạn vẫn an toàn. Thử tải lại; chưa được thì bấm Sửa lỗi để xoá bản cũ trong máy.',
    reload: 'Tải lại',
    fix: 'Sửa lỗi',
  },

  /* ============ MỤC TIÊU TIẾT KIỆM (màn chính → thẻ Mục tiêu) ============ */
  goals: {
    title: 'Mục tiêu tiết kiệm',
    tile: 'Mục tiêu',
    tileEmpty: 'Đặt mục tiêu',
    tileEmptySub: 'Du lịch, mua máy…',
    tileSub: '{pct}% · {name}',
    empty: 'Đặt số tiền và hạn, app tính mỗi tháng cần bỏ bao nhiêu.',
    add: 'Thêm mục tiêu',
    monthly: 'Mỗi tháng bỏ {amount} để kịp {date}',
    noDeadline: 'Còn thiếu {amount}',
    late: 'Đã qua hạn {date} · còn thiếu {amount}',
    done: 'Đã đủ 🎉',
    deposit: 'Bỏ thêm',
    withdraw: 'Rút ra',
    // Bảng thêm / sửa
    formNew: 'Mục tiêu mới',
    formEdit: 'Sửa mục tiêu',
    name: 'Tên',
    namePlaceholder: 'Đi Đà Lạt, iPhone mới, Quỹ khẩn cấp…',
    target: 'Số tiền cần',
    deadline: 'Hạn (không bắt buộc)',
    startSaved: 'Đã có sẵn',
    icon: 'Biểu tượng',
    save: 'Lưu',
    delete: 'Xóa mục tiêu',
    confirmDelete: 'Xóa mục tiêu "{name}"?',
    // Bảng bỏ thêm / rút ra
    depositTitle: 'Bỏ thêm vào "{name}"',
    withdrawTitle: 'Rút ra từ "{name}"',
    amount: 'Số tiền',
    depositHint: 'Chỉ ghi vào mục tiêu, không tạo giao dịch và không trừ ví.',
    // Tiền đã để dành từ trước: không tính là tiết kiệm của tháng nào
    opening: 'Tiền có từ trước',
    openingHint: 'Không tính vào tiết kiệm tháng này',
    openingShort: 'Có từ trước',
    order: 'Ưu tiên',
    pin: 'Ghim',
    unpin: 'Bỏ ghim',
    up: 'Lên trước',
    down: 'Xuống sau',
    planSet: 'Đặt lịch góp',
    planEdit: 'Lịch góp',
    history: 'Các lần bỏ tiền',
    historyDelete: 'Xoá',
    // Tiền đang ở đâu (P0-09)
    place: 'Tiền đang ở đâu',
    placeFrom: 'Rút từ đâu',
    placeInfo: 'Còn trong ví: app giữ phần này, không tính vào tiền có thể chi. Đã chuyển ra ngoài: số dư ví đã giảm nên app không trừ nữa. Chưa rõ: app tạm giữ và ghi Ước tính. Đổi ở đây không tạo giao dịch, không đổi số dư ví.',
    placeUnsure: 'Chưa rõ',
    placeOut: 'Đã chuyển ra ngoài',
    placeIn: 'Trong {name}',
    placeGone: 'Ví đã xoá',
    link: 'Giao dịch đã trừ ví',
    linkNone: 'Chưa nối giao dịch',
    linkGone: 'Giao dịch không còn',
    linkOption: '{date} · {name} · {amount}',
    state: {
      held: '',
      out: '',
      linked: '',
      unsure: 'Ước tính',
      guess: 'Ước tính: có giao dịch Để dành cùng tháng',
      opening: 'Chưa xác minh',
      broken: 'Kiểm tra: giao dịch đã nối không đủ số tiền này',
      gone: 'Kiểm tra: ví đã ghi không còn',
    },
    verify: 'Xác minh nơi giữ tiền',
    over: 'Tiền mục tiêu đang giữ {held} nhiều hơn số dư {name} ({balance}): lệch {amount}',
    allWallets: 'các ví',
    confirmDeleteHeld: '{amount} đang giữ sẽ quay lại tiền có thể chi. Không tạo giao dịch.',
  },

  /* ============ VAY / CHO VAY (màn Chia tiền) ============ */
  loan: {
    lend: 'Cho vay',
    borrow: 'Đi vay',
    editLend: 'Khoản cho vay',
    editBorrow: 'Khoản đi vay',
    whoLend: 'Cho ai vay?',
    whoBorrow: 'Vay của ai?',
    newPerson: '+ Người khác',
    newPersonPrompt: 'Tên người',
    amount: 'Số tiền',
    account: 'Tiền ra từ',
    accountBorrow: 'Tiền vào',
    date: 'Ngày',
    note: 'Ghi chú',
    notePlaceholder: 'Mượn đóng học phí…',
    paidBack: 'Đã trả lại',
    save: 'Lưu',
    delete: 'Xóa',
    confirmDelete: 'Xóa khoản này?',
    // Tên hiện trong sổ chi
    lendMerchant: 'Cho {name} vay',
    borrowMerchant: 'Vay {name}',
    lendMeta: 'Cho vay · còn {amount}',
    borrowMeta: 'Đi vay · còn nợ {amount}',
    loanDone: 'Đã trả xong',
    // Màn Chia tiền
    youOwe: 'Bạn đang nợ',
    owedLine: '{date} · vay {amount}',
    hint: 'Cho vay / đi vay không tính là chi tiêu, chỉ cộng trừ vào số dư ví.',
    fromTransfer: 'Cho ai vay / vay của ai? Ghi ở đây →',
    tileOwe: 'Bạn đang nợ',
    tileOweSub: '{n} người',
    tileEmpty: 'Nợ & cho vay',
    tileEmptySub: 'Bấm để ghi cho mượn / đi mượn',
  },

  /* ============ KHOÁ APP (Cài đặt → Khoá app) ============ */
  lock: {
    menu: 'Khoá app',
    menuOn: 'Đang bật',
    menuOff: 'Vân tay, Face ID hoặc mã PIN',
    title: 'Ví Gọn đang khoá',
    enterPin: 'Nhập mã PIN',
    wrongPin: 'Sai mã, thử lại',
    useBio: 'Dùng vân tay / Face ID',
    enable: 'Khoá app',
    enableSub: 'Hỏi mã khi mở app',
    setPin: 'Đặt mã PIN (4–6 số)',
    confirmPin: 'Nhập lại mã PIN',
    pinMismatch: 'Hai mã không giống nhau',
    pinShort: 'Mã PIN cần 4–6 số',
    savePin: 'Lưu mã PIN',
    changePin: 'Đổi mã PIN',
    bio: 'Mở bằng vân tay / Face ID',
    bioSub: 'Vân tay lỗi thì vẫn mở được bằng mã PIN',
    bioUnavailable: 'Máy / trình duyệt này chưa cho app web dùng vân tay / Face ID. Vẫn khoá được bằng mã PIN.',
    bioFailed: 'Không bật được vân tay / Face ID',
    forgot: 'Quên mã PIN?',
    forgotConfirm: 'Quên mã PIN thì chỉ còn cách xoá dữ liệu trên máy này rồi khôi phục lại từ Google Drive hoặc file sao lưu. Xoá?',
    note: 'Khoá app để người khác cầm máy không xem được. Khoá chỉ áp dụng trên máy này.',
    bioUser: 'Ví Gọn',
  },

  /* ============ NHẮC NHỞ / THÔNG BÁO (Cài đặt → Nhắc nhở) ============ */
  remind: {
    menu: 'Nhắc nhở',
    menuOff: 'Nhắc ghi chi tiêu, hạn trả thẻ',
    menuOn: '{n} nhắc nhở đang bật',
    permTitle: 'Thông báo',
    permAsk: 'Cho phép thông báo',
    permOn: 'Đã cho phép thông báo',
    permDenied: 'Thông báo đang bị chặn. Vào cài đặt điện thoại / trình duyệt → Ví Gọn → cho phép Thông báo.',
    permUnsupported: 'Trình duyệt này không gửi thông báo được. Bạn vẫn thấy lời nhắc ngay trong app.',
    iosHint: 'iPhone: **Chia sẻ → Thêm vào MH chính**, mở app từ đó rồi bật.',
    daily: 'Nhắc ghi chi tiêu',
    dailySub: 'Hôm nào chưa ghi khoản nào thì nhắc',
    dailyAt: 'Lúc',
    hour: '{h}:00',
    card: 'Nhắc hạn trả thẻ',
    cardSub: 'Trước hạn',
    cardDays: '{n} ngày',
    budget: 'Báo sắp lố ngân sách',
    budgetSub: 'Khi một danh mục đã tiêu tới',
    test: 'Thử thông báo',
    howTitle: 'Khi nào thì nhắc?',
    how: '**Android** (đã cài app): nhắc cả khi đóng app, giờ có thể lệch chút. **iPhone**: chỉ nhắc khi mở app.',
    // Nội dung thông báo
    dailyTitle: 'Hôm nay tiêu gì chưa ghi? ✍️',
    dailyBody: 'Bấm để ghi nhanh, 5 giây thôi.',
    cardTitle: 'Sắp tới hạn trả thẻ',
    cardBody: 'Còn {n} ngày (hạn {date}) · cần trả {amount}',
    cardToday: 'Hôm nay là hạn trả thẻ · cần trả {amount}',
    owedTitle: 'Nhắc đòi tiền',
    owedBody: 'Nhắc {name} trả {amount} trước {date} (còn {n} ngày)',
    owedLateTitle: 'Trễ hẹn trả tiền',
    owedLateBody: '{name} hẹn trả {amount} ngày {date} mà chưa trả · hẹn lại ngày mới',
    budgetTitle: 'Sắp lố ngân sách',
    budgetBody: '{name} đã tiêu {pct}% ({spent} / {limit})',
    budgetOverTitle: 'Lố ngân sách rồi',
    budgetOverBody: '{name} đã vượt {amount}',
    testTitle: 'Ví Gọn',
    testBody: 'Thông báo hoạt động rồi 👍',
    // Lời nhắc trong app (màn chính)
    bannerDaily: 'Hôm nay chưa ghi khoản nào',
    bannerAdd: 'Ghi ngay',
  },

  /* ============ NHẬP TỪ APP KHÁC (Cài đặt → Sao lưu & dữ liệu) ============ */
  migrate: {
    title: 'Nhập từ app khác',
    hint: 'Chuyển lịch sử từ Money Lover, Misa Sổ Thu Chi, hoặc file Excel / CSV sao kê ngân hàng.',
    pick: 'Chọn file',
    how: 'Money Lover: Cài đặt → Xuất dữ liệu. Misa: Báo cáo → Xuất Excel.',
    readFail: 'Không đọc được file này. Thử xuất lại dạng .csv hoặc .xlsx.',
    sheetTitle: 'Nhập từ file',
    colsTitle: 'Cột trong file',
    colsHint: 'App đã tự dò. Sai cột nào thì chọn lại.',
    colNone: '— không có —',
    cols: {
      date: 'Ngày',
      amount: 'Số tiền',
      income: 'Tiền thu',
      expense: 'Tiền chi',
      type: 'Loại (thu / chi)',
      category: 'Danh mục',
      note: 'Ghi chú',
      account: 'Ví / tài khoản',
    },
    summary: '**{n}** khoản · chi {spent} · thu {earned}',
    range: 'Từ {from} đến {to}',
    newCats: 'Danh mục mới: {names}',
    newAccounts: 'Nguồn tiền mới: {names}',
    skipped: 'Bỏ qua {n} dòng không có ngày / số tiền',
    transfers: 'Bỏ qua {n} khoản chuyển tiền / vay nợ',
    duplicates: 'Bỏ qua {n} khoản đã nhập lần trước',
    account: 'Dòng không ghi ví thì cho vào',
    nothing: 'Không thấy khoản nào để nhập. Kiểm tra lại cột Ngày và Số tiền.',
    import: 'Nhập {n} khoản',
    done: 'Đã nhập {n} khoản.',
  },
  /* ============ ẨN SỐ TIỀN (nút con mắt góc trên) ============ */
  privacy: {
    hide: 'Ẩn số tiền',
    show: 'Hiện số tiền',
    mask: '•••••',
  },

  /* ============ ĐỐI CHIẾU SAO KÊ (tab Thẻ) ============ */
  reconcile: {
    button: 'Đối chiếu sao kê',
    title: 'Đối chiếu sao kê',
    hint: 'So sao kê với các khoản đã ghi: chỉ ra khoản thiếu, khoản trùng.',
    pick: 'Chọn file sao kê',
    gmail: 'Quét email ngân hàng ({range})',
    noEmails: 'Không thấy email ngân hàng nào trong kỳ này.',
    reading: 'Đang đọc sao kê…',
    needAi: 'Sao kê dạng ảnh cần AI để đọc. Vào Cài đặt → AI nhập tự động để nhập key.',
    nothing: 'Không đọc được dòng giao dịch nào trong file này.',
    summary: 'Sao kê **{n}** dòng · khớp **{ok}**',
    allGood: 'Khớp hết rồi 🎉 Không thiếu, không trùng.',
    missingTitle: 'Chưa ghi ({n})',
    missingHint: 'Sao kê có mà app chưa có.',
    add: 'Thêm',
    addAll: 'Thêm tất cả ({n})',
    added: 'Đã thêm',
    reviewTitle: 'Cần kiểm tra ({n})',
    reviewHint: 'Đúng số tiền, gần ngày nhưng tên nơi chi khác. Bấm Đúng nếu là cùng một khoản.',
    reviewLine: 'App: {app} · Sao kê: {bank} · {date}',
    reviewOk: 'Đúng',
    reviewNo: 'Không phải',
    mismatchTitle: 'Lệch số tiền ({n})',
    mismatchLine: 'App ghi {app} · sao kê {bank}',
    fixAmount: 'Sửa thành {amount}',
    fixed: 'Đã sửa',
    extraTitle: 'Có trong app, không có trên sao kê ({n})',
    extraHint: 'Có thể ghi trùng hoặc nhầm thẻ.',
    dup: 'nghi ghi trùng',
    again: 'Chọn file khác',
  },

  /* ============ KIỂM TRA CHÊNH LỆCH (Đợt 3d.3) ============ */
  check: {
    button: 'Kiểm tra chênh lệch',
    title: 'Kiểm tra chênh lệch · hạn {date}',
    info: 'So từng dòng sao kê ngân hàng với app. App không tự xoá hay sửa: bạn bấm từng dòng, mỗi bước hoàn tác được. Số ngân hàng đã xác nhận dùng cho số phải trả; báo cáo chi tiêu vẫn theo giao dịch.',
    load: 'Tải sao kê (ảnh, PDF)',
    reload: 'Tải lại sao kê',
    bank: 'Ngân hàng',
    app: 'App tự tính',
    start: 'Chênh lệch ban đầu',
    fixed: 'Đã xử lý',
    left: 'Còn lại',
    open: 'Dòng chưa đối soát',
    higher: 'App đang tính cao hơn sao kê ngân hàng {amount}',
    lower: 'App đang tính thấp hơn sao kê ngân hàng {amount}',
    same: 'Khớp sao kê ngân hàng',
    s: {
      ok: '🟢 Khớp',
      dup: '🟡 Nghi trùng',
      shifted: '🟠 Lệch kỳ',
      missing: '🔴 Thiếu trong app',
      extra: '🔴 Dư trong app',
      check: '🟣 Cần kiểm tra',
    },
    sInfo: {
      ok: 'Giao dịch khớp giữa app và ngân hàng.',
      dup: 'Có nhiều khoản trong app giống một dòng sao kê.',
      shifted: 'Có trong app nhưng đang tính vào kỳ khác.',
      missing: 'Ngân hàng có, app chưa ghi.',
      extra: 'App tính vào kỳ này, sao kê kỳ này không có. Kiểm tra huỷ / hoàn / lệch kỳ trước khi đổi.',
      check: 'Trả góp, phí, hoàn tiền, lệch số tiền hoặc tên khác: cần bạn xem.',
    },
    confirm: 'Xác nhận',
    confirmed: 'Đã xác nhận',
    intoThis: 'Tính vào kỳ này',
    add: 'Thêm vào kỳ này',
    next: 'Sang kỳ sau',
    prev: 'Về kỳ trước',
    merge: 'Gộp vào khoản đã khớp',
    both: 'Giữ cả hai',
    fixTo: 'Sửa thành {amount}',
    useBank: 'Dùng số ngân hàng {amount}',
    instLine: 'Trả góp {name} · app {app}',
    undo: 'Hoàn tác',
    saveBank: 'Xác nhận số sao kê {amount}',
    saveBlocked: 'Còn {n} dòng chưa xử lý: xử lý hết mới xác nhận được.',
    cancelled: 'Đã huỷ',
    wrong: 'Ghi nhận nhầm',
    hold: 'Chờ xác minh',
    unhold: 'Bỏ chờ xác minh',
    holding: 'Đang chờ xác minh',
    pick: 'Chọn khoản đã khớp để gộp',
    mergeThis: 'Gộp vào khoản này',
    thisTx: 'Khoản nghi trùng',
    twinTx: 'Khoản đã khớp sao kê',
    cancel: 'Đóng',
    empty: 'Chưa có sao kê kỳ này. Tải ảnh / PDF sao kê để so từng dòng.',
  },

  /* ============ KHOẢN LẠ (màn chính) ============ */
  odd: {
    title: 'Cần xem lại',
    duplicate: 'Ghi 2 lần? Giống khoản ngày {date}',
    twice: 'Tháng này bị trừ 2 lần (thường mỗi tháng 1 lần)',
    big: 'Gấp {n} lần mức thường của {category}',
    cardPay: 'Trả thẻ mà ghi là Chi → bị tính tiêu 2 lần. Bấm vào, đổi sang Chuyển',
    installment: 'Trả góp app đã tự cộng mỗi tháng → khoản này bị tính 2 lần. Bấm vào để xoá',
    loan: 'Cho mượn / trả nợ mà ghi là Chi → bị tính là tiêu. Nên ghi ở ô Nợ & cho vay',
    refundFailed: 'Hoàn tiền không về: liên hệ nơi bán / ngân hàng',
    repaid: '{person} trả, đã ghi ở Chia tiền → ví cộng 2 lần. Bấm vào để xoá',
    dismiss: 'Bỏ qua',
  },

  /* ============ GỢI Ý NGÂN SÁCH (Ngân sách → Lập ngân sách) ============ */
  suggest: {
    title: 'Gợi ý từ tiền thu',
    needIncome: 'Nhập tiền thu tháng này ở trên, app sẽ chia giúp.',
    savePct: 'Để dành',
    income: 'Tiền thu',
    fixed: 'Khoản cố định',
    installments: 'Trả góp',
    saving: 'Để dành',
    savingGoals: 'Để dành (đủ cho mục tiêu {amount}/tháng)',
    flexible: 'Còn chi linh hoạt',
    byHabit: 'Chia cho các mục theo thói quen chi các tháng trước.',
    even: 'Chưa có lịch sử chi nên chia đều cho các mục.',
    short: 'Thu không đủ. Giảm % để dành hoặc khoản cố định.',
    apply: 'Điền vào ngân sách',
    applied: 'Đã điền. Sửa lại từng mục tùy ý rồi bấm Lưu.',
  },

  /* ============ TỔNG KẾT THÁNG ============ */
  recap: {
    banner: 'Tổng kết {month} đã có ✨',
    button: 'Tổng kết tháng',
    title: 'Tổng kết {month}',
    spent: 'Bạn đã tiêu',
    vsMore: 'nhiều hơn tháng trước {pct}%',
    vsLess: 'ít hơn tháng trước {pct}%',
    vsSame: 'ngang tháng trước',
    income: 'Thu',
    saving: 'Để dành',
    overspent: 'Chi quá thu',
    topTitle: 'Tiêu nhiều nhất',
    statsTitle: 'Vài con số',
    count: '**{n}** khoản chi',
    noSpend: '**{n}/{total}** ngày không tiêu đồng nào',
    biggest: 'Khoản lớn nhất: **{name}** {amount}',
    budgetKept: 'Giữ được ngân sách **{kept}/{total}** mục',
    goals: 'Bỏ vào mục tiêu **{amount}**',
    prev: 'Tháng trước',
    next: 'Tháng sau',
    empty: 'Tháng này chưa có khoản chi nào.',
  },

  /* ============ LỊCH TIỀN ============ */
  calendar: {
    title: 'Lịch tiền',
    tile: 'Sắp tới',
    tileEmpty: 'Lịch tiền',
    tileEmptySub: 'Lương, hạn thẻ, khoản định kỳ',
    tileSub: '{date} · {name}',
    salary: 'Nhận lương',
    card: 'Hạn trả thẻ',
    weekdays: 'T2,T3,T4,T5,T6,T7,CN',
    listTitle: 'Trong tháng',
    empty: 'Tháng này chưa có mốc nào.',
    fixedLeft: 'Khoản cố định còn lại',
    today: 'Hôm nay',
    totalOut: 'Phải chi',
    totalIn: 'Sẽ nhận',
  },

  /* ============ HOÀN TIỀN (TASK-0021 Đợt 2) ============ */
  refund: {
    button: 'Hoàn tiền',
    title: 'Hoàn tiền · {name}',
    info: 'Chờ hoàn: chưa tính. Đã duyệt: tính vào dự báo theo ngày dự kiến, vẫn chưa phải tiền đã nhận. Hoàn một phần: chỉ ghi phần đã về, phần còn lại vẫn theo dõi. Đã về: cộng vào đúng ví / trừ vào đúng thẻ. Không về: giữ nguyên khoản chi.',
    amount: 'Số tiền hoàn',
    request: 'Đang chờ hoàn',
    pendingSince: 'Chờ hoàn từ {date}',
    approvedSince: 'Đã duyệt {date}',
    approved: 'Shop / ngân hàng đã duyệt',
    approvedInfo: 'Bật khi nơi bán / ngân hàng xác nhận sẽ hoàn. Đã duyệt + có ngày dự kiến mới tính vào dự báo. Vẫn chưa cộng vào ví, chưa trừ vào thẻ cho tới khi bấm Đã về. Tắt = về Chờ hoàn.',
    tagApproved: 'Đã duyệt',
    landPeriod: 'Ngân hàng trừ vào kỳ',
    landPeriodInfo: 'Tự động (Ước tính): app đoán kỳ theo ngày dự kiến hoàn. Xem sao kê thấy ngân hàng trừ kỳ khác thì chọn lại. Không ghi giao dịch.',
    landEstimated: 'Ước tính · hạn {date}',
    landUnknown: 'Chưa rõ kỳ (chưa có ngày dự kiến)',
    inst: 'Đã chuyển trả góp',
    instInfo: 'Khoản này đã chuyển sang trả góp. App không tự sửa hợp đồng trả góp khi có hoàn tiền: xem ngân hàng xử lý thế nào (giảm gốc, hoàn vào thẻ, huỷ trả góp) rồi sửa ở Trả góp nếu cần.',
    expect: 'Dự kiến về',
    expectInfo: 'Ngày shop / ngân hàng hẹn trả. Chỉ khoản Đã duyệt + có ngày mới tính vào dự báo. Chưa về thì không cộng vào tiền dùng được, không trừ vào số phải trả thẻ.',
    expectLine: 'dự kiến {date}',
    lateLine: 'quá ngày dự kiến',
    toWallet: 'về ví / tài khoản',
    toCard: 'trừ vào kỳ thẻ hạn {date}',
    toCardNow: 'trừ vào kỳ thẻ đang chạy (hạn {date})',
    failed: 'Hoàn không về',
    arrived: 'Đã về',
    more: 'Khác',
    markFailed: 'Không về',
    stop: 'Bỏ theo dõi hoàn tiền',
    to: 'Tiền về',
    date: 'Ngày về',
    period: 'Ngân hàng trừ vào',
    periodInfo: 'Hoàn sau ngày chốt: ngân hàng có thể trừ vào sao kê đã chốt hoặc để sang kỳ sau. Xem sao kê rồi chọn; không rõ thì để Tự động.',
    periodAuto: 'Tự động',
    periodDue: 'Kỳ hạn {date}',
    save: 'Lưu · +{amount}',
    tagPending: 'Chờ hoàn',
    tagFailed: 'Hoàn không về',
    tagPartial: 'Hoàn một phần',
    tagDone: 'Đã hoàn',
    partialLine: 'Đã về {came} · còn chờ {left}',
    // Đợt 3d.6
    tagCheck: 'Cần kiểm tra lại',
    earlyLine: 'Kỳ đã chọn đến hạn {due}, trước ngày hoàn {date}. Chọn kỳ khác.',
    lostMatch: 'Không còn khớp dòng sao kê cũ. Chọn lại kỳ ngân hàng trừ.',
    pastDueLine: 'Tiền về {date}, sau hạn {due} của kỳ này: chưa giảm nợ kỳ này.',
    pastDue: 'Ngân hàng vẫn trừ kỳ này',
    pastDueInfo: 'Chỉ bật khi đã thấy ngân hàng điều chỉnh đúng kỳ này. Bật thì app giảm số còn nợ của kỳ. Không thấy thì chọn kỳ khác hoặc Tự động. Đổi ngày hoặc đổi kỳ thì phải xác nhận lại.',
    stated: 'Sao kê {total} đã trừ khoản hoàn này chưa?',
    statedInfo: 'Xem sao kê ngân hàng có dòng hoàn này không. Đã trừ: giữ nguyên số sao kê. Chưa trừ: app trừ thêm một lần. Chưa rõ: giữ nguyên số sao kê và nhắc kiểm tra. Đổi số sao kê thì app hỏi lại.',
    statedYes: 'Đã trừ',
    statedNo: 'Chưa trừ',
    statedUnsure: 'Chưa rõ',
    unallocated: 'Chưa phân bổ {amount}, chờ ngân hàng xác nhận',
    unallocatedInfo: 'Tiền hoàn nhiều hơn số phải trả của kỳ thẻ này. Phần dư không vào ví, app cũng không tự trừ sang kỳ sau cho tới khi ngân hàng xác nhận.',
    listTitle: 'Hoàn tiền cần theo dõi',
    edit: 'Sửa hoàn tiền',
    saveEdit: 'Lưu thay đổi',
    undoArrived: 'Chưa về (đưa lại Đang chờ)',
  },

  /* ============ GIAO DỊCH TRÙNG (TASK-0021 Đợt 3d.3) ============ */
  dup: {
    maybe: 'Có thể giao dịch này đã được ghi nhận',
    batch: 'Trùng một dòng khác trong lần nhập này',
    title: 'Rà soát giao dịch trùng',
    info: 'Cùng nguồn tiền, cùng số tiền, cùng loại, cách nhau tối đa 3 ngày và tên giống nhau. App không tự xoá: bạn chọn giữ khoản nào. Gộp hay giữ một khoản đều giữ lại phần chia tiền và tiền đã nhận. Hoàn tác được.',
    none: 'Không thấy giao dịch nào nghi trùng',
    strong: 'Rất giống',
    possible: 'Có thể trùng',
    first: 'Ghi trước',
    second: 'Ghi sau',
    srcGmail: 'Gmail',
    srcStatement: 'Sao kê',
    srcAi: 'AI đọc sao kê',
    srcLocal: 'Đọc sao kê trên máy',
    srcCheck: 'Thêm khi đối soát',
    srcRecurring: 'Định kỳ tự ghi',
    srcShared: 'Sổ chung',
    srcCardpay: 'Trả thẻ',
    srcManual: 'Nhập tay',
    srcOther: 'Tự động',
    srcAt: 'nhập {date}',
    debt: 'Công nợ {who}',
    old: 'Giữ cũ',
    new: 'Giữ mới',
    merge: 'Gộp',
    both: 'Giữ cả hai',
    undo: 'Hoàn tác',
    done: 'Đã xử lý {n}',
    count: '{n} cặp nghi trùng',
    open: 'Rà soát giao dịch trùng',
    saveAnyway: 'Vẫn lưu',
    cancel: 'Xem lại',
  },

  /* ============ LƯU DỮ LIỆU (TASK-0021) ============ */
  save: {
    failed: 'Chưa lưu được trên máy',
    failedHint: 'Tải lại trang sẽ mất phần vừa nhập. Tải bản sao lưu ngay.',
    download: 'Tải sao lưu',
    lastSaved: 'Lưu trên máy lần cuối: {time}',
  },

  /* ============ CÒN TIÊU ĐƯỢC · THẺ CẦN CHỪA · ĐỂ DÀNH (TASK-0019) ============ */
  reserve: {
    // Ô lớn ở Tổng quan
    today: 'Có thể chi hôm nay',
    estimate: 'Ước tính',
    daysLeft: 'Còn {n} ngày',
    inBudget: 'Trong ngân sách',
    overBudget: 'Vượt ngân sách {amount}',
    noBudget: 'Chưa đặt ngân sách',
    noRoom: 'Hết tiền rảnh',
    monthRoom: 'Còn tiêu được cả tháng',
    todayLine: 'Hôm nay ({n} ngày còn lại)',
    overdue: 'Quá hạn',
    paidOutside: 'Đã trả ngoài app',
    outsideNoLog: 'ghi từ bản cũ, chưa rõ nguồn',
    paidOutsideConfirm: 'Phần còn lại của kỳ này đã trả ở ngân hàng (không ghi trong app)? Ví không đổi, số sao kê giữ nguyên. Hoàn tác được ở Chi tiết.',
    pending: 'Chưa chốt',
    pendingHint: 'Xác nhận sao kê {cards} →',
    short: 'Thiếu {amount}',
    // Bảng chạm vào ô lớn: cách tính
    sheetTitle: 'Có thể chi hôm nay',
    budgetPerDay: 'Bình quân ngân sách / ngày',
    budgetPerDayInfo: 'Chỉ chia ngân sách ăn tiêu còn lại cho số ngày còn lại, chưa trừ tiền thẻ, cố định, để dành. Số thật được chi là dòng trên.',
    cash: 'Tiền đang có',
    cashSettings: 'Tiền đang có (nhập ở Cài đặt)',
    fixed: 'Cố định còn phải chi',
    cards: 'Tiền thẻ cần chừa',
    saving: 'Để dành còn thiếu',
    setAway: 'Đã cất vào Mục tiêu',
    setAwayEst: 'Ước tính',
    setAwayOver: 'Tiền mục tiêu nhiều hơn số dư {name}',
    allWallets: 'các ví',
    free: 'Tiêu thêm được',
    freeInfo: 'Số tiêu thêm được mà vẫn đủ trả các khoản đến hạn: tiền đang có − cố định còn phải chi − tiền thẻ cần chừa − để dành còn thiếu − đã cất vào mục tiêu. Dự kiến thiếu khoản bắt buộc thì là 0. Khác Ngân sách còn: ngân sách là kế hoạch ăn tiêu, không phải tiền có thật. Lương chưa về, tiền người khác còn nợ, hoàn tiền (kể cả đã duyệt) không tính.',
    budgetLeft: 'Ngân sách ăn tiêu còn',
    result: 'Còn tiêu được cả tháng',
    byCash: 'Lấy số nhỏ hơn: tiêu thêm được',
    byBudget: 'Lấy số nhỏ hơn: ngân sách',
    info: 'Có thể chi hôm nay = (số nhỏ hơn giữa Tiêu thêm được và Ngân sách ăn tiêu còn) ÷ số ngày còn lại, tròn xuống nghìn. Tiêu thêm được = tiền đang có − cố định còn phải chi − nợ thẻ − để dành còn thiếu − đã cất vào mục tiêu. Chỉ tính tiền đang có thật; tiền người khác còn nợ và lương chưa về không tính. Chạm từng dòng để xem chi tiết.',
    openBudget: 'Xem ngân sách',
    openCards: 'Xem thẻ',
    // 2 dòng dưới ô lớn
    cardsRow: 'Tiền thẻ cần chừa',
    cardsNeed: 'Cần lấy thêm {amount} từ tiền mình',
    cardsNone: 'Không còn phải trả',
    goalRow: 'Để dành tháng {m}',
    goalReached: 'Đã đạt ✓',
    goalSub: 'Đã chuyển {done} / {target}',
    goalEmpty: 'Chưa đặt · chạm để đặt',
    // Bảng Để dành
    goalTitle: 'Để dành tháng {m}',
    goalInfo: 'Chỉ "Đã đạt" khi đã chuyển thật. Đặt số ở đây là đặt ngân sách tháng này, chưa phải đã để dành.',
    goalTarget: 'Mục tiêu',
    goalDone: 'Đã chuyển {amount}',
    goalLeft: 'còn {amount}',
    goalPay: 'Đã chuyển {amount}',
    goalLineDone: 'Đủ ✓',
    goalFrom: 'Tiền ra từ',
    // Màn Thẻ: từng thẻ
    title: 'Tiền thẻ cần chừa',
    left: 'Còn phải trả',
    due: 'Hạn {date}',
    running: 'Đang quẹt',
    unconfirmed: 'Ước tính',
    confirmed: 'Đã chốt',
    confirm: 'Xác nhận số sao kê',
    aside: 'Đã để riêng trả thẻ',
    need: 'Cần lấy thêm từ tiền mình',
    periodLine: 'Kỳ hạn {date}',
    dueIn: 'Hạn {date} · còn {n} ngày',
    dueNow: 'Đến hạn {date}',
    dueNowOverdue: 'Quá hạn · cần trả ngay',
    periodOver: 'Quá hạn · kỳ {date}',
    periodDue: 'Hạn {date}',
    periodRun: 'Đang quẹt · hạn {date}',
    totalDebt: 'Tổng dư nợ',
    outsideTitle: 'Đã trả ngoài app',
    // Đợt 3d.2: xác nhận các kỳ cũ đã tất toán ở ngân hàng.
    historyBtn: 'Ngân hàng báo đã trả xong',
    historyTitle: 'Đã tất toán ở ngân hàng',
    historyInfo: 'Dùng khi ngân hàng báo không còn nợ các kỳ này (vd. kỳ trước khi dùng app). Các kỳ tới kỳ đã chọn thành 0; các lần trả bên dưới tính là tiền trả cho các kỳ đó, không dồn sang kỳ mới. Ví, giao dịch, trả góp giữ nguyên. Hoàn tác được.',
    historyThrough: 'Đã trả xong tới kỳ',
    historyPays: 'Các lần trả thuộc các kỳ này',
    historyNoPays: 'Không có lần trả nào trong app',
    historySave: 'Xác nhận',
    historyLine: 'Đã tất toán tới kỳ hạn {date}',
    oldTitle: 'Góp từ trước khi ghi thẻ',
    oldInfo: 'Các kỳ góp trước giao dịch đầu tiên của thẻ trong app, đã qua hạn: coi như đã trả, vì lần trả hồi đó không ghi trong app. Còn nợ thật thì bấm Vẫn còn nợ. Ví, giao dịch, lịch góp giữ nguyên.',
    oldPaid: 'Coi như đã trả tới kỳ hạn {date}',
    oldOwed: 'Đang tính còn nợ tới kỳ hạn {date}',
    oldBtn: 'Vẫn còn nợ',
    stmtDiff: 'Chênh lệch với app {amount}',
    stmtDiffInfo: 'Số ngân hàng khác số app tính từ giao dịch. App dùng số ngân hàng; giao dịch gốc giữ nguyên. Mở sao kê kỳ này để dò từng dòng.',
    undo: 'Hoàn tác',
    credit: 'Dư có',
    instLater: 'Trả góp các kỳ sau',
    instLaterInfo: 'Tiền trả góp của các tháng sau kỳ đang quẹt. Chưa tới kỳ nên không cộng vào Tổng dư nợ; mỗi tháng ngân hàng đưa 1 kỳ vào sao kê.',
    payClosed: 'Các kỳ đã chốt',
    payAllDebt: 'Toàn bộ dư nợ (gồm đang quẹt)',
    dueMonth: 'Cần trả trong tháng',
    payFull: 'Trả đủ',
    payOutsideLine: 'Kỳ này coi như đã trả xong',
    confirmAppLine: 'App tính {amount}',
    diffMatch: 'Khớp',
    diff: 'Lệch {amount}',
    advanced: 'Phần mình {mine} · ứng hộ người khác {other}',
    capLeft: 'Hạn mức chi tự đặt: đã quẹt {swiped} / {cap} · còn {left}',
    capOver: 'Vượt hạn mức chi tự đặt {amount} (mức {cap})',
    limitLeft: 'Hạn mức tín dụng {limit} · khả dụng ước tính {left}',
    limitOver: 'Vượt hạn mức tín dụng {amount} (hạn mức {limit})',
    limitInfo: 'Hạn mức khả dụng ước tính = hạn mức ngân hàng cấp − dư nợ (gồm kỳ đang quẹt) − gốc trả góp các kỳ sau. Ước tính vì app chưa đối chiếu trực tiếp với ngân hàng. Đây là mức ngân hàng cho quẹt, không phải mức nên chi.',
    pay: 'Ghi nhận thanh toán',
    details: 'Chi tiết',
    payTitle: 'Trả {card}',
    payInfo: 'Chọn kỳ đang trả (mặc định kỳ quá hạn / cũ nhất). Trả đủ hoặc Một phần: mở form chuyển tiền, trừ vào kỳ đã chọn, trả dư thì sang kỳ sau rồi thành số dư có. Ngoài app: đã trả ở ngân hàng mà không ghi trong app → kỳ đó coi như xong, ví không đổi; sửa lại được ở Xác nhận sao kê.',
    payPart: 'Một phần',
    payOutside: 'Ngoài app',
    payPeriod: 'Kỳ',
    payAllLine: 'Số trả',
    payAmount: 'Số đã trả',
    payNext: 'Tiếp',
    payOutsideSave: 'Coi như đã trả',
    cardInfo: 'Mỗi thẻ: còn phải trả của các kỳ chưa trả xong (cả kỳ đang quẹt). Trả góp đã nằm trong sao kê, không cộng thêm. Qua ngày chốt thì xác nhận số trên sao kê ngân hàng.',
    // Xác nhận số sao kê
    confirmTitle: 'Sao kê {card} · hạn {date}',
    confirmLabel: 'Số phải trả trên sao kê ngân hàng',
    confirmApp: 'App tính {amount}',
    confirmSave: 'Xác nhận',
    confirmUndo: 'Bỏ xác nhận',
    // Tiền người khác trả lại (khoản quẹt thẻ này)
    owedTitle: 'Người khác còn nợ trên thẻ',
    received: 'Đã nhận',
    keepForCard: 'Để riêng trả thẻ',
    receiveTitle: '{name} trả lại',
    receiveAmount: 'Số tiền',
    receiveInfoReceived: 'Tiền vào ví, thành tiền tiêu được.',
    receiveInfoKeep: 'Tiền vào ví nhưng giữ để trả thẻ {card}: giảm số phải lấy thêm từ tiền mình.',
    receiveSave: 'Lưu',
  },

  /* ============ CÓ GÌ MỚI ============ */
  /* Mỗi lần có tính năng mới: thêm 1 đợt lên ĐẦU `releases` (chỉ tên, 1 dòng),
   * và 1 câu trong `tips` — app khoanh sáng đúng nút đó lần đầu người dùng tới màn ấy. */
  news: {
    title: 'Có gì mới',
    gotIt: 'Hiểu rồi',
    releases: [
      {
        date: '2026-12-25',
        items: [
          'Sổ chi: hiện luôn tiền người khác trả lại',
          'Cập nhật số dư xong là thôi nhắc; nhập sao kê không trừ lại khoản đã có trong số dư',
          'Tiêu được tới ngày lương: chỉ trừ khoản phải trả trước ngày lương',
          'Có người cho tiền đóng một khoản (tiền học…): app hỏi một câu rồi thôi tính vào ngân sách',
          'Ngân sách: danh sách chỉ hiện phần mình, khoản ứng giùm gom riêng ở cuối',
          'Dòng tiền: mỗi khoản một dòng kèm số còn lại, chạm để xử lý',
          'Trả thẻ xong app hỏi hết nợ chưa; khoản cố định chưa ghi thì hỏi đã đóng chưa',
          'Thẻ: kỳ góp cũ từ trước khi dùng app coi như đã trả, hết báo quá hạn nhầm',
          'Thẻ: ghi số còn phải trả ngân hàng báo, có lịch sử và hoàn tác',
          'Mua được không: báo khi lấn quỹ đang khoá, mức mua tối đa',
          'Ẩn số tiền: che cả ô nhập điền sẵn',
          'Hôm nay: tiền tiêu được tới ngày lương, chia lương, góp tiền dư cuối kỳ',
          'Thanh dưới mới: Hôm nay · Tiền · Kế hoạch · Khám phá (về màn cũ ở Cá nhân hoá)',
          'Mua được không: màn mới, thử dời kỳ góp mục tiêu',
          'Cập nhật nhanh: nhập số thật các ví, thẻ một lượt, hoàn tác được',
          'Ví: trạng thái từng số, phần chênh để riêng, lịch sử xác nhận',
          'Mục tiêu: lịch góp, ngày dự kiến đạt, ghim, thứ tự ưu tiên',
          'Nhận tiền trả lại: chọn ngày và ví nhận',
          'Cá nhân hoá: bật / tắt tính năng, nền Sáng · Tối · Theo hệ thống, avatar chữ cái',
          'Mua được không: kiểm tra hạn mức khả dụng ước tính của thẻ',
          'Lịch trả góp: tóm tắt đang góp, tháng giảm, tháng kết thúc',
          'Thẻ: quá hạn, cần trả trong tháng, từng kỳ, tổng dư nợ',
          'Trả thẻ: chọn kỳ, trả đủ / một phần / ngoài app (hoàn tác được)',
          'Trả dư được giữ làm dư có',
          'Bấm "Có thể chi hôm nay" xem cách tính',
          'Hoàn tiền: chờ / đã về / không về, sửa được',
          'Hoàn tiền: Đã duyệt mới tính vào dự báo, chọn kỳ thẻ bị trừ',
          'Cuối tháng: tiền có thể về ví · dự kiến giảm tiền trả thẻ',
          'Mục tiêu: ghi tiền đang ở ví nào, app giữ lại qua các tháng',
          'Trang chủ: tiền đang có · ngân sách còn · tiêu thêm được',
          'Trần quẹt tự đặt từng thẻ, trả góp hết tháng nào',
        ],
      },
      {
        date: '2026-12-13',
        items: ['Có thể chi hôm nay', 'Báo trước ngày thiếu tiền', 'Trả thẻ 1 phần tính đúng', 'Nợ thẻ quá hạn không bị sót', 'Báo khi chưa lưu được'],
      },
      {
        date: '2026-12-11',
        items: ['Còn tiêu được tính theo tiền thật', 'Tiền thẻ cần chừa từng thẻ', 'Để riêng tiền trả thẻ', 'Để dành tháng: chỉ đạt khi đã chuyển', 'Chia tiền: xem nợ theo tháng'],
      },
      {
        date: '2026-12-04',
        items: [
          'Ngân sách: chạm mục xem đã chi gì',
          'Nhập sao kê không cộng trùng tiền bạn trả lại',
          'Dò lệch số dư theo sao kê',
          'Màn chính báo khoản thu bị cộng 2 lần',
          'Hỏi trợ lý "Sao ví lệch?"',
        ],
      },
      {
        date: '2026-11-16',
        items: [
          'Chia tiền: nhập được phần mình',
          'Nhận tiền một cục, trừ khoản cũ trước',
          'Xoá lần nhận tiền nhập sai',
          'Chuyển khoản đã ghi thành trả góp',
          'Ngân sách lố: giảm cho vừa bằng 1 nút',
          'Robot trợ lý tiền',
          'Mục tiêu: tiền có từ trước không tính vào tháng',
          'Đánh dấu giao dịch Đã huỷ',
          'Lịch sử nhận tiền: 1 lần chuyển = 1 dòng',
        ],
      },
    ],
    tips: {
      flowActs: { title: 'Mới: xử lý tại dòng', text: 'Chạm một dòng để báo đã trả, đổi ngày hay sửa số.' },
      oldDue: { title: 'Mới: kỳ góp cũ', text: 'App coi như đã trả. Còn nợ thật thì bấm đây.' },
      nav2: { title: 'Mới: ô Tiền', text: 'Ví, thẻ phải trả, Sổ chi, công nợ, hoàn tiền nằm ở đây. Báo cáo ở Khám phá.' },
      goalPlan: { title: 'Mới: Lịch góp', text: 'Đặt số góp mỗi tháng để biết ngày đạt mục tiêu.' },
      quickUpdate: { title: 'Mới: Cập nhật nhanh', text: 'Nhập số thật của các ví, thẻ, mục tiêu một lượt. Ô trống giữ số cũ.' },
      myPart: { title: 'Mới: nhập phần mình', text: 'Gõ phần mình, còn lại tự chia đều.' },
      receive: { title: 'Mới: Nhận tiền', text: 'Nhận một cục, trừ khoản cũ trước.' },
      history: { title: 'Mới: Lịch sử nhận tiền', text: 'Nhập sai thì vào đây xoá.' },
      convert: { title: 'Mới: Chuyển thành trả góp', text: 'Đổi khoản đã ghi sang trả góp.' },
      fit: { title: 'Mới: Giảm cho vừa', text: 'Bấm để app tự giảm cho vừa lương.' },
      bot: { title: 'Mới: Robot trợ lý tiền', text: 'Hỏi gì về tiền cũng được.' },
      receiptGroup: { title: 'Mới: 1 lần chuyển = 1 dòng', text: 'Chạm để xem lần chuyển này trả cho những khoản nào.' },
      cancel: { title: 'Mới: Đã huỷ', text: 'Đơn bị huỷ thì bật: giữ lại để xem nhưng không tính tiền.' },
      cardPay: { title: 'Mới: Ghi nhận thanh toán', text: 'Trả toàn bộ, một phần, hoặc đã trả ở ngân hàng.' },
      spendCap: { title: 'Mới: Hạn mức chi', text: 'Đặt hạn mức chi tự đặt cho thẻ này, app báo khi gần chạm. Khác hạn mức tín dụng ngân hàng.' },
      creditLimit: { title: 'Mới: Hạn mức tín dụng', text: 'Nhập hạn mức ngân hàng cấp để biết thẻ còn quẹt được bao nhiêu. Khác hạn mức chi tự đặt.' },
      fixedDueDay: { title: 'Mới: Ngày trả', text: 'Đặt ngày khoản cố định ra khỏi tài khoản để dự báo đúng ngày, không phải giả định.' },
      instChart: { title: 'Mới: Lịch trả góp', text: 'Mỗi cột là tổng trả góp đến hạn trong tháng. Chạm một cột để xem chi tiết.' },
      simulate: { title: 'Mới: Thử cân đối', text: 'Bật thử từng phương án để xem thiếu còn bao nhiêu. Không ghi giao dịch nào.' },
      modules: { title: 'Mới: Bật / tắt tính năng', text: 'Ẩn những phần không dùng tới. Tắt không xoá dữ liệu, bật lại là thấy đủ.' },
      themeMode: { title: 'Mới: Nền theo hệ thống', text: 'Chọn Sáng, Tối, hoặc Theo hệ thống để app đổi nền cùng điện thoại.' },
      refund: { title: 'Mới: Hoàn tiền', text: 'Đang chờ hoàn thì bấm đây. Tiền về rồi bấm Đã về.' },
      refundApproved: { title: 'Mới: Đã duyệt', text: 'Nơi bán / ngân hàng xác nhận hoàn thì bật. Chỉ khoản Đã duyệt có ngày mới tính vào dự báo.' },
      homeAsk: { title: 'Mới: 3 con số', text: 'Tiền đang có, ngân sách còn, và số tiêu thêm được mà vẫn đủ trả khoản đến hạn.' },
      paidOutside: { title: 'Mới: Đã trả ngoài app', text: 'Kỳ quá hạn mà bạn đã trả ở ngân hàng: bấm đây để app coi như xong.' },
      cardHistory: { title: 'Mới: Ngân hàng báo đã trả xong', text: 'Kỳ cũ báo quá hạn mà ngân hàng nói đã trả xong: bấm đây, chọn các lần trả của kỳ đó.' },
      periodCheck: { title: 'Mới: Kiểm tra chênh lệch', text: 'Số app khác ngân hàng: bấm đây, tải sao kê để so từng dòng. Không tự xoá giao dịch.' },
      owedMonths: { title: 'Mới: Xem theo tháng', text: 'Chạm để chọn tháng, xem khoản nào của tháng đó còn nợ.' },
      keepForCard: { title: 'Mới: Để riêng trả thẻ', text: 'Bạn trả lại tiền quẹt thẻ: giữ riêng để trả thẻ, khác với Đã nhận.' },
      reserveRows: { title: 'Mới: Thẻ cần chừa · Để dành', text: 'Chạm để xem từng thẻ, hoặc đánh dấu đã chuyển để dành.' },
      budgetTxs: { title: 'Xem chi tiết chi tiêu', text: 'Chạm vào từng danh mục để xem các giao dịch.' },
      goalPlace: { title: 'Mới: Tiền đang ở đâu', text: 'Chọn ví đang giữ tiền để app không tính vào phần được chi.' },
      opening: { title: 'Mới: Tiền có từ trước', text: 'Bật nếu là tiền đã để dành từ trước, không tính vào tháng này.' },
    },
  },
};
