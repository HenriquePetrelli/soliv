import { useEffect, useState } from 'react';
import { localDateString } from '@/lib/habits';

/**
 * O dia de hoje ("YYYY-MM-DD") no fuso do aparelho, que muda sozinho à
 * meia-noite: com o app aberto, em até 1 minuto; em segundo plano, ao voltar.
 */
export const useLocalToday = (): string => {
  const [today, setToday] = useState(() => localDateString());

  useEffect(() => {
    const check = () => setToday(localDateString());
    const timer = window.setInterval(check, 60_000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return today;
};
