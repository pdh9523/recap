-- 진행 대본(notes)은 어드민만 읽을 수 있어야 한다.
-- RLS는 행 단위라 컬럼을 가릴 수 없으므로, anon에게는 notes를 뺀 컬럼만 SELECT 권한을 준다.
revoke select on public.slides from anon;
grant select (id, recap_id, position, type, content) on public.slides to anon;
