-- 반응(이모티콘). 무료 플랜의 Realtime 한도(초당 100건, 1건 = 수신자 수만큼 계산)를 지키기 위해
-- 시청자는 Realtime이 아니라 RPC로 카운터만 올리고, 서버가 1초마다 합계를 한 번만 브로드캐스트한다.
-- → 반응이 아무리 많아도 브로드캐스트는 초당 1건(×접속자 수)으로 고정된다.
create extension if not exists pg_cron with schema pg_catalog;

create table public.reaction_tally (
  kind text primary key check (kind in ('heart', 'clap', 'laugh', 'fire', 'wow')),
  n integer not null default 0
);
alter table public.reaction_tally enable row level security; -- 정책 없음: 아래 함수로만 접근

-- p_counts 예: {"heart": 3, "fire": 1}. 시청자당 초당 1회 호출을 가정한다.
create or replace function public.add_reactions(p_counts jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  k text;
  v numeric;
begin
  if jsonb_typeof(p_counts) <> 'object' then return; end if;
  -- 상영 중일 때만 집계한다
  if not exists (select 1 from public.sessions where status = 'live') then return; end if;
  for k, v in select key, case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric else 0 end from jsonb_each(p_counts) loop
    if k in ('heart', 'clap', 'laugh', 'fire', 'wow') and v >= 1 then
      insert into public.reaction_tally (kind, n) values (k, least(v, 30)::int)
      on conflict (kind) do update set n = least(public.reaction_tally.n + excluded.n, 200);
    end if;
  end loop;
end;
$$;

create or replace function public.flush_reactions()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  payload jsonb;
begin
  with cur as (select kind, n from public.reaction_tally where n > 0 for update),
       z as (update public.reaction_tally t set n = 0 from cur where t.kind = cur.kind returning cur.kind, cur.n)
  select jsonb_object_agg(kind, n) into payload from z;
  if payload is not null then
    perform realtime.send(jsonb_build_object('counts', payload), 'tick', 'reactions', false);
  end if;
end;
$$;

revoke all on function public.add_reactions(jsonb) from public;
revoke all on function public.flush_reactions() from public;
grant execute on function public.add_reactions(jsonb) to anon, authenticated;

insert into public.reaction_tally (kind) values ('heart'), ('clap'), ('laugh'), ('fire'), ('wow') on conflict do nothing;

select cron.schedule('flush-reactions', '1 seconds', 'select public.flush_reactions()');
