import { useEffect, useMemo, useRef } from 'react';
import { Bookmark } from 'lucide-react';
import { toast } from 'sonner';
import { buildCfpBookmarkletHref } from '@/lib/crpVerification';

/** Bloco "Instalar o atalho": o botão "Veliv: ler CFP" para arrastar até os favoritos. */
export const CfpBookmarkletInstall = ({ defaultOpen = false }: { defaultOpen?: boolean }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  const href = useMemo(() => buildCfpBookmarkletHref(window.location.origin), []);

  // O React avisa sobre href "javascript:"; o atalho precisa ser um, então vai direto no DOM.
  useEffect(() => {
    ref.current?.setAttribute('href', href);
  });

  return (
    <details className="rounded-md border p-3" open={defaultOpen}>
      <summary className="cursor-pointer font-medium flex items-center gap-2">
        <Bookmark className="h-4 w-4" />
        Instalar o atalho (uma vez só)
      </summary>
      <div className="mt-3 space-y-2 text-muted-foreground">
        <p>
          Mostre a barra de favoritos (Ctrl+Shift+B ou ⌘+Shift+B) e <strong>arraste</strong> o botão abaixo até ela.
        </p>
        <a
          ref={ref}
          onClick={(e) => {
            e.preventDefault();
            toast.info('Arraste este botão para a barra de favoritos; ele só funciona na página do CFP.');
          }}
          className="inline-flex items-center gap-2 rounded-md border bg-primary px-3 py-1.5 font-medium text-primary-foreground"
          draggable
        >
          <Bookmark className="h-4 w-4" />
          Veliv: ler CFP
        </a>
        <p>
          Num CRP só, o atalho preenche a região e o nº de registro na busca do CFP e lê o resultado. No lote, ele
          busca todos os CRPs da fila sozinho, um de cada vez, e manda os resultados para este painel.
        </p>
        <p>Já tinha o atalho? Apague o antigo e arraste este de novo: o antigo não faz o lote.</p>
      </div>
    </details>
  );
};
