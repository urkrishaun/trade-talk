alter table posts add column views int not null default 0;
create table post_views (
  post_id bigint references posts on delete cascade,
  user_id uuid references auth.users on delete cascade,
  primary key (post_id, user_id)
);
alter table post_views enable row level security;

create function add_view(p bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not can_see((select user_id from posts where id = p)) then return; end if;
  insert into post_views values (p, auth.uid()) on conflict do nothing;
  if found then update posts set views = views + 1 where id = p; end if;
end $$;
