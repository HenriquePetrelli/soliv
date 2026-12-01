import { forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/**
 * Raio do SOS: glifo sólido de uma cor só, cantos levemente arredondados.
 * A cor padrão é o laranja do SOS; quem precisa de outra (botão vermelho,
 * botão da barra) define `--sos-icon-color` no próprio elemento ou num pai.
 * Aceita as mesmas props de um ícone do lucide para servir onde ele é
 * esperado (menus, listas); `color` é ignorado.
 */
const SOS_ICON_COLOR = 'var(--sos-icon-color, hsl(var(--sos-secondary)))';

const SosBolt = forwardRef<SVGSVGElement, LucideProps>(({ className, style, ...rest }, ref) => (
  <svg
    ref={ref}
    viewBox="0 0 24 24"
    className={className}
    style={{ ...style, color: undefined }}
    role="img"
    aria-hidden={rest['aria-hidden'] ?? true}
    aria-label={rest['aria-label']}
  >
    <path
      d="M13.6 2.5 5 14.2h6.2l-1.2 7.3 8.9-11.7h-6.2l0.9-7.3z"
      style={{ fill: SOS_ICON_COLOR, stroke: SOS_ICON_COLOR }}
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  </svg>
));
SosBolt.displayName = 'SosIcon';

const SosIcon = SosBolt as unknown as LucideIcon;

export default SosIcon;
