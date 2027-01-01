import LogoLoader from '@/components/LogoLoader';
import Wordmark from '@/components/Wordmark';
import { cn } from '@/lib/utils';

/**
 * Tela de abertura: o dente-de-leão e o nome "veliv" embaixo (o mesmo da barra
 * do topo). `message` (ex.: "Saindo da conta...") aparece abaixo da marca.
 *
 * Fica acima da barra de baixo do celular (.tabs, z-index 1000).
 *
 * É a mesma tela desenhada no index.html (#app-shell), na mesma posição, e sem
 * animação de entrada: assim a passagem de uma para a outra não pisca.
 */
const SplashScreen = ({ message, className }: { message?: string; className?: string }) => (
  <div className={cn('fixed inset-0 z-[1200] flex flex-col items-center justify-center gap-6 bg-background', className)}>
    <LogoLoader label="Carregando o Veliv" />
    <Wordmark className="h-[45px] text-primary" />
    {message && (
      <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
        {message}
      </p>
    )}
  </div>
);

export default SplashScreen;
