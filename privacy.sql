alter table profiles add column private boolean not null default false;
alter table follows add column accepted boolean not null default true;

create function set_follow_state() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.accepted := not coalesce((select private from profiles where id = new.following), false);
  return new;
end $$;
create trigger follow_state before insert on follows for each row execute function set_follow_state();

revoke update on follows from authenticated;
grant update (accepted) on follows to authenticated;
create policy "accept requests" on follows for update to authenticated using (following = auth.uid());
drop policy "unfollow" on follows;
create policy "unfollow" on follows for delete to authenticated using (auth.uid() in (follower, following));

create function can_see(owner uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(owner = auth.uid(), false)
    or not coalesce((select private from profiles where id = owner), false)
    or exists (select 1 from follows where follower = auth.uid() and following = owner and accepted)
$$;
drop policy "read posts" on posts;
create policy "read posts" on posts for select using (can_see(user_id));
drop policy "read likes" on likes;
create policy "read likes" on likes for select using (exists (select 1 from posts where posts.id = post_id));
drop policy "read comments" on comments;
create policy "read comments" on comments for select using (exists (select 1 from posts where posts.id = post_id));
