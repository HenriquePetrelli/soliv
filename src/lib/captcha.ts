// Proteção contra robôs (Cloudflare Turnstile) no login, no cadastro, no
// "esqueci a senha" e onde o app confere a senha atual.
//
// O app pede uma verificação à Cloudflare na hora de enviar e manda o
// resultado junto; quem confere e recusa é o Supabase (Authentication →
// Attack Protection). Quase sempre a verificação é invisível; só quando a
// Cloudflare desconfia aparece uma janela com uma caixinha para marcar.
//
// Sem verificação (chave vazia, rede ruim, bloqueador de anúncios) o app envia
// assim mesmo: com a proteção desligada no Supabase o login continua
// funcionando, e com ela ligada o Supabase recusa com `captcha_failed`.

/**
 * Chave pública do Turnstile (não é segredo: vai na página). A chave SECRETA
 * fica só no painel do Supabase. Vazia = proteção desligada no app.
 */
const DEFAULT_SITE_KEY = '0x4AAAAAAHG3ar2nvaZFQSlc';

export const CAPTCHA_ORIGIN = 'https://challenges.cloudflare.com';
const SCRIPT_URL = `${CAPTCHA_ORIGIN}/turnstile/v0/api.js?render=explicit`;
const SCRIPT_TIMEOUT_MS = 8_000;
/** Verificação invisível; se virar uma caixinha para marcar, não há prazo. */
const SILENT_TIMEOUT_MS = 15_000;

interface TurnstileOptions {
  sitekey: string;
  action?: string;
  language?: string;
  theme?: 'light' | 'dark' | 'auto';
  appearance?: 'always' | 'execute' | 'interaction-only';
  retry?: 'auto' | 'never';
  callback: (token: string) => void;
  'error-callback': (code?: string) => boolean;
  'timeout-callback': () => void;
  'unsupported-callback': () => void;
  'before-interactive-callback': () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileOptions) => string | undefined;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Onde a verificação é pedida (aparece nos relatórios da Cloudflare). */
export type CaptchaAction = 'login' | 'signup' | 'password_reset' | 'confirm_password';

/** `VITE_TURNSTILE_SITE_KEY` troca a chave; "off" desliga. */
export const captchaSiteKey = (): string => {
  const fromEnv = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim();
  const key = fromEnv || DEFAULT_SITE_KEY;
  return key === 'off' || import.meta.env.MODE === 'e2e-local' ? '' : key;
};

let scriptPromise: Promise<TurnstileApi | null> | null = null;

const loadTurnstile = (): Promise<TurnstileApi | null> => {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<TurnstileApi | null>((resolve) => {
    const script = document.createElement('script');
    const finish = (api: TurnstileApi | null) => {
      window.clearTimeout(timer);
      if (!api) {
        // Falhou: a próxima tentativa baixa de novo.
        script.remove();
        scriptPromise = null;
      }
      resolve(api);
    };
    const timer = window.setTimeout(() => finish(null), SCRIPT_TIMEOUT_MS);
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => finish(window.turnstile ?? null);
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  });
  return scriptPromise;
};

/** Baixa a verificação ao abrir a tela, para o envio não esperar por ela. */
export const preloadCaptcha = (): void => {
  if (captchaSiteKey()) void loadTurnstile();
};

const isDark = () => document.documentElement.classList.contains('dark');

/** Janela por cima de tudo; só fica visível quando a pessoa precisa agir. */
const createOverlay = (onCancel: () => void) => {
  const overlay = document.createElement('div');
  overlay.className = 'fixed inset-0 flex items-center justify-center p-4';
  overlay.style.zIndex = '2147483000';
  overlay.style.pointerEvents = 'none';

  const card = document.createElement('div');
  card.className = 'flex flex-col items-center gap-4';
  const title = document.createElement('p');
  title.className = 'text-center text-base font-semibold text-foreground';
  title.textContent = 'Confirme que você não é um robô';
  title.hidden = true;
  const widget = document.createElement('div');
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'min-h-11 px-4 text-sm font-medium text-muted-foreground underline';
  cancel.textContent = 'Cancelar';
  cancel.hidden = true;
  cancel.addEventListener('click', onCancel);
  card.append(title, widget, cancel);
  overlay.append(card);

  // Aberta por cima de uma janela do app (ex.: "Recuperar Senha"): sem isto,
  // o toque aqui contaria como toque fora e fecharia a de baixo.
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'focusin']) {
    overlay.addEventListener(type, (event) => event.stopPropagation());
  }
  document.body.appendChild(overlay);

  return {
    widget,
    show: () => {
      overlay.style.pointerEvents = 'auto';
      overlay.classList.add('bg-black/60');
      card.classList.add('rounded-2xl', 'bg-background', 'p-6', 'shadow-xl');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      card.setAttribute('aria-label', title.textContent ?? '');
      title.hidden = false;
      cancel.hidden = false;
    },
    remove: () => overlay.remove(),
  };
};

/**
 * Faz uma verificação nova e devolve o comprovante para o Supabase (cada um
 * vale para um envio só). `undefined` = não deu para verificar.
 */
export const getCaptchaToken = async (action: CaptchaAction): Promise<string | undefined> => {
  const sitekey = captchaSiteKey();
  if (!sitekey) return undefined;
  const turnstile = await loadTurnstile();
  if (!turnstile) return undefined;

  return new Promise<string | undefined>((resolve) => {
    let widgetId: string | undefined;
    let done = false;
    const finish = (token?: string) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      // Fora da chamada da própria Turnstile, que ainda está usando a caixa.
      window.setTimeout(() => {
        try {
          if (widgetId) turnstile.remove(widgetId);
        } catch {
          // já removida
        }
        overlay.remove();
      }, 0);
      resolve(token);
    };
    const overlay = createOverlay(() => finish());
    const timer = window.setTimeout(() => finish(), SILENT_TIMEOUT_MS);

    try {
      widgetId = turnstile.render(overlay.widget, {
        sitekey,
        action,
        language: 'pt-br',
        theme: isDark() ? 'dark' : 'light',
        appearance: 'interaction-only',
        retry: 'never',
        callback: (token) => finish(token),
        'error-callback': (code) => {
          console.error('Turnstile error:', code);
          finish();
          return true;
        },
        'timeout-callback': () => finish(),
        'unsupported-callback': () => finish(),
        'before-interactive-callback': () => {
          window.clearTimeout(timer);
          if (!done) overlay.show();
        },
      });
    } catch (error) {
      console.error('Turnstile render error:', error);
      finish();
    }
  });
};

/** O Supabase recusou por falta da verificação (não é senha errada). */
export const isCaptchaError = (error: { code?: string; message?: string } | null | undefined): boolean =>
  error?.code === 'captcha_failed' || /captcha/i.test(error?.message ?? '');

export const CAPTCHA_ERROR_MESSAGE =
  'Não conseguimos confirmar que você não é um robô. Recarregue a página e tente novamente.';
