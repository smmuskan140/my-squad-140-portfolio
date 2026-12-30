# Squad 140 yearbook

The site and backend use Node.js and JavaScript. Profiles are public; profile ownership mappings and OAuth secrets stay on the server.

## Run locally

1. Run `npm install`.
2. Copy `.env.example` to `.env`.
3. Generate a session secret with:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

4. Put the result in `SESSION_SECRET` in `.env`.
5. Create one or both OAuth apps and add the callback URL for each provider you configure:
   - `http://127.0.0.1:3000/auth/google/callback`
   - `http://127.0.0.1:3000/auth/github/callback`
6. Put each OAuth app's client ID and secret in `.env`.
7. Run `npm start` and open `http://127.0.0.1:3000`.

Google needs the `openid`, `email`, and `profile` scopes. GitHub needs `read:user` and `user:email`; accounts must have a verified email address.

Run `npm test` to verify account persistence and concurrent sign-ins.

## User account records

Every successful Google or GitHub sign-in creates or updates a private record in `users.json` inside the configured data directory (`data/users.json` locally, `/var/data/users.json` on Render). Records include the provider account ID, verified email, display name, account creation time, and last sign-in time. No passwords are stored. The file is ignored by Git and is not exposed by the public API; keep the Render persistent disk mounted at `/var/data` so records survive deploys.

## Seasonal decorations

The page uses the visitor's local date to switch between winter snow, spring petals, summer sparkles, and autumn leaves. New Year's adds fireworks and snow; listed festival dates add matching accents. Use the header decorations toggle to stop or restart effects; that preference is saved in the browser. Effects also become still for visitors who prefer reduced motion.

## Student ownership

New profiles are owned by the verified account that creates them. The server checks ownership on every profile update and delete. The public API never returns ownership emails.

Profiles created before sign-in was added need an owner mapping. After getting each student's verified sign-in email, add it privately to `data/profile-owners.json` using that student's ID from `data/students.json`:

```json
{
  "student-id-from-students.json": {
    "email": "student@example.edu"
  }
}
```

The matching student can then sign in and claim the profile. `profile-owners.json` is ignored by Git because it contains private email addresses.

## Deploy on Vercel

The Vercel deployment serves the static page and routes API and OAuth requests to a Node.js function. Persistent profile, ownership, and account data is stored in Neon Postgres.

1. Import this repository into Vercel and connect a Neon Postgres database.
2. Set `DATABASE_URL` to the Neon connection string and set `SESSION_SECRET` to a random value of at least 32 characters. Keep both in Vercel's environment settings, not in Git.
3. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and/or `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` for the providers you want to enable.
4. Deploy. Vercel supplies the public production URL automatically. Add these callback URLs to the matching OAuth applications, replacing the host with that URL:
   - `https://your-service-domain/auth/google/callback`
   - `https://your-service-domain/auth/github/callback`
5. Redeploy after changing environment variables or OAuth settings, then open the Vercel URL.

The first API request creates the database table and seeds it from the committed `data/students.json`. Private `data/profile-owners.json` and `data/users.json` files are ignored by Git and are not migrated; do not commit them. Existing profile ownership mappings need a separate secure migration if they must be preserved.

## Render alternative

The included `render.yaml` configures a Node.js web service with a persistent disk at `/var/data`. Create a Render Blueprint from this repository and add the OAuth credentials when prompted. Review Render's plan and disk costs before applying it. Render supplies the public service URL; the server uses it automatically unless `BASE_URL` is explicitly set.

Keep the Render service to one instance while using the JSON data files. Add the same OAuth callback paths shown above to the provider applications, using the Render service URL as the host.

## Image credit

`assets/red-poppies.jpg` is a public-domain photograph by George Chernilevsky, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Poppies_bouquet_2017_G1.jpg).
