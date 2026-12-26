# Setting up Study Hub on a server

Runbook for a fresh Debian machine (written for the ThinkPad, Debian 13). It ends with the site at
`https://cahier.boussaid.me`, locked to my email by Cloudflare Access. Run every command as my normal
user (`lou`); `sudo` only where shown. Section 10 lists the traps I already fell into.

## What runs where

| Piece | What it does | How it runs |
|---|---|---|
| `build.py` | `modules/` → `dist/` (static site) | by `update.sh`, `ingest.py`, or by hand |
| Caddy | serves `dist/`, proxies `/api/*` | `caddy.service`, `127.0.0.1:8088` |
| `server.py` | answers API + upload/edit/move/delete queue | Docker container `studysite-api` (`docker-compose.yml`), `127.0.0.1:8011` → 8001 inside, read-only, uid 1000 |
| `deploy/ingest.py` | publishes uploads, edits, moves and deletes: place, build, commit, push | `studysite-ingest.path` → `.service`, as `lou` |
| `deploy/update.sh` | pulls new commits + builds; rebuilds the API container when its code changed; pushes stuck server commits | cron, every 5 min, and `studysite-push.path` |
| `deploy/studysite-push.path/.service` | runs `update.sh` right after a push from `~/apps/cahier` (watches its origin/main ref) | systemd; install: copy both to /etc/systemd/system, `systemctl enable --now studysite-push.path` |
| cloudflared | tunnel from Cloudflare to `localhost:8088` | `cloudflared.service` |
| Backup | `answers.db` → Google Drive, one copy per day of the month (up to 31) | cron, 03:00 |

Content (remakes, PDFs) lives in git. Answers live only in `data/answers.db` (never in git), so the Drive
backup is the only copy that survives losing the machine.

## 1. Packages

```bash
sudo apt update && sudo apt install -y git python3 sqlite3 caddy rclone
```

Plus Docker Engine with the compose plugin (docs.docker.com/engine/install/debian), and `sudo usermod -aG docker $USER`
so cron's `update.sh` can rebuild the API. No pip packages: everything is Python standard library.

## 2. Deploy key (read and write)

The server pushes uploads, so it needs a key with write access to this repo only.

```bash
ssh-keygen -t ed25519 -N "" -C thinkpad-studysite -f ~/.ssh/studysite_deploy && cat ~/.ssh/studysite_deploy.pub
```

GitHub → `lou-bou/cahier` → Settings → Deploy keys → Add deploy key: paste it, tick **Allow write
access**. Deploy keys can't be edited later; to change access, delete and re-add the same key.
No passphrase (`-N ""`): cron and systemd can't type one.

## 3. Clone and build

```bash
sudo mkdir -p /srv/studysite && sudo chown $USER:$USER /srv/studysite
```
```bash
GIT_SSH_COMMAND="ssh -i ~/.ssh/studysite_deploy -o IdentitiesOnly=yes" git clone git@github.com:lou-bou/cahier.git /srv/studysite
```
```bash
cd /srv/studysite && git config core.sshCommand "ssh -i ~/.ssh/studysite_deploy -o IdentitiesOnly=yes" && python3 build.py
```

The code must live in `/srv/studysite`: the ingest units, Caddyfile and cron lines use that path.

Test that pushing will work without a prompt:

```bash
git -c core.sshCommand="ssh -o BatchMode=yes -i ~/.ssh/studysite_deploy -o IdentitiesOnly=yes" push --dry-run && echo OK
```

## 4. Answers API

The API runs in Docker (`Dockerfile`, `docker-compose.yml`): `python:3.13-slim` with only `server.py`,
`add.py` and `tasks.py` baked in; `data/` is mounted read-write and `modules/` read-only; port
`127.0.0.1:8011`. It runs as uid 1000, the same user as `ingest.py`, because both write `data/`. If your
login isn't uid 1000, put `STUDYSITE_UID=…` and `STUDYSITE_GID=…` (from `id`) in a `.env` next to the
compose file.

```bash
cd /srv/studysite && docker compose up -d --build && sleep 5 && curl -s localhost:8011/api/health
```

Expect `{"ok": true}`. `docker ps` shows it `(healthy)` after ~30 s. `restart: unless-stopped` brings it
back after a reboot. Logs: `docker logs studysite-api`. Moving from another server? Restore the answers
first (section 9).

## 5. Upload worker

```bash
sudo sed "s/^User=lou/User=$USER/" deploy/studysite-ingest.service | sudo tee /etc/systemd/system/studysite-ingest.service >/dev/null
```
```bash
sudo cp deploy/studysite-ingest.path /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now studysite-ingest.path
```

`systemctl status studysite-ingest.path` should say `active (waiting)`: that's its idle state.
Logs of each upload or delete: `journalctl -u studysite-ingest -n 30 --no-pager`.

