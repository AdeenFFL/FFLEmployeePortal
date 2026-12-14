-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE Management: its own Roles & Permissions screen (/hse/admin/roles), like IT's
--              (0040_it_roles) and HR's. Changes ONLY hse.* permissions.
-- Depends on:  talha_hse_0001, talha_hse_0002 (run those first).
-- Applied to live DB: NO
--
-- Why: public.role_permissions is writable only by full admins. An HSE Manager should be able to
-- decide which roles get which HSE access without the portal-wide admin override, so:
--   * hse.set_role_hse_permission() grants / revokes ONLY permissions whose module is 'hse'
--     and key starts 'hse.' — nothing else in the portal — with an audit-log row.
--   * hse.hse_roles tags which roles are HSE roles, so the screen lists them first; every other
--     role is still reachable there (every role holds hse.bbc.post) under "Other roles".
--   * hse.create_hse_role() creates a role and tags it as HSE in one step.
-- Putting people INTO roles stays on Administration -> User Management.
--
-- Safe to undo:
--   drop function hse.set_role_hse_permission(uuid, uuid, boolean);
--   drop function hse.create_hse_role(text, text);
--   drop function hse.set_hse_role_tag(uuid, boolean);
--   drop function hse.notify_role_access_changed(uuid, text);
--   drop table hse.hse_roles;
--   delete from public.role_permissions rp using public.permissions p
--    where rp.permission_id = p.id and p.key = 'hse.manage_role_permissions';
--   delete from public.permissions where key = 'hse.manage_role_permissions';

begin;

-- =====================================================================
-- 1. The permission to open this screen: Admin and HSE Manager
-- =====================================================================
insert into public.permissions (key, module, label, description) values
  ('hse.manage_role_permissions', 'hse', 'HSE Role Permissions',
   'Open HSE Roles & Permissions: choose which roles get which HSE access, create HSE roles')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
  from public.roles r
  join public.permissions p on p.key = 'hse.manage_role_permissions'
 where r.name in ('Admin', 'HSE Manager')
on conflict do nothing;

