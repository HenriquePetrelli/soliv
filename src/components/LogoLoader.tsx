import { cn } from '@/lib/utils';

/**
 * Logo do Veliv (vento + batimento) que se desenha da esquerda para a
 * direita, em loop — usada como indicador de carregamento.
 *
 * Cada traço usa pathLength=1, então o "desenho" é só animar o
 * stroke-dashoffset de 1 até 0. Os atrasos seguem a posição horizontal de
 * cada traço, para o conjunto nascer da esquerda para a direita; como todos
 * têm a mesma duração, continuam sincronizados nas repetições.
 *
 * A mesma animação existe em CSS puro no index.html (#app-shell), para a
 * tela de abertura antes do JavaScript carregar — mantenha as duas iguais.
 */
const LogoLoader = ({ className, label = 'Carregando' }: { className?: string; label?: string }) => (
  <svg
    viewBox="40 410 1186 516"
    className={cn('logo-loader h-auto w-40 select-none', className)}
    role="img"
    aria-label={label}
    fill="none"
    strokeWidth={46}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <g className="logo-loader-wind">
      <path pathLength={1} style={{ animationDelay: '0.1s' }} d="M155 619H350C385 619 412 594 412 563C412 533 388 510 360 510C335 510 315 525 310 550" />
      <path pathLength={1} style={{ animationDelay: '0s' }} d="M70 690H540C580 690 615 655 615 615C615 575 585 545 548 545C512 545 487 572 485 605" />
      <path pathLength={1} style={{ animationDelay: '0.15s' }} d="M207 768H540C575 768 600 795 600 830C600 865 573 895 540 895C510 895 490 870 487 845" />
    </g>
    <path
      className="logo-loader-pulse"
      pathLength={1}
      style={{ animationDelay: '0.55s' }}
      d="M676 690H728L762 630L812 735L860 440L913 858L955 690H1000L1040 588L1090 735L1125 690H1196"
    />
    <style>{`
      .logo-loader-wind { stroke: hsl(var(--sos-secondary)); } /* laranja do raio do SOS */
      .logo-loader-pulse { stroke: hsl(var(--primary)); }
      .logo-loader path {
        stroke-dasharray: 1 1;
        animation: logo-loader-draw 2.6s cubic-bezier(.65,0,.35,1) infinite both;
      }
      @keyframes logo-loader-draw {
        0%   { stroke-dashoffset: 1; opacity: 1; }
        50%  { stroke-dashoffset: 0; opacity: 1; }
        82%  { stroke-dashoffset: 0; opacity: 1; }
        100% { stroke-dashoffset: 0; opacity: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .logo-loader path { animation: none; stroke-dashoffset: 0; }
      }
    `}</style>
  </svg>
);

export default LogoLoader;
