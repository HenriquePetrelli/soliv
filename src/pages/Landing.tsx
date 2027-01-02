import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  HeartHandshake,
  Lock,
  Menu,
  MessageCircle,
  NotebookPen,
  Phone,
  Sprout,
  Stethoscope,
  UserPlus,
  UserRoundSearch,
  Users,
  Video,
  Wallet,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import LogoMark from '@/components/LogoMark';
import Wordmark from '@/components/Wordmark';
import SosIcon from '@/components/icons/SosIcon';
import Reveal from '@/components/landing/Reveal';
import BreathingTry from '@/components/landing/BreathingTry';
import { PhoneFrame, PsychologistScreen, SosChatScreen, SosScreen } from '@/components/landing/Illustrations';
import { FREE_PLAN, PLAN_LIST } from '@/lib/plans';
import { LOGIN_PATH } from '@/lib/authPaths';
import { cn } from '@/lib/utils';

/*
 * Página de apresentação (antes do login), no navegador do computador e do
 * celular. No app instalado (Android/iOS) a rota "/" abre direto o login.
 *
 * Uma página para cada público. A escolha "Sou paciente" / "Sou psicólogo"
 * fica no começo e troca tudo: topo, menu, seções, dúvidas e cadastro.
 * Paciente: vantagens → SOS → respiração para experimentar → planos → dúvidas.
 * Psicólogo: vantagens → como funciona o atendimento → como começar → dúvidas.
 * A escolha fica no endereço (/?para=psicologo), para compartilhar o link
 * certo e voltar do cadastro na mesma página. Nada de número inventado, nem
 * depoimento: é saúde mental.
 */

type Audience = 'paciente' | 'psicologo';

interface NavItem {
  href: string;
  label: string;
}

const NAV: Record<Audience, NavItem[]> = {
  paciente: [
    { href: '#pacientes', label: 'Vantagens' },
    { href: '#sos', label: 'SOS' },
    { href: '#planos', label: 'Planos' },
    { href: '#perguntas', label: 'Dúvidas' },
  ],
  psicologo: [
    { href: '#psicologos', label: 'Vantagens' },
    { href: '#atendimento', label: 'Atendimento' },
    { href: '#como-comecar', label: 'Cadastro' },
    { href: '#perguntas', label: 'Dúvidas' },
  ],
};

const SIGNUP: Record<Audience, string> = {
  paciente: '/patient-signup',
  psicologo: '/psychologist-signup',
};

/** A escolha vem do endereço; links antigos com #psicologos também valem. */
const useAudience = () => {
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const para = params.get('para');
  const audience: Audience =
    para === 'psicologo' || (para === null && hash === '#psicologos') ? 'psicologo' : 'paciente';
  const choose = useCallback(
    (next: Audience) => setParams({ para: next }, { replace: true, preventScrollReset: true }),
    [setParams],
  );
  return { audience, choose };
};

const AUDIENCES: { value: Audience; label: string; Icon: LucideIcon }[] = [
  { value: 'paciente', label: 'Sou paciente', Icon: HeartHandshake },
  { value: 'psicologo', label: 'Sou psicólogo', Icon: Stethoscope },
];

interface AudienceProps {
  audience: Audience;
  onChoose: (next: Audience) => void;
}

