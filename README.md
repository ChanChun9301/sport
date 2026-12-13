# "Sport" ulgamy — Institut Sport Bäsleşikleri Portaly

Frontend: React 19 + Vite + TypeScript + Tailwind CSS v4 + React Router.  
Backend: Express + Node.js içki **SQLite3** (`node:sqlite` — daşky native C++ kompýuter gurallaryny talap etmeýär).  
Sessiýalar: `bcryptjs` + JWT (`httpOnly` cookie / Bearer token), rol esasynda ygtyýarlandyrma (`server/query.ts`), real-wagt täzeleniş (SSE `/api/events`).

> **Synag edilen gurşaw:** Node.js `v22+` / `v26.11.1` (`node:sqlite` goldawy bilen), `npm v11.20.0`, Ubuntu Server 24.04 LTS.

---

## Esasy mümkinçilikler

- **Bitewi komandalar we 5 sport görnüşi:** Woleýbol, kiçi-futbol, şaşka, küşt we stol tennisi boýunça her klubda dürli sportlar üçin oýunçylary we pozisiýalary dolandyrmak, komanda logotipini surat/SVG faýly hökmünde ýüklemek.
- **Oýunçylaryň suratlary, Häzirki we Öňki düzümler:** Her oýunçy üçin faýl görnüşinde surat ýüklemek, oýunçynyň häzirki ýa-da öňki (`active` / `former`) statusyny, oýnan möwsümlerini, fakultetini, boýuny/agramyny, telefon belgisini we terjimehalyny SQLite3 bazasynda saklamak.
- **8 / 6 / 4 / 2 Liga we Pleý-off shemasy:** Toparlaryň sanyna görä awtomatiki pleý-off setkasy, interaktiw hasap üýtgetme, ýeňijini indiki tapgyra geçirmek, aýlawly liga tablisasy (`F:G`, `Tapawut`, `Ýeňiş %`, `Utuk`, `Reýting`) hem-de `+/-` gol/set tapawut analitikasy.
- **Wagt ýatlatmalary (Countdown), Habarnamalar we Konfetti:** Golaýlaşýan oýunlar üçin real-wagt wagt hasaplaýjy (countdown) widžeti, wagt dolanda baýramçylyk konfetti effekti we ekran toast duýduryşlary.
- **Oýunçylaryň pozisiýalary we Iň gowy oýunçylar (MVP):** Oýun tertibi, netijeler we pleý-off kartalarynda her komandanyň düzümini/pozisiýalaryny girizmek, her oýundan soň iň gowy oýunçyny (MVP) hem-de möwsümiň jemleýji baýraklaryny bellemek.
- **Möwsüm taryhy we jemleýji netijeler:** Öňki we häzirki möwsümleri saýlamak, möwsüm tamamlananda baýrakly orunlar we reýting netijelerini görkezmek.
- **Formatirlenen Hasabat Eksporty (PDF, DOCX, CSV):** Türkmen elipbiýiniň ähli harplaryny (`Ää Çç Ňň Öö Şş Üü Ýý Žž`) doly goldaýan wektor PDF (`DejaVuSans`), Word (`.docx`) hem-de Excel üçin UTF-8 BOM `.csv` hasabatlaryny ýüklemek (Turnir tablisasy, Pleý-off netijeleri, Bombardirler, Analitika we Oýunlar boýunça bölüm saýlamak bilen).
- **Bildirişler we Teklipler:** Admin tarapyndan oýun bildirişlerini goýmak/redaktirlemek (navbar bildiriş jaňy bilen), oýunçylaryň admina teklip ýazmagy we jogap bermek.
- **Media galereýasy we Oýunçy bellemek:** Surat (`PNG/JPG/WEBP/GIF/SVG`) we wideo (`MP4/WEBM/MOV`) faýllaryny 250 MB çenli drag-and-drop ýüklemek hem-de oýunçylary taglamak.
- **Ulanyjy rollary we Myhman tertibi:** Administrator ulanyjy döretmegi, profil dolandyryşy, myhman hökmünde diňe gözden geçirmek üçin girmek we admin baza dolandyryşy.

---

## Taslamanyň gurluşy

