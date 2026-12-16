-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE Permissions: someone who is not a full Admin (e.g. an HSE Manager) can change
--              the HSE permissions of OTHER roles only:
--                * not the Admin role (any role holding core.full_access), and
--                * not a role they hold themselves (so they cannot give themselves more access).
--              A full Admin (public.is_admin) can still change every role.
-- Depends on:  talha_hse_0003 (and 0006 if you ran it; this file does not need it).
-- Applied to live DB: NO
--
-- Adds hse.locked_roles() (which roles the signed-in person may not change, and why; the screen
-- hides the Admin role and shows their own roles read-only) and puts the same check into
-- hse.set_role_hse_permission.
--
-- Undo: drop function hse.locked_roles(); then re-run section 3 of talha_hse_0003
-- (hse.set_role_hse_permission without the check).

begin;

-- Roles the signed-in person may not change on HSE Permissions. Empty for a full Admin.
-- reason: 'admin' = the role has full access; 'own' = the person holds this role.
create or replace function hse.locked_roles()
returns table (role_id uuid, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
         case when exists (select 1
                             from public.role_permissions rp
                             join public.permissions p on p.id = rp.permission_id
                            where rp.role_id = r.id and p.key = 'core.full_access')
              then 'admin' else 'own' end
    from public.roles r
   where not public.is_admin(auth.uid())
     and (exists (select 1
                    from public.role_permissions rp
                    join public.permissions p on p.id = rp.permission_id
                   where rp.role_id = r.id and p.key = 'core.full_access')
          or exists (select 1
                       from public.user_roles ur
                      where ur.role_id = r.id
                        and ur.person_id = public.current_person_id()));
$$;

-- Same as talha_hse_0003, plus the check on which roles may be changed.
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
  v_lock      text;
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

  select l.reason into v_lock from hse.locked_roles() l where l.role_id = p_role_id;
  if v_lock = 'admin' then
    raise exception 'Only an Admin can change the % role.', v_role_name using errcode = '42501';
  elsif v_lock = 'own' then
    raise exception 'You cannot change your own role (%). Ask an Admin.', v_role_name
      using errcode = '42501';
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

revoke all on function hse.locked_roles() from public, anon;
grant execute on function hse.locked_roles() to authenticated, service_role;

commit;
