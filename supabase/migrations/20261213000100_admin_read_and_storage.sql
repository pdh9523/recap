-- 로그인한 사용자는 자기 admins 행만 읽을 수 있다 (어드민 여부 확인용)
create policy "users read own admin row"
  on public.admins for select using (user_id = auth.uid());

-- 슬라이드 이미지 버킷: 공개 읽기, 업로드/삭제는 어드민만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slide-images', 'slide-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "admin uploads slide images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'slide-images' and public.is_admin());
create policy "admin updates slide images"
  on storage.objects for update to authenticated
  using (bucket_id = 'slide-images' and public.is_admin());
create policy "admin deletes slide images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'slide-images' and public.is_admin());
