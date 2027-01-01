import { useNavigate } from 'react-router-dom';
import { preloadRoute } from '@/lib/routePreload';
import ResourceIcon, { type ResourceIconName } from './ResourceIcon';

interface Resource {
  icon: ResourceIconName;
  title: string;
  to: string;
}

/*
 * Atalhos de "Seus recursos", em dois grupos: o que ajuda na hora e o que se
 * faz aos poucos. A cor (--resource-* em index.css) é uma só e fica no ícone.
 * Com o mouse em cima, o ícone acende e faz um gesto (.resource-card em index.css).
 */
const GROUPS: { id: string; title: string; items: Resource[] }[] = [
  {
    id: 'agora',
    title: 'Para agora',
    items: [
      { icon: 'breathing', title: 'Respiração Guiada', to: '/breathing' },
      { icon: 'sounds', title: 'Sons Terapêuticos', to: '/sounds' },
      { icon: 'safety', title: 'Plano de Segurança', to: '/safety-plan' },
    ],
  },
  {
    id: 'dia-a-dia',
    title: 'Para o dia a dia',
    items: [
      { icon: 'journal', title: 'Meu Diário', to: '/journal' },
      { icon: 'habits', title: 'Melhorar hábitos', to: '/habitos' },
      { icon: 'groups', title: 'Grupos de Apoio', to: '/support-groups' },
    ],
  },
];

/** Os grupos ficam sempre um embaixo do outro, no celular e no computador. */
const HomeResources = () => {
  const navigate = useNavigate();
  return (
    <div className="grid grid-cols-1 gap-2.5 lg:gap-3.5">
      {GROUPS.map((group) => (
        <div key={group.id} className="min-w-0 rounded-[20px] border border-border bg-card p-2.5 shadow-xs min-[360px]:p-3 lg:p-3.5">
          <h3 id={`recursos-${group.id}`} className="mb-2 text-[13px] font-medium text-muted-foreground lg:mb-2.5 lg:text-sm">
            {group.title}
          </h3>
          <ul aria-labelledby={`recursos-${group.id}`} className="grid auto-rows-fr grid-cols-3 gap-2 lg:gap-2.5">
            {group.items.map(({ icon, title, to }) => (
              <li key={to} className="min-w-0">
                <button
                  type="button"
                  onClick={() => navigate(to)}
                  onPointerEnter={() => preloadRoute(to)}
                  onTouchStart={() => preloadRoute(to)}
                  className="resource-card flex h-full w-full flex-col items-center gap-2 rounded-2xl border border-border bg-card px-1 pb-2 pt-3 text-center transition-[transform,border-color] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-muted/40 lg:pt-3.5"
                >
                  <span
                    className="resource-tile grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[hsl(var(--resource-tile))] text-[hsl(var(--resource-icon))] lg:h-[46px] lg:w-[46px]"
                  >
                    <ResourceIcon name={icon} />
                  </span>
                  {/* Altura de duas linhas: nomes curtos ficam centralizados e os blocos, iguais. */}
                  <span
                    className="grid min-h-[34px] max-w-[104px] place-items-center text-[11px] font-semibold leading-[1.3] text-foreground min-[360px]:text-[12.5px] lg:text-[13.5px]"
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
