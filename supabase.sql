-- =========================================================
-- MIS BOBINAS — base de datos en Supabase
-- Copia TODO esto en Supabase → SQL Editor → New query → Run.
--
-- Crea una tabla con UNA fila por usuario, donde se guardan
-- todas sus bobinas y pedidos (en formato JSON).
-- =========================================================

create table if not exists public.datos_app (
  -- Quién es el dueño de la fila (el usuario que ha iniciado sesión)
  user_id     uuid primary key default auth.uid()
              references auth.users (id) on delete cascade,
  bobinas     jsonb not null default '{}'::jsonb,
  pedidos     jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);

-- RLS (Row Level Security) = reglas de seguridad por fila.
-- Con esto activado, NADIE puede leer ni cambiar nada salvo
-- lo que permitan las reglas de abajo.
alter table public.datos_app enable row level security;

-- Cada usuario solo puede ver, crear y cambiar SU fila
create policy "Ver mis datos" on public.datos_app
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Crear mis datos" on public.datos_app
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Cambiar mis datos" on public.datos_app
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Permiso para que la web (con sesión iniciada) pueda usar la tabla.
-- Los visitantes sin sesión ("anon") no tienen ningún permiso.
grant select, insert, update on public.datos_app to authenticated;
revoke all on public.datos_app from anon;
