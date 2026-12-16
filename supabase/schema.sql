-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar de novo sem perder dados.

-- Traduções prontas, para cada letra e palavra ser traduzida uma vez só. Valem para todas as contas.
create table if not exists public.translations (
  kind text not null,
  hash text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (kind, hash)
);

-- Dados de cada conta. O e-mail e a senha ficam no Auth do Supabase.
create table if not exists public.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  spotify_client_id text,
  gemini_key text, -- criptografada pelo servidor do app
  created_at timestamptz not null default now()
);

-- Respostas (chave "k:...") e flashcards (chave "c:...") de cada conta. Valor nulo = apagado.
create table if not exists public.user_progress (
  user_id uuid not null references public.accounts (user_id) on delete cascade,
  key text not null,
  value jsonb,
  updated_at bigint not null, -- Date.now() do aparelho que mudou
  primary key (user_id, key)
);

-- Grava várias mudanças de uma vez. Entre dois aparelhos, vale a mudança mais recente.
create or replace function public.save_user_progress(owner uuid, changes jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.user_progress as p (user_id, key, value, updated_at)
  select owner, c ->> 'key', nullif(c -> 'value', 'null'::jsonb), (c ->> 'updatedAt')::bigint
  from jsonb_array_elements(changes) as c
  on conflict (user_id, key) do update
    set value = excluded.value, updated_at = excluded.updated_at
    where p.updated_at < excluded.updated_at;
$$;

-- Só o servidor do app, com a chave secreta, acessa os dados.
alter table public.translations enable row level security;
alter table public.accounts enable row level security;
alter table public.user_progress enable row level security;
revoke all on public.translations, public.accounts, public.user_progress from anon, authenticated;
revoke all on function public.save_user_progress(uuid, jsonb) from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update on public.translations, public.accounts, public.user_progress to service_role;
grant execute on function public.save_user_progress(uuid, jsonb) to service_role;

-- Faz a API do Supabase enxergar as tabelas novas na hora.
notify pgrst, 'reload schema';
