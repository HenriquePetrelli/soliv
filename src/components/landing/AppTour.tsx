import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CalendarCheck, Check, Sprout, TrendingUp, Users, Wind, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  BreathingScreen,
  CommunityScreen,
  ConsultationScreen,
  HabitsScreen,
  PhoneFrame,
  ProgressScreen,
} from '@/components/landing/Illustrations';

/*
 * Tour do app: uma lista de abas e um único celular que troca de tela. Antes
 * eram cinco blocos iguais (figura + lista) um embaixo do outro; agora o
 * visitante escolhe o que quer ver e a página fica bem mais curta, sobretudo
 * no celular. As telas ficam todas montadas e só trocam de opacidade, para a
 * passagem ser suave. Endereços antigos (#comunidade, #habitos) abrem a aba
 * certa.
 */

interface Stop {
  id: string;
  label: string;
  Icon: LucideIcon;
  title: string;
  text: string;
  bullets: string[];
  screen: ReactNode;
  note?: string;
}

const STOPS: Stop[] = [
  {
    id: 'consultas',
    label: 'Consultas',
    Icon: CalendarCheck,
    title: 'Seu psicólogo, no horário que cabe na sua rotina',
    text: 'Veja só os horários realmente livres, marque em poucos toques e entre na sala direto pelo app.',
    bullets: [
      'Consultas de 50 minutos, por vídeo',
      'Aviso assim que o psicólogo confirmar',
      'Chat para falar entre um encontro e outro',
    ],
    screen: <ConsultationScreen />,
  },
  {
    id: 'autocuidado',
    label: 'Autocuidado',
    Icon: Wind,
    title: 'Pausas curtas que mudam o dia',
    text: 'Respiração guiada, sons para relaxar e um diário só seu, para usar sozinho, a qualquer hora.',
    bullets: [
      'Nove técnicas de respiração com guia visual',
      'Sons para meditar, focar e dormir',
      'Diário privado: só você lê',
    ],
    screen: <BreathingScreen />,
  },
  {
    id: 'progresso',
    label: 'Progresso',
    Icon: TrendingUp,
    title: 'Perceba o quanto você já caminhou',
    text: 'Registre o humor em um toque e veja a evolução ao longo das semanas. Metas pequenas, conquistas e nenhuma cobrança.',
    bullets: [
      'Gráfico do humor dos últimos 30 dias',
      'Metas da semana, sequência de dias e conquistas',
      'Questionários para acompanhar com o seu psicólogo',
    ],
    screen: <ProgressScreen />,
  },
  {
    id: 'habitos',
    label: 'Hábitos',
    Icon: Sprout,
    title: 'Pequenos hábitos que cuidam da mente',
    text: 'Sono, água, movimento e remédio no horário fazem diferença no humor. E dá para largar o que faz mal.',
    bullets: [
      'Água, sono, movimento, refeições, remédio, menos tela',
      'Largar o cigarro ou o álcool, com contador de dias ao vivo',
      'Lembretes discretos e registro em um toque, até sem internet',
      'Só você vê: nem o psicólogo nem a equipe têm acesso',
    ],
    screen: <HabitsScreen />,
  },
  {
    id: 'comunidade',
    label: 'Comunidade',
    Icon: Users,
    title: 'Você não é a única pessoa passando por isso',
    text: 'Nos grupos de apoio, pacientes contam o que viveram e o que ajudou. Ler quem entende alivia, e contar a sua história pode ajudar alguém.',
    bullets: [
      'Grupos por tema: ansiedade, pânico, TOC, TEPT e outros',
      'Publique com seu nome ou como anônimo',
      'Moderação da equipe e denúncia em um toque',
      'Se um texto fala em se machucar, o app oferece o CVV e o SOS',
    ],
    screen: <CommunityScreen />,
    note: 'Tela ilustrativa, com depoimentos de exemplo.',
  },
];

const AppTour = () => {
  const [active, setActive] = useState(STOPS[0].id);
  const stop = STOPS.find((s) => s.id === active) ?? STOPS[0];

  // Links antigos para #comunidade e #habitos abrem a aba e rolam até o tour.
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace('#', '');
      if (STOPS.some((s) => s.id === id)) {
        setActive(id);
        document.getElementById('app')?.scrollIntoView({ block: 'start' });
      }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!next) return;
    e.preventDefault();
    const i = STOPS.findIndex((s) => s.id === active);
    const target = STOPS[(i + next + STOPS.length) % STOPS.length];
    setActive(target.id);
    document.getElementById(`tour-tab-${target.id}`)?.focus();
  };

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_auto_1fr] lg:gap-12">
      {/* Abas: rolagem lateral no celular, coluna no computador. */}
      <div
        role="tablist"
        aria-label="Partes do app"
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
        className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0 lg:flex-col lg:flex-nowrap lg:justify-start [&::-webkit-scrollbar]:hidden"
      >
        {STOPS.map(({ id, label, Icon, title }) => {
          const selected = id === active;
          return (
            <button
              key={id}
              id={`tour-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="tour-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(id)}
              className={cn(
                'group flex shrink-0 snap-start items-center gap-3 rounded-2xl border text-left transition-[background-color,border-color,box-shadow] duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                'px-4 py-2.5 lg:w-full lg:px-4 lg:py-4',
                selected
                  ? 'border-primary/40 bg-card shadow-lg'
                  : 'border-transparent bg-card/50 hover:border-border hover:bg-card',
              )}
            >
              <span
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors lg:h-11 lg:w-11',
                  selected ? 'bg-primary text-primary-foreground' : 'bg-accent text-primary',
                )}
              >
                <Icon className="h-[1.125rem] w-[1.125rem] lg:h-5 lg:w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground lg:text-base">{label}</span>
                <span className="hidden text-sm leading-snug text-muted-foreground lg:block">{title}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Celular: todas as telas montadas, só a ativa aparece. */}
      <div className="relative order-last mx-auto lg:order-none">
        <div aria-hidden="true" className="absolute inset-x-6 inset-y-16 -z-10 rounded-full bg-primary/20 blur-3xl" />
        <PhoneFrame>
          {STOPS.map((s) => (
            <div
              key={s.id}
              className={cn(
                'absolute inset-0 transition-[opacity,transform] duration-500 ease-out',
                s.id === active ? 'opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
              )}
            >
              {s.screen}
            </div>
          ))}
        </PhoneFrame>
        {stop.note && <p className="mt-4 text-center text-xs text-muted-foreground">{stop.note}</p>}
      </div>

      <div
        id="tour-panel"
        role="tabpanel"
        aria-labelledby={`tour-tab-${stop.id}`}
        tabIndex={0}
        className="rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div key={stop.id} className="landing-swap text-center sm:text-left">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{stop.label}</p>
          <h3 className="mt-3 text-2xl font-semibold text-foreground text-balance sm:text-3xl">{stop.title}</h3>
          <p className="mt-4 text-base text-muted-foreground text-pretty sm:text-lg">{stop.text}</p>
          <ul className="mx-auto mt-6 max-w-md space-y-3 text-left sm:mx-0">
            {stop.bullets.map((b) => (
              <li key={b} className="flex gap-3">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent">
                  <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                </span>
                <span className="text-base text-muted-foreground">{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default AppTour;
