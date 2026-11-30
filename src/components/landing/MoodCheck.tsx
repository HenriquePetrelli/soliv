import { useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  CloudRain,
  MoonStar,
  Phone,
  Sprout,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import LifeRing from '@/components/icons/LifeRingIcon';
import { cn } from '@/lib/utils';

/*
 * "Como você está agora?": o visitante escolhe o que sente e a página mostra
 * o caminho no Soliv para aquele momento. Só promete o que o app faz e só
 * marca "grátis" o que é grátis de verdade (ver FREE_PLAN em lib/plans).
 * Quem escolhe "Em crise agora" vê primeiro o CVV e o SAMU, com ligação a um
 * toque, e só depois o SOS do app.
 */

interface Mood {
  id: string;
  label: string;
  Icon: LucideIcon;
  title: string;
  text: string;
  helps: string[];
  badge: string;
  cta: { label: string; to?: string; href?: string };
  crisis?: boolean;
}

const MOODS: Mood[] = [
  {
    id: 'ansiedade',
    label: 'Com ansiedade',
    Icon: Wind,
    title: 'Comece pela respiração',
    text: 'Quando o coração acelera, soltar o ar devagar ajuda o corpo a sair do modo alerta. O guia mostra o ritmo, é só acompanhar.',
    helps: [
      'Nove técnicas de respiração guiada',
      'Sons para acalmar, com tempo para desligar sozinho',
      'Desafio de 7 dias para acalmar a ansiedade',
    ],
    badge: 'Respiração e sons no plano grátis',
    cta: { label: 'Experimentar aqui, agora', href: '#respire' },
  },
  {
    id: 'sono',
    label: 'Sem conseguir dormir',
    Icon: MoonStar,
    title: 'Desacelere antes de deitar',
    text: 'Chuva, natureza e frequências para dormir, que desligam sozinhos. E uma respiração longa que ajuda a cabeça a parar de girar.',
    helps: [
      'Sons para dormir com temporizador',
      'Respiração 4-7-8, a mais usada para o sono',
      'Hábito de sono com registro de horas',
    ],
    badge: 'Sons e respiração no plano grátis',
    cta: { label: 'Criar conta grátis', to: '/signup-type' },
  },
  {
    id: 'crise',
    label: 'Em crise agora',
    Icon: LifeRing,
    title: 'Você não precisa passar por isso sozinho',
    text: 'Se você corre risco agora, ligue já: o CVV atende 24 horas, de graça, e o SAMU vai até você. No Soliv, o SOS chama um psicólogo online por vídeo ou mensagem.',
    helps: [
      'CVV 188: conversa 24 horas, gratuita e sigilosa',
      'SAMU 192: socorro médico de urgência',
      'SOS do Soliv: um psicólogo atende em poucos minutos',
    ],
    badge: 'SOS a partir do plano Essencial',
    cta: { label: 'Ver como funciona o SOS', href: '#sos' },
    crisis: true,
  },
  {
    id: 'baixo',
    label: 'Para baixo',
    Icon: CloudRain,
    title: 'Dê nome ao que está sentindo',
    text: 'Escrever e registrar o humor ajuda a perceber o que pesa. Ler quem já passou pelo mesmo também. E, quando quiser, um psicólogo conversa com você.',
    helps: [
      'Diário privado: só você lê',
      'Registro do humor e gráfico de 30 dias',
      'Grupos de apoio com depoimentos por tema',
    ],
    badge: 'Grupos de apoio: leitura grátis',
    cta: { label: 'Criar conta grátis', to: '/signup-type' },
  },
  {
    id: 'terapia',
    label: 'Quero começar terapia',
    Icon: CalendarCheck,
    title: 'Marque com um psicólogo de verdade',
    text: 'Veja os horários realmente livres, marque em poucos toques e entre na consulta por vídeo pelo próprio app. Entre um encontro e outro, o chat continua.',
    helps: [
      'Consultas de 50 minutos por vídeo',
      'Psicólogos com CRP conferido pela equipe',
      'Chat com o psicólogo entre as consultas',
    ],
    badge: 'Consultas nos planos Flex e Completo',
    cta: { label: 'Ver os planos', href: '#planos' },
  },
  {
    id: 'rotina',
    label: 'Quero cuidar da rotina',
    Icon: Sprout,
    title: 'Um passo pequeno por dia',
    text: 'Sono, água, movimento e remédio no horário mudam o humor. Acompanhe cada hábito e veja a sequência crescer, sem cobrança.',
    helps: [
      'Hábitos do dia com lembretes discretos',
      'Largar o cigarro ou o álcool, com contador de dias',
      'Funciona até sem internet',
    ],
    badge: 'Até 3 hábitos no plano grátis',
    cta: { label: 'Criar conta grátis', to: '/signup-type' },
  },
];

const MoodCheck = () => {
  const [active, setActive] = useState(MOODS[0].id);
  const mood = MOODS.find((m) => m.id === active) ?? MOODS[0];

  // Setas movem a escolha, como num grupo de opções do sistema.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const i = MOODS.findIndex((m) => m.id === active);
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const next = MOODS[(i + step + MOODS.length) % MOODS.length];
    setActive(next.id);
    document.getElementById(`humor-${next.id}`)?.focus();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10">
      <div
        role="radiogroup"
        aria-label="Como você está agora?"
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2 lg:content-start"
      >
        {MOODS.map(({ id, label, Icon, crisis }) => {
          const selected = id === active;
          return (
            <button
              key={id}
              id={`humor-${id}`}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(id)}
              className={cn(
                'group flex min-h-[4.5rem] items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm font-medium transition-[background-color,border-color,box-shadow,color] duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                selected
                  ? crisis
                    ? 'border-sos-secondary bg-sos-soft text-foreground shadow-md'
                    : 'border-primary bg-accent text-accent-foreground shadow-md'
                  : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/40',
              )}
            >
              <span
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors',
                  crisis ? 'bg-sos-soft' : selected ? 'bg-primary text-primary-foreground' : 'bg-accent text-primary',
                )}
              >
                <Icon className={cn(crisis ? 'h-6 w-6' : 'h-[1.125rem] w-[1.125rem]')} aria-hidden="true" />
              </span>
              <span className="leading-snug">{label}</span>
            </button>
          );
        })}
      </div>

      <div
        aria-live="polite"
        className={cn(
          'relative overflow-hidden rounded-[2rem] border p-6 shadow-lg sm:p-8',
          mood.crisis ? 'border-sos-secondary/40 bg-card' : 'border-border bg-card',
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full blur-3xl',
            mood.crisis ? 'bg-sos-secondary/15' : 'bg-primary/15',
          )}
        />
        <div key={mood.id} className="relative landing-swap">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold',
              mood.crisis ? 'bg-sos-soft text-foreground' : 'bg-accent text-accent-foreground',
            )}
          >
            {mood.badge}
          </span>
          <h3 className="mt-4 text-2xl font-semibold text-foreground text-balance sm:text-[1.75rem] sm:leading-tight">
            {mood.title}
          </h3>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground text-pretty">{mood.text}</p>

          {mood.crisis && (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <a
                href="tel:188"
                className="flex items-center gap-3 rounded-2xl bg-sos-secondary px-4 py-3.5 text-sos-secondary-foreground shadow-md transition-colors hover:bg-sos-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block text-base font-bold">Ligar para o CVV, 188</span>
                  <span className="block text-xs font-medium opacity-90">24 horas, gratuito</span>
                </span>
              </a>
              <a
                href="tel:192"
                className="flex items-center gap-3 rounded-2xl border border-border bg-background px-4 py-3.5 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Phone className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  <span className="block text-base font-bold">Ligar para o SAMU, 192</span>
                  <span className="block text-xs font-medium text-muted-foreground">urgência médica</span>
                </span>
              </a>
            </div>
          )}

          <ul className="mt-6 space-y-3">
            {mood.helps.map((h) => (
              <li key={h} className="flex gap-3">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent">
                  <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                </span>
                <span className="text-base text-foreground/90">{h}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              asChild
              size="lg"
              variant={mood.crisis ? 'outline' : 'default'}
              className={cn('h-12 rounded-full px-6 text-base', !mood.crisis && 'shadow-primary')}
            >
              {mood.cta.to ? (
                <Link to={mood.cta.to}>
                  {mood.cta.label}
                  <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <a href={mood.cta.href}>
                  {mood.cta.label}
                  <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </Button>
            {!mood.cta.to && !mood.crisis && (
              <Link to="/signup-type" className="text-center text-sm font-medium text-primary hover:underline sm:text-left">
                ou crie sua conta grátis
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MoodCheck;
