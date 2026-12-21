alter table profiles
  add column location text not null default '' check (char_length(location) <= 40),
  add column birthday date,
  add column note text not null default '' check (char_length(note) <= 60);
alter table messages add column created_at timestamptz not null default now();
