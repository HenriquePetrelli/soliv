import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, Check, Phone } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { cn } from '@/lib/utils';

/*
 * Moldura das telas de entrada (login, escolha do tipo de conta e cadastros).
 *
 * No computador: painel da marca à esquerda (fixo, com o que a pessoa ganha
 * ao entrar e o CVV sempre à vista) e o formulário à direita, rolando sozinho.
 * No celular: só um topo compacto com "Voltar" e a marca, e o formulário
 * ocupando a tela. No app instalado não há "voltar ao site": quem abriu o app
 * já está nele, então o link de voltar só aparece se a tela pedir um destino
 * dentro do app (ex.: cadastro → escolha do tipo).
 */

export interface AuthLayoutProps {
  children: ReactNode;
  /** Título grande do painel da marca (computador). */
  asideTitle: string;
  /** Frase abaixo do título do painel. */
  asideText?: string;
  /** Pontos do painel, com um "check" cada. */
  asidePoints?: string[];
  /** Destino do "Voltar". Sem ele, volta ao início do site (só no navegador). */
  backTo?: string;
  backLabel?: string;
  /** Link do canto (ex.: "Já tem conta? Entrar"). */
  topLink?: { text: string; label: string; to: string };
  /** Largura do formulário. */
  width?: 'sm' | 'md' | 'lg';
}

const WIDTHS = { sm: 'max-w-[26rem]', md: 'max-w-xl', lg: 'max-w-2xl' };

const AuthLayout = ({
  children,
  asideTitle,
  asideText,
  asidePoints = [],
  backTo,
  backLabel = 'Voltar',
  topLink,
  width = 'sm',
}: AuthLayoutProps) => {
  const native = Capacitor.isNativePlatform();
  const back = backTo ?? (native ? undefined : '/');
  const backText = backTo ? backLabel : 'Início';

  return (
    <div className="relative min-h-screen lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      {/* Painel da marca (computador): cor fixa da marca, igual no claro e no escuro.
          O sticky fica no próprio aside: dentro dele, o overflow-hidden o anularia.
          Quem rola é a página, então o scroll sobre o painel move só o formulário. */}
      <aside className="sticky top-0 hidden h-screen self-start overflow-hidden bg-[linear-gradient(150deg,#4749F9,hsl(239_70%_45%))] text-white lg:block">
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <span className="absolute -right-40 top-1/2 h-[42rem] w-[42rem] -translate-y-1/2 rounded-full border border-white/10" />
            <span className="absolute -right-24 top-1/2 h-[30rem] w-[30rem] -translate-y-1/2 rounded-full border border-white/10" />
            <span className="absolute -right-8 top-1/2 h-[18rem] w-[18rem] -translate-y-1/2 rounded-full bg-white/[0.07]" />
            <span className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          </div>

          <Link
            to={native ? '/entrar' : '/'}
            className="relative flex w-fit items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Veliv, página inicial"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-white shadow-lg">
              <img src="/veliv-logo.svg" alt="" className="h-auto w-9" width={36} height={15} />
            </span>
            <Wordmark className="h-[26px] text-white" />
          </Link>

          <div className="relative max-w-md">
            <h2 className="text-4xl font-semibold leading-tight tracking-tight text-white text-balance xl:text-[2.75rem]">
              {asideTitle}
            </h2>
            {asideText && <p className="mt-4 text-lg text-white/85 text-pretty">{asideText}</p>}
            {asidePoints.length > 0 && (
              <ul className="mt-8 space-y-3">
                {asidePoints.map((p) => (
                  <li key={p} className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/20">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-base text-white/95">{p}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <a
            href="tel:188"
            className="relative flex w-fit items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-sm text-white/90 backdrop-blur transition-colors hover:bg-white/15"
          >
            <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-white">Em risco agora?</strong> Ligue 188, o CVV atende 24 horas.
            </span>
          </a>
        </div>
      </aside>

      {/* Formulário */}
      <div className="relative flex min-h-screen flex-col">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-primary/[0.07] to-transparent lg:hidden" />
        <header className="flex h-16 items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-1">
            {back && (
              <Link
                to={back}
                className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {backText}
              </Link>
            )}
          </div>
          {topLink && (
            <p className="truncate text-sm text-muted-foreground">
              <span className="hidden sm:inline">{topLink.text} </span>
              <Link to={topLink.to} className="font-semibold text-primary">
                {topLink.label}
              </Link>
            </p>
          )}
        </header>

        <main className="flex flex-1 flex-col items-center px-4 pb-10 pt-2 sm:px-8 lg:justify-center lg:py-10">
          <div className={cn('w-full animate-fade-in', WIDTHS[width])}>
            {/* Marca no celular (no computador ela está no painel) */}
            <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
              <img src="/veliv-logo.svg" alt="" className="h-9 w-auto" width={84} height={36} />
              <Wordmark className="h-[28px] text-primary" />
            </div>
            {children}
          </div>
        </main>

        <p className="px-4 pb-6 text-center text-xs text-muted-foreground lg:hidden">
          Em risco imediato? Ligue{' '}
          <a href="tel:188" className="font-semibold text-primary">188</a> (CVV) ou{' '}
          <a href="tel:192" className="font-semibold text-primary">192</a> (SAMU).
        </p>
      </div>
    </div>
  );
};

export default AuthLayout;

/** Título e subtítulo padrão do formulário. */
export const AuthHeading = ({ title, text, className }: { title: string; text?: string; className?: string }) => (
  <div className={cn('mb-8 text-center lg:text-left', className)}>
    <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-3xl">{title}</h1>
    {text && <p className="mt-2 text-base text-muted-foreground text-pretty">{text}</p>}
  </div>
);

/** Bloco de um formulário longo: título pequeno e os campos. */
export const FormSection = ({
  step,
  title,
  hint,
  children,
}: {
  step?: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) => (
  <fieldset className="space-y-4 border-t border-border/70 pt-6 first-of-type:border-t-0 first-of-type:pt-0">
    <legend className="contents">
      <span className="flex items-center gap-2.5 text-base font-semibold text-foreground">
        {step !== undefined && (
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold tabular-nums text-accent-foreground">
            {step}
          </span>
        )}
        {title}
      </span>
    </legend>
    {hint && <p className="-mt-2 text-sm text-muted-foreground">{hint}</p>}
    {children}
  </fieldset>
);
