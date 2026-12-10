# "Sport" ulgamy — Institut Sport Bäsleşikleri Portaly

Frontend: React 19 + Vite + TypeScript + Tailwind CSS v4 + React Router.  
Backend: Express + Node.js içki **SQLite** (`node:sqlite` — daşky native C++ kompýuter gurallaryny talap etmeýär).  
Sesssiýalar: bcryptjs + JWT (`httpOnly` cookie / Bearer token), rol esasynda ygtyýarlandyrma (`server/query.ts`), real-wagt täzeleniş (SSE `/api/events`).

> **Synag edilen gurşaw:** Node.js `v26.11.1` (`node:sqlite` goldawy bilen) we `npm v11.20.0`.

---

## Esasy mümkinçilikler

- **Bitewi komandalar we 5 sport görnüşi:** Woleýbol, kiçi-futbol, şaşka, küşt we stol tennisi boýunça her klubda dürli sportlar üçin oýunçylary we pozisiýalary dolandyrmak, komanda logotipini surat/SVG faýly hökmünde ýüklemek.
- **8 / 6 / 4 / 2 Liga we Pleý-off shemasy:** Toparlaryň sanyna görä awtomatiki pleý-off setkasy, interaktiw hasap üýtgetme, ýeňijini indiki tapgyra geçirmek we aýlawly liga tablisasynda awtomatiki utuk hasaplamasy hem-de filtrleme.
- **Oýunçylaryň pozisiýalary we Iň gowy oýunçylar (MVP):** Oýun tertibi, netijeler we pleý-off kartalarynda her komandanyň düzümini/pozisiýalaryny girizmek, her oýundan soň iň gowy oýunçyny (MVP) hem-de möwsümiň jemleýji baýraklaryny bellemek.
- **Möwsüm taryhy we jemleýji netijeler:** Öňki we häzirki möwsümleri saýlamak, möwsüm tamamlananda baýrakly orunlar we reýting netijelerini görkezmek.
- **PDF we DOCX eksport:** Türkmen elipbiýiniň ähli harplaryny (`ň, ý, ş, ç, ä, ö, ü, ž`) doly goldaýan resmi PDF we Microsoft Word (`.docx`) hasabatlaryny ýükläp almak.
- **Bildirişler we Teklipler:** Admin tarapyndan oýun bildirişlerini goýmak/redaktirlemek (navbar bildiriş jaňy bilen), oýunçylaryň admina teklip ýazmagy we jogap bermek.
- **Media galereýasy we Oýunçy bellemek:** Surat (`PNG/JPG/WEBP/GIF`) we wideo (`MP4/WEBM/MOV`) faýllaryny 250 MB çenli drag-and-drop ýüklemek hem-de oýunçylary taglamak.
- **Ulanyjy rollary we Myhman tertibi:** Administrator ulanyjy döretmegi, profil dolandyryşy, myhman hökmünde diňe gözden geçirmek üçin girmek we admin baza arassalaýjysy.

---

## Taslamanyň gurluşy

- `server.ts` — esasy Express serweri (API + Vite dev / `dist/` production static)
- `server/config.ts` — `PORT`, `DATABASE_PATH`, `COOKIE_SECURE`, `JWT_SECRET` sazlamalary
- `server/db.ts` — `node:sqlite` birikmesi we awtomatiki migrasiýalar
- `server/schema.sql` — tablisalar, indekslar, triggerler
- `server/seed.ts` — başlangyç admin/trener/oýunçy hasaplary, toparlar, oýunlar we möwsüm baýraklary
- `server/auth.ts` — login / guest / logout / profile / parol üýtgetme
- `server/admin.ts` — admin tarapyndan ulanyjy döretmek, pozmak, rol üýtgetmek
- `server/query.ts` — `/api/db` sorag API-sy, rol/eýelik barlaglary, bracket we möwsüm statusy
- `server/media.ts` — `/api/media` faýl ýükleme (`uploads/` bukjasy)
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
Ilkinji admin hasaby `.env` içindäki `ADMIN_USERNAME`/`ADMIN_PASSWORD` bilen (ýa-da başlangyç `admin` / `admin123`) döredilýär.

## Önümçilik (Production build)

```bash
npm run build
npm start              # NODE_ENV=production tsx server.ts (hem API, hem dist/ frontend)
```

HTTPS arkasynda `COOKIE_SECURE=true` goýuň. Ätiýaçlyk üçin `data/` (WAL sebäpli `.db`, `-wal`, `-shm` faýllary bile) we `uploads/` bukjalaryny göçürmek ýeterlik; ätiýaçlyk nusgasyndan öň serweri duruzmak maslahat berilýär.

---

## Ubuntu Server 24.04-de doly gurnamak (Node.js v26.11.1 / npm v11.20.0)

**Taslama katalogy:** `/var/www/sport`  
**DNS:** `sportportal.edu`  
**Serwer IP-leri:** `10.20.7.17` we `10.20.8.17`

> **Möhüm bellik:** Bu taslama `better-sqlite3` däl-de, Node.js-iň öz içki `node:sqlite` moduluny ulanýar. Şonuň üçin Ubuntu serwerde C++ kompýuter gurallaryny (`build-essential`, `python3` we ş.m.) gurnamak hökman däl. Siziň Node.js `v26.11.1` we npm `11.20.0` wersiýalaryňyz bu ulgam bilen doly utgaşyklydyr.

### 1. Ulgam paketlerini we Nginx-i taýýarlamak

```bash
sudo apt update
sudo apt install -y nginx curl unzip git openssl
```

Node.js we npm wersiýalaryny we ýerleşýän ýoluny barlaň:

```bash
node -v        # v26.11.1 bolmaly
npm -v         # 11.20.0 bolmaly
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

1. Şol bir **Linux x86_64** (Ubuntu 24.04) we **Node v26.11.1 / npm 11.20.0** gurşawy bolan internetli kompýuterde:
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

`.env` mazmuny (HTTP üçin):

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

```bash
sudo nano /etc/systemd/system/sport.service
```

Mazmuny:

```ini
[Unit]
Description=Institut Sport web application (Sport ulgamy)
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

### 7. Nginx Reverse Proxy sazlamak

```bash
sudo nano /etc/nginx/sites-available/sport
```

Mazmuny (`260M` media ýüklemeleri we `/api/events` SSE real-wagt baglanyşygy bilen):

```nginx
server {
    listen 80;
    server_name sportportal.edu 10.20.7.17 10.20.8.17;

    client_max_body_size 260M;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 86400s;
    }
}
```

Sazlamany işjeňleşdiriň we Nginx-i täzeläň:

```bash
sudo ln -sf /etc/nginx/sites-available/sport /etc/nginx/sites-enabled/sport
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

### 8. Firewall (UFW) açmak (islege görä)

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw status
```

### 9. Barlag we Gözegçilik (Logs)

```bash
# Hyzmat loglaryny göni görmek:
sudo journalctl -u sport -f

# Nginx loglary:
sudo tail -f /var/log/nginx/error.log

# Serwer üstünden web sahypany we API-ny barlamak:
curl -I http://sportportal.edu
curl http://127.0.0.1:3001/api/health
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
- **413 Request Entity Too Large (wideo ýüklenende):** Nginx konfigurasiýasynda `client_max_body_size 260M;` setiriniň bardygyny we `sudo systemctl reload nginx` edilendigini barlaň.
- **`systemd` 203/EXEC ýalňyşlygy:** `which npm` ýoluny barlaň we `/usr/bin/npm` symlinkini dörediň ýa-da `sport.service` içindäki `ExecStart=` ýoluny täzeläň.
