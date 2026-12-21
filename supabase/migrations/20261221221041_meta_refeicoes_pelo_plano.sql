-- Refeições: a meta passa a ser o número de refeições escolhidas no hábito
-- (settings.meal_times), e cada refeição vale uma vez por dia. O app já salva
-- assim; aqui acertamos os hábitos criados antes, cuja meta foi digitada à
-- parte e pode não bater com as refeições escolhidas (ex.: meta 4 com só 3
-- refeições nunca chegava a "todas marcadas").
-- Sem refeição válida escolhida, o app mostra café da manhã, almoço e jantar:
-- a meta fica 3.

UPDATE public.user_habits h
SET daily_goal = COALESCE(NULLIF(m.planned, 0), 3)
FROM (
  SELECT u.id,
         (SELECT count(*)
            FROM jsonb_each_text(
                   CASE WHEN jsonb_typeof(u.settings -> 'meal_times') = 'object'
                        THEN u.settings -> 'meal_times' ELSE '{}'::jsonb END) AS t(meal, hhmm)
           WHERE t.meal IN ('breakfast', 'lunch', 'snack', 'dinner')
             AND t.hhmm ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') AS planned
    FROM public.user_habits u
   WHERE u.kind = 'meals'
) m
WHERE h.id = m.id
  AND h.daily_goal IS DISTINCT FROM COALESCE(NULLIF(m.planned, 0), 3);
