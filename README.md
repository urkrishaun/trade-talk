# TradeTalk
A social feed for traders. Plain HTML, CSS and JavaScript, no build step.

## Deploy
1. Unzip. On GitHub create a repository, choose "uploading an existing file", drag in all the files and commit.
2. On Vercel: Add New > Project > import the repository. Framework preset: Other. Deploy.

The site now runs in demo mode: posts are visible only in your own browser.

## Make it social (free Supabase project)
1. Create a project at supabase.com.
2. SQL Editor: paste schema.sql and Run.
3. Authentication > URL Configuration: set Site URL to your Vercel address.
4. Copy the Project URL and the anon/publishable key into config.js (edit it on GitHub and commit). Vercel redeploys.

Supabase's built-in email sender is very limited. Before inviting people, add your own SMTP
provider, or turn off "Confirm email" while testing.
