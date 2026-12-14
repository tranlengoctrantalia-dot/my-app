import { accents, avatars, themeModes, useLook, type ThemeMode } from '../theme';
import { Face } from './Avatar';
import { Icon } from './icons';
import { L } from '../labels';

/** Chọn nền (khi có `theme`), màu chủ đạo, hình đại diện. Đổi là thấy ngay. */
export function LookPicker({ theme }: { theme?: [ThemeMode, (m: ThemeMode) => void] }) {
  const look = useLook();
  return (
    <div className="form">
      {theme && (
        <div className="field">
          <span>{L.look.theme}</span>
          <div className="segmented" data-theme-mode>
            {themeModes.map((m) => (
              <button key={m} type="button" aria-pressed={theme[0] === m} onClick={() => theme[1](m)}>
                {L.look.themes[m]}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="field">
        <span>{L.look.accentLabel}</span>
        <div className="swatches">
          {accents.map((a) => (
            <button
              key={a.id}
              type="button"
              className="swatch"
              style={{ background: a.color }}
              aria-label={a.name}
              aria-pressed={look.accent === a.id}
              onClick={() => look.setAccent(a.id)}
            >
              {look.accent === a.id && <Icon name="check" size={20} />}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>{L.look.avatarLabel}</span>
        <div className="avatar-picks">
          {avatars.map((a) => (
            <button key={a.id} type="button" className="avatar-pick" aria-pressed={look.avatar === a.id} onClick={() => look.setAvatar(a.id)}>
              <Face kind={a.id} className="avatar-pick__face" />
              <small>{a.name}</small>
            </button>
          ))}
        </div>
      </div>
      {look.avatar === 'initial' && (
        <label className="field">
          <span>{L.look.nickname}</span>
          <input value={look.nickname} maxLength={30} autoComplete="off" onChange={(e) => look.setNickname(e.target.value)} />
        </label>
      )}
    </div>
  );
}
