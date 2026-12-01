import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, Headphones, ShieldCheck, Sprout, Users2, Wind, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/*
 * Atalhos para as ferramentas do dia a dia. Antes eram seis cartões cada um
 * de uma cor (cores fixas no código, separadas para claro e escuro); agora o
 * cartão é neutro e só o ícone leva a cor da ferramenta, com as cores do tema.
 * No celular, uma grade compacta de 3 colunas; no computador, uma lista na
 * coluna da direita, com uma linha explicando cada item.
 */

const RESOURCES: { to: string; title: string; text: string; Icon: LucideIcon; tone: string }[] = [
  { to: '/breathing', title: 'Respiração', text: 'Exercícios guiados para acalmar', Icon: Wind, tone: 'bg-breathing-primary/10 text-breathing-primary' },
  { to: '/sounds', title: 'Sons', text: 'Áudios para relaxar e dormir', Icon: Headphones, tone: 'bg-sounds-primary/10 text-sounds-primary' },
  { to: '/journal', title: 'Diário', text: 'Escreva o que sentiu, só você lê', Icon: BookOpen, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  { to: '/support-groups', title: 'Grupos de apoio', text: 'Histórias de quem passa pelo mesmo', Icon: Users2, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  { to: '/habitos', title: 'Hábitos', text: 'Água, sono, remédio e mais', Icon: Sprout, tone: 'bg-evolution-primary/10 text-evolution-primary dark:text-evolution-secondary' },
  { to: '/safety-plan', title: 'Plano de segurança', text: 'O que ajuda nas crises e quem chamar', Icon: ShieldCheck, tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
];

const HomeResources = () => (
  <section aria-labelledby="recursos-titulo">
    <h2 id="recursos-titulo" className="mb-3 text-base font-semibold text-foreground sm:text-lg">
      Seus recursos
    </h2>

    {/* Celular e tablet: grade compacta */}
    <ul className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:hidden">
      {RESOURCES.map(({ to, title, Icon, tone }) => (
        <li key={to}>
          <Link
            to={to}
            className="flex h-full flex-col items-center gap-2 rounded-2xl border border-border bg-card px-2 py-4 text-center shadow-xs transition-[border-color,transform] duration-200 hover:border-primary/30 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className={cn('grid h-11 w-11 place-items-center rounded-xl', tone)}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold leading-tight text-foreground sm:text-sm">{title}</span>
          </Link>
        </li>
      ))}
    </ul>

    {/* Computador: lista com descrição */}
    <ul className="hidden divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card shadow-sm lg:block">
      {RESOURCES.map(({ to, title, text, Icon, tone }) => (
        <li key={to}>
          <Link
            to={to}
            className="group flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
          >
            <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tone)}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{title}</span>
              <span className="block truncate text-sm text-muted-foreground">{text}</span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

export default HomeResources;