## 6. Caddy

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo systemctl restart caddy && curl -s localhost:8088/api/health && curl -s localhost:8088/ | head -3
```

Port 8088 because qBittorrent holds 8080 on the ThinkPad. If Caddy won't start, check the port:
`sudo ss -ltnp | grep :8088`. If you change the port, change it in the tunnel too.

## 7. Cloudflare Tunnel and Access

`boussaid.me` is on Cloudflare DNS (nameservers `*.ns.cloudflare.com`).

**Tunnel.** The ThinkPad already runs the locally managed tunnel `home-server`
(`/etc/cloudflared/config.yml`, which also serves `ssh.boussaid.me`). Its routes are edited in that
file, not in the dashboard. Add, above the final catch-all:

```yaml
  - hostname: cahier.boussaid.me
    service: http://localhost:8088
```
```bash
sudo cloudflared --config /etc/cloudflared/config.yml tunnel ingress validate && sudo systemctl restart cloudflared
```
```bash
cloudflared tunnel route dns <tunnel-id> cahier.boussaid.me
```

On a new server without that tunnel, it's simpler to create a dashboard-managed one: Zero Trust →
Networks → Tunnels → Create → Cloudflared, run the install command it shows, then add the public hostname
`cahier.boussaid.me` → HTTP → `localhost:8088` in the dashboard (it creates the DNS record).

**Access.** Set this up before anything else can reach the hostname: without it the site, the answers API
and the upload/delete API are public.

1. Zero Trust → Integrations → Identity providers: add **One-time PIN** if it isn't there (a blank page
   after "choose login method" means it's missing).
2. Access → Applications → Add → Self-hosted and private → **Public DNS**: subdomain `study`, domain
   `boussaid.me`, empty path (covers `/api` too).
3. Policy: Allow, Include → Emails → my address. Session duration 1 month. Turn on instant authentication.
4. Test from a phone on mobile data, in a private tab: email code, then the hub.

**Service token for Nook (Tasks).** Nook's Today and Calendar read the Tasks tab from its server, so
it needs a way through Access without the email PIN:

1. Zero Trust → Access → Service auth → Service tokens → Create: name `nook`, duration non-expiring
   (or a year, and a reminder). Copy the **Client ID** and **Client Secret** now: the secret is shown
   once. They go in Nook's `.env` as `CAHIER_ACCESS_CLIENT_ID` / `CAHIER_ACCESS_CLIENT_SECRET`.
2. Access → Applications → the `cahier.boussaid.me` app → Policies → Add: name `nook service`, Action
   **Service Auth**, Include → Service Token → `nook`. Keep the email Allow policy as it is.
3. Test from anywhere (with the real values):
   `curl -s -H "CF-Access-Client-Id: <id>" -H "CF-Access-Client-Secret: <secret>" "https://cahier.boussaid.me/api/tasks/feed?from=2026-11-20T00:00:00Z&to=2026-11-21T00:00:00Z"`
   prints a JSON list; without the headers you get Access's login page instead.

**Moving the board in from Tack (once).** On the Tack server: `cd ~/tack && make backup`, copy the newest
`backups/tack-*.db.gz` to this machine, then `docker restart studysite-api` (new tables) and
`python3 deploy/migrate_tack.py /path/to/tack-<stamp>.db.gz --dry-run`, then again without `--dry-run`.
It only reads Tack's file and can be run again safely. Do it before opening the Tasks tab, or the tab
offers to create an empty board (an empty board is set aside by the migration anyway).

## 8. Cron: auto-update and backup

**rclone remote** (once): `rclone config` → `n` → name `gdrive` → storage `drive` → empty client id/secret
→ scope `drive.file` (rclone can only see files it created) → no advanced config → **`n`** to auto
config on a headless server. It prints `rclone authorize "drive" "…"`: run that on the laptop
(`winget install Rclone.Rclone`), log in, paste the token back. Then `n` (team drive), `y`, `q`.

Test the upload once:

```bash
sqlite3 /srv/studysite/data/answers.db ".backup /home/$USER/answers-backup.db" && rclone copyto /home/$USER/answers-backup.db gdrive:study-hub-backup/answers-$(date +%d).db && rclone ls gdrive:study-hub-backup
```

Install both cron lines (keeps any other jobs, drops old copies of these):

```bash
mkdir -p ~/logs && (crontab -l 2>/dev/null | grep -v -e 'studysite' -e 'answers.db'; echo "*/5 * * * * /srv/studysite/deploy/update.sh >> \$HOME/logs/studysite-update.log 2>&1"; echo '0 3 * * * sqlite3 /srv/studysite/data/answers.db ".backup /home/'$USER'/answers-backup.db" && rclone copyto /home/'$USER'/answers-backup.db gdrive:study-hub-backup/answers-$(date +\%d).db') | crontab -
```

In a crontab `%` must be written `\%`; on the command line it must not. `crontab -l` should show each
line once. An empty `~/logs/studysite-update.log` is normal: it only logs when there was something to do.
A logrotate rule for `~/logs/*.log` (weekly, keep 4, compress, `su lou lou`) keeps it small.

**Laptop as server:** keep it awake with the lid closed:

```bash
sudo sed -i 's/^#\?HandleLidSwitch=.*/HandleLidSwitch=ignore/; s/^#\?HandleLidSwitchExternalPower=.*/HandleLidSwitchExternalPower=ignore/' /etc/systemd/logind.conf && sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

