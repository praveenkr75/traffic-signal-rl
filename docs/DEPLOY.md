# Deploy the dashboard on a server

This guide puts the whole project on a Linux server, so the link works while your own
computer is off. One container runs SUMO, the FastAPI backend and the built dashboard.

The server shows the dashboard on port 8000: `http://SERVER-IP:8000`.

---

## 1. What you need

- A Linux server (VPS) with **2 GB RAM or more** and Docker. 2 GB is enough for SUMO and
  CPU training. Torch and SUMO together use about 600 MB at rest.
- SSH access to that server (a user name, the IP and a password or key).
- About 3 GB free disk.

Free or cheap options: a small VPS from any provider (about 5 US dollars a month), or a
free tier that allows Docker images of this size.

## 2. Install Docker on the server

Connect with SSH, then:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
```

Log out and log in again, so the group change applies.

## 3. Get the code

```bash
git clone https://github.com/praveenkr75/traffic-signal-rl.git
cd traffic-signal-rl
```

## 4. Build and start

```bash
docker compose up -d --build
```

This step needs about 5 to 10 minutes: Node builds the dashboard, then Python installs
Torch and SUMO.

Check the log:

```bash
docker compose logs -f
```

Wait for `Application startup complete`. Open `http://SERVER-IP:8000`.

## 5. Keep it running

`restart: unless-stopped` in `docker-compose.yml` starts the container again after a
reboot. Data stays on the server:

| Folder | Content |
| --- | --- |
| `backend/data` | SQLite database and settings |
| `backend/models` | trained checkpoints |

Run `docker compose down` to stop it, and `docker compose up -d` to start it again.
`git pull && docker compose up -d --build` updates the running version.

## 6. Optional: a domain name and HTTPS

1. Point an `A` record of your domain to the server IP.
2. Put a reverse proxy in front of the app, for example Caddy:

```bash
sudo apt install -y caddy
sudo tee /etc/caddy/Caddyfile >/dev/null <<'EOF'
your-domain.example {
    reverse_proxy 127.0.0.1:8000
}
EOF
sudo systemctl reload caddy
```

Caddy gets a free certificate and also forwards WebSocket traffic. Without HTTPS the
dashboard still works on plain `http://SERVER-IP:8000`.

## 7. Share the link

Send `http://SERVER-IP:8000` (or your domain). Anyone with the link can press the buttons
and start real runs, so only share it with people you trust. To stop that, set a firewall
rule or a proxy password.

## 8. Check the deployment

```bash
curl -s http://SERVER-IP:8000/api/health        # backend and SUMO status
curl -s -o /dev/null -w "%{http_code}\n" http://SERVER-IP:8000/analytics   # deep link
```

The first command must show `sumo_available: true`. If it is false, SUMO is missing in the
image: run `docker compose exec dashboard sumo --version`.
