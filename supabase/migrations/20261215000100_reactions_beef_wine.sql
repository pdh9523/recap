-- 반응 종류 추가: beef(🥩), wine(🍷)
alter table public.reaction_tally drop constraint reaction_tally_kind_check;
alter table public.reaction_tally add constraint reaction_tally_kind_check
  check (kind in ('heart', 'clap', 'laugh', 'fire', 'wow', 'beef', 'wine'));
insert into public.reaction_tally (kind) values ('beef'), ('wine') on conflict do nothing;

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
  if not exists (select 1 from public.sessions where status = 'live') then return; end if;
  for k, v in select key, case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric else 0 end from jsonb_each(p_counts) loop
    if k in ('heart', 'clap', 'laugh', 'fire', 'wow', 'beef', 'wine') and v >= 1 then
      insert into public.reaction_tally (kind, n) values (k, least(v, 30)::int)
      on conflict (kind) do update set n = least(public.reaction_tally.n + excluded.n, 200);
    end if;
  end loop;
end;
$$;
