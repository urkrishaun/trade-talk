create table messages (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references auth.users on delete cascade,
  sender_name text not null default (auth.jwt()->'user_metadata'->>'name'),
  recipient uuid not null references auth.users on delete cascade,
  recipient_name text not null,
  body text not null check (char_length(body) between 1 and 1000)
);
alter table messages enable row level security;
create policy "read own messages" on messages for select to authenticated using (auth.uid() in (sender, recipient));
create policy "send messages" on messages for insert to authenticated
  with check (sender = auth.uid() and sender_name = auth.jwt()->'user_metadata'->>'name');
