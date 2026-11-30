import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Lock,
  Menu,
  MessageCircle,
  Phone,
  Sprout,
  Stethoscope,
  Users,
  Video,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Wordmark from '@/components/Wordmark';
import LifeRing from '@/components/icons/LifeRingIcon';
import Reveal from '@/components/landing/Reveal';
import BreathingTry from '@/components/landing/BreathingTry';
import { PhoneFrame, SosChatScreen, SosScreen } from '@/components/landing/Illustrations';
import { FREE_PLAN, PLAN_LIST } from '@/lib/plans';
import { LOGIN_PATH } from '@/lib/authPaths';
import { cn } from '@/lib/utils';

/*
 * Página de apresentação (antes do login), no navegador do computador e do
 * celular. No app instalado (Android/iOS) a rota "/" abre direto o login.
 *
 * Enxuta de propósito: cada seção diz uma coisa só. Topo (a promessa) → SOS
 * (o diferencial) → o que mais tem no app, em quatro cartões → respiração
 * para experimentar ali mesmo → planos → faixa para psicólogos → dúvidas →
 * chamada final. No celular, uma barra fixa com "Criar conta" aparece depois
 * do topo. Nada de número inventado: é saúde mental.
 */

const NAV = [
  { href: '#sos', label: 'SOS emocional' },
  { href: '#recursos', label: 'Recursos' },
  { href: '#planos', label: 'Planos' },
  { href: '#perguntas', label: 'Dúvidas' },
];

const SECTION_Y = 'scroll-mt-20 py-16 sm:py-24';

const SectionTitle = ({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) => (
  <Reveal className="mx-auto max-w-2xl text-center">
    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>
    <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-[2.5rem] sm:leading-[1.15]">
      {title}
    </h2>
    {text && <p className="mt-4 text-lg text-muted-foreground text-pretty">{text}</p>}
  </Reveal>
);

/* ------------------------------------------------------------------ */
/* Topo                                                                */
/* ------------------------------------------------------------------ */

/** Marca no menu a seção que está no meio da tela. */
const useActiveSection = (ids: string[]) => {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id);
        });
      },
      // Uma faixa fina no meio da tela: só uma seção cruza por vez.
      { rootMargin: '-45% 0px -50% 0px' },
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

        <nav aria-label="Seções" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => {
            const current = active === item.href.slice(1);
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={current ? 'location' : undefined}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
              <Button variant="ghost" size="icon" className="h-10 w-10 md:hidden" aria-label="Abrir menu">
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
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
};

