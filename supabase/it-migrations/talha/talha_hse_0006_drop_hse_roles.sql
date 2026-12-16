-- Author:      Talha
-- Branch:      it/talha
-- Feature:     HSE Permissions: roles are decided only by Administration. HSE can no longer
--              create roles or tag roles as "HSE roles"; it only switches hse.* permissions on
--              and off for roles that already exist (hse.set_role_hse_permission, unchanged).
-- Depends on:  talha_hse_0003 (run that first).
-- Applied to live DB: NO
--
-- Removes:
--   * hse.create_hse_role(text, text)   - created a role from the HSE screen
--   * hse.set_hse_role_tag(uuid, boolean) - tagged / untagged a role as HSE
--   * hse.hse_roles                     - the tag table (the screen now groups roles by their
--                                         HSE permissions instead)
-- Roles made with create_hse_role stay (they are normal roles in public.roles).
-- Also renames the hse.manage_role_permissions label / description to match the screen.
--
-- Undo: re-run sections 2 and 4 of talha_hse_0003 (table, its seed, the two functions and
-- their grants), and:
--   update public.permissions
--      set label = 'HSE Role Permissions',
--          description = 'Open HSE Roles & Permissions: choose which roles get which HSE access, create HSE roles'
--    where key = 'hse.manage_role_permissions';

begin;

drop function if exists hse.create_hse_role(text, text);
drop function if exists hse.set_hse_role_tag(uuid, boolean);
drop table if exists hse.hse_roles;

update public.permissions
   set label = 'HSE Permissions',
       description = 'Open HSE Permissions: choose which HSE access each role has (roles are made on Administration)'
 where key = 'hse.manage_role_permissions';

commit;
