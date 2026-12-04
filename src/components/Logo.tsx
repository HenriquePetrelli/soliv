import logoImg from '@/assets/veliv-logo.svg';
import { cn } from '@/lib/utils';

type LogoVariant = 'full' | 'icon' | 'compact';
type LogoTheme = 'light' | 'dark' | 'auto';

interface LogoProps {
  className?: string;
  variant?: LogoVariant;
  theme?: LogoTheme;
  /** Hide the wordmark text (only the SVG mark is shown). */
  iconOnly?: boolean;
}

const sizeByVariant: Record<LogoVariant, string> = {
  full: 'h-14',
  compact: 'h-9',
  icon: 'h-auto w-10',
};

const Logo = ({
  className = '',
  variant = 'full',
  theme = 'auto',
  iconOnly,
}: LogoProps) => {
  const showWordmark = !iconOnly && variant !== 'icon';

  // For dark theme on light bg or vice-versa we apply a small filter to keep
  // contrast safe. The brand SVG already carries its own colors, but on dark
  // surfaces we softly brighten it.
  const themeFilter =
    theme === 'dark'
      ? 'drop-shadow-[0_0_0_hsl(var(--primary-foreground))]'
      : '';

  return (
    <div
      className={cn(
        'inline-flex items-center justify-center gap-2 text-center',
        className,
      )}
    >
      <h1 className="sr-only">Veliv</h1>
      <img
        src={logoImg}
        alt="Veliv — bem-estar emocional"
        className={cn(
          sizeByVariant[variant],
          'w-auto animate-fade-in select-none',
          themeFilter,
        )}
        loading="eager"
        decoding="async"
        draggable={false}
      />
      {showWordmark && variant === 'full' && (
        <span className="sr-only">Veliv</span>
      )}
    </div>
  );
};

export default Logo;