const Hero = () => (
  <section id="inicio" className="relative -mt-16 overflow-hidden pt-16">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute -top-40 left-1/2 h-[640px] w-[1100px] -translate-x-1/2 rounded-full bg-primary/[0.12] blur-3xl" />
      <div className="absolute right-[-10%] top-1/3 h-96 w-96 rounded-full bg-breathing-primary/10 blur-3xl" />
      <div className="landing-dots absolute inset-0" />
    </div>

    <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-6 lg:pb-24 lg:pt-16">
      <div className="text-center lg:text-left">
        <Reveal>
          <h1 className="text-[2.6rem] font-semibold leading-[1.12] tracking-tight text-foreground text-balance sm:text-6xl sm:leading-[1.1] lg:text-[3.6rem] lg:leading-[1.1]">
            Ajuda emocional <span className="landing-gradient-text">na hora em que você precisa</span>
          </h1>
        </Reveal>
        <Reveal delay={80}>
          <p className="mx-auto mt-6 max-w-lg text-lg text-muted-foreground text-pretty sm:text-xl lg:mx-0">
            Num momento difícil, um psicólogo atende você por vídeo ou mensagem. No dia a dia, pausas para cuidar
            de você.
          </p>
        </Reveal>
        <Reveal delay={160}>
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
              variant="ghost"
              className="h-[3.25rem] w-full rounded-full px-6 text-base text-primary hover:text-primary sm:w-auto"
            >
              <a href="#sos">
                <LifeRing className="mr-1 h-5 w-5" />
                Como funciona o SOS
              </a>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">Grátis para começar, sem cartão.</p>
        </Reveal>
      </div>

      <Reveal delay={120} className="relative">
        {/* No celular, só a parte de cima do aparelho, sumindo embaixo. */}
        <div className="relative mx-auto w-fit max-lg:max-h-[420px] max-lg:overflow-hidden max-lg:[mask-image:linear-gradient(to_bottom,#000_70%,transparent)]">
          <div className="landing-float">
            <PhoneFrame>
              <SosScreen />
            </PhoneFrame>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[56%] hidden -translate-x-[calc(100%+4.5rem)] items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-3 shadow-xl backdrop-blur lg:flex"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-success/15">
            <Check className="h-5 w-5 text-success" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-foreground">Dra. Marina aceitou</span>
            <span className="block text-xs text-muted-foreground">entrando na chamada…</span>
          </span>
        </div>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* SOS                                                                 */
/* ------------------------------------------------------------------ */

const SOS_STEPS = [
  { Icon: LifeRing, title: 'Toque no SOS', text: 'Um toque já chama ajuda. Não precisa explicar nada antes.' },
  { Icon: MessageCircle, title: 'Escolha como falar', text: 'Por vídeo, ou por mensagem se não dá para falar agora.' },
  { Icon: BadgeCheck, title: 'Um psicólogo atende', text: 'Com CRP verificado, em poucos minutos, por até 25 minutos.' },
];

const SosSection = () => (
  <section id="sos" className={SECTION_Y}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[2.5rem] border border-primary/15 bg-calm px-5 py-12 sm:px-10 lg:px-14 lg:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm font-semibold text-primary shadow-sm">
                <LifeRing className="h-5 w-5" /> SOS emocional
              </span>
              <h2 className="mt-5 text-[2.1rem] font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
                Na hora mais difícil, alguém atende você
              </h2>
            </Reveal>

            <ol className="mt-10 space-y-6">
              {SOS_STEPS.map(({ Icon, title, text }, i) => (
                <Reveal as="li" key={title} delay={i * 60} className="flex gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-card shadow-md ring-1 ring-primary/10">
                    <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                  </span>
                  <div className="pt-1">
                    <h3 className="text-base font-semibold text-foreground">{title}</h3>
                    <p className="mt-0.5 text-base text-muted-foreground">{text}</p>
                  </div>
                </Reveal>
              ))}
            </ol>

            <Reveal className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="h-12 rounded-full px-7 text-base shadow-primary">
                <Link to="/patient-signup">
                  Quero ter o SOS comigo
                  <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <p className="text-sm text-muted-foreground">Incluso a partir do plano Essencial.</p>
            </Reveal>
          </div>

          <Reveal delay={100} className="hidden sm:block">
            <div className="mx-auto w-fit">
              <PhoneFrame>
                <SosChatScreen />
              </PhoneFrame>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Recursos                                                            */
/* ------------------------------------------------------------------ */

const FEATURES: { Icon: LucideIcon; title: string; text: string; tone: string }[] = [
  {
    Icon: Video,
    title: 'Consultas por vídeo',
    text: 'Com seu psicólogo, nos horários livres, e chat entre um encontro e outro.',
    tone: 'bg-accent text-primary',
  },
  {
    Icon: Wind,
    title: 'Respiração e sons',
    text: 'Pausas guiadas para acalmar, focar e dormir. Grátis.',
    tone: 'bg-breathing-primary/10 text-breathing-primary',
  },
  {
    Icon: Sprout,
    title: 'Hábitos e humor',
    text: 'Pequenos passos do dia e a evolução do seu humor.',
    tone: 'bg-evolution-primary/10 text-evolution-primary dark:text-evolution-secondary',
  },
  {
    Icon: Users,
    title: 'Grupos de apoio',
    text: 'Histórias de quem passa pelo mesmo, com opção de anônimo.',
    tone: 'bg-accent text-primary',
  },
];

const Features = () => (
  <section id="recursos" className={cn(SECTION_Y, 'pt-4 sm:pt-8')}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle eyebrow="No dia a dia" title="Cuidado também entre um momento difícil e outro" />
      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ Icon, title, text, tone }, i) => (
          <Reveal
            as="li"
            key={title}
            delay={i * 50}
            className="rounded-3xl border border-border bg-card p-6 shadow-xs transition-[border-color,box-shadow] duration-300 hover:border-primary/30 hover:shadow-md"
          >
            <span className={cn('grid h-12 w-12 place-items-center rounded-2xl', tone)}>
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="mt-5 text-base font-semibold text-foreground">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </Reveal>
        ))}
      </ul>
      <Reveal className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <BadgeCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Psicólogos com CRP verificado
        </span>
        <span className="flex items-center gap-1.5">
          <Lock className="h-4 w-4 text-primary" aria-hidden="true" /> Seu diário e suas conversas são só seus
        </span>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Respire agora                                                       */
