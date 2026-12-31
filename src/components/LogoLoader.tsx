import { useState, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { LOADER_ART } from '@/components/logoLoaderArt';

/**
 * Segundos desde que a tela de abertura do index.html apareceu. Com esse
 * adiantamento a animação continua de onde estava quando o React monta, em
 * vez de recomeçar do zero.
 */
const secondsSinceFirstPaint = (): number => {
  const paint = performance.getEntriesByName?.('first-paint')[0];
  return paint ? (performance.now() - paint.startTime) / 1000 : 0;
};

/**
 * Dente-de-leão do Veliv soltando as sementes ao vento, em loop: usado como
 * indicador de carregamento. As sementes saem de todos os lados da flor,
 * flutuam, somem e nascem de novo.
 *
 * O desenho vem de scripts/gerar-logo.py e o CSS do movimento fica no
 * index.html (.logo-loader), que usa a mesma animação antes do JavaScript
 * carregar. Tamanho fixo de 160 px.
 */
const LogoLoader = ({ className, label = 'Carregando' }: { className?: string; label?: string }) => {
  const [sync] = useState(() => `-${secondsSinceFirstPaint().toFixed(2)}s`);
  return (
    <div
      className={cn('logo-loader select-none', className)}
      style={{ '--sync': sync, animationDelay: sync } as CSSProperties}
      role="img"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: LOADER_ART }}
    />
  );
};

export default LogoLoader;
