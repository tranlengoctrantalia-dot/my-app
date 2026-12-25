import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { aiReady } from './ai/key';
import { isLoan, nextDuePeriod, monthOf, todayISO } from './domain/calc';
import { settledAsks } from './domain/monthly';
import { cardReserves } from './domain/reserve';
import type { Transaction } from './domain/types';
import { SettledSheet } from './components/Asks';
import { downloadBackup, useStore } from './store';
import { TxForm, type SavedInfo } from './components/TxForm';
import { CanBuySheet, type BuyFill } from './components/CanBuy';
import { CanBuyScreen, DelayConfirm } from './components/CanBuy2';
import { useUi2 } from './ui2';
import { LineIcon, type LineName } from './components/LineIcon';
import { Money } from './screens/Money';
import { Explore } from './screens/Explore';
import { Overview } from './screens/Overview';
import { Transactions } from './screens/Transactions';
import { CardStatement } from './screens/CardStatement';
import { Split } from './screens/Split';
import { Plan } from './screens/Plan';
import { Me } from './screens/Me';
import { AskRow } from './components/BalanceCheck';
import { openAsks } from './domain/marks';
import { LoanForm } from './components/LoanForm';
import { dailyDue, runReminders, saveBackgroundState } from './remind';
import { toggleHidden, useHidden } from './privacy';
import { Settings, sectionTitle, type Section } from './screens/Settings';
import { Icon, type IconName } from './components/icons';
import { RippleAvatar } from './components/Avatar';
import { useTheme } from './theme';
import { cardScreenReachable, lastTab, modulesOf } from './domain/modules';
import { Welcome } from './screens/Welcome';
import { Tour, type TourStep } from './components/Tour';
import { captureJoinLink, sharedEnabled } from './shared/config';
import { L } from './labels';

// Mở từ link mời vào sổ chung → nhớ mã sổ, vào thẳng màn hình sổ chung.
const joinId = captureJoinLink();

// Phần AI (SDK Claude + zod) khá nặng nên chỉ tải khi mở nhập tự động / trợ lý. Đừng import tĩnh `ai/extract`, `ai/chat` ở màn chính.
const ChatSheet = lazy(() => import('./components/ChatBot').then((m) => ({ default: m.ChatSheet })));
const Report = lazy(() => import('./screens/Report').then((m) => ({ default: m.Report })));
const Shared = lazy(() => import('./screens/Shared'));
const ImportSheet = lazy(() => import('./components/ImportSheet').then((m) => ({ default: m.ImportSheet })));

export type Tab = 'home' | 'tx' | 'card' | 'budget' | 'split' | 'settings' | 'shared' | 'report' | 'goals' | 'calendar' | 'me' | 'money' | 'explore';

const tabs: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: L.nav.tabs.home, icon: 'home' },
  { id: 'tx', label: L.nav.tabs.tx, icon: 'receipt' },
  { id: 'budget', label: L.nav.tabs.budget, icon: 'target' },
  { id: 'card', label: L.nav.tabs.card, icon: 'card' },
];
// Không có thẻ (hoặc tắt Thẻ): ô cuối thanh dưới thành "Chia tiền"; tắt cả Chia tiền → "Báo cáo".
const splitTab: (typeof tabs)[number] = { id: 'split', label: L.nav.tabs.split, icon: 'users' };
const reportTab: (typeof tabs)[number] = { id: 'report', label: L.nav.tabs.report, icon: 'bar_chart' };

const titles: Record<Tab, string> = {
  home: '',
  tx: L.nav.titles.tx,
  card: L.nav.titles.card,
  budget: L.nav.titles.budget,
  split: L.nav.titles.split,
  settings: L.nav.titles.settings,
  shared: L.nav.titles.shared,
  report: L.nav.titles.report,
  goals: L.goals.title,
  calendar: L.calendar.title,
  me: L.nav.titles.me,
  money: L.nav.titles.money,
  explore: L.nav.titles.explore,
};

/** Thanh dưới của Giao diện 2.0 (TASK-0025): cố định, không đổi theo tính năng đang bật. */
const tabs2: { id: Tab; label: string; icon: LineName }[] = [
  { id: 'home', label: L.nav.tabs.home, icon: 'home' },
  { id: 'money', label: L.nav.tabs.money, icon: 'wallet' },
  { id: 'budget', label: L.nav.tabs.budget, icon: 'target' },
  { id: 'explore', label: L.nav.tabs.explore, icon: 'bars' },
];

