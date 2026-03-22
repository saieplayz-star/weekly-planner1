# Weekly Planner

AI-powered weekly assignment planner with Google login and cross-device sync.

---

## Deploy to Vercel (step by step)

### 1. Put the code on GitHub
1. Go to github.com, sign in
2. Click **+** → **New repository**, name it `weekly-planner`, click **Create repository**
3. Click **uploading an existing file**, drag all files from this folder in, click **Commit changes**

### 2. Create a Vercel Postgres database
1. Go to vercel.com, sign in with GitHub
2. Click **Storage** in the top nav → **Create Database** → **Postgres**
3. Name it `planner-db`, click **Create**
4. Go to the database's **Settings** tab and copy the connection string — you won't need to paste it anywhere manually, Vercel links it automatically

### 3. Set up Google OAuth
1. Go to console.cloud.google.com
2. Create a new project called `Weekly Planner`
3. Go to **APIs & Services** → **OAuth consent screen** → choose **External** → fill in app name and your email → Save
4. Go to **APIs & Services** → **Credentials** → **Create Credentials** → **OAuth client ID**
5. Choose **Web application**, name it `Weekly Planner`
6. Under **Authorized redirect URIs** add: `https://YOUR-VERCEL-URL.vercel.app/api/auth/callback/google`
7. Click **Create** — copy the **Client ID** and **Client Secret**

### 4. Deploy on Vercel
1. Go to vercel.com → **Add New → Project** → import your `weekly-planner` repo
2. Click **Environment Variables** and add all of these:

| Name | Value |
|------|-------|
| `ANTHROPIC_API_KEY` | your key from console.anthropic.com |
| `GOOGLE_CLIENT_ID` | from step 3 |
| `GOOGLE_CLIENT_SECRET` | from step 3 |
| `NEXTAUTH_SECRET` | any random string (e.g. type random letters) |
| `NEXTAUTH_URL` | https://YOUR-VERCEL-URL.vercel.app |

3. Click **Deploy**
4. Once deployed, go to your Vercel project → **Storage** tab → link your `planner-db` database

### 5. Update Google redirect URI
Go back to Google Cloud Console and update the redirect URI with your actual Vercel URL.

---

That's it! You'll have a live app at your Vercel URL that syncs across all devices.
