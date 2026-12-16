-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar de novo sem perder dados.

-- Traduções prontas, para cada letra e palavra ser traduzida uma vez só.
create table if not exists public.translations (
  kind text not null,
  hash text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (kind, hash)
);

-- Respostas (chave "k:...") e flashcards (chave "c:..."). Valor nulo = apagado.
create table if not exists public.progress (
  key text primary key,
  value jsonb,
  updated_at bigint not null -- Date.now() do aparelho que mudou
);

-- Grava várias mudanças de uma vez. Entre dois aparelhos, vale a mudança mais recente.
create or replace function public.save_progress(changes jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.progress as p (key, value, updated_at)
  select c ->> 'key', nullif(c -> 'value', 'null'::jsonb), (c ->> 'updatedAt')::bigint
  from jsonb_array_elements(changes) as c
  on conflict (key) do update
    set value = excluded.value, updated_at = excluded.updated_at
    where p.updated_at < excluded.updated_at;
$$;

-- Só o servidor do app, com a chave secreta, acessa os dados.
alter table public.translations enable row level security;
alter table public.progress enable row level security;
revoke all on public.translations, public.progress from anon, authenticated;
revoke all on function public.save_progress(jsonb) from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update on public.translations, public.progress to service_role;
grant execute on function public.save_progress(jsonb) to service_role;
