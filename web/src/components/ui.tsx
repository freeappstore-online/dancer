import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'plain' | 'main' | 'quiet'; wide?: boolean };
const TONES = {
  plain: 'border border-line-strong bg-panel text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper',
  main: 'bg-accent text-on-accent border border-accent',
  quiet: 'border border-transparent text-ink',
};
/** Every button in the app: big enough for a thumb, and it says when it is on. */
export function Button({ tone = 'plain', wide, className = '', ...rest }: Props) {
  return <button type="button" {...rest} className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold whitespace-nowrap disabled:opacity-40 ${TONES[tone]} ${wide ? 'flex-1' : ''} ${className}`} />;
}
export function Row({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <div role="group" aria-label={label} className={`flex gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] ${className}`}>{children}</div>;
}
const PATHS = {
  play: 'M7 4.5v15l12-7.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', start: 'M5 5h2.5v14H5zM19 5v14L9 12z',
};
const LINES = {
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12', sound: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5',
  film: 'M3 7h12v10H3zM15 11l6-3.5v9L15 13z', dance: 'M12 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 6l7 3 7-4M12 9v5l-4 8M12 14l5 3-1 5', move: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4M4 4l5 5h6l5-5M12 9v6M12 15l-4 7M12 15l4 7', list: 'M4 6h16M4 12h16M4 18h10', plus: 'M12 5v14M5 12h14', set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
};
export function Icon({ name }: { name: keyof typeof PATHS | keyof typeof LINES }) {
  const solid = name in PATHS;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0" fill={solid ? 'currentColor' : 'none'} stroke={solid ? 'none' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={solid ? PATHS[name as keyof typeof PATHS] : LINES[name as keyof typeof LINES]} transform={name === 'undo' ? 'translate(1 -3.5)' : undefined} />
    </svg>
  );
}