- `server.ts` — esasy Express serweri (API + SSE + Vite dev / `dist/` production static + WAL shutdown)
- `server/config.ts` — `PORT`, `DATABASE_PATH`, `COOKIE_SECURE`, `JWT_SECRET` sazlamalary
- `server/db.ts` — `node:sqlite` birikmesi, WAL režimi we awtomatiki migrasiýalar
- `server/schema.sql` — tablisalar, indekslar, triggerler
- `server/seed.ts` — başlangyç admin/trener/oýunçy hasaplary, toparlar, oýunçylar, oýunlar we möwsüm baýraklary
- `server/auth.ts` — login / guest / logout / profile / parol üýtgetme
- `server/admin.ts` — admin tarapyndan ulanyjy döretmek, pozmak, rol üýtgetmek we baza dolandyryşy
- `server/query.ts` — `/api/db` sorag API-sy, rol/eýelik barlaglary, pleý-off we möwsüm statusy
- `server/media.ts` — `/api/media` faýl ýükleme (`uploads/` bukjasy, 250 MB çägi)
- `server/community.ts` — `/api/announcements` we `/api/suggestions`
- `src/App.tsx` — esasy React Router marşrutlary, tema we autentifikasiýa konteksti

---

## Işläp taýýarlama (Development)

```bash
npm install
cp .env.example .env   # islege görä
npm run dev            # Express + Vite bir portda işläp başlaýar (başlangyç 3000 ýa-da .env PORT)
```

Baza `data/institut.db` faýlynda awtomatiki döreýär (`server/schema.sql`).  
Ilkinji admin hasaby `.env` içindäki `ADMIN_USERNAME` / `ADMIN_PASSWORD` bilen (ýa-da başlangyç `admin` / `admin123`) döredilýär.

---

## Önümçilik (Production build)

```bash
npm run build
npm start              # NODE_ENV=production tsx server.ts (hem API, hem dist/ frontend)
```

HTTPS arkasynda `COOKIE_SECURE=true` goýuň. Ätiýaçlyk üçin `data/` (WAL sebäpli `.db`, `-wal`, `-shm` faýllary bile) we `uploads/` bukjalaryny göçürmek ýeterlik; ätiýaçlyk nusgasyndan öň serweri duruzmak maslahat berilýär.

---

## Ubuntu Server 24.04-de doly gurnamak (`10.20.7.17`, `10.20.8.17`, `sportportal.edu`)

**Taslama katalogy:** `/var/www/sport`  
**Esasy domen:** `sportportal.edu` (we `www.sportportal.edu`)  
**Serwer IP adresleri:** `10.20.7.17` we `10.20.8.17`  
**Içki Backend porty:** `127.0.0.1:3001` (Nginx Reverse Proxy `80`-nji portdan `3001`-e ugrukdyrýar)

> **Möhüm bellik:** Bu taslama `better-sqlite3` däl-de, Node.js-iň öz içki `node:sqlite` moduluny ulanýar. Şonuň üçin Ubuntu serwerde C++ kompýuter gurallaryny (`build-essential`, `python3` we ş.m.) gurnamak hökman däl.

### 1. Ulgam paketlerini we Nginx-i taýýarlamak

```bash
sudo apt update
sudo apt install -y nginx curl unzip git openssl
```

Node.js we npm wersiýalaryny we ýerleşýän ýoluny barlaň:

```bash
node -v        # v22.12+ ýa-da v26.11.1 bolmaly
npm -v         # 10+ / 11.20.0 bolmaly
which node
which npm
```

*(Eger Node `nvm` ýa-da başga bukjada gurnalan bolsa, `systemd` hyzmatynyň `www-data` ulanyjysy hem görüp biler ýaly `/usr/bin/` içine symlink dörediň:)*

```bash
# Diňe "which node" netijesi /usr/bin/node däl bolsa ýerine ýetiriň:
sudo ln -sf "$(which node)" /usr/bin/node
sudo ln -sf "$(which npm)" /usr/bin/npm
```

### 2. Taslama bukjasyny taýýarlamak we faýllary geçirmek

```bash
sudo mkdir -p /var/www/sport
sudo chown -R $USER:$USER /var/www/sport
cd /var/www/sport
```

Taslama arhiwini (ZIP ýa-da Git) `/var/www/sport` içine çykaryň (mysal üçin `unzip sport.zip -d /var/www/sport` ýa-da `git clone ... .`).

### 3. Baglylyklary gurnamak we Frontend-i ýygnamak (Build)

