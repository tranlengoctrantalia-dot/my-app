/**
 * Hướng dẫn từng bước ngay trên màn hình: làm tối xung quanh, khoanh sáng đúng nút đang nói tới,
 * kèm một thẻ giải thích ngắn. Mỗi bộ hướng dẫn chỉ tự hiện một lần.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { L } from '../labels';

export interface TourStep {
  /** CSS selector của phần cần chỉ vào. Không thấy trên màn hình thì bỏ qua bước đó. */
  target: string;
  title: string;
  text: string;
}

const KEY = (id: string) => `vi-cua-nang/tour/${id}`;

export function tourSeen(id: string) {
  try {
    return localStorage.getItem(KEY(id)) === '1';
  } catch {
    return true;
  }
}

function markSeen(id: string) {
  try {
    localStorage.setItem(KEY(id), '1');
  } catch {
    /* bỏ qua */
  }
}

/** Cho các bộ hướng dẫn hiện lại từ đầu (nút "Xem lại hướng dẫn nhanh"). */
export function resetTours() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('vi-cua-nang/tour/'))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* bỏ qua */
  }
  window.dispatchEvent(new Event('vg-tour-reset'));
}

/*
 * Hàng đợi: mỗi lúc chỉ một hướng dẫn / spotlight hiện. Cái tới sau chờ cái đang hiện đóng (hoặc rời màn) rồi mới hiện.
 */
let owner: string | null = null;
const waiting = new Set<() => void>();
function claim(id: string) {
  if (owner && owner !== id) return false;
  owner = id;
  return true;
}
function release(id: string) {
  if (owner !== id) return;
  owner = null;
  // Báo lần lượt: cái nào giành được trước thì hiện, các cái khác chờ tiếp.
  [...waiting].forEach((f) => f());
}
/** Phần cần chỉ đang thật sự hiện: không nằm trong mục gập đang đóng, không bị ẩn (khoanh vào chỗ trống / phần khác). */
export function isShown(el: Element | null) {
  if (!el || !el.getClientRects().length) return false;
  const fold = el.closest('details:not([open])');
  if (fold && !el.closest('summary')) return false;
  return true;
}

/**
 * Phần cần chỉ đang bị một bảng (sheet) che (Đợt 3d.4): mở sheet đối soát trên màn Thẻ thì spotlight của màn Thẻ phía dưới
 * tạm dừng, đóng sheet thì hiện lại. Chỉ phần nằm trong sheet trên cùng mới được chỉ.
 */
export function underSheet(el: Element) {
  const sheets = document.querySelectorAll('.sheet');
  if (!sheets.length) return false;
  return el.closest('.sheet') !== sheets[sheets.length - 1];
}

const findShown = (sel: string) => [...document.querySelectorAll(sel)].find((el) => isShown(el) && !underSheet(el)) ?? null;
const anyShown = (steps: TourStep[]) => steps.some((s) => !!findShown(s.target));

/**
 * Đưa phần cần chỉ vào giữa màn hình. Nằm trong khung cuộn riêng (bảng nhập) thì cuộn khung đó;
 * nằm trên trang chính thì cuộn cửa sổ trực tiếp (scrollIntoView không cuộn trang chính → khoanh dưới thanh menu).
 */
function scrollToCenter(el: Element) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
  }
  const r = el.getBoundingClientRect();
  if (r.top >= 80 && r.bottom <= window.innerHeight - 100) return;
  window.scrollTo({ top: window.scrollY + r.top - window.innerHeight / 2 + r.height / 2, behavior: 'smooth' });
}
/** Cho test: trạng thái hàng đợi. */
export const tourQueue = { owner: () => owner, claim, release };