/* ------------------------------------------------------------------ */

const BreatheNow = () => (
  <section id="respire" aria-labelledby="respire-titulo" className={cn(SECTION_Y, 'bg-gradient-calm')}>
    <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
      <Reveal className="text-center lg:text-left">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Experimente agora</p>
        <h2 id="respire-titulo" className="mt-3 text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-[2.5rem] sm:leading-[1.15]">
          Respire com a gente por 30 segundos
        </h2>
        <p className="mx-auto mt-4 max-w-md text-lg text-muted-foreground text-pretty lg:mx-0">
          Sem cadastro. Puxe o ar em 4 segundos e solte em 6. É uma das técnicas do app.
        </p>
      </Reveal>
      <Reveal delay={80}>
        <BreathingTry />
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Planos                                                              */
/* ------------------------------------------------------------------ */

const Plans = () => (
  <section id="planos" className={SECTION_Y}>
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Planos"
        title="Comece grátis. Cresça quando quiser."
        text="Sem fidelidade. Em até 7 dias da primeira assinatura, o valor volta para você."
      />
      <ul className="mt-12 grid gap-4 md:grid-cols-3">
        {PLAN_LIST.map((plan, i) => (
          <Reveal
            as="li"
            key={plan.id}
            delay={i * 60}
            className={cn(
              'relative flex flex-col rounded-[2rem] border bg-card p-6 sm:p-7',
              plan.popular ? 'border-primary shadow-primary ring-1 ring-primary/30' : 'border-border shadow-xs',
            )}
          >
            {plan.popular && (
              <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                Mais flexível
              </span>
            )}
            <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
            <p className="mt-2 text-4xl font-bold tabular-nums tracking-tight text-foreground">
              {plan.price}
              <span className="text-base font-normal text-muted-foreground">{plan.period}</span>
            </p>
            <p className="mt-3 flex-1 text-sm text-muted-foreground">
              Atendimento: <strong className="font-semibold text-foreground">{plan.consultation}</strong>
            </p>
            <Button
              asChild
              variant={plan.popular ? 'default' : 'outline'}
              className={cn('mt-6 h-12 rounded-full text-base', plan.popular && 'shadow-primary')}
            >
              <Link to="/patient-signup">Escolher {plan.name}</Link>
            </Button>
          </Reveal>
        ))}
      </ul>
      <Reveal className="mt-8 text-center text-sm text-muted-foreground">
        Todos incluem respiração, sons, diário, hábitos e chat com o psicólogo.{' '}
        <span className="whitespace-nowrap">
          Ou fique no{' '}
          <Link to="/patient-signup" className="font-semibold text-primary hover:underline">
            plano grátis ({FREE_PLAN.price})
          </Link>
          .
        </span>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Psicólogos, dúvidas, chamada final                                  */
/* ------------------------------------------------------------------ */

const ForPsychologists = () => (
  <section id="psicologos" className="scroll-mt-20 pb-16 sm:pb-24">
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <Reveal className="flex flex-col items-start gap-5 rounded-[2rem] bg-gradient-professional p-6 text-primary-foreground shadow-primary sm:flex-row sm:items-center sm:p-8">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary-foreground/15">
          <Stethoscope className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="flex-1">
          <h2 className="text-xl font-semibold text-primary-foreground">É psicólogo? Atenda pelo Soliv</h2>
          <p className="mt-1 text-sm text-primary-foreground/85">
            Agenda sua, consultas e SOS por vídeo, valor fixo e repasse semanal.
          </p>
        </div>
        <Button asChild variant="secondary" className="h-11 rounded-full px-6">
          <Link to="/psychologist-signup">
            Quero atender <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </Reveal>
    </div>
  </section>
);

const FAQ = [
  {
    q: 'O Soliv substitui a terapia?',
    a: 'Não. O Soliv aproxima você de psicólogos de verdade, em consultas e no SOS. As ferramentas de autocuidado ajudam no dia a dia, entre um atendimento e outro.',
  },
  {
    q: 'Como funciona o SOS?',
    a: 'Você toca no SOS e os psicólogos online recebem o pedido na hora. O primeiro que aceitar conversa com você por vídeo ou por mensagem, por até 25 minutos. Em risco imediato, ligue para o CVV (188) ou o SAMU (192).',
  },
  {
    q: 'Quem são os psicólogos?',
    a: 'Psicólogos com CRP ativo. Antes de atender, cada cadastro passa pela análise da nossa equipe, que confere o registro e os documentos.',
  },
  {
    q: 'Meus dados ficam seguros?',
    a: 'Sim. Seguimos a LGPD, as conexões são criptografadas, ninguém da equipe lê suas conversas e o diário é só seu. Você pode baixar seus dados ou excluir a conta quando quiser.',
  },
  {
    q: 'Posso usar de graça?',
    a: 'Sim. O plano grátis inclui respiração guiada, sons terapêuticos, até 3 hábitos e a leitura da comunidade. O SOS e as consultas começam nos planos pagos, sem fidelidade.',
  },
  {
    q: 'Minha empresa pode oferecer o Soliv?',
    a: 'Pode. A empresa contrata vagas de um plano e cada pessoa entra com um código. O RH vê só o uso geral, nunca quem usa o quê.',
  },
];

const Faq = () => (
  <section id="perguntas" className="scroll-mt-20 pb-16 sm:pb-24">
    <div className="mx-auto max-w-3xl px-4 sm:px-6">
      <SectionTitle eyebrow="Dúvidas" title="Perguntas frequentes" />
      <Reveal className="mt-10">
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

const FinalCta = () => (
  <section id="comecar" className="scroll-mt-20 pb-10 sm:pb-14">
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <Reveal className="relative overflow-hidden rounded-[2.5rem] bg-gradient-professional px-6 py-14 text-center text-primary-foreground shadow-primary sm:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute left-1/2 top-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary-foreground/10" />
          <span className="absolute left-1/2 top-1/2 h-[22rem] w-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground/[0.07]" />
        </div>
        <div className="relative">
          <h2 className="mx-auto max-w-xl text-3xl font-semibold tracking-tight text-primary-foreground text-balance sm:text-[2.75rem] sm:leading-[1.1]">
            Dê o primeiro passo hoje. No seu tempo.
          </h2>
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
        </div>
      </Reveal>
    </div>
  </section>
);

const CrisisNotice = () => (
  <aside aria-label="Ajuda em situação de risco" className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
    <p className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground sm:flex-row sm:justify-center">
      <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
      <span>
        <strong className="font-semibold text-foreground">Em risco imediato?</strong> Ligue para o{' '}
        <a href="tel:188" className="font-semibold text-primary hover:underline">CVV 188</a> (24 horas, gratuito) ou o{' '}
        <a href="tel:192" className="font-semibold text-primary hover:underline">SAMU 192</a>.
      </span>
    </p>
  </aside>
);

const Footer = () => (
  <footer className="border-t border-border bg-card/60 pb-24 md:pb-0">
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
 * "Criar conta" à mão. Some de novo na chamada final, que já tem o botão.
 */
const MobileCta = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const hero = document.getElementById('inicio');
      const end = document.getElementById('comecar');
      const pastHero = hero ? hero.getBoundingClientRect().bottom < 80 : window.scrollY > 600;
      const atEnd = end ? end.getBoundingClientRect().top < window.innerHeight : false;
      setShow(pastHero && !atEnd);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/90 px-4 pt-3 backdrop-blur-lg transition-[transform,opacity] duration-300 ease-out md:hidden',
        'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        show ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0',
      )}
      aria-hidden={!show}
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          <strong className="font-semibold text-foreground">Comece grátis</strong>, sem cartão.
        </p>
        <Button asChild className="h-11 shrink-0 rounded-full px-5 shadow-primary">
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
        <SosSection />
        <Features />
        <BreatheNow />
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
