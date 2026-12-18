-- Profile photo: the image lives in one private S3 bucket (key avatars/<owner_id>.webp);
-- the profile only records which version exists (0 = none), which also busts caches.
alter table public.profiles add column avatar_version integer not null default 0 check (avatar_version >= 0);

grant select (avatar_version) on public.profiles to anon;
grant update (avatar_version) on public.profiles to authenticated;
