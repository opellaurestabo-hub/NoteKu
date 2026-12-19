# NoteKu — Aplikasi Pencatatan Catatan Pribadi Berbasis Web

**NoteKu** adalah aplikasi pencatatan pribadi modern berbasis web menggunakan **Node.js (Express + EJS)** dan **PostgreSQL**, dikemas dengan **Docker** agar mudah dijalankan melalui **Docker Desktop**, di-publish ke **Docker Hub**, dan diotomatiskan menggunakan **GitHub Actions**.

## Arsitektur Singkat

- **Web Server (`web`):** Express + server-rendered EJS pada port `8080` langsung (dipilih tanpa reverse proxy tambahan agar container tetap tunggal, ringan, mudah di-debug, dan cepat di-build untuk deployment UAS).
- **Database (`db`):** PostgreSQL 16 (`postgres:16-alpine`) pada container terpisah dengan named volume `noteku_pgdata` untuk menjamin persistensi data.
- **Keamanan & Kesehatan:**
  - Semua query SQL memakai *parameterized query* (`$1, $2, ...`) untuk mencegah SQL Injection.
  - Password di-hash menggunakan `bcryptjs` dan autentikasi memakai cookie `HttpOnly` JWT.
  - Markdown disanitasi di server (`marked` + `sanitize-html`) untuk mencegah XSS.
  - Endpoint `/health` memeriksa koneksi database secara langsung dan dipakai oleh Docker `HEALTHCHECK`.

---

## 1. Menjalankan Langsung dari Docker Hub (Tanpa Build Lokal)

Cara tercepat untuk penguji/dosen menjalankan NoteKu tanpa perlu clone source code atau melakukan build:

1. Pastikan **Docker Desktop** sudah berjalan.
2. Unduh file `docker-compose.hub.yml` (atau buat folder kosong lalu simpan file tersebut).
3. Sesuaikan `DOCKERHUB_USERNAME` (atau ubah langsung bagian `image:` di `docker-compose.hub.yml` ke `<username_dockerhub>/noteku-web:latest`).
4. Jalankan perintah berikut:

```bash
docker compose -f docker-compose.hub.yml up -d
```

5. Buka browser dan akses:
   - Aplikasi NoteKu: **http://localhost:8080**
   - Status Kesehatan: **http://localhost:8080/health**

> **Akun Demo Awal:** Saat database pertama kali kosong, aplikasi otomatis membuat 3 catatan contoh berbahasa Indonesia pada akun demo `demo@noteku.id` (kata sandi: `demo1234`), atau Anda bisa mendaftar akun baru di halaman `/register`.

Untuk menghentikan aplikasi (data tetap tersimpan di volume):

```bash
docker compose -f docker-compose.hub.yml down
```

---

## 2. Menjalankan dari GitHub / Source Code (Build Lokal)

1. Clone repository dan masuk ke folder proyek:

```bash
git clone https://github.com/<username_github>/NoteKu_repaan.git
cd NoteKu_repaan
```

2. (Opsional) Salin `.env.example` menjadi `.env` jika ingin mengubah kredensial atau port:

```bash
cp .env.example .env
```

3. Build dan jalankan container `web` + `db`:

```bash
docker compose up -d --build
```

4. Pantau log dan status kesehatan container:

```bash
docker compose ps
docker compose logs -f web
```

5. Akses aplikasi di **http://localhost:8080**.

---

## 3. Verifikasi Persistensi Data (Named Volume)

Untuk membuktikan bahwa catatan tidak hilang ketika container di-restart atau dibuat ulang:

1. Login ke NoteKu (`http://localhost:8080`) lalu buat satu catatan baru, misalnya berjudul **"Uji Persistensi Docker"**.
2. Hentikan dan hapus container (tanpa flag `-v`):

```bash
docker compose down
```

3. Jalankan kembali container:

```bash
docker compose up -d
```

4. Refresh browser (`http://localhost:8080`) dan pastikan catatan **"Uji Persistensi Docker"** masih tersimpan.
5. Anda juga dapat memeriksa volume PostgreSQL yang aktif:

```bash
docker volume ls | grep noteku_pgdata
```

---

## 4. Checklist Rekaman Video Presentasi UAS

Gunakan daftar berikut saat merekam demo presentasi:

- [ ] **Arsitektur & Kode Sumber:** Tunjukkan `Dockerfile` (multi-stage, non-root user, port `8080`), `docker-compose.yml` (`web` + `db` + volume `noteku_pgdata`), dan endpoint `/health`.
- [ ] **Jalankan di Docker Desktop:** Jalankan `docker compose up -d --build` (atau `docker compose -f docker-compose.hub.yml up -d`) dan perlihatkan status *healthy* di Docker Desktop (`Containers` & `Volumes`).
- [ ] **Demo Fitur Utama NoteKu:**
  - [ ] Login dengan akun demo (`demo@noteku.id`) atau registrasi akun baru.
  - [ ] Tunjukkan 3 catatan awal berbahasa Indonesia + mode *Dark/Light*.
  - [ ] Buat catatan baru dengan Markdown, kategori, tag, warna label, dan pin.
  - [ ] Uji pencarian real-time, filter kategori/tag, edit catatan, arsipkan/pulihkan, serta hapus catatan.
- [ ] **Uji Persistensi Data:** Restart/recreate container (`docker compose down && docker compose up -d`) dan tunjukkan catatan baru tetap ada.
- [ ] **GitHub & Docker Hub CI/CD:** Tunjukkan repository GitHub, tab **Actions** (`.github/workflows/docker-publish.yml` sukses hijau), dan image terbaru yang sudah ter-publish di **Docker Hub**.