Reboot once afterwards; it also proves every service comes back on its own.

## 9. Moving to a new server

1. On the old server, if it still runs: `cd /srv/studysite && git status && git log @{u}..` must show
   nothing (no unpushed upload commits), then stop it: `cd /srv/studysite && docker compose down`.
2. Get the answers: copy `/srv/studysite/data/answers.db` straight from the old machine (best), or the
   latest backup: `rclone lsl gdrive:study-hub-backup` then
   `rclone copyto gdrive:study-hub-backup/answers-<DD>.db /srv/studysite/data/answers.db` (`DD` = day of
   the month; `lsl` shows which copy is newest).
3. Put it in place **before** starting the API (section 4), with the API stopped if it's already running.
   Check: `curl -s localhost:8011/api/summary`.
4. Point the tunnel at the new machine (move or recreate it) and stop `cloudflared` on the old one.
5. Old server: remove its deploy key from GitHub.

## 10. Things that bit me

- **Blank page through the tunnel, fine with curl.** Caddy's site address must be `http://:8088`, not
  `http://localhost:8088`: the tunnel sends `Host: cahier.boussaid.me`, and an unmatched host gets an empty
  200 from Caddy.
- **"not found" from a new API route.** `update.sh` rebuilds the container when a pull changes
  `server.py`, `add.py`, `tasks.py` or the Docker files; check `~/logs/studysite-update.log` for
  "rebuilt studysite-api". By hand: `cd /srv/studysite && docker compose up -d --build`. `ingest.py` and
  `build.py` changes need nothing: they start fresh each run.
- **Push rejected on the laptop.** The server commits uploads and deletes, so `git pull` before working in
  the repo. `add.py` does it itself.
- **Uploads stuck on "Queued…".** The watcher isn't running: `systemctl status studysite-ingest.path`.
- **Upload "push to GitHub failed".** The commit stays on the server and `update.sh` pushes it within
  5 minutes; if it keeps failing, the deploy key lost write access.
- **SSH from the laptop over the LAN** needs the laptop's public key in `~/.ssh/authorized_keys` (password
  login is off). Check the server's real address with `ip -4 addr`; `192.168.100.19` is the ThinkPad's
  Ethernet and `.79` its Wi-Fi at home.
- **Nook says Cahier "didn't answer" / "sign-in required".** The service token expired or lost its
  Service Auth policy (§7), or the container wasn't rebuilt after a pull that added the Tasks routes.
- **`curl` right after `docker compose up` prints nothing.** The API needs a few seconds to start; `sleep 5`.
- **Remakes made in the claude.ai project** must use the current `remake_template.html`. When the template's
  base styles change, re-upload it to the project, or the build warns "base styles differ".
- **Installing the app (PWA).** Android: Chrome menu → Install app. iPhone: Safari → Share → Add to Home Screen; it may need its own Access login. Every page already carries the manifest, so there's nothing to set up on the server.
- **App won't install, or the manifest shows a login page.** The manifest link must keep `crossorigin="use-credentials"`, because Cloudflare Access guards `/manifest.webmanifest` too. If it still fails, add an Access Bypass policy for that path and `/assets/icons/`.
- **Old page in the app.** Pages load from the network first; a saved copy only appears after a failure or a 3.5 s stall, so reopen once you have a connection. To test offline behaviour, use DevTools → Application → Service Workers.
- **Site too small.** The build already zooms pages to 150% on wide screens; reset the browser zoom
  (Ctrl+0) or it stacks.

## Checklist

```bash
curl -s localhost:8011/api/health; curl -s -o /dev/null -w " caddy %{http_code}\n" localhost:8088/
```
```bash
docker ps --filter name=studysite-api --format '{{.Status}}'; systemctl is-active caddy cloudflared studysite-ingest.path; crontab -l | grep -c studysite
```

Then from outside: log in at `https://cahier.boussaid.me`, save an answer on a practice page, reload
(restored), upload a PDF on Manage modules ("Live · saved to GitHub"), delete it again.
