import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  BookLock,
  Building2,
  CalendarCheck,
  Check,
  ClipboardList,
  HeartHandshake,
  Lock,
  Menu,
  MessageCircle,
  Music,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Utensils,
  Video,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Wordmark from '@/components/Wordmark';
import LifeRing from '@/components/icons/LifeRingIcon';
import Reveal from '@/components/landing/Reveal';
import MoodCheck from '@/components/landing/MoodCheck';
import BreathingTry from '@/components/landing/BreathingTry';
import AppTour from '@/components/landing/AppTour';
import { PhoneFrame, SosChatScreen, SosScreen } from '@/components/landing/Illustrations';
import { FREE_PLAN, PAID_EXTRAS, PLAN_LIST } from '@/lib/plans';
import { LOGIN_PATH } from '@/lib/authPaths';
import { cn } from '@/lib/utils';

/*
 * Página de apresentação (antes do login), no navegador do computador e do
 * celular. No app instalado (Android/iOS) a rota "/" abre direto o login: quem
 * baixou o app já decidiu usar.
 *
 * Roteiro: promessa com o produto à vista → "como você está agora?" (cada
 * visitante acha o seu caminho) → SOS, o diferencial → respiração para
 * experimentar ali mesmo → tour do app em abas → todos os recursos agrupados →
 * segurança → planos → psicólogos → dúvidas → chamada final com os 3 passos.
 * No celular, uma barra fixa com "Começar grátis" aparece depois do topo.
 *
 * Nada de número inventado (usuários, notas, depoimentos reais): é saúde
 * mental, a confiança vem de dizer só o que é verdade.
 */

const NAV = [
  { href: '#sos', label: 'SOS emocional' },
  { href: '#app', label: 'O app' },
  { href: '#recursos', label: 'Recursos' },
  { href: '#planos', label: 'Planos' },
  { href: '#psicologos', label: 'Para psicólogos' },
  { href: '#perguntas', label: 'Dúvidas' },
];

const SECTION_Y = 'scroll-mt-20 py-16 sm:py-24';

const SectionTitle = ({
  eyebrow,
  title,
  text,
  className,
  align = 'center',
}: {
  eyebrow: string;
  title: string;
  text?: string;
  className?: string;
  align?: 'center' | 'left';
}) => (
  <Reveal className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl', className)}>
    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>
    <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-[2.5rem] sm:leading-[1.15]">
      {title}
    </h2>
    {text && <p className="mt-4 text-lg text-muted-foreground text-pretty">{text}</p>}
  </Reveal>
);

const CheckItem = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <li className={cn('flex gap-3', className)}>
    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent">
      <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
    </span>
    <span className="text-base text-muted-foreground">{children}</span>
  </li>
);

/* ------------------------------------------------------------------ */
/* Topo                                                                */
/* ------------------------------------------------------------------ */

/** Marca no menu a seção que está na tela. */
const useActiveSection = (ids: string[]) => {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: [0, 0.25, 0.5] },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);
  return active;
};

const NAV_IDS = NAV.map((n) => n.href.slice(1));

