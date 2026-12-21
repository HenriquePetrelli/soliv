-- O nome alterado em "Alterar dados da conta" (e no perfil do psicólogo) só
-- ia para profiles; o login (user_metadata.full_name), que a barra lateral e
-- o topo usam, ficava com o nome antigo. O app agora grava nos dois; aqui
-- acertamos as contas que já tinham ficado diferentes.

UPDATE auth.users u
SET raw_user_meta_data = COALESCE(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', p.full_name)
FROM public.profiles p
WHERE p.user_id = u.id
  AND nullif(trim(p.full_name), '') IS NOT NULL
  AND (u.raw_user_meta_data ->> 'full_name') IS DISTINCT FROM p.full_name;
