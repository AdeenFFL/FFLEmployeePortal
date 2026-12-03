-- HR Employees directory (UI feedback round, fix/fizza1): a read-only list of every employee,
-- linked to the IT onboarding request that brought them in (if any) by person_id.
--
-- persons has RLS "select own or admin" (0008) — fine for the signed-in person's own profile, but
-- an HR Manager role (module:hr, not core.full_access) can't select every row directly. Same
-- shape as it.search_people() / hr.clearance_search_employees(): a SECURITY DEFINER function that
-- checks the permission itself and returns only what the screen needs, rather than widening the
-- underlying table's RLS.

begin;

create or replace function public.hr_list_employees()
returns table (
  id                     uuid,
  full_name              text,
  employee_code          text,
  designation            text,
  department_id          uuid,
  department_name        text,
  site_id                uuid,
  site_name              text,
  employment_type        text,
  date_of_joining        date,
  status                 text,
  personal_email         text,
  phone                  text,
  onboarding_request_id  uuid,
  onboarding_number      text,
  onboarding_status      text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('module:hr') then
    raise exception 'You are not allowed to see this.' using errcode = '42501';
  end if;

  return query
    select p.id, p.full_name, p.employee_code, p.designation,
           p.department_id, d.name, p.site_id, s.name,
           p.employment_type::text, p.date_of_joining, p.status::text,
           p.personal_email, p.phone,
           o.id, o.request_number, o.status::text
      from public.persons p
      left join public.org_units d on d.id = p.department_id
      left join public.org_units s on s.id = p.site_id
      left join it.onboarding_offboarding o
        on o.person_id = p.id and o.kind = 'Onboarding'
     where p.person_type = 'employee'
     order by p.full_name;
end;
$$;

revoke all on function public.hr_list_employees() from public, anon;
grant execute on function public.hr_list_employees() to authenticated, service_role;

commit;
