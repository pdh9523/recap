-- 어드민 목록 (1명이지만 RLS에서 판별하기 위해 테이블로 관리)
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create table public.recaps (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.slides (
  id uuid primary key default gen_random_uuid(),
  recap_id uuid not null references public.recaps(id) on delete cascade,
  position integer not null,
  type text not null,
  content jsonb not null default '{}'::jsonb,
  notes text not null default '',
  unique (recap_id, position) deferrable initially deferred
);
create index slides_recap_id_idx on public.slides(recap_id, position);

create type public.session_status as enum ('waiting', 'live', 'paused', 'ended');

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  recap_id uuid not null references public.recaps(id) on delete restrict,
  status public.session_status not null default 'waiting',
  current_slide_index integer not null default 0,
  current_step integer not null default 0,
  version integer not null default 0,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 동시에 진행 중인(ended가 아닌) 세션은 1개만 허용
create unique index sessions_single_active_idx
  on public.sessions ((true))
  where status <> 'ended';

-- 변경 시 version 증가 + updated_at 갱신
create or replace function public.bump_session_version()
returns trigger
language plpgsql
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger sessions_bump_version
before update on public.sessions
for each row execute function public.bump_session_version();

-- RLS
alter table public.admins enable row level security;
alter table public.recaps enable row level security;
alter table public.slides enable row level security;
alter table public.sessions enable row level security;

-- sessions: 누구나 읽기, 쓰기는 정책 없음 (service_role 전용)
create policy "sessions are readable by everyone"
  on public.sessions for select using (true);

-- recaps/slides: 어드민만 전체 권한
create policy "admin manages recaps"
  on public.recaps for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manages slides"
  on public.slides for all using (public.is_admin()) with check (public.is_admin());

-- viewer는 진행 중인 세션의 슬라이드만 읽기 가능
create policy "viewers read slides of active session"
  on public.slides for select using (
    exists (
      select 1 from public.sessions s
      where s.recap_id = slides.recap_id and s.status <> 'ended'
    )
  );
create policy "viewers read recap of active session"
  on public.recaps for select using (
    exists (
      select 1 from public.sessions s
      where s.recap_id = recaps.id and s.status <> 'ended'
    )
  );

-- Realtime: sessions 변경 사항 전송
alter publication supabase_realtime add table public.sessions;
