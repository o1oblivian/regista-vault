-- Table privileges for signed-in users.
--
-- Row level security only filters rows for a role that is allowed to touch the table at all. New Supabase projects
-- do not hand `authenticated` access to tables created in SQL, so without these grants every request fails with
-- "permission denied for table ..." before a policy is even looked at. The policies in 0003 still decide which
-- rows each person can reach. `anon` (not signed in) is given nothing on purpose.

grant usage on schema public to authenticated;

grant select, insert, update, delete on public.workspaces        to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.assets            to authenticated;
grant select, insert, update, delete on public.documents         to authenticated;
grant select, insert, update, delete on public.maintenance_logs  to authenticated;

-- The membership helpers are used inside the policies, so signed-in users must be able to run them.
grant execute on function public.is_workspace_member(uuid)  to authenticated;
grant execute on function public.is_workspace_owner(uuid)   to authenticated;
grant execute on function public.workspace_of_path(text)    to authenticated;
