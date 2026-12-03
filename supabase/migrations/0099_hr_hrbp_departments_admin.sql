-- HR feedback round (fix/fizza1): there was no screen to assign HRBPs to departments, and
-- managing that assignment was silently bundled into hr.anonymous_feedback.update (0017's own
-- comment: "update = reply, and manage who's an HRBP for a department") — a role granted "can
-- reply to anonymous feedback" also got "can reassign every department's HRBP" with no way to
-- split the two. Explicit ask: don't gate this on a role named "HRBP" (there is no such role
-- check anywhere in this app — see lib/auth/require-permission.ts), gate it on its own permission
-- instead, same as everything else.
--
-- hr.hrbp_departments itself already existed (0012) with sensible RLS; this just gives it its own
-- permission and the lookup/mutation functions a management screen needs (persons and org_units
-- are both admin-only under their own RLS — see clearance-signers' functions for the precedent).

begin;

insert into permissions (key, module, label, description) values
  ('hr.hrbp.manage', 'hr', 'Assign HRBPs to Departments',
   'Assign or remove who is the HRBP (HR Business Partner) for each department')
on conflict (key) do nothing;

-- Carry forward: whoever already holds hr.anonymous_feedback.update could already manage these
-- assignments (just not through a screen) — don't silently take that away by splitting the key.
insert into role_permissions (role_id, permission_id, granted_by)
select distinct rp.role_id, np.id, null::uuid
from role_permissions rp
join permissions p on p.id = rp.permission_id
join permissions np on np.key = 'hr.hrbp.manage'
where p.key = 'hr.anonymous_feedback.update'
on conflict do nothing;

drop policy "hrbp_departments hr read own, admin manage" on hr.hrbp_departments;
create policy "hrbp_departments hr read own, admin manage" on hr.hrbp_departments
  for select to authenticated using (
    person_id = current_person_id() or has_permission('hr.hrbp.manage')
  );

drop policy "hrbp_departments admin write" on hr.hrbp_departments;
create policy "hrbp_departments admin write" on hr.hrbp_departments
  for insert to authenticated with check (has_permission('hr.hrbp.manage'));

drop policy "hrbp_departments admin delete" on hr.hrbp_departments;
create policy "hrbp_departments admin delete" on hr.hrbp_departments
  for delete to authenticated using (has_permission('hr.hrbp.manage'));

-- The departments that can take an HRBP (org_units is admin-only under its own RLS).
create function hr.hrbp_list_departments()
returns table (id uuid, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hr.hrbp.manage') then
    raise exception 'You are not allowed to see this.' using errcode = '42501';
  end if;

  return query
    select o.id, o.name
      from public.org_units o
     where o.type = 'Department' and o.is_active
     order by o.name;
end;
$$;

revoke all on function hr.hrbp_list_departments() from public, anon;
grant execute on function hr.hrbp_list_departments() to authenticated, service_role;

-- Current assignments, with the names the screen needs (persons is admin-only under its own RLS).
create function hr.hrbp_list_assignments()
returns table (
  person_id      uuid,
  full_name      text,
  employee_code  text,
  designation    text,
  department_id  uuid,
  department_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hr.hrbp.manage') then
    raise exception 'You are not allowed to see this.' using errcode = '42501';
  end if;

  return query
    select hd.person_id, p.full_name, p.employee_code, p.designation,
           hd.department_org_unit_id, o.name
      from hr.hrbp_departments hd
      join public.persons p on p.id = hd.person_id
      join public.org_units o on o.id = hd.department_org_unit_id
     order by o.name, p.full_name;
end;
$$;

revoke all on function hr.hrbp_list_assignments() from public, anon;
grant execute on function hr.hrbp_list_assignments() to authenticated, service_role;

-- Assign picker: active employees only, same shape as hr.clearance_search_people.
create function hr.hrbp_search_people(p_query text, p_limit integer default 20)
returns table (
  person_id      uuid,
  full_name      text,
  employee_code  text,
  designation    text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if not public.has_permission('hr.hrbp.manage') then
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
       and (p.full_name ilike '%' || v_q || '%'
            or p.employee_code ilike '%' || v_q || '%')
     order by p.full_name
     limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

revoke all on function hr.hrbp_search_people(text, integer) from public, anon;
grant execute on function hr.hrbp_search_people(text, integer) to authenticated, service_role;

create function hr.assign_hrbp(p_person_id uuid, p_department_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hr.hrbp.manage') then
    raise exception 'You are not allowed to assign HRBPs.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_units where id = p_department_id and type = 'Department') then
    raise exception 'Not a department.';
  end if;
  if not exists (select 1 from public.persons where id = p_person_id and status = 'Active') then
    raise exception 'That person is not an active employee.';
  end if;

  insert into hr.hrbp_departments (person_id, department_org_unit_id)
  values (p_person_id, p_department_id)
  on conflict (person_id, department_org_unit_id) do nothing;
end;
$$;

revoke all on function hr.assign_hrbp(uuid, uuid) from public, anon;
grant execute on function hr.assign_hrbp(uuid, uuid) to authenticated, service_role;

create function hr.remove_hrbp(p_person_id uuid, p_department_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('hr.hrbp.manage') then
    raise exception 'You are not allowed to remove HRBPs.' using errcode = '42501';
  end if;

  delete from hr.hrbp_departments
   where person_id = p_person_id and department_org_unit_id = p_department_id;
end;
$$;

revoke all on function hr.remove_hrbp(uuid, uuid) from public, anon;
grant execute on function hr.remove_hrbp(uuid, uuid) to authenticated, service_role;

commit;
