# AcadSync on Supabase + GitHub Pages

Static frontend (HTML, CSS, JavaScript) on GitHub Pages; Supabase provides the Postgres database, sign-in and server-side rules.

## Setup
1. **Create a project** at supabase.com (free tier is fine).
2. **Run the schema:** SQL Editor > New query > paste all of `schema.sql` > Run.
3. **Email sign-in:** Authentication > Providers > Email. For quick testing turn off "Confirm email".
4. **Add your keys:** Project Settings > API. Copy the Project URL and the `anon` public key into `config.js`.
5. **Create accounts:** open the app and register. Then make your first coordinator in the SQL Editor:
   ```sql
   update profiles set role='admin' where id=(select id from auth.users where email='you@example.com');
   ```
   Optionally link lecturers to their courses:
   ```sql
   update co set lect=(select id from auth.users where email='lecturer@example.com') where code in ('MBC 201','MBC 203','MBC 204');
   ```
6. **Deploy:** push these files to the root of a GitHub repo, then Settings > Pages > Deploy from branch `main` / root. Add the Pages URL under Supabase Authentication > URL Configuration > Site URL.

## How the rules are enforced
Permissions and booking-conflict checks run in the database (row level security, triggers, an overlap constraint and admin-only functions), so they cannot be bypassed from the browser. Never put the `service_role` key in this project.
