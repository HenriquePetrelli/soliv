/**
 * Abre a confirmação do SOS (a mesma do botão do menu) a partir de qualquer
 * tela dentro do MainLayout. Nunca use um link direto para /sos: aquela tela
 * cria o pedido ao abrir, sem triagem nem confirmação.
 */
const SOS_PROMPT_EVENT = 'veliv:abrir-sos';

export const openSosPrompt = () => window.dispatchEvent(new Event(SOS_PROMPT_EVENT));

export const onSosPrompt = (handler: () => void) => {
  window.addEventListener(SOS_PROMPT_EVENT, handler);
  return () => window.removeEventListener(SOS_PROMPT_EVENT, handler);
};
