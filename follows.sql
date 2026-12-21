alter table profiles
  add column name text not null default '' check (char_length(name) <= 40),
  add column job text not null default '' check (char_length(job) <= 40),
  add column link text not null default '' check (char_length(link) <= 100),
  add column cover text not null default '' check (char_length(cover) <= 500),
  add column joined timestamptz not null default now();

create table follows (
  follower uuid not null default auth.uid() references auth.users on delete cascade,
  following uuid not null references auth.users on delete cascade,
  primary key (follower, following),
  check (follower <> following)
);
alter table follows enable row level security;
create policy "read follows" on follows for select using (true);
create policy "follow" on follows for insert to authenticated with check (follower = auth.uid());
create policy "unfollow" on follows for delete to authenticated using (follower = auth.uid());
