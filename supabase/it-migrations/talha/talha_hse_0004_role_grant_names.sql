-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE Roles & Permissions: show WHO last changed each section ("Last updated by").
--              public.persons is not readable by an HSE Manager, so names come from here.
-- Depends on:  talha_hse_0003_roles_permissions.sql.
-- Applied to live DB: NO
--
-- Safe to undo:
--   drop function hse.role_grant_names(uuid[]);

begin;

create or replace function hse.role_grant_names(p_person_ids uuid[])
returns table (person_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hse.manage_role_permissions') then
    raise exception 'You are not allowed to see this.' using errcode = '42501';
  end if;
  -- Only people who actually granted a permission: not a general name lookup.
  return query
    select p.id, p.full_name
      from public.persons p
     where p.id = any (p_person_ids)
       and exists (select 1 from public.role_permissions rp where rp.granted_by = p.id);
end;
$$;

revoke all on function hse.role_grant_names(uuid[]) from public, anon;
grant execute on function hse.role_grant_names(uuid[]) to authenticated, service_role;

commit;
