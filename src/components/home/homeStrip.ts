/**
 * Altura mínima (78px) das faixas da Home que ficam lado a lado na tela larga:
 * o humor do dia e "Meus hábitos" fechado. Mude aqui para os dois juntos.
 */
export const HOME_STRIP_HEIGHT = 'min-h-[4.875rem]';

/**
 * Largura da Home no computador: coluna centralizada com largura máxima, e o
 * que sobra vira respiro dos lados (padrão do Bluesky, da Shopify e do GitHub).
 * 720px de conteúdo; a partir de 1280px soma a faixa de "Meus hábitos" fechada
 * (88px + 24px de vão). No celular e no tablet em pé não muda nada. Vale para
 * a tela e para o esqueleto dela.
 */
export const HOME_WIDTH = 'mx-auto w-full max-w-[720px] xl:max-w-[832px]';
