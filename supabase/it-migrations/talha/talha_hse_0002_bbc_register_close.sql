-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE Management, Module A (BBC observations), Phase 2: BBC register, BBC detail
--              page, closing by the plant HSE Manager, emails on closing, email links to the BBC.
--              HSE Admin role merged into HSE Manager (who now also manages HSE Settings).
-- Depends on:  talha_hse_0001_bbc_foundation.sql, it.notify() (javaria_it_0003).
-- Applied to live DB: NO
--
-- WHO CAN OPEN A BBC                          sees the BBC   sees who posted it
--   the observer (own BBC)                         x               x
--   HSE Manager / Officer of the plant             x               x
--   Head / DM of the plant + department            x
--   hse.bbc.all_plants (Admin)                    x
-- The photo / video follows the same rule (hse.can_view_bbc_media).
--
-- WHO CAN CLOSE: only the HSE Manager of the BBC's plant (HSE Settings) holding hse.bbc.close,
-- only an Open BBC, only with closing remarks (BRD BR-3).
--
-- Safe to undo (removes only what this file adds; submit_bbc / can_view_bbc_media go back by
-- re-running their part of talha_hse_0001):
--   drop function hse.bbc_access(uuid, uuid, uuid);
--   drop function hse.list_bbc();
--   drop function hse.get_bbc(uuid);
--   drop function hse.close_bbc(uuid, text);
--   delete from public.permissions where key = 'hse.bbc.all_plants';
--   (HSE Admin role: re-run its part of talha_hse_0001 and give it back to the people who had it.)

begin;

-- =====================================================================
-- 0. Roles: HSE Admin is merged into HSE Manager (the HSE Manager sets up HSE Settings).
--    "See BBCs of all plants" is a separate permission, for Admin only, so an HSE Manager's
--    register shows only the plants they are set for.
-- =====================================================================
insert into public.permissions (key, module, label, description) values
  ('hse.bbc.all_plants', 'hse', 'See BBCs of All Plants',
   'See the BBCs of every plant in the register (without who posted them)')
on conflict (key) do nothing;

with wanted (role_name, perm_key) as (
  values ('HSE Manager', 'hse.settings.manage'), ('Admin', 'hse.bbc.all_plants')
)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
  from wanted w
  join public.roles r       on r.name = w.role_name
  join public.permissions p on p.key  = w.perm_key
on conflict do nothing;

-- Anyone who had HSE Admin gets HSE Manager instead.
insert into public.user_roles (person_id, role_id, company_id, site_id, granted_by)
select ur.person_id, m.id, ur.company_id, ur.site_id, ur.granted_by
  from public.user_roles ur
  join public.roles a on a.id = ur.role_id and a.name = 'HSE Admin'
  join public.roles m on m.name = 'HSE Manager'
 where not exists (select 1 from public.user_roles x
                    where x.person_id = ur.person_id and x.role_id = m.id);

-- Remove HSE Admin (its grants and user links go with it). If something else still points at
-- the role, keep it and just say so.
do $$
begin
  delete from public.roles where name = 'HSE Admin';
exception when foreign_key_violation then
  raise notice 'HSE Admin is still used somewhere; it was kept. Remove it in Admin -> Roles.';
end;
$$;

