import LogoMark from '@/components/LogoMark';
import { cn } from '@/lib/utils';

/** Marca no topo das telas de senha, verificação e CRP. */
const Logo = ({ className = '' }: { className?: string }) => (
  <div className={cn('inline-flex items-center justify-center text-center', className)}>
    <h1 className="sr-only">Veliv</h1>
    <LogoMark alt="Veliv, bem-estar emocional" className="h-24 animate-fade-in" />
  </div>
);

export default Logo;
