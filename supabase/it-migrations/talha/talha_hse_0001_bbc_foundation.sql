-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE Management, Module A (BBC observations), Phase 1: schema, permissions, roles,
--              plant contacts (HSE Settings), posting a BBC with an image / video, emails on submit.
-- Depends on:  public.persons / org_units / roles / permissions / role_permissions,
--              public.has_permission(), public.current_person_id(),
--              it.next_number() (talha_it_0001), it.notify() (javaria_it_0003),
--              hr.left_clearance_of() (talha_hr_0015).
-- Applied to live DB: NO
--
-- ALSO REQUIRED, NOT DOABLE IN SQL:
--   1. Supabase -> Project Settings -> API -> Exposed schemas: add  hse
--   2. Supabase -> Storage -> Settings: upload file size limit at least 100 MB
--      (the bucket below allows 100 MB, but the project limit wins if it is lower).
--
-- WHO SEES WHAT (BRD BR-1): the observer's name / ID are seen only by the observer and by the
-- HSE Manager / HSE Officer set for the OBSERVATION plant in HSE Settings. Everyone else reads
-- BBCs only through functions that leave the observer out (Phase 2 / 3).
--
-- PERMISSIONS (x = granted)            Admin  HSE Admin  HSE Manager  HSE Officer  every role
--   hse.bbc.post        post a BBC       x        x           x            x           x
--   hse.bbc.register    BBC register     x        x           x            x
--   hse.bbc.close       close a BBC      x                     x
--   hse.dashboard.read  BBC dashboard    x        x           x            x
--   hse.settings.manage HSE Settings     x        x
-- A role only opens screens. WHICH plant someone covers is the table hse.contacts.
--
-- Safe to undo (removes only what this file adds):
--   drop schema hse cascade;
--   delete from storage.objects where bucket_id = 'hse-bbc-media';
--   delete from storage.buckets where id = 'hse-bbc-media';
--   drop policy ... (the four "hse-bbc-media ..." policies on storage.objects);
--   delete from public.role_permissions rp using public.permissions p
--    where rp.permission_id = p.id and p.key like 'hse.%';
--   delete from public.permissions where key like 'hse.%';
--   delete from public.roles where name in ('HSE Admin', 'HSE Manager', 'HSE Officer')
--      and not exists (select 1 from public.user_roles ur where ur.role_id = roles.id);

begin;

create schema if not exists hse;
grant usage on schema hse to authenticated, service_role;

-- =====================================================================
-- 1. Permissions and roles
-- =====================================================================
insert into public.permissions (key, module, label, description) values
  ('hse.bbc.post',        'hse', 'Post BBC Observations',
   'Post a BBC observation (unsafe behaviour, unsafe condition or near miss) and see your own'),
  ('hse.bbc.register',    'hse', 'View BBC Register',
   'Open the BBC register of the plants you are set for in HSE Settings'),
  ('hse.bbc.close',       'hse', 'Close BBC Observations',
   'Close an Open BBC of a plant where you are the HSE Manager'),
  ('hse.dashboard.read',  'hse', 'View BBC Dashboard',
   'Open the BBC dashboard (counts only, no observer details)'),
  ('hse.settings.manage', 'hse', 'Manage HSE Settings',
   'Set the HSE Manager and HSE Officer of each plant, and the Head and DM of each department')
on conflict (key) do nothing;

insert into public.roles (name, description, is_system_role) values
  ('HSE Admin',   'Sets up HSE: plant HSE Managers / Officers and department Heads / DMs', false),
  ('HSE Manager', 'Plant HSE Manager: BBC register and closing (the plant is set in HSE Settings)', false),
  ('HSE Officer', 'Plant HSE Officer: BBC register (the plant is set in HSE Settings)', false)
on conflict (name) do nothing;

with wanted (role_name, perm_key) as (
  values
    ('Admin', 'hse.bbc.register'), ('Admin', 'hse.bbc.close'),
    ('Admin', 'hse.dashboard.read'), ('Admin', 'hse.settings.manage'),
    ('HSE Admin', 'hse.bbc.register'), ('HSE Admin', 'hse.dashboard.read'),
    ('HSE Admin', 'hse.settings.manage'),
    ('HSE Manager', 'hse.bbc.register'), ('HSE Manager', 'hse.bbc.close'),
    ('HSE Manager', 'hse.dashboard.read'),
    ('HSE Officer', 'hse.bbc.register'), ('HSE Officer', 'hse.dashboard.read')
)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
  from wanted w
  join public.roles r       on r.name = w.role_name
  join public.permissions p on p.key  = w.perm_key
