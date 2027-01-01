/**
 * Altura mínima (56px) do humor do dia já escolhido, que na tela larga fica ao
 * lado de "Meus hábitos".
 */
export const HOME_STRIP_HEIGHT = 'min-h-14';

/** Altura atual do cartão de humor, medida pela Home (HomeContent.tsx). */
export const MOOD_HEIGHT_VAR = '--mood-card-height';

/**
 * "Meus hábitos" ao lado do humor: fechado, tem sempre a altura do cartão de
 * humor, com as opções abertas ou não. Sem o humor na tela, 56px.
 */
export const MATCH_MOOD_HEIGHT = 'min-h-[var(--mood-card-height,3.5rem)]';