**Internet bar bolsa (serwerde gönüden-göni):**

```bash
cd /var/www/sport
npm install
npm run build
```

**Serwer offline (internet ýok) bolsa:**

1. Şol bir **Linux x86_64** (Ubuntu 24.04) we **Node.js** wersiýaly internetli kompýuterde:
   ```bash
   cd /path/to/sport
   npm install
   npm run build
   ```
2. Taslamany (`node_modules/` we `dist/` bukjalary bilen bilelikde) `tar` ýa-da `scp`/`rsync` arkaly `/var/www/sport` içine geçiriň. Windows-daky `node_modules`-y Linux serwere göni göçürmäň.

### 4. `.env` sazlama faýlyny döretmek

```bash
cd /var/www/sport
cp .env.example .env
openssl rand -hex 48   # Çykan açary aşakdaky JWT_SECRET meýdanyna goýuň
nano .env
```

`.env` mazmuny (HTTP arkaly `sportportal.edu`, `10.20.7.17`, `10.20.8.17` üçin):

```env
PORT=3001
APP_URL=http://sportportal.edu
DATABASE_PATH=data/institut.db
COOKIE_SECURE=false
JWT_SECRET=BU_ÝERE_OPENSSL_BILEN_DÖREDILEN_UZYN_AÇARY_GOÝUŇ
ADMIN_USERNAME=admin
ADMIN_PASSWORD=GÜÝÇLI_PAROLYŇYZY_BU_ÝERE_ÝAZYŇ
ADMIN_FULL_NAME=Baş Administrator
```

> **Üns beriň:**
> - Ilkinji admin hasaby baza boş wagty (`.db` ilkinji gezek döredilende) `.env`-däki maglumatlar bilen döredilýär. Soňra paroly üýtgetmek üçin ulgamyň içindäki Profil sahypasyny ulanyň.
> - Ulgamda **HTTPS (SSL)** ýok wagty `COOKIE_SECURE=false` bolmaly; eger HTTPS açylsa `COOKIE_SECURE=true` we `APP_URL=https://sportportal.edu` ediň.
> - `JWT_SECRET` boş goýulsa her gezek serwer täzeden başlanda ulanyjylaryň sessiýasy çykar — şonuň üçin hemişe berk gizlin açar beriň.

### 5. `data/` we `uploads/` bukjalaryny hem-de ygtyýarlary sazlamak

```bash
cd /var/www/sport
mkdir -p data uploads
sudo chown -R www-data:www-data /var/www/sport
sudo chmod -R 755 /var/www/sport
sudo chmod 600 /var/www/sport/.env
sudo chown www-data:www-data /var/www/sport/.env
```

### 6. `systemd` hyzmatyny döretmek (`sport.service`)

`/etc/systemd/system/sport.service` faýlyny dörediň:

```bash
sudo nano /etc/systemd/system/sport.service
```

Mazmuny:

```ini
[Unit]
Description=Institut Sport web application (Sport ulgamy)
After=network-online.target
Wants=network-online.target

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
TimeoutStopSec=15
KillSignal=SIGTERM
LimitNOFILE=65536
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

Hyzmaty işlediň we statusyny barlaň:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now sport
sudo systemctl status sport
```

Ýerli API jogabyny barlaň:

```bash
curl http://127.0.0.1:3001/api/health
# Garaşylýan jogap: {"ok":true}
```

### 7. Nginx Reverse Proxy sazlamak (`10.20.7.17`, `10.20.8.17`, `sportportal.edu`)

`/etc/nginx/sites-available/sport` faýlyny dörediň:

```bash
sudo nano /etc/nginx/sites-available/sport
```

Mazmuny (`sportportal.edu`, `www.sportportal.edu`, `10.20.7.17`, `10.20.8.17` domen/IP-leri, `260M` media ýüklemeleri we `/api/events` SSE real-wagt baglanyşygy bilen):

