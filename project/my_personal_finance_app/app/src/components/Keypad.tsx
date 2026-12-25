/**
 * Bàn phím số trong app (TASK-0021 Đợt 3b): iOS không tự bật bàn phím khi mở form, nên số tiền nhập bằng bàn phím này.
 * 50.000đ = 5 · 0 · 000 (ba lần bấm). Có nút dùng bàn phím máy và nút đóng.
 */
import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { money, plain } from '../domain/format';
import { MoneyInput } from './ui';
import { Icon } from './icons';
import { L } from '../labels';
import { pressKey } from '../domain/keypad';

const K = L.keypad;
export { pressKey };

/** Số tiền to. Chạm để mở lại bàn phím; đang dùng bàn phím máy thì là ô nhập thường. Đang ẩn số tiền: chỉ che số có sẵn lúc mở, số đang gõ thì thấy. */
export function AmountDisplay({
  value,
  onChange,
  system,
  onTap,
  className = '',
  autoFocus,
}: {
  value: number;
  onChange: (n: number) => void;
  system: boolean;
  onTap: () => void;
  className?: string;
  autoFocus?: boolean;
}) {
  const [first] = useState(value);
  return (
    <div className={`amount-xl ${className}`}>
      {system ? (
        <MoneyInput value={value} onChange={onChange} autoFocus={autoFocus} placeholder="0" aria-label={K.amount} />
      ) : (
        <button type="button" className={`amount-xl__show ${value ? '' : 'amount-xl__show--empty'}`} onClick={onTap} aria-label={K.amount}>
          {value === first && value ? money(value) : `${plain(value)}đ`}
        </button>
      )}
    </div>
  );
}

/** `action`: nút chính (Lưu / Xem kết quả) đặt ngay trên phím số, để không bị bàn phím che. */
export function Keypad({ onChange, onClose, onSystem, action }: { onChange: Dispatch<SetStateAction<number>>; onClose: () => void; onSystem: () => void; action?: ReactNode }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back'];
  return (
    <div className="keypad" role="group" aria-label={K.title}>
      <div className="keypad__bar">
        <button type="button" className="link" onClick={onSystem}>
          {K.system}
        </button>
        <button type="button" className="keypad__close" onClick={onClose} aria-label={K.close}>
          <Icon name="close" size={18} />
          {K.close}
        </button>
      </div>
      {action && <div className="keypad__action">{action}</div>}
      <div className="keypad__grid">
        {keys.map((k) => (
          <button
            type="button"
            key={k}
            className={k === 'back' ? 'keypad__key keypad__key--fn' : 'keypad__key'}
            onClick={() => onChange((v) => pressKey(v, k))}
            aria-label={k === 'back' ? K.back : k}
          >
            {k === 'back' ? <Icon name="backspace" size={22} /> : k}
          </button>
        ))}
      </div>
    </div>
  );
}
