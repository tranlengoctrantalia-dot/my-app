/**
 * Tôi › Cá nhân hoá (TASK-0021 Đợt 3d): bật / tắt nhóm tính năng, nền Sáng · Tối · Theo hệ thống, màu chủ đạo, hình đại diện,
 * xem lại hướng dẫn 3 bước. Tắt chỉ ẩn giao diện — dữ liệu và cách tính tiền giữ nguyên.
 */
import { MODULE_IDS, modulesOf } from '../domain/modules';
import type { ModuleId } from '../domain/types';
import { sharedEnabled } from '../shared/config';
import { useStore } from '../store';
import type { ThemeMode } from '../theme';
import { LookPicker } from './LookPicker';
import { resetTours } from './Tour';
import { Card, Info } from './ui';
import { setUi2, useUi2 } from '../ui2';
import { NewTip } from './WhatsNew';
import { L } from '../labels';

const P = L.personalize;

/** Danh sách bật / tắt — dùng ở Cá nhân hoá và màn chào. */
export function ModuleSwitches({
  value,
  onChange,
  hasCard,
  ids = MODULE_IDS,
}: {
  value: Record<ModuleId, boolean>;
  onChange: (id: ModuleId, on: boolean) => void;
  hasCard: boolean;
  ids?: ModuleId[];
}) {
  return (
    <div className="module-list" data-modules>
      {ids.filter((id) => id !== 'shared' || sharedEnabled).map((id) => (
        <label key={id} className="switch-row module-row">
          <span>
            <b>{P.modules[id]}</b>
            {id === 'card' && value.card && !hasCard && <small className="muted">{P.noCard}</small>}
          </span>
          <input type="checkbox" checked={value[id]} onChange={(e) => onChange(id, e.target.checked)} />
        </label>
      ))}
    </div>
  );
}

export function Personalize({ theme }: { theme: [ThemeMode, (m: ThemeMode) => void] }) {
  const { data, dispatch } = useStore();
  const ui2 = useUi2();
  const mods = modulesOf(data);
  const hasCard = data.accounts.some((a) => a.kind === 'credit');
  return (
    <>
      <Card title={P.featuresTitle} info={P.featuresInfo}>
        <ModuleSwitches
          value={mods}
          hasCard={hasCard}
          onChange={(id, on) => dispatch({ type: 'settings', patch: { modules: { ...(data.settings.modules ?? {}), [id]: on } } })}
        />
      </Card>
      <NewTip id="modules" target="[data-modules]" />
      <Card title={P.lookTitle}>
        <LookPicker theme={theme} />
        <label className="switch-row module-row">
          <span>
            <b>
              {L.look.ui2}
              <Info>{L.look.ui2Info}</Info>
            </b>
          </span>
          <input type="checkbox" checked={ui2} onChange={(e) => setUi2(e.target.checked)} />
        </label>
      </Card>
      <button type="button" className="btn btn--block" onClick={resetTours}>
        {P.tourAgain}
      </button>
    </>
  );
}