-- =====================================================================
-- 2. Which roles are HSE roles (listed first on the screen)
-- =====================================================================
create table hse.hse_roles (
  role_id    uuid primary key references public.roles (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references public.persons (id) on delete set null
);

alter table hse.hse_roles enable row level security;
revoke all on hse.hse_roles from anon, authenticated;
grant select on hse.hse_roles to authenticated;
grant select, insert, update, delete on hse.hse_roles to service_role;

create policy "hse_roles readable by authenticated"
  on hse.hse_roles for select to authenticated using (true);

insert into hse.hse_roles (role_id)
select id from public.roles where name in ('HSE Manager', 'HSE Officer')
on conflict (role_id) do nothing;

-- =====================================================================
-- 3. Switch one HSE permission on / off for one role
-- =====================================================================
create or replace function hse.set_role_hse_permission(
  p_role_id       uuid,
  p_permission_id uuid,
  p_granted       boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perm      public.permissions%rowtype;
  v_role_name text;
  v_actor     uuid := public.current_person_id();
begin
  if not public.has_permission('hse.manage_role_permissions') then
    raise exception 'You are not allowed to change HSE permissions.' using errcode = '42501';
  end if;

  select * into v_perm from public.permissions where id = p_permission_id;
  if not found or v_perm.module <> 'hse' or v_perm.key not like 'hse.%' then
    raise exception 'Only HSE permissions can be changed here.';
  end if;

  select name into v_role_name from public.roles where id = p_role_id;
  if v_role_name is null then
    raise exception 'Role not found.';
  end if;

  if p_granted then
    insert into public.role_permissions (role_id, permission_id, granted_by)
    values (p_role_id, p_permission_id, v_actor)
    on conflict (role_id, permission_id) do nothing;
  else
    -- Never leave HSE without anyone who can manage its permissions.
    if v_perm.key = 'hse.manage_role_permissions' and not exists (
      select 1 from public.role_permissions
       where permission_id = p_permission_id and role_id <> p_role_id
    ) then
      raise exception 'Cannot turn off HSE Role Permissions for %: it is the last role that has it.',
        v_role_name;
    end if;
    delete from public.role_permissions
     where role_id = p_role_id and permission_id = p_permission_id;
  end if;

  insert into public.audit_log (actor_id, actor_label, module, action, details)
  values (
    v_actor,
    coalesce((select full_name from public.persons where id = v_actor), 'Unknown'),
    'hse',
    'MODIFIED',
    format('Changed ''%s'' HSE permissions: %s %s',
           v_role_name, coalesce(v_perm.label, v_perm.key),
           case when p_granted then 'enabled' else 'disabled' end)
  );
end;
$$;

-- =====================================================================
-- 4. Create an HSE role / mark an existing role as HSE
-- =====================================================================
create or replace function hse.create_hse_role(p_name text, p_description text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_id uuid;
  v_actor   uuid := public.current_person_id();
  v_name    text := btrim(coalesce(p_name, ''));
begin
  if not public.has_permission('hse.manage_role_permissions') then
    raise exception 'You are not allowed to create HSE roles.' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'Please write the role name.';
  end if;
  if length(v_name) > 80 then
    raise exception 'The role name can be at most 80 characters.';
  end if;
  if exists (select 1 from public.roles where lower(name) = lower(v_name)) then
    raise exception 'A role called "%" already exists.', v_name;
  end if;

  insert into public.roles (name, description, is_system_role)
  values (v_name, nullif(btrim(coalesce(p_description, '')), ''), false)
  returning id into v_role_id;

  insert into hse.hse_roles (role_id, created_by) values (v_role_id, v_actor);

  insert into public.audit_log (actor_id, actor_label, module, action, details)
  values (v_actor, coalesce((select full_name from public.persons where id = v_actor), 'Unknown'),
          'hse', 'CREATED', format('Created HSE role ''%s''', v_name));
  return v_role_id;
end;
$$;

-- Tag / untag an existing role as an HSE role. Does not change any permissions.
create or replace function hse.set_hse_role_tag(p_role_id uuid, p_is_hse boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hse.manage_role_permissions') then
    raise exception 'You are not allowed to change HSE roles.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.roles where id = p_role_id) then
    raise exception 'Role not found.';
  end if;
  if p_is_hse then
    insert into hse.hse_roles (role_id, created_by) values (p_role_id, public.current_person_id())
    on conflict (role_id) do nothing;
  else
    delete from hse.hse_roles where role_id = p_role_id;
  end if;
end;
$$;

-- =====================================================================
-- 5. Tell everyone holding the role that its HSE access changed. Same as
--    public.notify_role_access_changed (0074), which only accepts HR / IT / Admin callers.
-- =====================================================================
create or replace function hse.notify_role_access_changed(p_role_id uuid, p_summary text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role   text;
  v_person uuid;
  v_count  integer := 0;
begin
  if not public.has_permission('hse.manage_role_permissions') then
    raise exception 'You are not allowed to change HSE permissions.' using errcode = '42501';
  end if;
  select name into v_role from public.roles where id = p_role_id;
  if v_role is null then
    raise exception 'Role not found.';
  end if;

  for v_person in select distinct ur.person_id from public.user_roles ur where ur.role_id = p_role_id loop
    perform it.notify(v_person, 'access_changed', 'Your access has changed',
      left(format('Your role %s was updated: %s', v_role, p_summary), 500), '/');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function hse.notify_role_access_changed(uuid, text) from public, anon;
grant execute on function hse.notify_role_access_changed(uuid, text) to authenticated, service_role;

revoke all on function hse.set_role_hse_permission(uuid, uuid, boolean) from public, anon;
revoke all on function hse.create_hse_role(text, text)                  from public, anon;
revoke all on function hse.set_hse_role_tag(uuid, boolean)              from public, anon;
grant execute on function hse.set_role_hse_permission(uuid, uuid, boolean) to authenticated, service_role;
grant execute on function hse.create_hse_role(text, text)                  to authenticated, service_role;
grant execute on function hse.set_hse_role_tag(uuid, boolean)              to authenticated, service_role;

commit;