const AudienceToggle = ({ audience, onChoose, className }: AudienceProps & { className?: string }) => (
  <div
    role="group"
    aria-label="Escolha o seu perfil"
    className={cn('grid w-full max-w-sm grid-cols-2 gap-1 rounded-full border border-border bg-card p-1 shadow-md', className)}
  >
    {AUDIENCES.map(({ value, label, Icon }) => (
      <button
        key={value}
        type="button"
        aria-pressed={audience === value}
        onClick={() => onChoose(value)}
        className={cn(
          'flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          audience === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {label}
      </button>
    ))}
  </div>
);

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
const useActiveSection = (items: NavItem[]) => {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    setActive(null);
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
    items.forEach(({ href }) => {
      const el = document.getElementById(href.slice(1));
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [items]);
  return active;
};

const Header = ({ audience, onChoose }: AudienceProps) => {
  const nav = NAV[audience];
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const active = useActiveSection(nav);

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
      {/* Três colunas: as de fora têm a mesma largura, então a logo fica no centro exato. */}
      <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3 px-4 sm:px-6">
        <div className="flex items-center justify-self-start">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="-ml-2 h-11 w-11 lg:hidden" aria-label="Abrir menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85vw] max-w-sm">
              <SheetHeader>
                <SheetTitle className="text-left">Menu</SheetTitle>
              </SheetHeader>
              <AudienceToggle
                audience={audience}
                onChoose={(next) => {
                  onChoose(next);
                  setMenuOpen(false);
                }}
                className="mt-6 shadow-none"
              />
              <nav aria-label="Seções" className="mt-4 flex flex-col">
                {nav.map((item) => (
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
                  <Link to={SIGNUP[audience]}>Criar conta grátis</Link>
                </Button>
                <Button asChild variant="outline" className="h-12 rounded-full">
                  <Link to={LOGIN_PATH}>Entrar</Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          <nav aria-label="Seções" className="-ml-3 hidden items-center lg:flex">
            {nav.map((item) => {
              const current = active === item.href.slice(1);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={current ? 'location' : undefined}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    current ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>

        <a
          href="#inicio"
          className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Veliv, voltar ao início"
        >
          <LogoMark className="h-10" />
          <Wordmark className="h-[24px] text-primary" />
        </a>

        <Button asChild variant="outline" className="h-10 justify-self-end rounded-full px-3.5 sm:px-5">
          <Link to={LOGIN_PATH}>Entrar</Link>
        </Button>
      </div>
    </header>
  );
};

const HERO = {
  paciente: {
    title: 'Ajuda emocional',
    highlight: 'na hora em que você precisa',
    text: 'Num momento difícil, um psicólogo atende você por vídeo ou mensagem. No dia a dia, pausas para cuidar de você.',
    cta: 'Começar grátis',
    note: 'Grátis para começar, sem cartão.',
    more: { href: '#sos', label: 'Como funciona o SOS' },
    Screen: SosScreen,
    chip: { title: 'Dra. Marina aceitou', text: 'entrando na chamada…' },
  },
  psicologo: {
    title: 'Atenda online,',
    highlight: 'no horário que você escolher',
    text: 'Você cuida das pessoas. O Veliv cuida da agenda, da sala de vídeo e do pagamento.',
    cta: 'Quero atender',
    note: 'Cadastro sem custo. É preciso ter CRP ativo.',
    more: { href: '#atendimento', label: 'Como funciona o atendimento' },
    Screen: PsychologistScreen,
    chip: { title: 'Consulta confirmada', text: 'quinta, 17, às 19:00' },
  },
} satisfies Record<Audience, unknown>;

const Hero = ({ audience, onChoose }: AudienceProps) => {
  const { title, highlight, text, cta, note, more, Screen, chip } = HERO[audience];
  return (
  <section id="inicio" className="relative -mt-16 overflow-hidden pt-16">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute -top-40 left-1/2 h-[640px] w-[1100px] -translate-x-1/2 rounded-full bg-primary/[0.12] blur-3xl" />
      <div className="absolute right-[-10%] top-1/3 h-96 w-96 rounded-full bg-breathing-primary/10 blur-3xl" />
      <div className="landing-dots absolute inset-0" />
    </div>

    <div className="flex justify-center px-4 pt-5 sm:pt-8">
      <AudienceToggle audience={audience} onChoose={onChoose} />
    </div>

    {/* A troca de público remonta só daqui para baixo: o foco continua no botão. */}
    <div
      key={audience}
      className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-9 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-6 lg:pb-20 lg:pt-10"
    >
      <div className="text-center lg:text-left">
        <Reveal>
          <h1 className="text-[2.6rem] font-semibold leading-[1.12] tracking-tight text-foreground text-balance sm:text-6xl sm:leading-[1.1] lg:text-[3.6rem] lg:leading-[1.1]">
            {title} <span className="landing-gradient-text lg:block">{highlight}</span>
          </h1>
        </Reveal>
        <Reveal delay={80}>
          <p className="mx-auto mt-6 max-w-lg text-lg text-muted-foreground text-pretty sm:text-xl lg:mx-0">
            {text}
          </p>
        </Reveal>
        <Reveal delay={160}>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Button asChild size="lg" className="h-[3.25rem] w-full rounded-full px-8 text-base shadow-primary sm:w-auto">
              <Link to={SIGNUP[audience]}>
                {cta}
                <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="ghost"
              className="h-[3.25rem] w-full rounded-full px-6 text-base text-primary hover:text-primary sm:w-auto"
            >
              <a href={more.href}>
                {audience === 'paciente' && <SosIcon className="mr-1 h-5 w-5" />}
                {more.label}
              </a>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{note}</p>
        </Reveal>
      </div>

      <Reveal delay={120} className="relative">
        {/* No celular, só a parte de cima do aparelho, sumindo embaixo. */}
        <div className="relative mx-auto w-fit max-lg:max-h-[420px] max-lg:overflow-hidden max-lg:[mask-image:linear-gradient(to_bottom,#000_70%,transparent)]">
          <div className="landing-float">
            <PhoneFrame>
              <Screen />
            </PhoneFrame>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[56%] hidden -translate-x-[calc(100%+4.5rem)] items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-3 shadow-xl backdrop-blur xl:flex"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-success/15">
            <Check className="h-5 w-5 text-success" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-foreground">{chip.title}</span>
            <span className="block text-xs text-muted-foreground">{chip.text}</span>
          </span>
        </div>
      </Reveal>
    </div>
  </section>
);
};

/* ------------------------------------------------------------------ */
/* Peças iguais nos dois lados: vantagens e "como começar"             */
/* ------------------------------------------------------------------ */

interface Benefit {
  Icon: LucideIcon | typeof SosIcon;
  title: string;
  text: string;
}

const BenefitGrid = ({ items, className }: { items: Benefit[]; className?: string }) => (
  <ul className={cn('grid gap-3 sm:grid-cols-2 sm:gap-4', className)}>
    {items.map(({ Icon, title, text }, i) => (
      <Reveal as="li" key={title} delay={(i % 3) * 50} className="flex gap-4 rounded-3xl border border-border bg-card p-5 shadow-xs sm:block sm:p-6">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-primary">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 sm:mt-5">
          <h3 className="text-lg font-semibold text-foreground">{title}</h3>
          <p className="mt-1 text-base leading-relaxed text-muted-foreground">{text}</p>
        </div>
      </Reveal>
    ))}
  </ul>
);

const StepsCard = ({
  title,
  steps,
  to,
  cta,
  note,
}: {
  title: string;
  steps: { title: string; text: string }[];
  to: string;
  cta: string;
  note: string;
}) => (
  <Reveal className="rounded-[2rem] border border-primary/15 bg-calm p-6 sm:p-10">
    <h3 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h3>
    <ol className="mt-7 grid gap-6 md:grid-cols-3 md:gap-8">
      {steps.map((step, i) => (
        <li key={step.title} className="flex gap-4 md:flex-col md:gap-3">
          <span
            aria-hidden="true"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold tabular-nums text-primary-foreground"
          >
            {i + 1}
          </span>
          <div>
            <h4 className="text-base font-semibold text-foreground">{step.title}</h4>
            <p className="mt-1 text-base text-muted-foreground">{step.text}</p>
          </div>
        </li>
      ))}
    </ol>
    <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
      <Button asChild size="lg" className="h-12 rounded-full px-7 text-base shadow-primary">
        <Link to={to}>
          {cta}
          <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
        </Link>
      </Button>
      <p className="text-center text-sm text-muted-foreground sm:text-left">{note}</p>
    </div>
  </Reveal>
);

/* ------------------------------------------------------------------ */
/* Para pacientes                                                      */
/* ------------------------------------------------------------------ */

const PATIENT_BENEFITS: Benefit[] = [
  {
    Icon: SosIcon,
    title: 'Ajuda na hora difícil',
    text: 'No SOS, um psicólogo online atende você por vídeo ou mensagem, sem marcar horário.',
  },
  {
    Icon: UserRoundSearch,
    title: 'Você escolhe o psicólogo',
    text: 'Compare especialidade, CRP e avaliação de outros pacientes antes de marcar.',
  },
  {
    Icon: Video,
    title: 'Consulta de onde estiver',
    text: 'São 50 minutos por vídeo, no horário que cabe no seu dia.',
  },
  {
    Icon: Wind,
    title: 'Calma em poucos minutos',
    text: 'Respiração guiada e sons para acalmar, focar e dormir. Grátis.',
  },
  {
    Icon: Sprout,
    title: 'Sua evolução, dia a dia',
    text: 'Registre humor, hábitos e diário, e veja o que muda com o tempo.',
  },
  {
    Icon: Users,
    title: 'Gente que entende',
    text: 'Leia histórias de quem passa pelo mesmo. Se quiser contar a sua, pode ser anônimo.',
  },
];

const PATIENT_STEPS = [
  { title: 'Crie sua conta', text: 'É grátis e não pede cartão.' },
  { title: 'Conte como você está', text: 'Marque o que tem sentido, no seu tempo.' },
  { title: 'Comece a se cuidar', text: 'Use os recursos grátis ou escolha um plano com psicólogo.' },
];

const ForPatients = () => (
  <section id="pacientes" className={SECTION_Y}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Para pacientes"
        title="Apoio de verdade, no momento difícil e no dia a dia"
        text="Psicólogos e ferramentas de autocuidado no mesmo lugar."
      />
      <BenefitGrid items={PATIENT_BENEFITS} className="mb-6 mt-12 lg:grid-cols-3" />
      <StepsCard
        title="Como começar"
        steps={PATIENT_STEPS}
        to="/patient-signup"
        cta="Criar conta de paciente"
        note="SOS e consultas fazem parte dos planos pagos."
      />
      <Reveal className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <BadgeCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Psicólogos com CRP verificado
        </span>
        <span className="flex items-center gap-1.5">
          <Lock className="h-4 w-4 text-primary" aria-hidden="true" /> Seu diário é só seu
        </span>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* SOS                                                                 */
/* ------------------------------------------------------------------ */

const SOS_STEPS = [
  { Icon: SosIcon, title: 'Toque no SOS', text: 'Um toque já chama ajuda. Não precisa explicar nada antes.' },
  { Icon: MessageCircle, title: 'Escolha como falar', text: 'Por vídeo, ou por mensagem se não dá para falar agora.' },
  { Icon: BadgeCheck, title: 'Um psicólogo atende', text: 'Com CRP verificado, em poucos minutos, por até 25 minutos.' },
];

const SosSection = () => (
  <section id="sos" className={cn(SECTION_Y, 'pt-0 sm:pt-0')}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[2.5rem] border border-primary/15 bg-calm px-5 py-12 sm:px-10 lg:px-14 lg:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm font-semibold text-primary shadow-sm">
                <SosIcon className="h-5 w-5" /> SOS emocional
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
          <Link to="/patient-signup" className="font-semibold text-primary">
            plano grátis ({FREE_PLAN.price})
          </Link>
          .
        </span>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Para psicólogos                                                     */
/* ------------------------------------------------------------------ */

const PSYCHOLOGIST_BENEFITS: Benefit[] = [
  {
    Icon: CalendarDays,
    title: 'A agenda é sua',
    text: 'Você define dias, horários, intervalos e férias. O paciente só vê o que está livre.',
  },
  {
    Icon: UserPlus,
    title: 'Pedidos de pacientes no app',
    text: 'Aceite, recuse ou proponha outro horário. A decisão é sempre sua.',
  },
  {
    Icon: SosIcon,
    title: 'SOS só quando quiser',
    text: 'Fique online nos momentos livres e escolha quais chamados atender.',
  },
  {
    Icon: Wallet,
    title: 'Valor fixo por atendimento',
    text: 'O repasse é mensal, no 5º dia útil, e você acompanha tudo no app.',
  },
  {
    Icon: NotebookPen,
    title: 'Tudo no mesmo lugar',
    text: 'Vídeo, chat, histórico do paciente e anotações que só você lê.',
  },
  {
    Icon: BadgeCheck,
    title: 'Cadastro sem custo',
    text: 'Você não paga mensalidade para atender pelo Veliv.',
  },
];

const PSYCHOLOGIST_STEPS = [
  { title: 'Envie seu cadastro', text: 'Tenha em mãos o CRP e um documento de identidade.' },
  { title: 'Aguarde a análise', text: 'Nossa equipe confere os documentos e avisa por e-mail.' },
  { title: 'Abra sua agenda', text: 'Escolha seus horários e comece a receber pedidos.' },
];

const ForPsychologists = () => (
  <section id="psicologos" className={SECTION_Y}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Para psicólogos"
        title="Atenda com autonomia"
        text="Sua agenda, seus pacientes e seus pagamentos no mesmo lugar."
      />
      <BenefitGrid items={PSYCHOLOGIST_BENEFITS} className="mt-12 lg:grid-cols-3" />
    </div>
  </section>
);

const CARE_TYPES: { Icon: Benefit['Icon']; title: string; length: string; points: string[] }[] = [
  {
    Icon: Video,
    title: 'Consulta agendada',
    length: '50 minutos, por vídeo',
    points: [
      'O paciente pede um horário livre da sua agenda.',
      'Você tem até 24 horas para aceitar, recusar ou propor outro.',
      'A sala de vídeo abre 10 minutos antes.',
    ],
  },
  {
    Icon: SosIcon,
    title: 'SOS',
    length: 'Até 25 minutos, por vídeo ou mensagem',
    points: [
      'Você fica online quando tiver um tempo livre.',
      'Os chamados chegam na hora e você escolhe qual aceitar.',
      'Quando quiser parar, é só ficar offline.',
    ],
  },
];

const CareTypes = () => (
  <section id="atendimento" className={cn(SECTION_Y, 'border-y border-border/70 bg-accent/40')}>
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <SectionTitle
        eyebrow="Atendimento"
        title="Dois jeitos de atender"
        text="Faça só consultas, só SOS ou os dois. Você decide."
      />
      <ul className="mt-12 grid gap-4 md:grid-cols-2">
        {CARE_TYPES.map(({ Icon, title, length, points }, i) => (
          <Reveal as="li" key={title} delay={i * 60} className="rounded-[2rem] border border-border bg-card p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-primary">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-xl font-semibold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground">{length}</p>
              </div>
            </div>
            <ul className="mt-6 space-y-3">
              {points.map((point) => (
                <li key={point} className="flex gap-3 text-base text-foreground">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </ul>
    </div>
  </section>
);

const PsychologistSignup = () => (
  <section id="como-comecar" className="scroll-mt-20 pt-16 sm:pt-24">
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <StepsCard
        title="Como começar a atender"
        steps={PSYCHOLOGIST_STEPS}
        to="/psychologist-signup"
        cta="Criar conta de psicólogo"
        note="É preciso ter CRP ativo."
      />
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Dúvidas e chamada final                                             */
/* ------------------------------------------------------------------ */

interface Question {
  q: string;
  a: string;
}

const PATIENT_FAQ: Question[] = [
  {
    q: 'O Veliv substitui a terapia?',
    a: 'Não. O Veliv aproxima você de psicólogos de verdade, em consultas e no SOS. As ferramentas de autocuidado ajudam no dia a dia, entre um atendimento e outro.',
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
    a: 'Sim. Seguimos a LGPD, as conexões são criptografadas e o diário é só seu. As chamadas por vídeo só são transcritas com o seu consentimento, e o vídeo nunca é gravado. Você pode baixar seus dados ou excluir a conta quando quiser.',
  },
  {
    q: 'Posso usar de graça?',
    a: 'Sim. O plano grátis inclui respiração guiada, sons terapêuticos, até 3 hábitos e a leitura da comunidade. O SOS e as consultas começam nos planos pagos, sem fidelidade.',
  },
  {
    q: 'Minha empresa pode oferecer o Veliv?',
    a: 'Pode. A empresa contrata vagas de um plano e cada pessoa entra com um código. O RH vê só o uso geral, nunca quem usa o quê.',
  },
];

const PSYCHOLOGIST_FAQ: Question[] = [
  {
    q: 'Quem pode atender pelo Veliv?',
    a: 'Psicólogos com CRP ativo. No cadastro, você envia o documento do CRP e a identidade ou CNH. A equipe confere e avisa por e-mail quando estiver aprovado.',
  },
  {
    q: 'Quanto custa para o psicólogo?',
    a: 'Nada. Não há mensalidade nem taxa de cadastro.',
  },
  {
    q: 'Como e quando eu recebo?',
    a: 'Cada consulta ou SOS realizado tem um valor fixo. O que você atende num mês é pago no 5º dia útil do mês seguinte, e os valores ficam na área de Pagamentos.',
  },
  {
    q: 'Sou obrigado a atender o SOS?',
    a: 'Não. Você só recebe chamados quando fica online, e escolhe quais aceitar. Dá para atender só consultas agendadas.',
  },
  {
    q: 'Preciso instalar algum programa?',
    a: 'Não. As consultas e o SOS por vídeo funcionam direto no navegador, no computador ou no celular.',
  },
];

const FaqList = ({ items }: { items: Question[] }) => (
  <Accordion type="single" collapsible className="rounded-[2rem] border border-border bg-card px-6 shadow-xs sm:px-8">
    {items.map((item, i) => (
      <AccordionItem key={item.q} value={`q${i}`} className={cn(i === items.length - 1 && 'border-b-0')}>
        <AccordionTrigger className="py-5 text-left text-base font-semibold text-foreground hover:no-underline">
          {item.q}
        </AccordionTrigger>
        <AccordionContent className="pb-5 text-base leading-relaxed text-muted-foreground">{item.a}</AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>
);

const Faq = ({ audience }: { audience: Audience }) => (
  <section id="perguntas" className={SECTION_Y}>
    <div className="mx-auto max-w-3xl px-4 sm:px-6">
      <SectionTitle eyebrow="Dúvidas" title="Perguntas frequentes" />
      <Reveal className="mt-10">
        <FaqList items={audience === 'psicologo' ? PSYCHOLOGIST_FAQ : PATIENT_FAQ} />
      </Reveal>
    </div>
  </section>
);

const FINAL = {
  paciente: { title: 'Dê o primeiro passo hoje. No seu tempo.', cta: 'Criar conta grátis', other: 'Sou psicólogo' },
  psicologo: { title: 'Abra sua agenda no Veliv', cta: 'Criar conta de psicólogo', other: 'Sou paciente' },
} satisfies Record<Audience, unknown>;

const FinalCta = ({ audience, onChoose }: AudienceProps) => (
  <section id="comecar" className="scroll-mt-20 pb-10 sm:pb-14">
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <Reveal className="relative overflow-hidden rounded-[2.5rem] bg-gradient-professional px-6 py-14 text-center text-primary-foreground shadow-primary sm:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute left-1/2 top-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary-foreground/10" />
          <span className="absolute left-1/2 top-1/2 h-[22rem] w-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground/[0.07]" />
        </div>
        <div className="relative">
          <h2 className="mx-auto max-w-xl text-3xl font-semibold tracking-tight text-primary-foreground text-balance sm:text-[2.75rem] sm:leading-[1.1]">
            {FINAL[audience].title}
          </h2>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary" className="h-[3.25rem] w-full rounded-full px-8 text-base shadow-lg sm:w-auto">
              <Link to={SIGNUP[audience]}>
                {FINAL[audience].cta}
                <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => onChoose(audience === 'paciente' ? 'psicologo' : 'paciente')}
              className="h-[3.25rem] w-full rounded-full px-8 text-base border border-primary-foreground/50 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground sm:w-auto"
            >
              {FINAL[audience].other}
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
        <a href="tel:188" className="font-semibold text-primary">CVV 188</a> (24 horas, gratuito) ou o{' '}
        <a href="tel:192" className="font-semibold text-primary">SAMU 192</a>.
      </span>
    </p>
  </aside>
);

const Footer = () => (
  <footer className="border-t border-border bg-card/60 pb-24 md:pb-0">
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
      <div className="max-w-xs">
        <div className="flex items-center gap-2">
          <LogoMark className="h-10" />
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
        © {new Date().getFullYear()} Veliv. O Veliv não é um serviço de emergência médica.
      </p>
    </div>
  </footer>
);

/**
 * Celular: depois que o topo sai da tela, uma barra fixa embaixo mantém o
 * cadastro do público escolhido à mão. Some de novo na chamada final, que já
 * tem o botão.
 */
const MobileCta = ({ audience }: { audience: Audience }) => {
  const psychologist = audience === 'psicologo';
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
  }, [audience]);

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
          {psychologist ? (
            <strong className="font-semibold text-foreground">Atenda pelo Veliv</strong>
          ) : (
            <>
              <strong className="font-semibold text-foreground">Comece grátis</strong>, sem cartão.
            </>
          )}
        </p>
        <Button asChild className="h-11 shrink-0 rounded-full px-5 shadow-primary">
          <Link to={SIGNUP[audience]} tabIndex={show ? 0 : -1}>
            {psychologist ? 'Quero atender' : 'Criar conta'} <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
};

const Landing = () => {
  const { audience, choose } = useAudience();

  // Quem troca de público lá embaixo (menu ou chamada final) volta ao começo
  // da outra página, em vez de cair no meio dela.
  const onChoose = (next: Audience) => {
    if (next === audience) return;
    choose(next);
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
  };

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
      <Header audience={audience} onChoose={onChoose} />
      <main id="conteudo">
        <Hero audience={audience} onChoose={onChoose} />
        {audience === 'psicologo' ? (
          <>
            <ForPsychologists />
            <CareTypes />
            <PsychologistSignup />
          </>
        ) : (
          <>
            <ForPatients />
            <SosSection />
            <BreatheNow />
            <Plans />
          </>
        )}
        <Faq key={audience} audience={audience} />
        <FinalCta audience={audience} onChoose={onChoose} />
        <CrisisNotice />
      </main>
      <Footer />
      <MobileCta audience={audience} />
    </div>
  );
};

export default Landing;
