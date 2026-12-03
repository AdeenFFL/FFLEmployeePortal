-- Unified Ticket/Task Tracker, Phase 3 (snuggly-swinging-newt.md): broaden who a ticket task can
-- be delegated to. Before this, it.list_ticket_assignees (0037_it_site_routing.sql, reshaped by
-- 0038_it_owners_and_assignees.sql to add is_category_owner) only offered the ticket's handling
-- site's it.site_it_staff roster, or an HQ executive holding it.tickets.update -- "anyone ... who
-- has access to ... the it module" (the literal ask) wasn't covered: someone holding module:it
-- but on neither that site's team nor an HQ exec role had no way to be assigned a task even if
-- they were the right person to help.
--
-- Function REPLACED: it.list_ticket_assignees. Same 5-column shape 0038 left it in (person_id,
-- full_name, designation, site_role, is_category_owner) -- a first pass at this file wrongly
-- reverted to 0037's 4-column shape and failed live with "cannot change return type of existing
-- function" (create or replace can't change OUT params; needs a real drop first, same as 0038
-- did last time this function's shape changed). One more OR branch added, nothing else touched.

begin;

drop function it.list_ticket_assignees(uuid);

create function it.list_ticket_assignees(p_ticket_id uuid)
returns table (
  person_id uuid,
  full_name text,
  designation text,
  site_role text,
  is_category_owner boolean
)
language sql
security definer
set search_path = public
stable
as $$
  with t as (
    select handling_site_id, category_id, subcategory_id from it.tickets where id = p_ticket_id
  )
  select distinct p.id, p.full_name, p.designation,
         (select s.role from it.site_it_staff s, t
          where s.site_id = t.handling_site_id and s.person_id = p.id),
         exists (select 1 from it.category_owners o, t
                 where o.site_id = t.handling_site_id and o.person_id = p.id
                   and o.category_id in (t.category_id, t.subcategory_id))
  from persons p
  where p.status = 'Active'
    and (
      (it.is_hq_executive() and exists (
         select 1 from user_roles ur
         join role_permissions rp on rp.role_id = ur.role_id
         join permissions perm on perm.id = rp.permission_id
         where ur.person_id = p.id and perm.key = 'it.tickets.update'))
      or exists (
         select 1 from it.site_it_staff s, t
         where s.site_id = t.handling_site_id and s.person_id = p.id
           and it.can_manage_site(t.handling_site_id))
      or exists (
         select 1 from user_roles ur
         join role_permissions rp on rp.role_id = ur.role_id
         join permissions perm on perm.id = rp.permission_id
         where ur.person_id = p.id and perm.key = 'module:it')
    )
  order by 5 desc, 2;
$$;

revoke all on function it.list_ticket_assignees(uuid) from public;
grant execute on function it.list_ticket_assignees(uuid) to authenticated;

commit;
