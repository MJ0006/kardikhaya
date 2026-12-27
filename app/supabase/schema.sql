-- Tables, access rules, credits and the file bucket. Safe to run again.
-- Users may only read their own rows. Only the server writes, with the secret key.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  language text not null,
  topics jsonb,
  profile jsonb,
  map jsonb,
  built_from int not null default 0,
  skill_edit text,
  goal_edit text,
  weak_points jsonb,
  phone text unique,
  call_consent_at timestamptz,
  call_daily boolean not null default false,
  last_call_at timestamptz
);

create table if not exists public.answers (
  user_id uuid not null references auth.users on delete cascade,
  n int not null,
  round text not null check (round in ('basics', 'depth', 'open', 'weak', 'direction')),
  topic text,
  level int check (level between 1 and 3),
  question text not null,
  answer text,
  notes text,
  skipped boolean not null default false,
  depth int check (depth between 0 and 3),
  primary key (user_id, n)
);
-- The number of the question that this one follows up on.
alter table public.answers add column if not exists follows int;

create table if not exists public.days (
  user_id uuid not null references auth.users on delete cascade,
  day_number int not null,
  ideas jsonb,
  topic jsonb,
  resources jsonb,
  lesson jsonb,
  own_task text,
  recorded text,
  submission text,
  link text,
  files jsonb,
  evidence text,
  feedback jsonb,
  posts jsonb,
  video jsonb,
  long_video jsonb,
  checkin jsonb,
  primary key (user_id, day_number)
);

-- What was written in the other languages, so that going back to one costs nothing.
alter table public.profiles add column if not exists versions jsonb;
alter table public.days add column if not exists versions jsonb;

create table if not exists public.api_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null,
  rupees numeric not null check (rupees >= 0),
  created_at timestamptz not null default now()
);
create index if not exists api_calls_created_at on public.api_calls (created_at);

alter table public.profiles enable row level security;
alter table public.answers enable row level security;
alter table public.days enable row level security;
alter table public.api_calls enable row level security;

-- New tables start open to every role in this project, so take everything back first.
revoke all on public.profiles, public.answers, public.days, public.api_calls from anon, authenticated;
grant select on public.profiles, public.answers, public.days to authenticated;
grant select, insert, update, delete on public.profiles, public.answers, public.days, public.api_calls to service_role;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own answers" on public.answers;
create policy "read own answers" on public.answers for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own days" on public.days;
create policy "read own days" on public.days for select to authenticated using ((select auth.uid()) = user_id);

-- Records the price of one paid call, or says which limit it would break.
create or replace function public.spend(p_user uuid, p_kind text, p_rupees numeric, p_user_cap numeric, p_app_cap numeric)
returns text
language plpgsql
set search_path = ''
as $$
declare
  app_total numeric;
  user_total numeric;
begin
  -- One call at a time, so that two requests cannot both take the last credit.
  perform pg_advisory_xact_lock(1);
  select coalesce(sum(rupees), 0), coalesce(sum(rupees) filter (where user_id = p_user), 0)
    into app_total, user_total
    from public.api_calls
    where created_at > now() - interval '24 hours';
  if user_total + p_rupees > coalesce(p_user_cap, 0) then return 'user_cap'; end if;
  if app_total + p_rupees > coalesce(p_app_cap, 0) then return 'app_cap'; end if;
  insert into public.api_calls (user_id, kind, rupees) values (p_user, p_kind, p_rupees);
  return 'ok';
end;
$$;
revoke execute on function public.spend(uuid, text, numeric, numeric, numeric) from public, anon, authenticated;
grant execute on function public.spend(uuid, text, numeric, numeric, numeric) to service_role;

-- Private files. There are no user rules on purpose: the server makes one-time upload links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work', 'work', false, 10485760, array[
  'image/jpeg', 'image/png', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
