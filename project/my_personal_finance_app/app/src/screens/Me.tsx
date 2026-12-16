/** Trang "Tôi" (chạm avatar, TASK-0021 Đợt 3a): các màn phụ gom về một chỗ. */
import { findDuplicates } from '../domain/dedupe';
import { DupSheet } from '../components/DupSheet';
import { useState } from 'react';
import { payables, receivables } from '../domain/calc';
import { money } from '../domain/format';
import { modulesOf } from '../domain/modules';
import { useStore } from '../store';
import { WalletSheet } from '../components/Wallets';
import { Icon } from '../components/icons';
import { L } from '../labels';
import { t } from '../i18n';
import type { Section } from './Settings';

const M = L.me;

export function Me({
  onSplit,
  onReport,
  onShared,
  onSettings,
  onTransfer,
}: {
  onSplit: () => void;
  onReport: () => void;
  onShared?: () => void;
  onSettings: (s?: Section) => void;
  onTransfer: () => void;
}) {
  const { data } = useStore();
  const [wallet, setWallet] = useState(false);
  const [dups, setDups] = useState(false);
  const dupN = findDuplicates(data).length;
  const rec = receivables(data).total;
  const owe = payables(data).total;
  const mods = modulesOf(data);
  const splitSub = [rec > 0 && t(M.splitOwed, { amount: money(rec) }), owe > 0 && t(M.splitOwe, { amount: money(owe) })].filter(Boolean).join(' · ');
  const row = (icon: string, label: string, run: () => void, sub?: string) => (
    <li>
      <button className="me-row" onClick={run}>
        <span className="me-row__icon">
          <Icon name={icon} size={22} />
        </span>
        <span className="me-row__text">
          <b>{label}</b>
          {sub && <small>{sub}</small>}
        </span>
        <Icon name="right" size={18} />
      </button>
    </li>
  );
  return (
    <div className="stack">
      <ul className="me-list card card--flush">
        {row('user', M.profile, () => onSettings('account'))}
        {row('wallet', M.wallet, () => setWallet(true))}
        {/* Tắt Chia tiền nhưng còn công nợ → vẫn hiện để không "mất" tiền người khác nợ. */}
        {(mods.split || rec > 0 || owe > 0) && row('handshake', M.split, onSplit, splitSub || undefined)}
        {row('bar_chart', M.report, onReport)}
        {row('content_copy', L.dup.open, () => setDups(true), dupN ? t(L.dup.count, { n: dupN }) : undefined)}
        {onShared && row('users', M.shared, onShared)}
      </ul>
      <ul className="me-list card card--flush">
        {row('palette', M.look, () => onSettings('look'), M.lookSub)}
        {row('settings', M.settings, () => onSettings(), M.settingsSub)}
        {row('cloud_sync', M.backup, () => onSettings('data'))}
      </ul>
      {dups && <DupSheet onClose={() => setDups(false)} />}
      {wallet && (
        <WalletSheet
          onClose={() => setWallet(false)}
          onTransfer={() => {
            setWallet(false);
            onTransfer();
          }}
        />
      )}
    </div>
  );
}
