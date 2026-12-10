# Institut Sport — React + Express + SQLite

Frontend: React + Vite + React Router. Backend: Express + **SQLite** (`better-sqlite3`).
Supabase doly aýryldy: auth (bcrypt + httpOnly cookie), RLS düzgünleri (`server/query.ts`), realtime (SSE).

## Başlatmak (development)

```bash
npm install
cp .env.example .env   # islege görä
npm run dev            # API http://localhost:3001  +  web http://localhost:5173
```

Baza `data/institut.db` faýlynda awtomatiki döreýär (`server/schema.sql`).
Ilkinji hasaba alynan ulanyjy awtomatiki **admin** bolýar (ýa-da `ADMIN_USERNAME`/`ADMIN_PASSWORD` bilen).

## Önümçilik

```bash
npm run build
npm start              # Express hem API, hem-de dist/ frontend-i bir port bilen berýär (3001)
```

HTTPS arkasynda `COOKIE_SECURE=true` goýuň. Ätiýaçlyk üçin `data/institut.db` faýlyny göçürmek ýeterlik
(WAL ulanylýar, `-wal`/`-shm` faýllary hem bolup biler; ätiýaçlykdan öň serwer duruzylsa has howpsuz).

## Gurluş

- `server/schema.sql` — tablisalar, indekslar, `updated_at` triggerleri, başlangyç meýdançalar
- `server/auth.ts` — signup/login/logout/me
- `server/admin.ts` — admin: ulanyjy döretmek/pozmak
- `server/query.ts` — `/api/db` umumy sorag API-sy + rol/eýelik düzgünleri
- `src/lib/db.ts` — frontend-de `db.from("table").select()...` (Supabase-e meňzeş)


## Täze mümkinçilikler: Media we Admin baza dolandyryşy

- **Media kitaphanasy:** surat (PNG/JPG/WEBP/GIF) we wideo (MP4/WEBM/MOV) faýllaryny drag-and-drop ýa-da faýl saýlamak arkaly ýükläp bolýar. Her faýl üçin iň ýokary ölçeg 250 MB.
- **Komanda logotipi:** täze komanda döredilende PNG/JPG logotipi süýräp goýmak ýa-da saýlamak bolýar.
- **Baza dolandyryşy:** admin panelinde esasy maglumat tablisalarynyň ýazgy sany görünýär; bir ýa-da birnäçe tablisa saýlanyp, ähli ýazgylary pozup bolýar. Ulanyjy hasaplary, rollar we ulgam sazlamalary bilkastlaýyn goragda saklanýar.
- Ýüklenen faýllar `uploads/` bukjasynda, media maglumatlary SQLite `media_assets` tablisasynda saklanýar. `uploads/` we `data/` bukjalaryny ätiýaçlyk nusgasyna goşuň.

## Ubuntu Server 24.04-de gurnamak

Taslama katalogy: `/var/www/sport`. DNS: `sportportal.edu`; serwer IP-leri: `10.20.7.17` we `10.20.8.17`.

1. ZIP-i `/var/www/sport` içine çykaryň we eýeçiligini beriň:
   ```bash
   sudo mkdir -p /var/www/sport
   sudo chown -R $USER:$USER /var/www/sport
   cd /var/www/sport
   ```
2. Node.js 22.12+ (ýa-da 24.x) we npm gurnalan bolmaly. Internet bar kompýuterde paketleri gurnap, soňra taslamany serwere geçiriň; serwer offline bolsa `node_modules` bukjasyny şol bir Ubuntu/CPU arhitekturasynda taýýarlamak gerek.
3. Baglylyklary gurnaň we build ediň:
   ```bash
   npm install
   npm run build
   ```
4. `.env` dörediň:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Ilkinji admin üçin güýçli parol belläň:
   ```env
   PORT=3001
   DATABASE_PATH=data/institut.db
   COOKIE_SECURE=false
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=GÜÝÇLI_PAROLYŇYZY_BU ÝERE ÝAZYŇ
   ADMIN_FULL_NAME=Administrator
   ```
   HTTPS sazlanandan soň `COOKIE_SECURE=true` ediň. Admin ilkinji gezek baza boş wagty döredilýär; soňra `.env`-däki paroly üýtgetmek bar bolan hasabyň parolyny üýtgetmeýär.
5. `sport.service` dörediň:
   ```bash
   sudo nano /etc/systemd/system/sport.service
   ```
   Mazmuny:
   ```ini
   [Unit]
   Description=Institut Sport web application
   After=network.target

   [Service]
   Type=simple
   User=www-data
   Group=www-data
   WorkingDirectory=/var/www/sport
   Environment=NODE_ENV=production
   EnvironmentFile=/var/www/sport/.env
   ExecStart=/usr/bin/npm run start
   Restart=always
   RestartSec=5

   [Install]
   WantedBy=multi-user.target
   ```
   Rugsatlary we hyzmaty işlediň:
   ```bash
   sudo chown -R www-data:www-data /var/www/sport
   sudo systemctl daemon-reload
   sudo systemctl enable --now sport
   sudo systemctl status sport
   ```
6. Nginx sazlamasy:
   ```bash
   sudo nano /etc/nginx/sites-available/sport
   ```
   ```nginx
   server {
       listen 80;
       server_name sportportal.edu 10.20.7.17 10.20.8.17;
       client_max_body_size 260M;

       location / {
           proxy_pass http://127.0.0.1:3001;
           proxy_http_version 1.1;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_buffering off;
       }
   }
   ```
   Işjeňleşdiriň:
   ```bash
   sudo ln -s /etc/nginx/sites-available/sport /etc/nginx/sites-enabled/sport
   sudo nginx -t
   sudo systemctl reload nginx
   ```
7. Barlaň:
   ```bash
   curl http://127.0.0.1:3001/api/health
   sudo journalctl -u sport -f
   ```

**Üns beriň:** `better-sqlite3` native modul bolany üçin `npm install`-y mümkin boldugyça maksatly Ubuntu serweriň özünde ýerine ýetiriň. Offline gurnama üçin `node_modules`-y Windows-dan göni göçürmek dogry däl. Ulgamda HTTPS ýok wagty `COOKIE_SECURE=false` ulanyň; HTTPS goşulandan soň true ediň.
