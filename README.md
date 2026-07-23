# 💬 Ruang Ngobrol Kelas

Web chat real-time untuk kelas anak-anak — tanpa login, tanpa WhatsApp, langsung bisa pakai!

---

## ✨ Fitur

- **Chat real-time** menggunakan WebSocket (Socket.io)
- **Tanpa daftar/login** — murid tinggal masukkan nama panggilan
- **Multi-room** — bisa buat banyak ruang kelas berbeda sekaligus
- **Panel Guru** — login khusus dengan password
  - Hapus pesan satu per satu
  - Hapus semua pesan sekaligus
  - Keluarkan murid dari ruangan (kick)
  - Lihat daftar siapa saja yang online
- **Tampilan fun** — warna-warni, emoji bar, animasi pesan
- **Responsive** — bisa dipakai di HP, tablet, maupun komputer

---

## 🚀 Cara Install & Jalankan

### 1. Pastikan Node.js sudah terinstall
```bash
node --version   # minimal v16
npm --version
```

### 2. Masuk ke folder project
```bash
cd ruang-ngobrol-kelas
```

### 3. Install dependency
```bash
npm install
```

### 4. Jalankan server
```bash
node server.js
```

Server akan berjalan di: **http://localhost:3000**

---

## 🔑 Login sebagai Guru

1. Centang **"Masuk sebagai Guru"** di halaman join
2. Masukkan password guru (default: `guru1234`)
3. Setelah masuk, klik tombol **"Panel Guru"** di pojok kanan atas

---

## ⚙️ Konfigurasi

### Ganti Password Guru
Cara paling mudah adalah pakai environment variable saat menjalankan server:

```bash
TEACHER_PASSWORD=passwordrahasia node server.js
```

Atau edit langsung di `server.js` baris ini:
```javascript
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'guru1234';
```

### Ganti Port
```bash
PORT=8080 node server.js
```

---

## 🐳 Deploy dengan Docker

Project ini sudah punya `Dockerfile`, jadi bisa langsung dideploy ke platform container apapun (Sumopod, Railway, Coolify, dll) dengan menghubungkan repo Git-nya.

```bash
docker build -t ruang-ngobrol .
docker run -p 3000:3000 -e TEACHER_PASSWORD=passwordkamu ruang-ngobrol
```

Saat setup di platform hosting, isi environment variable `TEACHER_PASSWORD` dan pastikan port yang di-expose adalah **3000** (atau sesuaikan lewat env `PORT`).

---

## 🌐 Deploy ke VPS

### Menggunakan PM2 (rekomendasi)
```bash
# Install PM2
npm install -g pm2

# Jalankan dengan PM2
TEACHER_PASSWORD=passwordkamu pm2 start server.js --name "ruang-ngobrol"

# Otomatis start saat VPS restart
pm2 startup
pm2 save
```

### Menggunakan Nginx sebagai reverse proxy
Contoh konfigurasi `/etc/nginx/sites-available/ruang-ngobrol`:

```nginx
server {
    listen 80;
    server_name domainmu.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Aktifkan:
```bash
sudo ln -s /etc/nginx/sites-available/ruang-ngobrol /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### Pasang SSL dengan Certbot
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d domainmu.com
```

---

## 📋 Cara Pakai untuk Kelas

### Untuk Guru:
1. Jalankan server di VPS
2. Buat nama room, misalnya `kelas3a`
3. Bagikan link ke murid: `http://domainmu.com`
4. Masuk sebagai Guru dengan password
5. Buka Panel Guru untuk moderasi

### Untuk Murid:
1. Buka link yang dibagikan guru
2. Ketik nama panggilan (tidak perlu akun)
3. Ketik nama room yang sama dengan guru
4. Pilih warna nama
5. Klik **Masuk Ruang Chat** — langsung bisa ngobrol!

---

## 🗂️ Struktur File

```
ruang-ngobrol-kelas/
├── server.js          ← Server Node.js (Socket.io + Express)
├── package.json       ← Dependency & script npm
├── Dockerfile         ← Image untuk deploy via container (Sumopod, dll)
├── .dockerignore      ← File yang dikecualikan saat build image
├── .gitignore         ← File yang dikecualikan dari Git
├── README.md          ← Panduan ini
└── public/
    └── index.html     ← Tampilan web (HTML + CSS + JS)
```

---

## 🛠️ Teknologi

- **Node.js** + **Express** — web server
- **Socket.io** — real-time WebSocket
- Semua dalam **vanilla HTML/CSS/JS** — tanpa framework frontend

---

## 📝 Catatan

- Pesan disimpan **di memori server** (tidak ke database). Jika server di-restart, riwayat pesan hilang.
- Maksimal **200 pesan** per room (pesan lama otomatis terhapus).
- Untuk penyimpanan permanen, bisa ditambahkan SQLite atau MongoDB di kemudian hari.