const Header = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const active = useActiveSection(NAV_IDS);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300',
        scrolled
          ? 'border-b border-border/70 bg-background/80 shadow-sm backdrop-blur-lg'
          : 'border-b border-transparent bg-transparent',
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a
          href="#inicio"
          className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Soliv, voltar ao início"
        >
          <img src="/soliv-logo.webp" alt="" className="h-9 w-auto" width={36} height={36} />
          <Wordmark className="h-[24px] text-primary" />
        </a>

        <nav aria-label="Seções" className="hidden items-center gap-0.5 rounded-full border border-border/60 bg-card/60 p-1 backdrop-blur lg:flex">
          {NAV.map((item) => {
            const current = active === item.href.slice(1);
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={current ? 'location' : undefined}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  current ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button asChild variant="ghost" className="h-10 px-4">
            <Link to={LOGIN_PATH}>Entrar</Link>
          </Button>
          <Button asChild className="hidden h-10 rounded-full px-5 sm:inline-flex">
            <Link to="/signup-type">Criar conta</Link>
          </Button>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-10 w-10 lg:hidden" aria-label="Abrir menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[85vw] max-w-xs">
              <SheetHeader>
                <SheetTitle className="text-left">Menu</SheetTitle>
              </SheetHeader>
              <nav aria-label="Seções" className="mt-6 flex flex-col">
                {NAV.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg px-3 py-3 text-base text-foreground transition-colors hover:bg-accent"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              <div className="mt-6 flex flex-col gap-2">
                <Button asChild className="h-12 rounded-full">
                  <Link to="/signup-type">Criar conta grátis</Link>
                </Button>
                <Button asChild variant="outline" className="h-12 rounded-full">
                  <Link to={LOGIN_PATH}>Entrar</Link>
                </Button>
              </div>
              <a
                href="tel:188"
                className="mt-8 flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground"
              >
                <Phone className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-foreground">Em risco agora?</strong> Ligue 188, o CVV atende 24 horas.
                </span>
              </a>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
};

const HERO_POINTS = ['Psicólogos com CRP verificado', 'Por vídeo ou mensagem', 'Comece grátis, sem cartão'];

const Hero = () => (
  <section id="inicio" className="relative -mt-16 overflow-hidden pt-16">
    {/* Luz suave da marca e uma grade de pontos bem leve: profundidade sem disputar com o texto. */}
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute -top-40 left-1/2 h-[640px] w-[1100px] -translate-x-1/2 rounded-full bg-primary/[0.12] blur-3xl" />
      <div className="absolute right-[-10%] top-1/3 h-96 w-96 rounded-full bg-breathing-primary/10 blur-3xl" />
      <div className="absolute bottom-0 left-[-8%] h-80 w-80 rounded-full bg-sos-secondary/[0.08] blur-3xl" />
      <div className="landing-dots absolute inset-0" />
    </div>

    <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:pb-24 lg:pt-14">
      <div className="text-center lg:text-left">
        <Reveal>
          <a
            href="#sos"
            className="group inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/80 py-1 pl-1 pr-3 text-sm font-medium text-foreground shadow-sm backdrop-blur transition-colors hover:border-primary/40"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              SOS
            </span>
            Psicólogos online para atender você
            <ArrowRight className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </a>
        </Reveal>
        <Reveal delay={80}>
          <h1 className="mt-6 text-[2.6rem] font-semibold leading-[1.12] tracking-tight text-foreground text-balance sm:text-6xl sm:leading-[1.1] lg:text-[3.6rem] lg:leading-[1.1]">
            Ajuda emocional <span className="landing-gradient-text">na hora em que você precisa</span>
          </h1>
        </Reveal>
        <Reveal delay={160}>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground text-pretty sm:text-xl lg:mx-0">
            Num momento difícil, toque no SOS e um psicólogo atende você em poucos minutos, por vídeo ou por
            mensagem. No dia a dia, consultas, respiração guiada, hábitos e uma comunidade que entende.
          </p>
        </Reveal>
        <Reveal delay={240}>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Button asChild size="lg" className="h-[3.25rem] w-full rounded-full px-8 text-base shadow-primary sm:w-auto">
              <Link to="/signup-type">
                Começar grátis
                <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-[3.25rem] w-full rounded-full bg-card/70 px-7 text-base backdrop-blur sm:w-auto"
            >
              <a href="#sos">
                <LifeRing className="mr-1 h-5 w-5" />
                Como funciona o SOS
              </a>
            </Button>
          </div>
          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 lg:justify-start">
            {HERO_POINTS.map((p) => (
              <li key={p} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Check className="h-4 w-4 text-success" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <Reveal delay={200} className="relative">
        <div className="relative mx-auto w-full max-w-[30rem]">
          {/* Ondas do SOS atrás do celular */}
          <div aria-hidden="true" className="absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2">
            <span className="block h-[30rem] w-[30rem] rounded-full border border-primary/10" />
            <span className="absolute inset-12 rounded-full border border-primary/10" />
            <span className="absolute inset-24 rounded-full bg-primary/[0.06]" />
          </div>

          <div className="landing-float mx-auto w-fit">
            <PhoneFrame>
              <SosScreen />
            </PhoneFrame>
          </div>

          <div
            aria-hidden="true"
            className="absolute left-0 top-[58%] hidden items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-3 shadow-xl backdrop-blur sm:flex landing-float [animation-delay:1.5s] lg:-left-4"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-success/15">
              <Check className="h-5 w-5 text-success" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">Dra. Marina aceitou</span>
              <span className="block text-xs text-muted-foreground">entrando na chamada…</span>
            </span>
          </div>

          <div
            aria-hidden="true"
            className="absolute right-0 top-14 hidden items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-3 shadow-xl backdrop-blur sm:flex landing-float [animation-delay:3s] lg:-right-6"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-accent">
              <MessageCircle className="h-5 w-5 text-primary" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">Vídeo ou mensagem</span>
              <span className="block text-xs text-muted-foreground">você escolhe como falar</span>
            </span>
          </div>
        </div>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Como você está agora                                                */
/* ------------------------------------------------------------------ */

const HowAreYou = () => (
  <section id="agora" aria-labelledby="agora-titulo" className={cn(SECTION_Y, 'pt-4 sm:pt-8')}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="rounded-[2.5rem] border border-border/70 bg-gradient-calm p-5 shadow-sm sm:p-10 lg:p-12">
        <Reveal className="mb-8 max-w-2xl sm:mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Para cada momento</p>
          <h2 id="agora-titulo" className="mt-3 text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-[2.5rem] sm:leading-[1.15]">
            Como você está agora?
          </h2>
          <p className="mt-3 text-lg text-muted-foreground text-pretty">
            Escolha o que mais parece com hoje e veja como o Soliv ajuda nesse momento.
          </p>
        </Reveal>
        <Reveal delay={100}>
          <MoodCheck />
        </Reveal>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* SOS                                                                 */
/* ------------------------------------------------------------------ */

const SOS_STEPS = [
  {
    Icon: LifeRing,
    title: 'Toque no SOS',
    text: 'Se quiser, marque o que está sentindo. Não é obrigatório: um toque já chama ajuda.',
  },
  {
    Icon: MessageCircle,
    title: 'Escolha como falar',
    text: 'Por vídeo, ou por mensagem se você não pode falar agora: no trabalho, perto de alguém ou sem voz.',
  },
  {
    Icon: BellRing,
    title: 'Psicólogos recebem na hora',
    text: 'Todos os psicólogos disponíveis são avisados, até com o app fechado. O primeiro que aceitar atende você.',
  },
  {
    Icon: HeartHandshake,
    title: 'Atendimento e cuidado depois',
    text: 'Até 25 minutos de conversa. Depois, o psicólogo pode deixar um plano pós-crise, e no dia seguinte você recebe uma mensagem de cuidado.',
  },
];

const SOS_PROMISES = [
  { Icon: Wind, title: 'Enquanto espera', text: 'Respire com o guia ou abra o seu plano de segurança.' },
  { Icon: Zap, title: 'Prioridade', text: 'Pedidos de quem está em risco aparecem primeiro para os psicólogos.' },
  { Icon: RefreshCw, title: 'Se a chamada cair', text: 'Chame outro psicólogo na hora. O SOS do mês volta para você.' },
  { Icon: Phone, title: 'Sempre à mão', text: 'CVV 188, SAMU 192, Polícia 190 e Ligue 180 a um toque.' },
];

const SosSection = () => (
  <section id="sos" className={SECTION_Y}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[2.5rem] border border-primary/15 bg-calm px-5 py-12 sm:px-10 lg:px-14 lg:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-primary/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-sos-secondary/10 blur-3xl" />

        <div className="relative grid gap-12 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm font-semibold text-primary shadow-sm">
                <LifeRing className="h-5 w-5" /> SOS emocional
              </span>
              <h2 className="mt-5 text-[2.1rem] font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
                Na hora mais difícil, alguém atende você
              </h2>
              <p className="mt-5 text-lg text-muted-foreground text-pretty">
                Sem procurar contato, sem marcar horário, sem explicar tudo antes. Você pede ajuda e um
                psicólogo com CRP verificado conversa com você em poucos minutos.
              </p>
            </Reveal>

            <ol className="mt-10 space-y-6">
              {SOS_STEPS.map(({ Icon, title, text }, i) => (
                <Reveal as="li" key={title} delay={i * 90} className="relative flex gap-4">
                  {i < SOS_STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-6 top-14 h-[calc(100%-2rem)] w-px bg-gradient-to-b from-primary/40 to-transparent"
                    />
                  )}
                  <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-card shadow-md ring-1 ring-primary/10">
                    <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                  </span>
                  <div className="pt-1">
                    <h3 className="text-base font-semibold text-foreground">
                      <span className="mr-1.5 tabular-nums text-primary">{i + 1}.</span>
                      {title}
                    </h3>
                    <p className="mt-1 text-base text-muted-foreground">{text}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>

          <Reveal delay={150} className="relative">
            <div className="relative mx-auto w-fit">
              <div className="landing-float">
                <PhoneFrame>
                  <SosChatScreen />
                </PhoneFrame>
              </div>
              <div
                aria-hidden="true"
                className="absolute -left-36 top-6 hidden items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xl landing-float [animation-delay:1.5s] xl:flex"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent">
                  <Video className="h-5 w-5 text-primary" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">Por vídeo</span>
                  <span className="block text-xs text-muted-foreground">cara a cara, até 25 min</span>
                </span>
              </div>
              <div
                aria-hidden="true"
                className="absolute -bottom-6 -right-16 hidden items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xl landing-float [animation-delay:3s] xl:flex"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent">
                  <MessageCircle className="h-5 w-5 text-primary" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">Por mensagem</span>
                  <span className="block text-xs text-muted-foreground">quando não dá para falar</span>
                </span>
              </div>
            </div>
          </Reveal>
        </div>

        <ul className="relative mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {SOS_PROMISES.map(({ Icon, title, text }, i) => (
            <Reveal as="li" key={title} delay={i * 70} className="flex gap-3 rounded-2xl border border-border bg-card/90 p-4 shadow-xs sm:block sm:p-5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent">
                <Icon className="h-[1.125rem] w-[1.125rem] text-primary" aria-hidden="true" />
              </span>
              <span className="block sm:mt-3">
                <span className="block text-sm font-semibold text-foreground">{title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{text}</span>
              </span>
            </Reveal>
          ))}
        </ul>

        <Reveal className="relative mt-10 flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-center">
          <Button asChild size="lg" className="h-12 w-full rounded-full px-7 text-base shadow-primary sm:w-auto">
            <Link to="/patient-signup">
              Quero ter o SOS comigo
              <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="text-sm text-muted-foreground">1 SOS por mês nos planos Essencial, Flex e Completo.</p>
        </Reveal>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Respire agora                                                       */
/* ------------------------------------------------------------------ */

const BreatheNow = () => (
  <section id="respire" aria-labelledby="respire-titulo" className={cn(SECTION_Y, 'relative overflow-hidden')}>
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-breathing-primary/[0.07] blur-3xl" />
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-20">
      <Reveal className="text-center lg:text-left">
        <span className="inline-flex items-center gap-2 rounded-full bg-breathing-primary/10 px-3 py-1 text-sm font-semibold text-foreground">
          <Wind className="h-4 w-4 text-breathing-primary" aria-hidden="true" /> Experimente agora, sem cadastro
        </span>
        <h2 id="respire-titulo" className="mt-5 text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-[2.5rem] sm:leading-[1.15]">
          Respire com a gente por 30 segundos
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted-foreground text-pretty lg:mx-0">
          Soltar o ar mais devagar do que puxou avisa o corpo que está tudo bem. É a Respiração Profunda, uma das nove
          técnicas do app: 4 segundos para inspirar, 6 para soltar.
        </p>
        <ul className="mx-auto mt-6 max-w-md space-y-3 text-left lg:mx-0">
          <CheckItem>Técnicas para acalmar, focar, dormir e para momentos de crise</CheckItem>
          <CheckItem>Também à mão enquanto você espera o SOS</CheckItem>
          <CheckItem>Grátis para sempre, como os sons terapêuticos</CheckItem>
        </ul>
      </Reveal>
      <Reveal delay={120}>
        <BreathingTry />
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Tour do app                                                         */
/* ------------------------------------------------------------------ */

const Tour = () => (
  <section id="app" className={cn(SECTION_Y, 'bg-gradient-calm')}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Conheça o app"
        title="Um lugar só para cuidar de você"
        text="Do atendimento com psicólogo às pausas do dia a dia. Escolha uma parte para ver por dentro."
      />
      <Reveal delay={100} className="mt-12 sm:mt-14">
        <AppTour />
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Recursos                                                            */
/* ------------------------------------------------------------------ */

interface Feature {
  Icon: LucideIcon;
  title: string;
  text: string;
}

const FEATURE_GROUPS: { title: string; text: string; tone: 'primary' | 'calm' | 'grow'; items: Feature[] }[] = [
  {
    title: 'Com o psicólogo',
    text: 'Gente de verdade, com CRP conferido.',
    tone: 'primary',
    items: [
      { Icon: LifeRing, title: 'SOS emocional', text: 'Atendimento na hora, por vídeo ou mensagem.' },
      { Icon: Video, title: 'Consultas por vídeo', text: '50 minutos, nos horários livres de verdade.' },
      { Icon: MessageCircle, title: 'Chat com o psicólogo', text: 'Entre um encontro e outro, com aviso de leitura.' },
      { Icon: ClipboardList, title: 'Questionários', text: 'Ansiedade e humor, para acompanhar juntos.' },
    ],
  },
  {
    title: 'No seu dia a dia',
    text: 'Pausas curtas, a qualquer hora.',
    tone: 'calm',
    items: [
      { Icon: Wind, title: 'Respiração guiada', text: 'Nove técnicas, com um círculo que guia o ritmo.' },
      { Icon: Music, title: 'Sons terapêuticos', text: 'Chuva, natureza e frequências, com temporizador.' },
      { Icon: BookLock, title: 'Diário privado', text: 'Escreva o que sentiu. Só você lê.' },
      { Icon: Utensils, title: 'Comer com atenção', text: 'Atenção plena na hora da refeição.' },
    ],
  },
  {
    title: 'Para ir mais longe',
    text: 'Passos pequenos que somam.',
    tone: 'grow',
    items: [
      { Icon: TrendingUp, title: 'Humor e progresso', text: 'Gráfico, sequência de dias e conquistas.' },
      { Icon: Target, title: 'Hábitos', text: 'Água, sono, remédio, largar o cigarro ou o álcool.' },
      { Icon: Trophy, title: 'Desafios de 7 dias', text: 'Dormir melhor, gratidão, menos tela e mais.' },
      { Icon: ShieldCheck, title: 'Plano de segurança', text: 'Sinais, o que ajuda e quem chamar, até offline.' },
      { Icon: Users, title: 'Grupos de apoio', text: 'Depoimentos por tema, com opção de anônimo.' },
    ],
  },
];

const FeatureGrid = () => (
  <section id="recursos" className={SECTION_Y}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Recursos"
        title="Tudo o que ajuda, num app só"
        text="Simples, acolhedor e seguro, do cuidado de todo dia ao atendimento com psicólogo."
      />
      <div className="mt-12 grid gap-4 sm:mt-14 lg:grid-cols-3 lg:gap-5">
        {FEATURE_GROUPS.map((group, gi) => {
          const strong = group.tone === 'primary';
          return (
            <Reveal
              key={group.title}
              delay={gi * 90}
              className={cn(
                'relative overflow-hidden rounded-[2rem] border p-6 sm:p-7',
                strong
                  ? 'border-transparent bg-gradient-professional text-primary-foreground shadow-primary'
                  : 'border-border bg-card shadow-xs',
              )}
            >
              {strong && (
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary-foreground/10 blur-2xl" />
              )}
              <h3 className={cn('relative text-xl font-semibold', strong ? 'text-primary-foreground' : 'text-foreground')}>
                {group.title}
              </h3>
              <p className={cn('relative mt-1 text-sm', strong ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                {group.text}
              </p>
              <ul className="relative mt-6 space-y-4">
                {group.items.map(({ Icon, title, text }) => (
                  <li key={title} className="flex gap-3.5">
                    <span
                      className={cn(
                        'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                        strong && 'bg-primary-foreground/15',
                        group.tone === 'calm' && 'bg-breathing-primary/10 text-breathing-primary',
                        group.tone === 'grow' && 'bg-evolution-primary/10 text-evolution-primary dark:text-evolution-secondary',
                      )}
                    >
                      {Icon === LifeRing ? (
                        <LifeRing className="h-6 w-6" />
                      ) : (
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className={cn('block text-base font-semibold', strong ? 'text-primary-foreground' : 'text-foreground')}>
                        {title}
                      </span>
                      <span className={cn('block text-sm leading-relaxed', strong ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                        {text}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>
          );
        })}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Segurança                                                           */
/* ------------------------------------------------------------------ */

const SECURITY = [
  {
    Icon: BadgeCheck,
    title: 'Profissionais conferidos',
    text: 'Cada psicólogo passa por análise da nossa equipe, com o registro no CRP conferido antes de atender.',
  },
  {
    Icon: Lock,
    title: 'Conversas que são suas',
    text: 'A equipe da Soliv não lê suas mensagens. O diário é só seu. As conexões são criptografadas.',
  },
  {
    Icon: ShieldCheck,
    title: 'Você no controle dos dados',
    text: 'Baixe tudo o que é seu ou exclua a conta quando quiser, direto no app, como prevê a LGPD.',
  },
];

const Security = () => (
  <section id="seguranca" className="scroll-mt-20 pb-16 sm:pb-24">
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[2.5rem] border border-border bg-card px-6 py-12 shadow-sm sm:px-12 sm:py-14">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-14">
          <Reveal>
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-primary shadow-primary">
              <Lock className="h-7 w-7 text-primary-foreground" aria-hidden="true" />
            </span>
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-primary">Segurança e privacidade</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-4xl">
              O que você sente fica entre você e o seu psicólogo
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Saúde emocional pede confiança. Por isso a privacidade vem antes de qualquer recurso.
            </p>
            <Link
              to="/privacidade"
              className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Ler a Política de Privacidade <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Reveal>
          <ul className="grid gap-3">
            {SECURITY.map(({ Icon, title, text }, i) => (
              <Reveal as="li" key={title} delay={i * 80} className="flex gap-4 rounded-2xl border border-border bg-background/70 p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent">
                  <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-foreground">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Planos                                                              */
/* ------------------------------------------------------------------ */

const Plans = () => (
  <section id="planos" className={cn(SECTION_Y, 'bg-gradient-calm')}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Planos"
        title="Comece grátis. Cresça quando quiser."
        text="Sem fidelidade. Cancele quando quiser, e em até 7 dias da primeira assinatura o valor volta para você."
      />

      <ul className="mt-12 grid gap-5 sm:mt-14 md:grid-cols-3">
        {PLAN_LIST.map((plan, i) => {
          // Só o que muda de um plano para outro; o que é igual vai embaixo, uma vez.
          const own = plan.features.filter((f) => !PAID_EXTRAS.includes(f));
          return (
            <Reveal
              as="li"
              key={plan.id}
              delay={i * 80}
              className={cn(
                'relative flex flex-col rounded-[2rem] border bg-card p-6 sm:p-7',
                plan.popular
                  ? 'border-primary shadow-primary ring-1 ring-primary/30 md:-my-3 md:py-9'
                  : 'border-border shadow-xs',
              )}
            >
              {plan.popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-primary">
                  Mais flexível
                </span>
              )}
              <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
              <p className="mt-3 text-4xl font-bold tabular-nums tracking-tight text-foreground">
                {plan.price}
                <span className="text-base font-normal text-muted-foreground">{plan.period}</span>
              </p>
              <p className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                {plan.consultation.includes('agendada') ? (
                  <CalendarCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                ) : (
                  <LifeRing className="h-4 w-4" />
                )}
                Atendimento: {plan.consultation}
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {own.map((f) => (
                  <li key={f} className="flex gap-2.5 text-sm text-foreground/90">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                asChild
                variant={plan.popular ? 'default' : 'outline'}
                className={cn('mt-8 h-12 rounded-full text-base', plan.popular && 'shadow-primary')}
              >
                <Link to="/patient-signup">Escolher {plan.name}</Link>
              </Button>
            </Reveal>
          );
        })}
      </ul>

      <Reveal className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-[2rem] border border-border bg-card p-6 sm:p-7">
          <p className="text-sm font-semibold text-foreground">Todos os planos pagos incluem</p>
          <ul className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {PAID_EXTRAS.map((f) => (
              <li key={f} className="flex gap-2.5 text-sm text-muted-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col rounded-[2rem] border border-dashed border-primary/40 bg-card/70 p-6 sm:p-7">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-foreground">Plano grátis</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {FREE_PLAN.price}
              <span className="ml-1 text-sm font-normal text-muted-foreground">para sempre</span>
            </p>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{FREE_PLAN.features.join(' · ')}.</p>
          <Button asChild variant="ghost" className="mt-4 h-11 w-fit rounded-full px-4 text-primary hover:text-primary">
            <Link to="/patient-signup">
              Começar grátis <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </Reveal>

      <Reveal className="mx-auto mt-6 flex max-w-3xl flex-col items-center gap-3 rounded-2xl p-4 text-center sm:flex-row sm:text-left">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-card shadow-xs">
          <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
        </span>
        <p className="text-sm text-muted-foreground">
          <strong className="font-semibold text-foreground">Para empresas:</strong> ofereça o Soliv como benefício.
          Cada pessoa entra com um código e o RH acompanha só o uso geral, sem saber quem usa o quê.
        </p>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Psicólogos                                                          */
/* ------------------------------------------------------------------ */

const ForPsychologists = () => (
  <section id="psicologos" className={SECTION_Y}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-professional px-6 py-12 text-primary-foreground shadow-primary sm:px-12 sm:py-14">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-primary-foreground/10 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 left-1/3 h-56 w-56 rounded-full bg-primary-foreground/10 blur-2xl" />
        <div className="relative grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary-foreground/15 px-3 py-1 text-sm font-medium">
              <Stethoscope className="h-4 w-4" aria-hidden="true" /> Para psicólogos
            </span>
            <h2 className="mt-5 text-3xl font-semibold tracking-tight text-primary-foreground text-balance sm:text-4xl">
              Atenda online com uma agenda que é sua
            </h2>
            <p className="mt-4 max-w-xl text-lg text-primary-foreground/90">
              Você define os dias e horários, recebe pedidos de consulta e entra no SOS quando quiser ficar online.
              Valor fixo por atendimento e repasse semanal.
            </p>
            <Button asChild size="lg" variant="secondary" className="mt-8 h-12 rounded-full px-7 text-base">
              <Link to="/psychologist-signup">
                Quero atender pelo Soliv <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </Reveal>
          <Reveal delay={120}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {[
                { Icon: BadgeCheck, t: 'Cadastro com CRP ativo e análise da nossa equipe' },
                { Icon: CalendarCheck, t: 'Agenda com horários, exceções e férias' },
                { Icon: Video, t: 'Consultas e SOS por vídeo, direto no navegador' },
                { Icon: TrendingUp, t: 'Ganhos e repasses acompanhados no painel' },
              ].map(({ Icon, t }) => (
                <li key={t} className="flex items-center gap-3 rounded-2xl bg-primary-foreground/10 p-3.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-foreground/15">
                    <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium text-primary-foreground sm:text-base">{t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Dúvidas                                                             */
/* ------------------------------------------------------------------ */

const FAQ = [
  {
    q: 'O Soliv substitui a terapia?',
    a: 'Não. O Soliv aproxima você de psicólogos de verdade, em consultas e no SOS. As ferramentas de autocuidado ajudam no dia a dia, entre um atendimento e outro.',
  },
  {
    q: 'Como funciona o SOS?',
    a: 'Você toca no SOS e os psicólogos online recebem o pedido na hora. O primeiro que aceitar entra numa chamada de vídeo com você, de até 25 minutos. Em risco imediato, ligue para o CVV (188) ou o SAMU (192).',
  },
  {
    q: 'Posso pedir o SOS por mensagem?',
    a: 'Pode. Se você não consegue falar agora (no trabalho, perto de outras pessoas ou sem voz), escolha "Por mensagem" e o psicólogo conversa com você por escrito.',
  },
  {
    q: 'E se o psicólogo cair no meio do SOS?',
    a: 'A chamada tenta reconectar sozinha. Se ele não voltar, você pode chamar outro psicólogo na hora, e o SOS do mês volta para você.',
  },
  {
    q: 'Quem são os psicólogos?',
    a: 'Psicólogos com CRP ativo. Antes de atender, cada cadastro passa pela análise da nossa equipe, que confere o registro e os documentos.',
  },
  {
    q: 'Meus dados ficam seguros?',
    a: 'Sim. Seguimos a LGPD, as conexões são criptografadas, ninguém da equipe lê suas conversas e o diário é só seu. Você pode baixar seus dados ou excluir a conta a qualquer momento.',
  },
  {
    q: 'Os depoimentos da comunidade são anônimos?',
    a: 'Se você quiser, sim: marque "Anônimo" ao publicar e seu nome não aparece. A equipe modera os depoimentos e qualquer pessoa pode denunciar um conteúdo.',
  },
  {
    q: 'Posso usar de graça?',
    a: 'Sim. O plano grátis inclui respiração guiada, sons terapêuticos, até 3 hábitos e a leitura da comunidade. O SOS e as consultas com psicólogo começam no plano Essencial.',
  },
  {
    q: 'Posso cancelar quando quiser?',
    a: 'Pode, sem multa. E se cancelar em até 7 dias da primeira assinatura, o valor volta para você.',
  },
  {
    q: 'Funciona no celular?',
    a: 'Funciona no navegador do celular e do computador. Os apps para Android e iPhone estão a caminho.',
  },
  {
    q: 'Minha empresa pode oferecer o Soliv?',
    a: 'Pode. A empresa contrata vagas de um plano e cada pessoa entra com um código. O RH vê só o uso geral, nunca quem usa o quê.',
  },
];

const Faq = () => (
  <section id="perguntas" className={cn(SECTION_Y, 'pt-0 sm:pt-0')}>
    <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
      <div>
        <SectionTitle
          align="left"
          eyebrow="Dúvidas"
          title="Perguntas frequentes"
          text="O que as pessoas mais perguntam antes de começar."
          className="lg:sticky lg:top-28"
        />
      </div>
      <Reveal>
        <Accordion type="single" collapsible className="rounded-[2rem] border border-border bg-card px-6 shadow-xs sm:px-8">
          {FAQ.map((item, i) => (
            <AccordionItem key={item.q} value={`q${i}`} className={cn(i === FAQ.length - 1 && 'border-b-0')}>
              <AccordionTrigger className="py-5 text-left text-base font-semibold text-foreground hover:no-underline">
                {item.q}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-base leading-relaxed text-muted-foreground">{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Chamada final, aviso de crise e rodapé                              */
/* ------------------------------------------------------------------ */

const STEPS = [
  { title: 'Crie sua conta', text: 'Leva um minuto, sem cartão.' },
  { title: 'Cuide de você todo dia', text: 'Respiração, sons, diário e humor.' },
  { title: 'Fale com um psicólogo', text: 'Na consulta ou no SOS, quando precisar.' },
];

const FinalCta = () => (
  <section id="comecar" className="scroll-mt-20 pb-10 sm:pb-14">
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Reveal className="relative overflow-hidden rounded-[2.5rem] bg-gradient-professional px-6 py-14 text-center text-primary-foreground shadow-primary sm:px-12 sm:py-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute left-1/2 top-1/2 h-[46rem] w-[46rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary-foreground/10" />
          <span className="absolute left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary-foreground/10" />
          <span className="absolute left-1/2 top-1/2 h-[18rem] w-[18rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground/[0.07]" />
        </div>
        <div className="relative">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white shadow-lg">
            <img src="/soliv-logo.webp" alt="" className="h-11 w-auto" width={44} height={44} />
          </span>
          <h2 className="mx-auto mt-6 max-w-2xl text-3xl font-semibold tracking-tight text-primary-foreground text-balance sm:text-5xl sm:leading-[1.1]">
            Dê o primeiro passo hoje. No seu tempo.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-primary-foreground/90">
            Crie sua conta grátis e tenha um espaço de cuidado sempre com você.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary" className="h-[3.25rem] w-full rounded-full px-8 text-base shadow-lg sm:w-auto">
              <Link to="/signup-type">
                Criar conta grátis
                <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="ghost"
              className="h-[3.25rem] w-full rounded-full px-8 text-base text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground sm:w-auto"
            >
              <Link to={LOGIN_PATH}>Já tenho conta</Link>
            </Button>
          </div>
          <ol className="mx-auto mt-12 grid max-w-3xl gap-3 text-left sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-3 rounded-2xl bg-primary-foreground/10 p-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-foreground text-sm font-bold tabular-nums text-primary">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-primary-foreground">{s.title}</span>
                  <span className="block text-sm text-primary-foreground/85">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </Reveal>
    </div>
  </section>
);

const CrisisNotice = () => (
  <aside aria-label="Ajuda em situação de risco" className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-5 text-center sm:flex-row sm:text-left">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sos-soft">
        <Phone className="h-5 w-5 text-sos-secondary-active dark:text-sos-secondary" aria-hidden="true" />
      </span>
      <p className="text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Em risco imediato?</strong> Ligue para o{' '}
        <a href="tel:188" className="font-semibold text-primary hover:underline">CVV 188</a> (24 horas, gratuito) ou o{' '}
        <a href="tel:192" className="font-semibold text-primary hover:underline">SAMU 192</a>.
      </p>
    </div>
  </aside>
);

const Footer = () => (
  <footer className="border-t border-border bg-card/60 pb-24 lg:pb-0">
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
      <div className="max-w-xs">
        <div className="flex items-center gap-2">
          <img src="/soliv-logo.webp" alt="" className="h-8 w-auto" width={32} height={32} />
          <Wordmark className="h-[24px] text-primary" />
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Conectando pessoas em busca de bem-estar emocional.</p>
      </div>
      <nav aria-label="Links do rodapé" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm sm:grid-cols-3">
        <Link to="/signup-type" className="text-muted-foreground hover:text-foreground">Criar conta</Link>
        <Link to={LOGIN_PATH} className="text-muted-foreground hover:text-foreground">Entrar</Link>
        <Link to="/psychologist-signup" className="text-muted-foreground hover:text-foreground">Sou psicólogo</Link>
        <Link to="/termos" className="text-muted-foreground hover:text-foreground">Termos de Uso</Link>
        <Link to="/termos-psicologo" className="text-muted-foreground hover:text-foreground">Termos do Psicólogo</Link>
        <Link to="/privacidade" className="text-muted-foreground hover:text-foreground">Privacidade</Link>
      </nav>
    </div>
    <div className="border-t border-border/70">
      <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
        © {new Date().getFullYear()} Soliv. O Soliv não é um serviço de emergência médica.
      </p>
    </div>
  </footer>
);

/**
 * Celular: depois que o topo sai da tela, uma barra fixa embaixo mantém o
 * "Começar grátis" à mão. Some de novo na chamada final, que já tem o botão.
 */
const MobileCta = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const hero = document.getElementById('inicio');
      const end = document.getElementById('comecar');
      const pastHero = hero ? hero.getBoundingClientRect().bottom < 0 : window.scrollY > 600;
      const atEnd = end ? end.getBoundingClientRect().top < window.innerHeight : false;
      setShow(pastHero && !atEnd);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/90 px-4 pt-3 backdrop-blur-lg transition-transform duration-300 lg:hidden',
        'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        show ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      )}
      aria-hidden={!show}
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">Comece grátis</p>
          <p className="truncate text-xs text-muted-foreground">Sem cartão. Cancele quando quiser.</p>
        </div>
        <Button asChild className="h-11 shrink-0 rounded-full px-5 shadow-primary" tabIndex={show ? 0 : -1}>
          <Link to="/signup-type" tabIndex={show ? 0 : -1}>
            Criar conta <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
};

const Landing = () => {
  // A página chega por carregamento tardio: se o endereço já vem com #seção,
  // o navegador não acha o alvo a tempo. Rola até ele depois de montar.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="landing min-h-screen bg-background text-foreground">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo">
        <Hero />
        <HowAreYou />
        <SosSection />
        <BreatheNow />
        <Tour />
        <FeatureGrid />
        <Security />
        <Plans />
        <ForPsychologists />
        <Faq />
        <FinalCta />
        <CrisisNotice />
      </main>
      <Footer />
      <MobileCta />
    </div>
  );
};

export default Landing;