```nginx
upstream sport_backend {
    server 127.0.0.1:3001;
    keepalive 32;
}

server {
    listen 80;
    server_name sportportal.edu www.sportportal.edu 10.20.7.17 10.20.8.17;

    # 250 MB çenli wideo we surat ýüklemeleri üçin
    client_max_body_size 260M;
    client_body_timeout 300s;

    access_log /var/log/nginx/sport_access.log;
    error_log  /var/log/nginx/sport_error.log;

    # Real-wagt täzeleniş (Server-Sent Events)
    location = /api/events {
        proxy_pass http://sport_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # Ýüklenen suratlar/wideolar we UTF-8 PDF şriftleri üçin keş
    location /uploads/ {
        proxy_pass http://sport_backend;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        expires 7d;
        add_header Cache-Control "public, max-age=604800";
    }

    # Esasy API we React SPA frontend
    location / {
        proxy_pass http://sport_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "";
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

> **Bellik:** Eger serwerde başga web sahypalaryň hem `80`-nji porty ulanýan bolsa we Nginx-i diňe görkezilen iki IP-ä baglamak isleseňiz, `listen 80;` setiriniň ýerine:
> ```nginx
> listen 10.20.7.17:80;
> listen 10.20.8.17:80;
> ```
> ýazyp bilersiňiz (şonda serwerde iki IP hem tor interfeýslerinde işjeň bolmalydyr).

*(Islege görä HTTPS/SSL sertifikaty gurnalsa, `.env` içinde `COOKIE_SECURE=true` we `APP_URL=https://sportportal.edu` edip, port `443 ssl http2;` blokuny goşuň).*

Nginx konfigurasiýasyny işjeňleşdiriň we barlaň:

```bash
sudo ln -sf /etc/nginx/sites-available/sport /etc/nginx/sites-enabled/sport
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

### 8. Içki DNS / `/etc/hosts` we Firewall (UFW)

Institutyň DNS serwerinde `sportportal.edu` domeny `10.20.7.17` / `10.20.8.17` IP-lere görkezilmeli. Serweriň özünde hem synag üçin `/etc/hosts` faýlyna goşup bilersiňiz:

```bash
echo "10.20.7.17 sportportal.edu www.sportportal.edu" | sudo tee -a /etc/hosts
echo "10.20.8.17 sportportal.edu www.sportportal.edu" | sudo tee -a /etc/hosts
```

Firewall (UFW) açmak:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw status
```

### 9. Doly Barlag we Gözegçilik (Logs)

```bash
# Hyzmat statusy we loglary:
sudo systemctl status sport
sudo journalctl -u sport -f

# Nginx loglary:
sudo tail -f /var/log/nginx/sport_error.log

# IP we domen boýunça barlag:
curl -I http://10.20.7.17
curl -I http://10.20.8.17
curl -I http://sportportal.edu
curl http://10.20.7.17/api/health
curl http://10.20.8.17/api/health
curl http://sportportal.edu/api/health
# Ählisi {"ok":true} gaýtarmaly
```

---

## Ätiýaçlyk nusga (Backup) we Täzeleme

### Ätiýaçlyk nusga almak

```bash
sudo systemctl stop sport
sudo tar -czf /root/sport-backup-$(date +%F).tar.gz -C /var/www/sport data uploads .env
sudo systemctl start sport
```

### Taslamany täzelemek (Update)

```bash
cd /var/www/sport
sudo systemctl stop sport
# Täze faýllary geçiriň ýa-da git pull ediň, soňra:
npm install
npm run build
sudo chown -R www-data:www-data /var/www/sport
sudo systemctl start sport
```

### Ýygy duş gelýän näsazlyklary çözmek

- **Login bolup bolmaýar / 401 gaýtarylýar:** HTTP arkaly açylýan bolsa `.env` içinde `COOKIE_SECURE=false` bolmalydyr (`true` diňe HTTPS üçin).
- **403 "Origin rugsat berilmedi" ýalňyşlygy:** Nginx konfigurasiýasynda `proxy_set_header Host $http_host;` we `proxy_set_header X-Forwarded-Host $http_host;` setirleriniň bardygyny barlaň — şonda `sportportal.edu`, `10.20.7.17` we `10.20.8.17` adresleriniň ählisinden ýazmak amallary işlär.
- **413 Request Entity Too Large (wideo ýüklenende):** Nginx konfigurasiýasynda `client_max_body_size 260M;` setiriniň bardygyny we `sudo systemctl reload nginx` edilendigini barlaň.
- **`systemd` 203/EXEC ýalňyşlygy:** `which npm` ýoluny barlaň we `/usr/bin/npm` symlinkini dörediň ýa-da `sport.service` içindäki `ExecStart=` ýoluny täzeläň.
