create table profiles (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar text not null default '' check (char_length(avatar) <= 500)
);
alter table profiles enable row level security;
create policy "read profiles" on profiles for select using (true);
create policy "add own profile" on profiles for insert to authenticated with check (id = auth.uid());
create policy "edit own profile" on profiles for update to authenticated using (id = auth.uid());

-- allow videos up to 50 MB
update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
where id = 'photos';
