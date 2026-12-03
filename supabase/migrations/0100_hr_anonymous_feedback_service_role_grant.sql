-- Fix: anonymous feedback chat was failing live with "permission denied for table
-- anonymous_conversations" (42501). 0012_hr_module.sql's own comment says every anonymous
-- submit/read/reply goes through app/feedback/actions.ts's service-role client (bypasses RLS by
-- design, since anon/authenticated get no direct access at all to these two tables) -- but 0012
-- only ever granted `authenticated`, never `service_role`. RLS bypass and table grants are
-- separate things in Postgres; service_role still needs an explicit grant, same as every other
-- hr.*/it.* table the admin client touches (e.g. 0028_it_assets.sql, 0080_hr_clearance_system.sql).

begin;

grant usage on schema hr to service_role;
grant select, insert, update, delete on hr.anonymous_conversations, hr.anonymous_messages
  to service_role;

commit;
