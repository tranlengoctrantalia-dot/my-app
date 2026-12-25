/** Icon nét 24px của giao diện 2.0 (theo mẫu 22B): danh mục có màu riêng, icon chức năng theo màu chữ. */
import { useStore } from '../store';
import { catColor, catIcon, Icon } from './icons';

const cats: Record<string, [color: string, path: string]> = {
  food: ['#ce631e', 'M4 3v6q0 4 4 4t4-4V3M8 3v18M20 21V3q-5 2-5 11h5'],
  shopping: ['#cb316d', 'M4 8h16l1 13H3L4 8ZM8 10V6a4 4 0 0 1 8 0v4'],
  transport: ['#248678', 'M3 17v-5l3-7h12l3 7v5H3ZM4 11h16M6 14h2m8 0h2M5 18v2m14-2v2'],
  family: ['#7560bc', 'M3 11l9-8 9 8M5 10v11h5v-7h4v7h5V10'],
  beauty: ['#b84184', 'M5 21v-8h8v8zM6 13V9h6v4M7 9V5l4-2v6M18 5v6m-3-3h6M18 15v4m-2-2h4'],
  other: ['#667387', 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
  dating: ['#c8444f', 'M12 20S4 15 4 9a4 4 0 0 1 8-1a4 4 0 0 1 8 1c0 6-8 11-8 11z'],
  gift: ['#9a4fb0', 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S8 7 8 4.5 12 4 12 7s4-5 4-2.5S12 7 12 7'],
  gym: ['#1f7f95', 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12'],
  fund: ['#3c8250', 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.200.8 3.5 2.700 3.5 5.5'],
  bills: ['#a86a10', 'M13 2L5 14h6l-1 8 8-12h-6z'],
  health: ['#1f7f95', 'M4 4h16v16H4zM12 8v8M8 12h8'],
  fun: ['#7560bc', 'M3 5h18v14H3zM8 5v14M16 5v14M3 12h18'],
};

const ui = {
  wallet: 'M3 7h18v14H3zM3 7l15-4v4M21 11h-6v5h6',
  card: 'M2 5h20v14H2zM2 10h20M6 15h5',
  sliders: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 7a2 2 0 1 0 0 .01M8.5 17a2 2 0 1 0 0 .01',
  home: 'M3 10L12 3L21 10V21H15V14H9V21H3Z',
  target: 'M12 2A10 10 0 1 0 22 12M12 7A5 5 0 1 0 17 12M12 12L22 2M17 2V7H22',
  bars: 'M4 20V12M12 20V4M20 20V8',
  back: 'M15 5l-7 7 7 7',
} as const;
export type LineName = keyof typeof ui;

const Path = ({ d, size, color }: { d: string; size: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={color ? ({ '--ic': color } as React.CSSProperties) : undefined} className={color ? 'line-cat' : undefined}>
    <path d={d} />
  </svg>
);

export const LineIcon = ({ name, size = 22 }: { name: LineName; size?: number }) => <Path d={ui[name]} size={size} />;

/** Danh mục mặc định dùng icon nét; danh mục người dùng tự chọn icon thì giữ icon đó, cùng màu. */
export function LineCat({ id, size = 24 }: { id: string; size?: number }) {
  const { data } = useStore();
  const c = data.categories.find((x) => x.id === id);
  const own = cats[id];
  if (own && !c?.iconName) return <Path d={own[1]} size={size} color={c?.color ?? own[0]} />;
  return (
    <span className="line-cat" style={{ '--ic': catColor(id, c) } as React.CSSProperties}>
      <Icon name={catIcon(id, c)} size={size} />
    </span>
  );
}
