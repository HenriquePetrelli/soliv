import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Headphones, ShieldCheck, Sprout, Users2, Wind, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/*
 * Atalhos para as ferramentas do dia a dia, embaixo do humor e dos hábitos.
 * O cartão é neutro e só o ícone (e um brilho bem leve no canto) leva a cor
 * da ferramenta, com as cores do tema.
 * Celular: grade compacta de 3 colunas, só ícone e nome.
 * Tablet e computador: grade de cartões com uma linha explicando cada um.
 */

const RESOURCES: { to: string; title: string; text: string; Icon: LucideIcon; tone: string; glow: string }[] = [
  {
    to: '/breathing',
    title: 'Respiração',
    text: 'Exercícios guiados para acalmar, focar ou dormir.',
    Icon: Wind,
    tone: 'bg-breathing-primary/10 text-breathing-primary',
    glow: 'bg-breathing-primary/15',
  },
  {
    to: '/sounds',
    title: 'Sons',
    text: 'Chuva, natureza e frequências para relaxar.',
    Icon: Headphones,
    tone: 'bg-sounds-primary/10 text-sounds-primary',
    glow: 'bg-sounds-primary/15',
  },
  {
    to: '/journal',
    title: 'Diário',
    text: 'Escreva o que sentiu. Só você lê.',
    Icon: BookOpen,
    tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    glow: 'bg-amber-500/15',
  },
  {
    to: '/support-groups',
    title: 'Grupos de apoio',
    text: 'Histórias de quem passa pelo mesmo que você.',
    Icon: Users2,
    tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    glow: 'bg-sky-500/15',
  },
  {
    to: '/habitos',
    title: 'Hábitos',
    text: 'Água, sono, remédio e o que você quer largar.',
    Icon: Sprout,
    tone: 'bg-evolution-primary/10 text-evolution-primary dark:text-evolution-secondary',
    glow: 'bg-evolution-primary/15',
  },
  {
    to: '/safety-plan',
    title: 'Plano de segurança',
    text: 'O que ajuda nas crises e quem chamar.',
    Icon: ShieldCheck,
    tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    glow: 'bg-rose-500/15',
  },
];

const HomeResources = () => (
  <section aria-labelledby="recursos-titulo">
    <h2 id="recursos-titulo" className="mb-3 text-base font-semibold text-foreground sm:text-lg">
      Seus recursos
    </h2>
    <ul className="grid grid-cols-3 gap-2.5 sm:gap-3 md:gap-4">
      {RESOURCES.map(({ to, title, text, Icon, tone, glow }) => (
        <li key={to}>
          <Link
            to={to}
            className={cn(
              'group relative flex h-full overflow-hidden rounded-2xl border border-border bg-card shadow-xs',
              'transition-[border-color,box-shadow,transform] duration-200 hover:border-primary/30 hover:shadow-md active:scale-[0.98] md:hover:-translate-y-0.5',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              // Celular: ícone e nome, centralizados. A partir do tablet: cartão com texto.
              'flex-col items-center gap-2 px-2 py-4 text-center md:items-start md:gap-0 md:rounded-3xl md:p-5 md:text-left',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute -right-10 -top-10 hidden h-28 w-28 rounded-full blur-2xl transition-opacity duration-300 md:block md:opacity-60 md:group-hover:opacity-100',
                glow,
              )}
            />
            <span className={cn('relative grid h-11 w-11 shrink-0 place-items-center rounded-xl md:h-12 md:w-12 md:rounded-2xl', tone)}>
              <Icon className="h-5 w-5 md:h-6 md:w-6" aria-hidden="true" />
            </span>
            <span className="relative text-xs font-semibold leading-tight text-foreground sm:text-sm md:mt-4 md:text-base">
              {title}
            </span>
            <span className="relative mt-1 hidden text-sm leading-relaxed text-muted-foreground md:block">{text}</span>
            <ArrowRight
              className="absolute right-5 top-6 hidden h-4 w-4 -translate-x-1 text-primary opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

export default HomeResources;