on conflict do nothing;

-- Any employee can post (BRD A.1): every role gets hse.bbc.post.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
  from public.roles r
 cross join public.permissions p
 where p.key = 'hse.bbc.post'
on conflict do nothing;

-- =====================================================================
-- 2. Contacts per plant (HSE Settings)
--    hse_manager / hse_officer: per plant (no department).
--    dept_head / dept_dm:       per plant + department.
-- =====================================================================
create table hse.contacts (
  id            uuid primary key default gen_random_uuid(),
  role          text not null check (role in ('hse_manager', 'hse_officer', 'dept_head', 'dept_dm')),
  site_id       uuid not null references public.org_units (id) on delete cascade,
  department_id uuid references public.org_units (id) on delete cascade,
  person_id     uuid not null references public.persons (id) on delete cascade,
  created_by    uuid references public.persons (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint contacts_department_matches_role
    check ((role in ('hse_manager', 'hse_officer')) = (department_id is null)),
  constraint contacts_unique unique nulls not distinct (role, site_id, department_id, person_id)
);

create index idx_hse_contacts_person on hse.contacts (person_id);
create index idx_hse_contacts_site   on hse.contacts (site_id, role);

alter table hse.contacts enable row level security;
revoke all on hse.contacts from anon, authenticated;
grant select, insert, update, delete on hse.contacts to service_role;
-- No policies: read and written only through the functions below.

-- Is the current user the HSE Manager (or, with p_officer_too, the HSE Officer) of this plant?
create or replace function hse.is_plant_hse(p_site_id uuid, p_officer_too boolean default true)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from hse.contacts c
     where c.site_id = p_site_id
       and c.person_id = public.current_person_id()
       and (c.role = 'hse_manager' or (p_officer_too and c.role = 'hse_officer'))
  );
$$;

revoke all on function hse.is_plant_hse(uuid, boolean) from public, anon;
grant execute on function hse.is_plant_hse(uuid, boolean) to authenticated, service_role;