// Hướng dẫn 3 bước (Đợt 3d): số to · Ghi nhanh · Mua được không. Phần còn lại nằm trong Hướng dẫn sử dụng.
// Theo tính năng đang bật: lời giải thích không nhắc tới thẻ / chia tiền khi đã tắt.
const homeTour = (cards: boolean, split: boolean, ui2: boolean): TourStep[] => {
  const s = L.tour.three;
  return [
    ui2 ? { target: '[data-until]', ...s.until } : { target: '.today-hero', ...(cards ? s.hero : s.heroNoCard) },
    { target: '[data-tour="quick"]', ...(split ? s.quick : s.quickNoSplit) },
    { target: '[data-tour="canbuy"]', ...(cards ? s.canbuy : s.canbuyNoCard) },
  ];
};

export function App() {
  const { data } = useStore();
  // Màn chào trước; các kỳ / tháng chỉ tính sau khi đã biết ngày chốt thẻ.
  return data.setupPending ? <Welcome /> : <Main />;
}

function Main() {
  const { data, dispatch } = useStore();
  const dataRef = useRef(data);
  // Bật / tắt "Ẩn số tiền" thì vẽ lại cả app.
  const hidden = useHidden();
  dataRef.current = data;
  // Mở app (hoặc quay lại app) → tự ghi các khoản định kỳ đã tới ngày.
  useEffect(() => {
    const post = () => dispatch({ type: 'postRecurring', today: todayISO() });
    post();
    const onShow = () => document.visibilityState === 'visible' && post();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [dispatch]);
  const ui2 = useUi2();
  const [rawTab, setTab] = useState<Tab>(joinId && sharedEnabled ? 'shared' : 'home');
  // Tắt Giao diện 2.0 khi đang ở tab chỉ có trong bản đó: về Hôm nay.
  const tab: Tab = !ui2 && (rawTab === 'money' || rawTab === 'explore') ? 'home' : rawTab;
  const [spendPeriod, setSpendPeriod] = useState(() => monthOf(todayISO()));
  const [cardPeriod, setCardPeriod] = useState(() => nextDuePeriod(todayISO(), data.settings));
  // Bấm thông báo "nhắc ghi chi tiêu" → mở thẳng bảng ghi khoản.
  const [form, setForm] = useState<Transaction | 'new' | 'transfer' | 'income' | null>(() => (new URLSearchParams(location.search).has('add') ? 'new' : null));
  useEffect(() => {
    if (location.search.includes('add')) history.replaceState(null, '', location.pathname);
  }, []);
  // Nhắc nhở: kiểm tra mỗi khi dữ liệu đổi / quay lại app, và hẹn giờ cho lời nhắc buổi tối nếu app đang mở.
  useEffect(() => {
    void runReminders(data);
    // Bật / tắt ẩn số thì ghi lại: câu nhắc lúc app đóng có số tiền soạn sẵn.
    void saveBackgroundState(data);
    const h = data.settings.reminders?.dailyHour;
    if (h === undefined) return;
    const at = new Date();
    at.setHours(h, 0, 5, 0);
    const wait = at.getTime() - Date.now();
    if (wait <= 0) return;
    const id = setTimeout(() => void runReminders(data), wait);
    return () => clearTimeout(id);
  }, [data, hidden]);
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && void runReminders(dataRef.current);
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  const [instCard, setInstCard] = useState<string | null>(null);
  const [loan, setLoan] = useState<Transaction | null>(null);
  const [newLoan, setNewLoan] = useState(false);
  const [payCard, setPayCard] = useState<{ amount: number; cardId: string; period: string } | null>(null);
  // Vừa ghi trả thẻ mà app vẫn tính còn nợ: hỏi ngay ngân hàng báo hết nợ chưa (chỉ hỏi cho lần trả vừa ghi).
  const [paidAsk, setPaidAsk] = useState<{ cardId: string; before: Set<string> } | null>(null);
  const settledAsk = paidAsk ? settledAsks(data, cardReserves(data, todayISO())).find((a) => a.card.id === paidAsk.cardId && !paidAsk.before.has(a.payId)) : undefined;
  const [incomeFill, setIncomeFill] = useState<{ amount: number; merchant: string; categoryId?: string } | null>(null);
  const [buying, setBuying] = useState(false);
  const [buyFill, setBuyFill] = useState<BuyFill | null>(null);
  const BuyView = ui2 ? CanBuyScreen : CanBuySheet;
  // Khoản mua đã ghi xong, chờ xác nhận riêng việc dời kỳ góp mục tiêu (TASK-0022 22A).
  const [delayAsk, setDelayAsk] = useState<{ delay: NonNullable<BuyFill['delay']>; saved: SavedInfo } | null>(null);
  // Ghi nhanh: lưu xong hiện "Đã lưu · Hoàn tác · Ghi tiếp" vài giây.
  const [saved, setSaved] = useState<SavedInfo | null>(null);
  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(null), 6000);
    return () => clearTimeout(id);
  }, [saved]);
  const patchLess = (id: string, less?: Record<string, number>) => {
    const g = dataRef.current.goals?.find((x) => x.id === id);
    if (!g) return;
    const { less: _old, ...rest } = g;
    dispatch({ type: 'upsertGoal', goal: less && Object.keys(less).length ? { ...rest, less } : rest });
  };
  const undoSaved = () => {
    if (!saved) return;
    if (saved.recurringId) dispatch({ type: 'deleteRecurring', id: saved.recurringId });
    if (saved.instId) dispatch({ type: 'deleteInstallment', id: saved.instId });
    if (saved.instCategoryId) dispatch({ type: 'deleteCategory', id: saved.instCategoryId });
    if (saved.txId) dispatch({ type: 'deleteTx', id: saved.txId });
    if (saved.goalLess) patchLess(saved.goalLess.id, saved.goalLess.less);
    setSaved(null);
  };
  // Khoản vừa ghi cùng ngày nhập số dư: hỏi ngay một câu, bỏ qua thì vẫn nằm ở Ví của bạn (TASK-0023).
  const asks = openAsks(data, todayISO());
  const askIds = useRef<Set<string> | null>(null);
  if (!askIds.current) askIds.current = new Set(asks.map((a) => `${a.accountId}:${a.key}`));
  const [, redraw] = useState(0);
  const newAsk = asks.find((a) => !askIds.current!.has(`${a.accountId}:${a.key}`));
  const skipAsk = () => {
    asks.forEach((a) => askIds.current!.add(`${a.accountId}:${a.key}`));
    redraw((n) => n + 1);
  };
  const [importing, setImporting] = useState(false);
  const [settingsSection, setSettingsSection] = useState<Section>();
  // Mục Cài đặt mở thẳng từ chỗ khác (vd. Tôi › Cá nhân hoá): quay lại về chỗ đó; mở từ menu Cài đặt: quay lại menu.
  const [settingsEntry, setSettingsEntry] = useState<Section>();
  // Màn phụ mở từ trang Tôi thì nút quay lại về Tôi; còn lại về Hôm nay.
  const [backTo, setBackTo] = useState<Tab>('home');
  const [chat, setChat] = useState(false);
  const openSettings = (section?: Section, from: Tab = 'home') => {
    setSettingsSection(section);
    setSettingsEntry(section);
    setBackTo(from);
    setTab('settings');
  };
  const openSub = (t: Tab, from: Tab = 'home') => {
    setBackTo(from);
    setTab(t);
  };
  const theme = useTheme();
  // Hướng dẫn nhanh: tự hiện cho người mới; "Xem lại" trong Hướng dẫn sử dụng thì hiện lại từ đầu.
  const [tourRun, setTourRun] = useState(data.transactions.length < 5 ? 1 : 0);
  useEffect(() => {
    const again = () => {
      setTab('home');
      setTourRun((n) => n + 1);
    };
    window.addEventListener('vg-tour-reset', again);
    return () => window.removeEventListener('vg-tour-reset', again);
  }, []);
  const edit = (t: Transaction) => (isLoan(t) ? setLoan(t) : setForm(t));
  const last = lastTab(data);
  // Tắt Thẻ chỉ ẩn ô Thẻ ở thanh dưới: cảnh báo sao kê / quá hạn / dư nợ vẫn mở được màn Thẻ (thành màn phụ có nút quay lại)
  // để xử lý nghĩa vụ cũ — không bao giờ điều hướng tới màn trống.
  const hasCard = cardScreenReachable(data);
  const isSub = (tab === 'card' && (ui2 || last !== 'card')) || (tab === 'split' && (ui2 || last !== 'split')) || (tab === 'report' && (ui2 || last !== 'report')) || (tab === 'tx' && ui2) || tab === 'settings' || tab === 'shared' || tab === 'report' || tab === 'goals' || tab === 'calendar' || tab === 'me';

  const navItem = (t: (typeof tabs)[number]) => (
    <button key={t.id} data-tour={t.id} className="nav__item" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
      <Icon name={t.icon} size={22} />
      <span>{t.label}</span>
    </button>
  );

  // Màn phụ vẫn sáng ô cha: Sổ chi, thẻ, công nợ thuộc Tiền; mục tiêu, lịch thuộc Kế hoạch; báo cáo thuộc Khám phá.
  const parent: Tab = tab === 'tx' || tab === 'card' || tab === 'split' ? 'money' : tab === 'goals' || tab === 'calendar' ? 'budget' : tab === 'report' || tab === 'shared' ? 'explore' : tab;
  const navItem2 = (x: (typeof tabs2)[number]) => (
    <button key={x.id} data-tour={x.id} className="nav__item" aria-current={parent === x.id ? 'page' : undefined} onClick={() => setTab(x.id)}>
      <LineIcon name={x.icon} size={24} />
      <span>{x.label}</span>
    </button>
  );

  return (
    <div className="shell">
      <nav className="nav" aria-label={L.nav.navAria}>
        <div className="nav__brand">
          <img src="/icon.svg" alt="" width={32} height={32} />
          <span>{L.nav.brand}</span>
        </div>
        {ui2 ? tabs2.slice(0, 2).map(navItem2) : tabs.slice(0, 2).map(navItem)}
        <button className="nav__add" aria-label={L.nav.add} onClick={() => setForm('new')}>
          <Icon name="plus" size={30} />
          <span className="nav__add-label">{L.nav.add}</span>
        </button>
        {ui2 ? tabs2.slice(2).map(navItem2) : [tabs[2], last === 'card' ? tabs[3] : last === 'split' ? splitTab : reportTab].map(navItem)}
      </nav>
      <main className="main">
        <SaveBanner />
        <header className="topbar">
          {isSub ? (
            <button
              className="back"
              onClick={() =>
                tab === 'settings' && settingsSection && settingsSection !== settingsEntry ? setSettingsSection(undefined) : setTab(tab === 'me' ? 'home' : backTo)
              }
            >
              <Icon name="left" size={22} />
              {tab === 'settings' && settingsSection ? sectionTitle(settingsSection) : titles[tab]}
            </button>
          ) : (
            <div className="topbar__title">
              <button className="avatar-btn" aria-label={L.nav.account} onClick={() => setTab('me')}>
                <RippleAvatar size={44} />
              </button>
              {titles[tab] && <h1>{titles[tab]}</h1>}
            </div>
          )}
          <div className="topbar__actions">
            {aiReady() && (
              <button className="icon-btn" aria-label={L.nav.ai} onClick={() => setChat(true)}>
                <Icon name="stars_2" />
              </button>
            )}
            <button className="icon-btn" aria-label={hidden ? L.privacy.show : L.privacy.hide} aria-pressed={hidden} onClick={toggleHidden}>
              <Icon name={hidden ? 'visibility_off' : 'visibility'} />
            </button>
          </div>
        </header>
        {tab === 'home' && (
          <Overview
            go={(t) => (t === 'settings' ? openSettings('data') : openSub(t))}
            onEdit={edit}
            onHelp={() => openSettings('help')}
            onTransfer={() => setForm('transfer')}
            onAdd={() => setForm('new')}
            onIncome={setIncomeFill}
            onCanBuy={() => setBuying(true)}
            onPay={(amount, cardId, period) => setPayCard({ amount, cardId, period })}
            remindToday={dailyDue(data)}
          />
        )}
        {tab === 'money' && <Money go={(x) => openSub(x, 'money')} onEdit={edit} onTransfer={() => setForm('transfer')} onPay={(amount, cardId, period) => setPayCard({ amount, cardId, period })} />}
        {tab === 'explore' && <Explore onEdit={edit} onChat={aiReady() ? () => setChat(true) : undefined} onShared={sharedEnabled && modulesOf(data).shared ? () => openSub('shared', 'explore') : undefined} />}
        {tab === 'tx' && <Transactions period={spendPeriod} setPeriod={setSpendPeriod} onEdit={edit} onAdd={() => setForm('new')} />}
        {tab === 'card' && hasCard && (
          <CardStatement
            period={cardPeriod}
            setPeriod={setCardPeriod}
            onEdit={edit}
            onPay={(amount, cardId, period) => setPayCard({ amount, cardId, period: period ?? cardPeriod })}
            onAddInstallment={setInstCard}
          />
        )}
        {(tab === 'budget' || tab === 'goals' || tab === 'calendar') && (
          <Plan key={tab} initial={tab} period={spendPeriod} setPeriod={setSpendPeriod} onEdit={edit} />
        )}
        {tab === 'split' && <Split />}
        {tab === 'me' && (
          <Me
            onSplit={() => openSub('split', 'me')}
            onReport={() => openSub('report', 'me')}
            onShared={sharedEnabled && modulesOf(data).shared ? () => openSub('shared', 'me') : undefined}
            onSettings={(s) => openSettings(s, 'me')}
            onTransfer={() => setForm('transfer')}
          />
        )}
        {tab === 'report' && (
          <Suspense fallback={<p className="empty">{L.common.loading}</p>}>
            <Report />
          </Suspense>
        )}
        {tab === 'shared' && (
          <Suspense fallback={<p className="empty">{L.common.loading}</p>}>
            <Shared joinId={joinId} />
          </Suspense>
        )}
        {tab === 'settings' && (
          <Settings section={settingsSection} setSection={setSettingsSection} theme={theme} onShared={sharedEnabled ? () => setTab('shared') : undefined} />
        )}
      </main>
      {tab === 'home' && tourRun > 0 && !form && <Tour key={tourRun} id="home3" steps={homeTour(last === 'card', modulesOf(data).split, ui2)} />}
      {chat && (
        <Suspense fallback={null}>
          <ChatSheet onClose={() => setChat(false)} />
        </Suspense>
      )}
      {form && (
        <TxForm
          tx={form === 'new' || form === 'transfer' || form === 'income' ? undefined : form}
          initialKind={form === 'transfer' ? 'transfer' : form === 'income' ? 'income' : undefined}
          onSaved={setSaved}
          onClose={() => setForm(null)}
          onLoan={() => {
            setForm(null);
            setNewLoan(true);
          }}
          onImport={() => {
            setForm(null);
            setImporting(true);
          }}
        />
      )}
      {instCard && <TxForm initialInstallment={instCard} onClose={() => setInstCard(null)} />}
      {loan && <LoanForm tx={loan} onClose={() => setLoan(null)} />}
      {newLoan && <LoanForm onClose={() => setNewLoan(false)} />}
      {incomeFill && <TxForm initialKind="income" fill={incomeFill} onSaved={setSaved} onClose={() => setIncomeFill(null)} />}
      {buying && (
        <BuyView
          onClose={() => setBuying(false)}
          onRecord={(f) => {
            setBuying(false);
            setBuyFill(f);
          }}
        />
      )}
      {buyFill && (
        <TxForm
          fill={buyFill}
          onSaved={(info) => {
            setSaved(info);
            if (buyFill.delay) setDelayAsk({ delay: buyFill.delay, saved: info });
          }}
          onClose={() => setBuyFill(null)}
        />
      )}
      {delayAsk && (
        <DelayConfirm
          delay={delayAsk.delay}
          name={data.goals?.find((g) => g.id === delayAsk.delay.goalId)?.name ?? ''}
          onYes={() => {
            const { goalId, less } = delayAsk.delay;
            const before = data.goals?.find((g) => g.id === goalId)?.less;
            patchLess(goalId, less);
            setSaved({ ...delayAsk.saved, label: L.buy2.doneBoth, goalLess: { id: goalId, less: before } });
            setDelayAsk(null);
          }}
          onClose={() => setDelayAsk(null)}
        />
      )}
      {newAsk && !saved && !form && (
        <div className="ask-pop" role="status">
          <AskRow ask={newAsk} />
          <button className="icon-btn" aria-label={L.common.close} onClick={skipAsk}>
            <Icon name="x" size={18} />
          </button>
        </div>
      )}
      {saved && (
        <div className="toast" role="status">
          <span>{saved.label}</span>
          <button className="link" onClick={undoSaved}>
            {L.quick.undo}
          </button>
          <button
            className="link"
            onClick={() => {
              setSaved(null);
              setForm('new');
            }}
          >
            {L.quick.again}
          </button>
        </div>
      )}
      {payCard && (
        <TxForm
          initialKind="transfer"
          fill={{ amount: payCard.amount, merchant: L.txForm.cardPayName, toAccountId: payCard.cardId, source: `cardpay:${payCard.period}` }}
          onClose={() => {
            setPaidAsk({ cardId: payCard.cardId, before: new Set(data.transactions.map((x) => x.id)) });
            setPayCard(null);
          }}
        />
      )}
      {settledAsk && <SettledSheet ask={settledAsk} onClose={() => setPaidAsk(null)} />}
      {importing && (
        <Suspense fallback={null}>
          <ImportSheet
            onClose={() => setImporting(false)}
            onOpenSettings={() => {
              setImporting(false);
              openSettings('ai');
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

/** Lưu thất bại: báo ngay, cho tải bản sao lưu để khỏi mất dữ liệu khi tải lại trang. */
function SaveBanner() {
  const { data, saveError } = useStore();
  if (!saveError) return null;
  return (
    <div className="save-banner" role="alert">
      <Icon name="warning" size={20} />
      <span>
        <b>{L.save.failed}</b>
        <small>{L.save.failedHint}</small>
      </span>
      <button className="btn" onClick={() => downloadBackup(data, todayISO())}>
        {L.save.download}
      </button>
    </div>
  );
}
