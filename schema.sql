-- Run once in Supabase: SQL Editor > New query > paste > Run
create table posts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  author text not null default (auth.jwt()->'user_metadata'->>'name'),
  body text not null check (char_length(body) between 1 and 1000),
  ticker text check (char_length(ticker) <= 12),
  mood text check (mood in ('', 'bull', 'bear')),
  image text check (char_length(image) <= 500),
  created_at timestamptz not null default now()
);
create table likes (
  post_id bigint references posts on delete cascade,
  user_id uuid default auth.uid() references auth.users on delete cascade,
  primary key (post_id, user_id)
);
create table comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  author text not null default (auth.jwt()->'user_metadata'->>'name'),
  body text not null check (char_length(body) between 1 and 500)
);
alter table posts enable row level security;
alter table likes enable row level security;
alter table comments enable row level security;

create policy "read posts" on posts for select using (true);
create policy "read likes" on likes for select using (true);
create policy "read comments" on comments for select using (true);
create policy "add posts" on posts for insert to authenticated
  with check (user_id = auth.uid() and author = auth.jwt()->'user_metadata'->>'name');
create policy "add likes" on likes for insert to authenticated with check (user_id = auth.uid());
create policy "add comments" on comments for insert to authenticated
  with check (user_id = auth.uid() and author = auth.jwt()->'user_metadata'->>'name');
create policy "delete own posts" on posts for delete to authenticated using (user_id = auth.uid());
create policy "delete own likes" on likes for delete to authenticated using (user_id = auth.uid());
