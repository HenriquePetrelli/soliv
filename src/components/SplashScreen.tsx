import LogoLoader from '@/components/LogoLoader';
import Wordmark from '@/components/Wordmark';

/** Tela de abertura; `message` (ex.: "Saindo da conta...") aparece abaixo da marca. */
const SplashScreen = ({ message }: { message?: string }) => {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 animate-fade-in">
        <LogoLoader label="Carregando o Veliv" />
        <Wordmark className="h-[45px] text-primary" />
        {message && (
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {message}
          </p>
        )}
      </div>
    </div>
  );
};

export default SplashScreen;