-- =====================================================================
-- 3. BBC observations
-- =====================================================================
create table hse.bbc_observations (
  id                      uuid primary key default gen_random_uuid(),
  bbc_number              text not null unique,
  posted_at               timestamptz not null default now(),   -- set by the system (BR-4)

  -- The observer, copied from the profile at posting (BR-1: only the observer and the plant's
  -- HSE Manager / Officer may read these).
  observer_person_id      uuid not null references public.persons (id),
  observer_name           text not null,
  observer_code           text,
  observer_designation    text,
  observer_department_id  uuid references public.org_units (id),
  observer_department     text,
  observer_site_id        uuid references public.org_units (id),
  observer_site           text,

  -- Where and what (BRD A.6.3).
  site_id                 uuid not null references public.org_units (id),   -- observation plant
  site_name               text not null,
  department_id           uuid not null references public.org_units (id),   -- observation department
  department_name         text not null,
  location                text not null check (length(btrim(location)) between 2 and 200),
  related_to              text not null check (related_to in
                            ('Safety', 'Health', 'Environment', 'Quality / Food Safety', 'Others')),
  category                text not null check (category in
                            ('Unsafe Behaviour', 'Unsafe Condition', 'Near Miss')),
  details                 text not null check (length(btrim(details)) between 5 and 4000),
  action_taken            text check (action_taken is null or length(action_taken) <= 2000),

  status                  text not null default 'Open' check (status in ('Open', 'Closed')),
  closed_by_observer      boolean not null default false,
  closed_by               uuid references public.persons (id) on delete set null,
  closed_by_name          text,
  closed_at               timestamptz,
  closing_remarks         text,

  -- The image or video (bucket hse-bbc-media, folder = the observer's person id).
  attachment_path         text not null unique,
  attachment_name         text,
  attachment_type         text,
  attachment_size         bigint,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  -- BR-5: the observer may submit Closed only with the action they took.
  constraint bbc_closed_by_observer_needs_action
    check (not closed_by_observer or (action_taken is not null and length(btrim(action_taken)) > 0))
);

create index idx_bbc_site_status on hse.bbc_observations (site_id, status, posted_at desc);
create index idx_bbc_observer    on hse.bbc_observations (observer_person_id, posted_at desc);
create index idx_bbc_department  on hse.bbc_observations (department_id);

create trigger trg_bbc_updated_at
  before update on hse.bbc_observations
  for each row execute function public.set_updated_at();

alter table hse.bbc_observations enable row level security;
revoke all on hse.bbc_observations from anon, authenticated;
grant select on hse.bbc_observations to authenticated;
grant select, insert, update, delete on hse.bbc_observations to service_role;

-- Direct reads: the observer's own posts only. The register and dashboard (Phase 2 / 3) read
-- through security definer functions, so observer columns never reach anyone else.
create policy "bbc readable by the observer"
  on hse.bbc_observations for select to authenticated
  using (observer_person_id = public.current_person_id());

-- =====================================================================
-- 4. Storage for the image / video (private, 100 MB)
--    Path: <observer person id>/<random>.<ext>. The browser uploads straight to storage.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hse-bbc-media', 'hse-bbc-media', false, 104857600, array['image/*', 'video/*'])
on conflict (id) do nothing;

create policy "hse-bbc-media upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'hse-bbc-media'
    and (storage.foldername(name))[1] = public.current_person_id()::text
    and public.has_permission('hse.bbc.post')
  );

-- Security definer: the BBC table's own RLS shows each person only their own rows, so the plant
-- check must look past it.
create or replace function hse.can_view_bbc_media(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from hse.bbc_observations b
                  where b.attachment_path = p_path
                    and hse.is_plant_hse(b.site_id));
$$;

revoke all on function hse.can_view_bbc_media(text) from public, anon;
grant execute on function hse.can_view_bbc_media(text) to authenticated, service_role;

create policy "hse-bbc-media read own or plant HSE"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'hse-bbc-media'
    and (
      (storage.foldername(name))[1] = public.current_person_id()::text
      or hse.can_view_bbc_media(name)
    )
  );

-- An upload that was never posted (form left half way) can be removed by its owner.
create policy "hse-bbc-media delete own unposted"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'hse-bbc-media'
    and (storage.foldername(name))[1] = public.current_person_id()::text
    and not exists (select 1 from hse.bbc_observations b
                     where b.attachment_path = storage.objects.name)
  );

-- =====================================================================
-- 5. Lookups for the form (persons / org_units are not readable by employees)
-- =====================================================================

-- Active plants (sites) and departments.
create or replace function hse.list_units()
returns table (id uuid, name text, type text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.has_permission('hse.bbc.post') or public.has_permission('hse.settings.manage')) then
    raise exception 'You are not allowed to use HSE.' using errcode = '42501';
  end if;
  return query
    select u.id, u.name, u.type
      from public.org_units u
     where u.is_active and u.type in ('Site', 'Department')
     order by u.type, u.name;
end;
$$;

-- The signed-in employee's own details, shown (not typed) on the New BBC form.
create or replace function hse.my_observer_profile()
returns table (
  person_id       uuid,
  full_name       text,
  employee_code   text,
  designation     text,
  department_id   uuid,
  department_name text,
  site_id         uuid,
  site_name       text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.employee_code, p.designation,
         p.department_id, d.name, p.site_id, s.name
    from public.persons p
    left join public.org_units d on d.id = p.department_id
    left join public.org_units s on s.id = p.site_id
   where p.id = public.current_person_id();
$$;

revoke all on function hse.list_units()          from public, anon;
revoke all on function hse.my_observer_profile() from public, anon;
grant execute on function hse.list_units()          to authenticated, service_role;
grant execute on function hse.my_observer_profile() to authenticated, service_role;

-- =====================================================================
-- 6. Post a BBC (BR-4, BR-5, BR-6)
-- =====================================================================
create or replace function hse.submit_bbc(
  p_site_id         uuid,
  p_department_id   uuid,
  p_location        text,
  p_related_to      text,
  p_category        text,
  p_details         text,
  p_action_taken    text,
  p_status          text,
  p_attachment_path text,
  p_attachment_name text,
  p_attachment_type text,
  p_attachment_size bigint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me       uuid := public.current_person_id();
  v_observer record;
  v_site     text;
  v_dept     text;
  v_action   text := nullif(btrim(coalesce(p_action_taken, '')), '');
  v_closed   boolean := p_status = 'Closed';
  v_id       uuid;
  v_number   text;
  v_title    text;
  v_body     text;
  v_rcpt     record;
begin
  if v_me is null or not public.has_permission('hse.bbc.post') then
    raise exception 'You are not allowed to post a BBC.' using errcode = '42501';
  end if;
  if p_status not in ('Open', 'Closed') then
    raise exception 'Please choose Open or Closed.';
  end if;
  if v_closed and v_action is null then
    raise exception 'To submit it as Closed, write the action you took.';
  end if;

  select u.name into v_site from public.org_units u
   where u.id = p_site_id and u.type = 'Site' and u.is_active;
  if v_site is null then
    raise exception 'Please choose the plant.';
  end if;
  select u.name into v_dept from public.org_units u
   where u.id = p_department_id and u.type = 'Department' and u.is_active;
  if v_dept is null then
    raise exception 'Please choose the department.';
  end if;

  -- The file must be the observer's own upload, in this bucket, and not used by another BBC.
  if p_attachment_path is null
     or split_part(p_attachment_path, '/', 1) <> v_me::text
     or not exists (select 1 from storage.objects o
                     where o.bucket_id = 'hse-bbc-media' and o.name = p_attachment_path) then
    raise exception 'Please upload a photo or video first.';
  end if;
  if exists (select 1 from hse.bbc_observations b where b.attachment_path = p_attachment_path) then
    raise exception 'This file is already attached to another BBC. Please upload it again.';
  end if;

  select p.full_name, p.employee_code, p.designation, p.department_id, d.name as dept_name,
         p.site_id, s.name as site_name
    into v_observer
    from public.persons p
    left join public.org_units d on d.id = p.department_id
    left join public.org_units s on s.id = p.site_id
   where p.id = v_me;

  v_number := it.next_number('BBC');

  insert into hse.bbc_observations (
    bbc_number, observer_person_id, observer_name, observer_code, observer_designation,
    observer_department_id, observer_department, observer_site_id, observer_site,
    site_id, site_name, department_id, department_name,
    location, related_to, category, details, action_taken,
    status, closed_by_observer, closed_by, closed_by_name, closed_at,
    attachment_path, attachment_name, attachment_type, attachment_size
  ) values (
    v_number, v_me, v_observer.full_name, v_observer.employee_code, v_observer.designation,
    v_observer.department_id, v_observer.dept_name, v_observer.site_id, v_observer.site_name,
    p_site_id, v_site, p_department_id, v_dept,
    btrim(coalesce(p_location, '')), p_related_to, p_category, btrim(coalesce(p_details, '')), v_action,
    p_status, v_closed, case when v_closed then v_me end,
    case when v_closed then v_observer.full_name end, case when v_closed then now() end,
    p_attachment_path, left(p_attachment_name, 200), left(p_attachment_type, 100), p_attachment_size
  )
  returning id into v_id;

  -- Emails + bell (BR-6). HSE Manager / Officer of the observation plant see who posted it;
  -- the department Head / DM do not (BR-1). One message per person.
  v_title := format('New BBC %s: %s%s', v_number, p_category,
                    case when v_closed then ' (closed by the observer)' else '' end);
  v_body  := format(E'%s · %s · %s\nRelated to: %s\n\n%s%s',
                    v_site, v_dept, btrim(p_location), p_related_to,
                    left(btrim(p_details), 600),
                    case when v_action is not null then E'\n\nAction taken: ' || left(v_action, 400) else '' end);

  for v_rcpt in
    select c.person_id, bool_or(c.role in ('hse_manager', 'hse_officer')) as sees_observer
      from hse.contacts c
     where c.site_id = p_site_id
       and (c.role in ('hse_manager', 'hse_officer')
            or (c.role in ('dept_head', 'dept_dm') and c.department_id = p_department_id))
     group by c.person_id
  loop
    perform it.notify(
      v_rcpt.person_id,
      'bbc_submitted',
      v_title,
      case when v_rcpt.sees_observer
           then v_body || format(E'\n\nObserved by: %s%s', v_observer.full_name,
                                 coalesce(' (' || v_observer.employee_code || ')', ''))
           else v_body end,
      '/hse/bbc'
    );
  end loop;

  return v_id;
end;
$$;

revoke all on function hse.submit_bbc(uuid, uuid, text, text, text, text, text, text, text, text, text, bigint)
  from public, anon;
grant execute on function hse.submit_bbc(uuid, uuid, text, text, text, text, text, text, text, text, text, bigint)
  to authenticated, service_role;

-- =====================================================================
-- 7. HSE Settings: who is HSE Manager / Officer per plant, Head / DM per plant + department
-- =====================================================================
create or replace function hse.list_contacts()
returns table (
  id              uuid,
  role            text,
  site_id         uuid,
  site_name       text,
  department_id   uuid,
  department_name text,
  person_id       uuid,
  full_name       text,
  employee_code   text,
  designation     text,
  person_status   text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to see HSE Settings.' using errcode = '42501';
  end if;
  return query
    select c.id, c.role, c.site_id, s.name, c.department_id, d.name,
           c.person_id, p.full_name, p.employee_code, p.designation, p.status
      from hse.contacts c
      join public.org_units s on s.id = c.site_id
      left join public.org_units d on d.id = c.department_id
      join public.persons p on p.id = c.person_id
     order by s.name, d.name nulls first, c.role, p.full_name;
end;
$$;

create or replace function hse.search_people(p_query text, p_limit integer default 20)
returns table (person_id uuid, full_name text, employee_code text, designation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to search people.' using errcode = '42501';
  end if;
  if length(v_q) < 2 then
    return;
  end if;
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');

  return query
    select p.id, p.full_name, p.employee_code, p.designation
      from public.persons p
     where p.person_type = 'employee'
       and p.status = 'Active'
       and hr.left_clearance_of(p.id) is null
       and (p.full_name ilike '%' || v_q || '%' or p.employee_code ilike '%' || v_q || '%')
     order by p.full_name
     limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

create or replace function hse.add_contact(
  p_role          text,
  p_site_id       uuid,
  p_department_id uuid,
  p_person_id     uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to change HSE Settings.' using errcode = '42501';
  end if;
  if p_role not in ('hse_manager', 'hse_officer', 'dept_head', 'dept_dm') then
    raise exception 'Unknown role.';
  end if;
  if not exists (select 1 from public.org_units u
                  where u.id = p_site_id and u.type = 'Site' and u.is_active) then
    raise exception 'Please choose an active plant.';
  end if;
  if p_role in ('dept_head', 'dept_dm') then
    if not exists (select 1 from public.org_units u
                    where u.id = p_department_id and u.type = 'Department' and u.is_active) then
      raise exception 'Please choose an active department.';
    end if;
  elsif p_department_id is not null then
    raise exception 'HSE Manager and HSE Officer are set per plant, without a department.';
  end if;
  if not exists (select 1 from public.persons p
                  where p.id = p_person_id and p.person_type = 'employee' and p.status = 'Active') then
    raise exception 'Please choose an active employee.';
  end if;

  insert into hse.contacts (role, site_id, department_id, person_id, created_by)
  values (p_role, p_site_id,
          case when p_role in ('dept_head', 'dept_dm') then p_department_id end,
          p_person_id, public.current_person_id())
  on conflict on constraint contacts_unique do nothing;
  if not found then
    raise exception 'This person is already set here.';
  end if;
end;
$$;

create or replace function hse.remove_contact(p_contact_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hse.settings.manage') then
    raise exception 'You are not allowed to change HSE Settings.' using errcode = '42501';
  end if;
  delete from hse.contacts where id = p_contact_id;
  if not found then
    raise exception 'Already removed.';
  end if;
end;
$$;

revoke all on function hse.list_contacts()                        from public, anon;
revoke all on function hse.search_people(text, integer)           from public, anon;
revoke all on function hse.add_contact(text, uuid, uuid, uuid)    from public, anon;
revoke all on function hse.remove_contact(uuid)                   from public, anon;
grant execute on function hse.list_contacts()                     to authenticated, service_role;
grant execute on function hse.search_people(text, integer)        to authenticated, service_role;
grant execute on function hse.add_contact(text, uuid, uuid, uuid) to authenticated, service_role;
grant execute on function hse.remove_contact(uuid)                to authenticated, service_role;

commit;
