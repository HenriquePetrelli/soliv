import { cn } from '@/lib/utils';

interface LogoMarkProps {
  /** Só a altura (ex.: "h-10"); a largura acompanha. */
  className?: string;
  /** Vazio quando o nome "veliv" já aparece ao lado. */
  alt?: string;
  /** Usa sempre a versão clara: para quando o fundo é branco nos dois temas. */
  onLight?: boolean;
}

/**
 * Símbolo do Veliv (dente-de-leão "Esfera ao vento"), já na versão certa para o tema
 * claro ou escuro. Os arquivos são gerados por scripts/gerar-logo.py.
 */
const LogoMark = ({ className = 'h-10', alt = '', onLight = false }: LogoMarkProps) => {
  const base = cn('w-auto shrink-0 select-none', className);
  return (
    <>
      <img
        src="/veliv-logo.svg"
        alt={alt}
        className={cn(base, !onLight && 'dark:hidden')}
        width={92}
        height={100}
        draggable={false}
      />
      {!onLight && (
        <img
          src="/veliv-logo-dark.svg"
          alt={alt}
          className={cn(base, 'hidden dark:block')}
          width={92}
          height={100}
          loading="lazy"
          draggable={false}
        />
      )}
    </>
  );
};

export default LogoMark;
