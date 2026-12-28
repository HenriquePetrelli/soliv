import { Activity, BookOpen, Headphones, ShieldCheck, Sprout, Users2, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface Resource {
  icon: LucideIcon;
  title: string;
  to: string;
  tone: string;
}

/*
 * Atalhos de "Seus recursos", em dois grupos: o que ajuda na hora e o que se
 * faz aos poucos. As cores de cada um são variáveis do tema em index.css (--res-*).
 */
const GROUPS: { id: string; title: string; items: Resource[] }[] = [
  {
    id: 'agora',
    title: 'Para agora',
    items: [
      { icon: Activity, title: 'Respiração Guiada', to: '/breathing', tone: 'breath' },
      { icon: Headphones, title: 'Sons Terapêuticos', to: '/sounds', tone: 'sounds' },
      { icon: ShieldCheck, title: 'Plano de Segurança', to: '/safety-plan', tone: 'safety' },
    ],
  },
  {
    id: 'dia-a-dia',
    title: 'Para o dia a dia',
    items: [
      { icon: BookOpen, title: 'Meu Diário', to: '/journal', tone: 'journal' },
      { icon: Sprout, title: 'Melhorar hábitos', to: '/habitos', tone: 'habits' },
      { icon: Users2, title: 'Grupos de Apoio', to: '/support-groups', tone: 'groups' },
    ],
  },
];

/** Os grupos ficam lado a lado quando cabem (330px cada); senão, um embaixo do outro. */
const HomeResources = () => {
  const navigate = useNavigate();
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,330px),1fr))] gap-2.5 lg:gap-3.5">
      {GROUPS.map((group) => (
        <div key={group.id} className="min-w-0 rounded-[20px] border border-border bg-card p-2.5 shadow-xs min-[360px]:p-3 lg:p-3.5">
          <h3 id={`recursos-${group.id}`} className="mb-2 text-[13px] font-medium text-muted-foreground lg:mb-2.5 lg:text-sm">
            {group.title}
          </h3>
          <ul aria-labelledby={`recursos-${group.id}`} className="grid auto-rows-fr grid-cols-3 gap-2 lg:gap-2.5">
            {group.items.map(({ icon: Icon, title, to, tone }) => (
              <li key={to} className="min-w-0">
                <button
                  type="button"
                  onClick={() => navigate(to)}
                  className="flex h-full w-full flex-col items-center gap-2 rounded-2xl border px-1 pb-2 pt-3 text-center transition-[transform,box-shadow] duration-200 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:pt-3.5"
                  style={{ backgroundColor: `hsl(var(--res-${tone}-bg))`, borderColor: `hsl(var(--res-${tone}-border))` }}
                >
                  <span
                    className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] lg:h-[46px] lg:w-[46px]"
                    style={{ backgroundColor: `hsl(var(--res-${tone}-tile))`, color: `hsl(var(--res-${tone}-icon))` }}
                  >
                    <Icon className="h-6 w-6" strokeWidth={2.1} aria-hidden="true" />
                  </span>
                  {/* Altura de duas linhas: nomes curtos ficam centralizados e os blocos, iguais. */}
                  <span
                    className="grid min-h-[34px] max-w-[104px] place-items-center text-[11px] font-semibold leading-[1.3] min-[360px]:text-[12.5px] lg:text-[13.5px]"
                    style={{ color: `hsl(var(--res-${tone}-fg))` }}
                  >
                    {title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

export default HomeResources;