export function Tour({ id, steps, delay = 400 }: { id: string; steps: TourStep[]; delay?: number }) {
  const [active, setActive] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  // Đếm số lần tạm dừng: đổi thì vẽ lại / xếp hàng lại.
  const [paused, setPaused] = useState(0);
  const visible = steps.filter((s) => !!findShown(s.target));
  const step = visible[i];

  // Đợi màn hình / bảng nhập hiện xong rồi mới bắt đầu; đang có spotlight khác thì xếp hàng.
  useEffect(() => {
    if (tourSeen(id)) return;
    let ready = false;
    const tryStart = () => {
      // Phần cần chỉ chưa hiện / đang bị sheet che: chưa giành lượt, đợi.
      if (!ready || tourSeen(id) || !anyShown(steps) || !claim(id)) return;
      waiting.delete(tryStart);
      setActive(true);
    };
    waiting.add(tryStart);
    const t = setTimeout(() => {
      ready = true;
      tryStart();
    }, delay);
    // Kiểm tra lại định kỳ: sheet vừa đóng thì spotlight đang chờ được hiện.
    const poll = setInterval(tryStart, 800);
    return () => {
      clearTimeout(t);
      clearInterval(poll);
      waiting.delete(tryStart);
      release(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, delay, paused]);

  useLayoutEffect(() => {
    if (!active || !step) return;
    const el = findShown(step.target);
    if (!el) return;
    scrollToCenter(el);
    // Đo lại liên tục trong lúc cuộn mượt / bảng nhập trượt lên (khoảng 1 giây) và mỗi khi cuộn sau đó:
    // đo một lần dễ khoanh nhầm phần đứng ở vị trí đó trước khi cuộn xong (vd. bảng màu thay vì ô Ngày trả).
    const measure = () => setRect(el.getBoundingClientRect());
    const stop = Date.now() + 1000;
    let raf = 0;
    const loop = () => {
      measure();
      if (Date.now() < stop) raf = requestAnimationFrame(loop);
    };
    loop();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [active, step]);

  // Không thấy phần cần chỉ (tính năng đang tắt, hoặc bị sheet che) → tạm dừng, nhường lượt; thấy lại thì xếp hàng hiện tiếp.
  const empty = active && !visible.length;
  useEffect(() => {
    if (!empty) return;
    setActive(false);
    setRect(null);
    release(id);
    setPaused((n) => n + 1);
  }, [empty, id]);
  // Đang hiện mà có sheet mở đè lên: kiểm tra lại để tạm dừng.
  useEffect(() => {
    if (!active) return;
    const iv = setInterval(() => {
      if (!anyShown(steps)) setPaused((n) => n + 1);
    }, 500);
    return () => clearInterval(iv);
  }, [active, steps]);
  if (!active || !step || !rect) return null;

  const finish = () => {
    markSeen(id);
    setActive(false);
    release(id);
  };
  const last = i === visible.length - 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(320, vw - 32);
  const pad = 6;
  const below = rect.top + rect.height / 2 < vh / 2;
  const left = Math.min(Math.max(16, rect.left + rect.width / 2 - w / 2), vw - w - 16);

  // Gắn vào body: nằm trong bảng nhập có transform thì `position: fixed` bị lệch, khoanh nhầm chỗ khác.
  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-label={step.title}>
      <div
        className="tour__spot"
        style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
      />
      <div className="tour__card" style={{ width: w, left, ...(below ? { top: rect.bottom + 14 } : { bottom: vh - rect.top + 14 }) }}>
        <b>{step.title}</b>
        <p>{step.text}</p>
        <div className="tour__actions">
          {visible.length > 1 && (
            <>
              {/* Bước cuối chỉ còn nút Xong. */}
              {!last ? (
                <button type="button" className="link" onClick={finish}>
                  {L.tour.skip}
                </button>
              ) : (
                <span />
              )}
              <span className="tour__count">
                {i + 1}/{visible.length}
              </span>
            </>
          )}
          <button type="button" className="btn btn--primary" onClick={() => (last ? finish() : setI(i + 1))}>
            {visible.length === 1 ? L.news.gotIt : last ? L.tour.done : L.tour.next}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
