-- Execute em um projeto Supabase novo. Todas as tabelas do app exigem autenticação e RLS.
create extension if not exists pgcrypto;

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  relationship text not null default 'Pessoa acompanhada',
  birth_date date,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table if not exists public.medications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 160),
  form text not null check (form in ('comprimido','capsula','gota','ml','injetavel')),
  dosage text not null,
  units_per_dose numeric(12,3) not null default 1 check (units_per_dose > 0),
  initial_stock numeric(12,3) not null default 0 check (initial_stock >= 0),
  low_stock_threshold numeric(12,3) not null default 5 check (low_stock_threshold >= 0),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (patient_id, owner_id) references public.patients(id, owner_id) on delete cascade
);

create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null,
  medication_id uuid not null,
  pattern text not null check (pattern in ('daily','every_days','interval_hours','once')),
  start_date date not null,
  end_date date,
  times text[] not null default '{}',
  every_days integer check (every_days between 2 and 365),
  interval_hours integer check (interval_hours between 1 and 720),
  first_at timestamptz,
  timezone text not null default 'America/Sao_Paulo',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (patient_id, owner_id) references public.patients(id, owner_id) on delete cascade,
  foreign key (medication_id, owner_id) references public.medications(id, owner_id) on delete cascade,
  check (end_date is null or end_date >= start_date)
);

create table if not exists public.dose_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null,
  medication_id uuid not null,
  schedule_id uuid not null,
  scheduled_at timestamptz not null,
  status text not null check (status in ('taken','skipped')),
  recorded_at timestamptz not null default now(),
  units_used numeric(12,3) not null default 0 check (units_used >= 0),
  note text,
  unique (schedule_id, scheduled_at),
  foreign key (patient_id, owner_id) references public.patients(id, owner_id) on delete cascade,
  foreign key (medication_id, owner_id) references public.medications(id, owner_id) on delete cascade,
  foreign key (schedule_id, owner_id) references public.schedules(id, owner_id) on delete cascade
);

create table if not exists public.stock_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null,
  quantity numeric(12,3) not null check (quantity > 0),
  recorded_at timestamptz not null default now(),
  note text,
  foreign key (medication_id, owner_id) references public.medications(id, owner_id) on delete cascade
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null,
  starts_at timestamptz not null,
  title text not null,
  specialty text,
  location text,
  notes text,
  created_at timestamptz not null default now(),
  foreign key (patient_id, owner_id) references public.patients(id, owner_id) on delete cascade
);

create table if not exists public.health_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null,
  kind text not null check (kind in ('symptom','pressure','weight','glucose','menstruation')),
  occurred_at timestamptz not null,
  description text,
  value numeric(12,2),
  value_secondary numeric(12,2),
  created_at timestamptz not null default now(),
  foreign key (patient_id, owner_id) references public.patients(id, owner_id) on delete cascade
);

create index if not exists idx_patients_owner on public.patients(owner_id);
create index if not exists idx_medications_owner_patient on public.medications(owner_id, patient_id);
create index if not exists idx_schedules_owner_patient on public.schedules(owner_id, patient_id);
create index if not exists idx_logs_owner_patient_date on public.dose_logs(owner_id, patient_id, scheduled_at desc);
create index if not exists idx_stock_owner_med on public.stock_entries(owner_id, medication_id);
create index if not exists idx_appointments_owner_date on public.appointments(owner_id, starts_at);
create index if not exists idx_health_owner_patient_date on public.health_entries(owner_id, patient_id, occurred_at desc);

alter table public.patients enable row level security;
alter table public.medications enable row level security;
alter table public.schedules enable row level security;
alter table public.dose_logs enable row level security;
alter table public.stock_entries enable row level security;
alter table public.appointments enable row level security;
alter table public.health_entries enable row level security;

grant select, insert, update, delete on public.patients, public.medications, public.schedules,
  public.dose_logs, public.stock_entries, public.appointments, public.health_entries to authenticated;

-- Idempotente para uma base nova: as políticas têm nomes estáveis.
do $$
declare t text;
begin
  foreach t in array array['patients','medications','schedules','dose_logs','stock_entries','appointments','health_entries'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = owner_id)', t || '_delete_own', t);
  end loop;
end $$;
