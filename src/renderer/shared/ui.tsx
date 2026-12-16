import { useState, type ButtonHTMLAttributes } from 'react';
import { Play } from 'lucide-react';

export const cn = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');

export const DRAG = '[-webkit-app-region:drag]';
export const NO_DRAG = '[-webkit-app-region:no-drag]';
export const INPUT = 'h-8 rounded-md border border-input bg-input/30 px-2.5 text-sm outline-none select-text placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50';

type Variant = 'default' | 'outline' | 'ghost' | 'destructive';

const BUTTON: Record<Variant, string> = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/80',
  outline: 'border bg-input/30 hover:bg-input/50',
  ghost: 'text-muted-foreground hover:bg-accent hover:text-foreground',
  destructive: 'bg-destructive/15 text-destructive hover:bg-destructive/25',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm';
}

export function Button({ variant = 'default', size, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
        size === 'sm' ? 'h-7 px-2 text-xs' : 'h-8 px-2.5 text-sm',
        BUTTON[variant],
        className,
      )}
      {...rest}
    />
  );
}

interface TabProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
}

export function Tab({ active, className, ...rest }: TabProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
        active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/50',
        className,
      )}
      {...rest}
    />
  );
}

interface BarProps {
  percent: number;
  indeterminate?: boolean;
  failed?: boolean;
}

export function Bar({ percent, indeterminate, failed }: BarProps) {
  return (
    <div className="h-1 overflow-hidden rounded-full bg-muted">
      <div
        className={cn('h-full rounded-full transition-[width] duration-200', failed ? 'bg-destructive' : 'bg-primary', indeterminate && 'animate-pulse')}
        style={{ width: `${indeterminate ? 100 : Math.max(0, Math.min(100, percent))}%` }}
      />
    </div>
  );
}

// Vorschaubild; faellt auf ein Play-Symbol zurueck, wenn es fehlt oder nicht laedt.
interface ThumbProps {
  url: string | null | undefined;
  className?: string;
  iconSize?: number;
}

export function Thumb({ url, className, iconSize = 16 }: ThumbProps) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return <div className={cn('grid shrink-0 place-items-center bg-muted text-muted-foreground', className)}><Play size={iconSize} /></div>;
  }
  return <img className={cn('shrink-0 bg-muted object-cover', className)} src={url} alt="" onError={() => setFailed(true)} />;
}
