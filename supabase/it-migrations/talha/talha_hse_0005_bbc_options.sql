-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE BBC: the "Related to" and "Category" lists can be added to and removed from
--              in HSE Settings (they were fixed in the code and in a CHECK on the table).
-- Depends on:  talha_hse_0001 .. talha_hse_0004 (run those first).
-- Applied to live DB: NO
--
-- How it works:
--   * hse.bbc_options holds both lists (kind = 'related_to' | 'category'), with a colour (used
--     for category tags), an order and is_active. Seeded with today's 5 + 3 options.
--   * "Removing" an option sets is_active = false: it disappears from the New BBC form, but old
--     BBCs keep their text and still show fine. Adding the same name again brings it back.
--   * The old CHECKs on bbc_observations.related_to / category are dropped; instead a trigger
--     makes sure a NEW or CHANGED value is an active option. Existing rows are untouched.
--   * Changes need hse.settings.manage (same people as the HSE Settings page).
--
-- Safe to undo (only while every BBC still uses one of the original 5 + 3 names):
--   drop trigger bbc_options_check on hse.bbc_observations;
--   drop function hse.bbc_check_options();
--   drop function hse.add_bbc_option(text, text, text);
--   drop function hse.set_bbc_option_active(uuid, boolean);
--   drop function hse.move_bbc_option(uuid, integer);
--   drop function hse.set_bbc_option_colour(uuid, text);
--   drop table hse.bbc_options;
--   alter table hse.bbc_observations
--     add constraint bbc_observations_related_to_check check (related_to in
--       ('Safety', 'Health', 'Environment', 'Quality / Food Safety', 'Others')),
--     add constraint bbc_observations_category_check check (category in
--       ('Unsafe Behaviour', 'Unsafe Condition', 'Near Miss'));

begin;

-- 1. The lists.
create table hse.bbc_options (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('related_to', 'category')),
  name        text not null check (name = btrim(name) and length(name) between 2 and 60),
  colour      text not null default 'slate' check (colour in
                ('slate', 'amber', 'orange', 'red', 'rose', 'violet', 'sky', 'emerald', 'teal')),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.persons (id) on delete set null,
  constraint bbc_options_unique unique (kind, name)
);

alter table hse.bbc_options enable row level security;

-- Everyone signed in may read the lists (the New BBC form needs them); changes only through the
-- functions below.
create policy "bbc options readable" on hse.bbc_options
  for select to authenticated using (true);

grant select on hse.bbc_options to authenticated;
grant select, insert, update, delete on hse.bbc_options to service_role;

insert into hse.bbc_options (kind, name, colour, sort_order) values
  ('related_to', 'Safety',                'slate',  1),
  ('related_to', 'Health',                'slate',  2),
  ('related_to', 'Environment',           'slate',  3),
  ('related_to', 'Quality / Food Safety', 'slate',  4),
  ('related_to', 'Others',                'slate',  5),
  ('category',   'Unsafe Behaviour',      'amber',  1),
  ('category',   'Unsafe Condition',      'orange', 2),
  ('category',   'Near Miss',             'red',    3);

-- 2. Drop the fixed CHECKs on related_to and category (found by what they check, whatever
--    their names are).
do $$
declare
  r record;
begin
  for r in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'hse.bbc_observations'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) ~ '\m(related_to|category)\M'
  loop
    execute format('alter table hse.bbc_observations drop constraint %I', r.conname);
  end loop;
end;
$$;

-- 3. A new or changed BBC must use active options.
create or replace function hse.bbc_check_options()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.related_to is distinct from old.related_to)
     and not exists (select 1 from hse.bbc_options o
                      where o.kind = 'related_to' and o.name = new.related_to and o.is_active) then
    raise exception 'Please choose what it is related to from the list.' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.category is distinct from old.category)
     and not exists (select 1 from hse.bbc_options o
                      where o.kind = 'category' and o.name = new.category and o.is_active) then
    raise exception 'Please choose a category from the list.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger bbc_options_check
  before insert or update of related_to, category on hse.bbc_observations
  for each row execute function hse.bbc_check_options();

