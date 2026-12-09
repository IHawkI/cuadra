-- =============================================================
-- Cuadra · Esquema de base de datos para Supabase
-- Ejecuta este archivo en: Supabase Dashboard → SQL Editor
-- Cada tabla está ligada a auth.users y protegida con RLS:
-- un usuario solo puede ver y modificar sus propias filas.
-- =============================================================

create extension if not exists "pgcrypto";

-- -------------------------------------------------------------
-- Actividades / materias / turnos
-- dias_permitidos: 0 = Lunes ... 6 = Domingo
-- franjas_bloqueadas: [{ "dias":[0,1], "inicio":780, "fin":840 }]  (minutos desde 00:00)
-- horarios_fijos:     [{ "dia":0, "inicio":480, "fin":600 }]        (bloques que no se mueven)
-- grupos:             [{ "profesor":"...", "sesiones":[{ "dia":null, "inicio":540, "fin":600 }] }]
--                     (varios profesores/grupos; el generador elige uno. dia null = hora fija, día flexible)
-- -------------------------------------------------------------
create table if not exists public.actividades (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre             text not null check (char_length(nombre) between 1 and 120),
  color              text not null default '#0f766e',
  duracion_min       integer not null default 60 check (duracion_min between 5 and 1440),
  sesiones           integer not null default 1 check (sesiones between 1 and 21),
  dias_permitidos    smallint[] not null default '{0,1,2,3,4}',
  franjas_bloqueadas jsonb not null default '[]'::jsonb,
  horarios_fijos     jsonb not null default '[]'::jsonb,
  grupos             jsonb not null default '[]'::jsonb,
  created_at         timestamptz not null default now()
);
-- Migración para bases creadas antes de existir la columna
alter table public.actividades add column if not exists grupos jsonb not null default '[]'::jsonb;
create index if not exists actividades_user_idx on public.actividades (user_id);

-- -------------------------------------------------------------
-- Preferencias del generador (una fila por usuario)
-- bloqueos: franjas globales sin actividades (comida, descanso...)
-- -------------------------------------------------------------
create table if not exists public.preferencias_horario (
  user_id           uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  hora_inicio       integer not null default 420,   -- 07:00
  hora_fin          integer not null default 1320,  -- 22:00
  minimizar_huecos  boolean not null default true,
  bloqueos          jsonb not null default '[]'::jsonb,
  updated_at        timestamptz not null default now()
);

-- -------------------------------------------------------------
-- Horarios generados y guardados (instantánea completa)
-- -------------------------------------------------------------
create table if not exists public.horarios_guardados (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre         text not null check (char_length(nombre) between 1 and 120),
  bloques        jsonb not null default '[]'::jsonb,
  configuracion  jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index if not exists horarios_user_idx on public.horarios_guardados (user_id, created_at desc);

-- -------------------------------------------------------------
-- Gastos
-- -------------------------------------------------------------
create table if not exists public.gastos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  monto        numeric(12,2) not null check (monto > 0),
  descripcion  text not null default '',
  categoria    text not null check (categoria in ('Comida','Transporte','Servicios','Hogar','Ocio','Salud','Otros')),
  fecha        date not null default current_date,
  tipo         text not null default 'Variable' check (tipo in ('Fijo','Variable')),
  created_at   timestamptz not null default now()
);
create index if not exists gastos_user_fecha_idx on public.gastos (user_id, fecha desc);

-- -------------------------------------------------------------
-- Presupuesto mensual (uno por usuario/mes)
-- -------------------------------------------------------------
create table if not exists public.presupuestos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  anio        integer not null check (anio between 2000 and 2100),
  mes         integer not null check (mes between 1 and 12),
  monto       numeric(12,2) not null check (monto >= 0),
  created_at  timestamptz not null default now(),
  unique (user_id, anio, mes)
);

-- =============================================================
-- Row Level Security
-- =============================================================
do $$
declare t text;
begin
  foreach t in array array['actividades','preferencias_horario','horarios_guardados','gastos','presupuestos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s_select_own" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_insert_own" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_update_own" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_delete_own" on public.%1$I', t);
    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- =============================================================
-- Permisos: los proyectos nuevos de Supabase ya no otorgan acceso
-- automático a tablas de "public". Solo usuarios autenticados;
-- RLS (arriba) limita cada fila a su dueño. "anon" no tiene acceso.
-- =============================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.actividades, public.preferencias_horario, public.horarios_guardados,
  public.gastos, public.presupuestos
to authenticated;
