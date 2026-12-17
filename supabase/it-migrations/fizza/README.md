# Fizza — staged migrations

Every database migration for Fizza's development work (branch `fizza/dev` and branches made from
it) is kept here and nowhere else. Adeen copies them into the main sequence in
`supabase/migrations/` when he merges.

## Rules

- **Only this folder.** Never add Fizza's migration files to `supabase/migrations/` or to another
  developer's folder.
- **Never run automatically.** Nothing here is run by a script or `supabase db push`. Fizza copies
  each file into the Supabase SQL Editor and runs it herself.
- **One shared database.** Running a file changes live data for every module. Back up or snapshot
  before any file that drops or alters a column.

## File naming

`fizza_<module>_<NNNN>_<short_description>.sql`, numbered per module, for example
`fizza_hr_0001_feedback_status_labels.sql`. The number gives the order of Fizza's own files only;
it is not the final portal-wide number.

## Required header in every file

```sql
-- Author:      Fizza
-- Branch:      fizza/dev
-- Feature:     <what this supports>
-- Depends on:  <other files that must have run first, incl. other developers'>
-- Applied to live DB: NO | YES (YYYY-MM-DD, by Fizza)
```

Once Fizza confirms a file ran successfully in the SQL Editor, its header is changed to
`Applied to live DB: YES (YYYY-MM-DD, by Fizza)`, using the date she confirmed it.
