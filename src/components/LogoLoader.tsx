import { useId, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { LOADER_FLOWER, LOADER_SEED } from '@/components/logoLoaderArt';

/**
 * Trajeto de cada semente: presa na flor (0), no meio do voo (m) e no fim (1).
 * O atraso faz uma sair depois da outra.
 */
const SEEDS: Array<CSSProperties & Record<`--${string}`, string>> = [
  { '--x0': '53.5px', '--y0': '32.7px', '--r0': '62deg', '--xm': '73.5px', '--ym': '29.4px', '--rm': '70deg', '--x1': '98px', '--y1': '12px', '--r1': '60deg', '--s1': '0.52', animationDelay: '0.15s' },
  { '--x0': '55.6px', '--y0': '44.8px', '--r0': '98deg', '--xm': '81.0px', '--ym': '50.4px', '--rm': '102deg', '--x1': '112px', '--y1': '44px', '--r1': '88deg', '--s1': '0.48', animationDelay: '0.6s' },
  { '--x0': '47.1px', '--y0': '25.6px', '--r0': '34deg', '--xm': '61.0px', '--ym': '19.2px', '--rm': '48deg', '--x1': '78px', '--y1': '-2px', '--r1': '44deg', '--s1': '0.5', animationDelay: '1.0s' },
  { '--x0': '51.6px', '--y0': '54.2px', '--r0': '128deg', '--xm': '68.9px', '--ym': '64.6px', '--rm': '124deg', '--x1': '90px', '--y1': '64px', '--r1': '102deg', '--s1': '0.46', animationDelay: '1.45s' },
  { '--x0': '55.4px', '--y0': '37.9px', '--r0': '78deg', '--xm': '83.6px', '--ym': '37.6px', '--rm': '84deg', '--x1': '118px', '--y1': '24px', '--r1': '72deg', '--s1': '0.42', animationDelay: '1.9s' },
  { '--x0': '50.7px', '--y0': '28.7px', '--r0': '48deg', '--xm': '71.1px', '--ym': '18.2px', '--rm': '59deg', '--x1': '96px', '--y1': '-8px', '--r1': '52deg', '--s1': '0.42', animationDelay: '2.35s' },
  { '--x0': '54.4px', '--y0': '49.4px', '--r0': '112deg', '--xm': '76.7px', '--ym': '58.4px', '--rm': '113deg', '--x1': '104px', '--y1': '56px', '--r1': '96deg', '--s1': '0.44', animationDelay: '2.8s' },
];

/**
 * Dente-de-leão do Veliv soltando as sementes ao vento, em loop: usado como
 * indicador de carregamento. As sementes saem da flor, voam, somem e nascem
 * de novo.
 *
 * O desenho vem de scripts/gerar-logo.py e o movimento está em src/index.css
 * (.logo-loader). A mesma animação existe no index.html (#app-shell), para a
 * tela de abertura antes do JavaScript carregar: mantenha as duas iguais.
 */
const LogoLoader = ({ className, label = 'Carregando' }: { className?: string; label?: string }) => {
  const seedId = useId();
  return (
    <svg
      viewBox="2 3 100 97"
      className={cn('logo-loader h-auto w-40 select-none overflow-visible', className)}
      role="img"
      aria-label={label}
    >
      <defs>
        <g id={seedId} dangerouslySetInnerHTML={{ __html: LOADER_SEED }} />
      </defs>
      <g dangerouslySetInnerHTML={{ __html: LOADER_FLOWER }} />
      {SEEDS.map((style, i) => (
        <use key={i} className="seed" href={`#${seedId}`} style={style} />
      ))}
    </svg>
  );
};

export default LogoLoader;