-- =====================================================================
-- 1. Access level of the current user for one BBC
--    'full'    = may see the observer;  'limited' = may see the BBC, not the observer;
--    null      = may not open it.
-- =====================================================================
create or replace function hse.bbc_access(p_site_id uuid, p_department_id uuid, p_observer uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_observer = public.current_person_id() or hse.is_plant_hse(p_site_id) then 'full'
    when public.has_permission('hse.bbc.all_plants')
      or exists (select 1 from hse.contacts c
                  where c.site_id = p_site_id
                    and c.department_id = p_department_id
                    and c.role in ('dept_head', 'dept_dm')
                    and c.person_id = public.current_person_id()) then 'limited'
  end;
$$;

revoke all on function hse.bbc_access(uuid, uuid, uuid) from public, anon;
grant execute on function hse.bbc_access(uuid, uuid, uuid) to authenticated, service_role;

-- The photo / video: anyone who may open the BBC.
create or replace function hse.can_view_bbc_media(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from hse.bbc_observations b
                  where b.attachment_path = p_path
                    and hse.bbc_access(b.site_id, b.department_id, b.observer_person_id) is not null);
$$;

-- =====================================================================
-- 2. BBC register: the plants where I am HSE Manager / Officer; hse.bbc.all_plants (Admin) sees
--    all plants without the observer.
-- =====================================================================
create or replace function hse.list_bbc()
returns table (
  id                 uuid,
  bbc_number         text,
  posted_at          timestamptz,
  site_id            uuid,
  site_name          text,
  department_name    text,
  location           text,
  related_to         text,
  category           text,
  status             text,
  closed_by_observer boolean,
  closed_at          timestamptz,
  observer_name      text,
  observer_code      text,
  can_close          boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_all   boolean := public.has_permission('hse.bbc.all_plants');
  v_close boolean := public.has_permission('hse.bbc.close');
begin
  if not public.has_permission('hse.bbc.register') then
    raise exception 'You are not allowed to open the BBC register.' using errcode = '42501';
  end if;

  return query
    select b.id, b.bbc_number, b.posted_at, b.site_id, b.site_name, b.department_name,
           b.location, b.related_to, b.category, b.status, b.closed_by_observer, b.closed_at,
           case when s.hse then b.observer_name end,
           case when s.hse then b.observer_code end,
           (b.status = 'Open' and v_close and s.manager)
      from hse.bbc_observations b
      cross join lateral (
        select hse.is_plant_hse(b.site_id)        as hse,
               hse.is_plant_hse(b.site_id, false) as manager
      ) s
     where s.hse or v_all
     order by b.posted_at desc
     limit 2000;
end;
$$;

revoke all on function hse.list_bbc() from public, anon;
grant execute on function hse.list_bbc() to authenticated, service_role;

-- =====================================================================
-- 3. One BBC for the detail page (observer columns only with 'full' access)
-- =====================================================================
create or replace function hse.get_bbc(p_id uuid)
returns table (
  id                   uuid,
  bbc_number           text,
  posted_at            timestamptz,
  site_name            text,
  department_name      text,
  location             text,
  related_to           text,
  category             text,
  details              text,
  action_taken         text,
  status               text,
  closed_by_observer   boolean,
  closed_by_name       text,
  closed_at            timestamptz,
  closing_remarks      text,
  attachment_path      text,
  attachment_name      text,
  attachment_type      text,
  attachment_size      bigint,
  sees_observer        boolean,
  is_mine              boolean,
  observer_name        text,
  observer_code        text,
  observer_designation text,
  observer_department  text,
  observer_site        text,
  can_close            boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_b      hse.bbc_observations%rowtype;
  v_access text;
  v_full   boolean;
begin
  select * into v_b from hse.bbc_observations b where b.id = p_id;
  if not found then
    return;
  end if;
  v_access := hse.bbc_access(v_b.site_id, v_b.department_id, v_b.observer_person_id);
  if v_access is null then
    return;   -- the page shows "not found", so nobody learns the BBC exists
  end if;
  v_full := v_access = 'full';

  return query select
    v_b.id, v_b.bbc_number, v_b.posted_at, v_b.site_name, v_b.department_name, v_b.location,
    v_b.related_to, v_b.category, v_b.details, v_b.action_taken, v_b.status,
    v_b.closed_by_observer,
    -- "Closed by the observer" would name the observer: hide the name too.
    case when v_full or not v_b.closed_by_observer then v_b.closed_by_name end,
    v_b.closed_at, v_b.closing_remarks,
    v_b.attachment_path, v_b.attachment_name, v_b.attachment_type, v_b.attachment_size,
    v_full,
    v_b.observer_person_id = public.current_person_id(),
    case when v_full then v_b.observer_name end,
    case when v_full then v_b.observer_code end,
    case when v_full then v_b.observer_designation end,
    case when v_full then v_b.observer_department end,
    case when v_full then v_b.observer_site end,
    (v_b.status = 'Open' and public.has_permission('hse.bbc.close')
       and hse.is_plant_hse(v_b.site_id, false));
end;
$$;

revoke all on function hse.get_bbc(uuid) from public, anon;
grant execute on function hse.get_bbc(uuid) to authenticated, service_role;

-- =====================================================================
-- 4. Close a BBC (BRD BR-3) and email the same people as at posting (BRD 3.2), plus the observer
-- =====================================================================
create or replace function hse.close_bbc(p_id uuid, p_remarks text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := public.current_person_id();
  v_name    text;
  v_remarks text := btrim(coalesce(p_remarks, ''));
  v_b       hse.bbc_observations%rowtype;
  v_title   text;
  v_body    text;
  v_rcpt    record;
  v_link    text;
begin
  if v_me is null or not public.has_permission('hse.bbc.close') then
    raise exception 'You are not allowed to close a BBC.' using errcode = '42501';
  end if;
  if length(v_remarks) < 5 then
    raise exception 'Please write the closing remarks (what was done).';
  end if;
  if length(v_remarks) > 2000 then
    raise exception 'Closing remarks can be at most 2000 characters.';
  end if;

  select * into v_b from hse.bbc_observations b where b.id = p_id for update;
  if not found then
    raise exception 'This BBC was not found.';
  end if;
  if not hse.is_plant_hse(v_b.site_id, false) then
    raise exception 'Only the HSE Manager of % can close this BBC.', v_b.site_name
      using errcode = '42501';
  end if;
  if v_b.status <> 'Open' then
    raise exception 'This BBC is already closed.';
  end if;

  select p.full_name into v_name from public.persons p where p.id = v_me;

  update hse.bbc_observations
     set status = 'Closed', closed_by = v_me, closed_by_name = v_name,
         closed_at = now(), closing_remarks = v_remarks
   where id = p_id;

  v_link  := '/hse/bbc/' || v_b.id;
  v_title := format('BBC %s closed: %s', v_b.bbc_number, v_b.category);
  v_body  := format(E'%s · %s · %s\nRelated to: %s\n\n%s\n\nClosed by %s: %s',
                    v_b.site_name, v_b.department_name, v_b.location, v_b.related_to,
                    left(v_b.details, 400), coalesce(v_name, 'HSE Manager'), left(v_remarks, 600));

  for v_rcpt in
    select c.person_id, bool_or(c.role in ('hse_manager', 'hse_officer')) as sees_observer
      from hse.contacts c
     where c.site_id = v_b.site_id
       and (c.role in ('hse_manager', 'hse_officer')
            or (c.role in ('dept_head', 'dept_dm') and c.department_id = v_b.department_id))
       and c.person_id <> v_b.observer_person_id
     group by c.person_id
  loop
    perform it.notify(
      v_rcpt.person_id,
      'bbc_closed',
      v_title,
      case when v_rcpt.sees_observer
           then v_body || format(E'\n\nObserved by: %s%s', v_b.observer_name,
                                 coalesce(' (' || v_b.observer_code || ')', ''))
           else v_body end,
      v_link
    );
  end loop;

  -- The observer hears that their BBC was closed.
  perform it.notify(
    v_b.observer_person_id,
    'bbc_closed',
    format('Your BBC %s was closed', v_b.bbc_number),
    v_body,
    v_link
  );
end;
$$;

revoke all on function hse.close_bbc(uuid, text) from public, anon;
grant execute on function hse.close_bbc(uuid, text) to authenticated, service_role;

-- =====================================================================
-- 5. Posting emails now link to the BBC itself (was /hse/bbc). Same as talha_hse_0001 otherwise.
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
      '/hse/bbc/' || v_id
    );
  end loop;

  return v_id;
end;
$$;

commit;