-- 4. Managing the lists (HSE Settings).
create or replace function hse.add_bbc_option(p_kind text, p_name text, p_colour text default 'slate')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_id   uuid;
  v_on   boolean;
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to change HSE Settings.' using errcode = '42501';
  end if;
  if p_kind not in ('related_to', 'category') then
    raise exception 'Unknown list.';
  end if;
  if length(v_name) not between 2 and 60 then
    raise exception 'The name must be 2 to 60 characters.';
  end if;
  if coalesce(p_colour, 'slate') not in
     ('slate', 'amber', 'orange', 'red', 'rose', 'violet', 'sky', 'emerald', 'teal') then
    raise exception 'Unknown colour.';
  end if;

  -- Same name (any capitals) already there: bring it back if it was removed.
  select o.id, o.is_active into v_id, v_on
    from hse.bbc_options o
   where o.kind = p_kind and lower(o.name) = lower(v_name);
  if v_id is not null then
    if v_on then
      raise exception '"%" is already in the list.', v_name;
    end if;
    update hse.bbc_options
       set is_active = true,
           colour = coalesce(p_colour, colour),
           sort_order = (select coalesce(max(sort_order), 0) + 1
                           from hse.bbc_options where kind = p_kind)
     where id = v_id;
    return v_id;
  end if;

  insert into hse.bbc_options (kind, name, colour, sort_order, created_by)
  values (p_kind, v_name, coalesce(p_colour, 'slate'),
          (select coalesce(max(sort_order), 0) + 1 from hse.bbc_options where kind = p_kind),
          public.current_person_id())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function hse.set_bbc_option_active(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to change HSE Settings.' using errcode = '42501';
  end if;
  select kind into v_kind from hse.bbc_options where id = p_id;
  if v_kind is null then
    raise exception 'This option no longer exists.';
  end if;
  if not p_active and (select count(*) from hse.bbc_options
                        where kind = v_kind and is_active and id <> p_id) = 0 then
    raise exception 'Keep at least one option in the list.';
  end if;
  update hse.bbc_options set is_active = p_active where id = p_id;
end;
$$;

-- p_direction: -1 = up, 1 = down (swaps with the next active option of the same list).
create or replace function hse.move_bbc_option(p_id uuid, p_direction integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind  text;
  v_order integer;
  v_other uuid;
  v_other_order integer;
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to change HSE Settings.' using errcode = '42501';
  end if;
  select kind, sort_order into v_kind, v_order from hse.bbc_options where id = p_id;
  if v_kind is null then
    raise exception 'This option no longer exists.';
  end if;

  if p_direction < 0 then
    select id, sort_order into v_other, v_other_order from hse.bbc_options
     where kind = v_kind and is_active and id <> p_id
       and (sort_order, name) < (v_order, (select name from hse.bbc_options where id = p_id))
     order by sort_order desc, name desc limit 1;
  else
    select id, sort_order into v_other, v_other_order from hse.bbc_options
     where kind = v_kind and is_active and id <> p_id
       and (sort_order, name) > (v_order, (select name from hse.bbc_options where id = p_id))
     order by sort_order, name limit 1;
  end if;
  if v_other is null then
    return; -- already first / last
  end if;

  -- Swap; if both had the same number, push the moved one past the other.
  if v_other_order = v_order then
    v_other_order := v_order + sign(p_direction)::integer;
  end if;
  update hse.bbc_options set sort_order = v_order where id = v_other;
  update hse.bbc_options set sort_order = v_other_order where id = p_id;
end;
$$;

create or replace function hse.set_bbc_option_colour(p_id uuid, p_colour text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to change HSE Settings.' using errcode = '42501';
  end if;
  if p_colour not in ('slate', 'amber', 'orange', 'red', 'rose', 'violet', 'sky', 'emerald', 'teal') then
    raise exception 'Unknown colour.';
  end if;
  update hse.bbc_options set colour = p_colour where id = p_id;
  if not found then
    raise exception 'This option no longer exists.';
  end if;
end;
$$;

revoke all on function hse.bbc_check_options()                     from public, anon, authenticated;
revoke all on function hse.add_bbc_option(text, text, text)        from public, anon;
revoke all on function hse.set_bbc_option_active(uuid, boolean)    from public, anon;
revoke all on function hse.move_bbc_option(uuid, integer)          from public, anon;
revoke all on function hse.set_bbc_option_colour(uuid, text)       from public, anon;
grant execute on function hse.add_bbc_option(text, text, text)     to authenticated, service_role;
grant execute on function hse.set_bbc_option_active(uuid, boolean) to authenticated, service_role;
grant execute on function hse.move_bbc_option(uuid, integer)       to authenticated, service_role;
grant execute on function hse.set_bbc_option_colour(uuid, text)    to authenticated, service_role;

commit;
