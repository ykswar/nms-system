# NMS System

**v0.2 · Pilot monitoring** — Dashboard biru langit, inventaris, gangguan aktif dan grafik dari data pengukuran. Pilih nama perangkat untuk membuka detail. Admin dapat mengedit metadata, menjeda polling atau menghapus perangkat beserta sampelnya. Operator dan viewer hanya dapat membaca serta mengekspor hasil filter.

## Upgrade v0.1 di VPS

Setelah PR digabung, jalankan dari checkout main dengan Docker Compose, Git dan OpenSSL. Pada VPS yang memakai Dockerfile.vps, perbarui juga salinan itu agar dependensi ping dan SNMP ikut terpasang. Perintah berikut hanya mengganti Dockerfile.vps bila isinya masih sama dengan varian v0.1 yang menambahkan batas kompilasi Go. Jika sudah dikustomisasi lebih lanjut, gabungkan perubahan secara manual.

```sh
cd /opt/nms-system
(
  set -eu
  umask 077
  test "$(git branch --show-current)" = main
  test -s .env
  backup=$(mktemp -d "$HOME/nms-backup.XXXXXXXX")
  echo "Backup $backup"
  cp .env "$backup/"
  docker compose exec -T db pg_dump -U nms -Fc nms > "$backup/nms.dump"
  test -s "$backup/nms.dump"
  git rev-parse HEAD > "$backup/revision"
  limit_build() { sed '/^FROM golang/a ENV GOMAXPROCS=1 GOMEMLIMIT=500MiB' Dockerfile; }
  if test -f Dockerfile.vps; then
    cp Dockerfile.vps "$backup/"
    limit_build | cmp - Dockerfile.vps
  fi
  git pull --ff-only origin main
  if test -f Dockerfile.vps; then limit_build > Dockerfile.vps; fi
  docker compose config -q
  docker compose up -d --build --no-deps app
  curl --retry 10 --retry-connrefused --retry-delay 2 -fsS http://127.0.0.1:8080/ >/dev/null
  docker compose ps
)
```

Layanan web akan memutus sesi login saat dibuat ulang. Skema menambah kolom paused dan tabel samples secara otomatis. Jangan hapus volume db. Simpan backup di lokasi privat. Jika perlu rollback, gunakan revisi Git dan Dockerfile.vps dari backup lalu build ulang app. Versi lama dapat membaca tabel devices dengan kolom tambahan.

## Mengaktifkan polling

Secara default semua IP hanya masuk inventaris. Admin server mengatur daftar izin melalui .env di VPS. Contoh ini memakai alamat dokumentasi. Ganti dengan IP perangkat yang diizinkan dan dapat dijangkau dari container. Gunakan jaringan manajemen atau VPN untuk perangkat internal.

```dotenv
NMS_TARGETS=192.0.2.1,192.0.2.2
NMS_SNMP='{"192.0.2.2":"GANTI_DENGAN_COMMUNITY_READ_ONLY"}'
```

- NMS_TARGETS berisi IP persis tanpa CIDR. Hanya alamat yang juga terdaftar dan tidak dijeda yang dipantau. Izin dan community berlaku per IP lintas site. Jangan gunakan untuk site dengan IP yang tumpang tindih.
- NMS_SNMP opsional. SNMP v2c hanya untuk jaringan tepercaya. Community tidak terenkripsi di jaringan dan tersedia di environment container. Jangan menyimpan rahasia di Git, log atau formulir perangkat. Batasi akses .env dengan chmod 600. Setelah perubahan, jalankan `docker compose up -d --no-deps --force-recreate app`.
- ICMP mengirim 3 echo request per siklus sekitar 60 detik, maksimal 8 pekerjaan paralel. Down berarti tidak ada balasan, Loss berarti sebagian hilang. ICMP yang difilter juga dapat menghasilkan Down. Unknown menunjukkan kegagalan pengukuran. Data lama menandai sampel berusia lebih dari 135 detik. Siklus dapat memanjang jika terlalu banyak target tidak merespons.
- SNMP GET sysUpTime.0 sekitar 5 menit sekali mengukur uptime agen. Gagal SNMP tidak mengubah status ICMP. Browser mengambil data setiap 30 detik. Grafik menampilkan rata-rata sampel yang tersedia per menit selama satu jam, tanpa mengisi celah dengan nol. Retensi mentah 7 hari.
- Gangguan aktif adalah kondisi terakhir, belum mencakup notifikasi, eskalasi atau riwayat insiden. SNMPv3, CPU, memori dan trafik interface masih dalam roadmap.
- Pengujian di GitHub Actions menggunakan database terisolasi, simulator SNMP loopback dan browser desktop serta mobile. Jangan jalankan skrip CI pada database operasional.

## Instalasi baru

Jalankan dari folder proyek dengan Docker Compose serta OpenSSL tersedia.

```sh
sh start.sh
```

Buka [konsol lokal](http://127.0.0.1:8080) dan gunakan akun `admin`. Password acak ada di baris ADMIN_PASSWORD dalam file lokal `.env`. Jangan kirim file itu atau memasukkannya ke Git. Perintah pertama memerlukan internet untuk mengunduh image dan dependensi. Jika port 8080 dipakai, ubah port host di compose.yaml.

- Admin dapat menambah, mengedit, menjeda, mengimpor, dan menghapus perangkat. Tambahkan OPERATOR_PASSWORD dan VIEWER_PASSWORD yang berbeda ke .env untuk mengaktifkan akun `operator` dan `viewer` (minimal 14 karakter). Keduanya hanya dapat membaca inventaris pada rilis ini. Jalankan ulang `sh start.sh` setelah perubahan.
- Gunakan [example.csv](example.csv) sebagai contoh. Alamat IP contoh adalah data dokumentasi. Maksimum 500 perangkat dan 1 MiB per impor. IP yang sama pada site yang sama dilewati. Baris tidak valid membatalkan batch.
- Sesi disimpan di memori selama maksimal 8 jam. Restart aplikasi mengakhiri semua sesi. Skema PostgreSQL dibuat otomatis. Hentikan dengan `docker compose down` agar volume tetap tersimpan. Simpan .env selama volume masih digunakan.
- Port aplikasi hanya mendengarkan di loopback host. Gunakan reverse proxy HTTPS untuk akses jarak jauh dan batasi akses sesuai kebijakan organisasi. Jangan masukkan community string atau rahasia lain ke kolom inventaris.

## Pengujian

Build Docker menjalankan unit test Go. Uji integrasi di smoke.sh khusus database kosong sementara dengan akun admin dan viewer aktif. Skrip menambah dua perangkat contoh. Jangan jalankan pada data operasional. Build UI terpisah menggunakan Node 24 melalui `npm install` dan `npm run build`.

## Roadmap

Target awal adalah pilot on-premise di satu lokasi dengan 50 perangkat dan 500 interface. Estimasi di bawah mengasumsikan satu engineer penuh waktu, perangkat lab tersedia, dan akses monitoring read-only sudah siap. Durasi dihitung dari awal implementasi.

| Rilis | Waktu | Fitur | Kriteria selesai |
| --- | --- | --- | --- |
| v0.1 | Minggu 1–2 | Docker Compose, migrasi database, login lokal, peran admin/operator/viewer, inventaris manual dan CSV, site dan tag | Instalasi baru berhasil, impor ulang tidak menduplikasi perangkat, viewer tidak bisa mengubah inventaris |
| v0.2 | Minggu 3–4 | Poller ICMP dan SNMPv3, opsi v2c untuk perangkat lama, identitas perangkat, uptime, latency, packet loss, status dan trafik interface | Polling berjalan terjadwal, hasil cocok dengan counter lab, timeout SNMP dibedakan dari perangkat down |
| v0.3 | Minggu 5–6 | Dashboard NOC, detail perangkat, grafik 1 jam sampai 30 hari, Top N, CPU dan memori pada profil yang didukung, custom OID | Operator bisa membuka grafik dari dashboard, memfilter site dan melihat umur data serta metrik yang tidak tersedia |
| v0.4 | Minggu 7–8 | Alert threshold, acknowledge, maintenance, email dan webhook, riwayat insiden, backup dan restore | Simulasi gangguan menghasilkan satu insiden dan satu recovery, restore berhasil, uji beban pilot lulus |
| v0.5 | Minggu 9–10 | F5 BIG-IP, Palo Alto dan Cisco, template per model dan versi | Hasil tiap profil dibandingkan dengan CLI atau GUI perangkat lab dan dicatat dalam matriks kompatibilitas |
| v0.6 | Minggu 11–12 | Topologi LLDP/CDP dari perangkat terdaftar, korelasi uplink, laporan availability dan ekspor CSV | Putusnya satu uplink menampilkan akar gangguan dan daftar perangkat terdampak, laporan cocok dengan timeline uji |
| v1.0 | Setelah evaluasi pilot | OIDC, TOTP, audit, isolasi tenant, distributed poller, HA dan pemulihan bencana | Uji isolasi antar-tenant, failover, kehilangan koneksi site dan pemulihan data lulus sebelum produksi |

## Arsitektur usulan

- React dan TypeScript dengan ECharts untuk dashboard.
- Go untuk REST API, scheduler, worker polling dan evaluasi alert. Batasi konkurensi global serta per perangkat.
- PostgreSQL untuk inventaris, aturan dan insiden. TimescaleDB untuk sampel dan agregasi. Mulai dengan satu database dan antrean pekerjaan persisten.
- Docker Compose untuk lab. Tempatkan poller di jaringan manajemen. Akses web lewat HTTPS.
- Simpan waktu dalam UTC dan tampilkan sesuai zona site. Default Asia/Jakarta.
- Enkripsi kredensial perangkat dengan kunci di luar database. Jangan simpan rahasia di Git, log, atau respons API. Batasi target polling ke perangkat dan jaringan yang disetujui admin.

## Aturan monitoring pilot

1. Jalankan ICMP setiap 60 detik dan SNMP setiap 5 menit. Jika ICMP diblokir, pilih SNMP sebagai pemeriksaan utama. Tandai data kedaluwarsa jika dua interval terlewat. Jika poller gagal, tampilkan status Unknown.
2. Hitung bit per detik dari selisih counter oktet 64-bit dikali delapan dibagi waktu aktual. Hitung persentase masuk dan keluar terpisah berdasarkan kapasitas interface. Abaikan interval reset counter. Jika kapasitas tidak diketahui, tampilkan bps saja.
3. Buka insiden setelah tiga kegagalan pemeriksaan utama berturut-turut. Tutup setelah dua keberhasilan. Abaikan interface yang sengaja dimatikan. Saat maintenance, simpan sampel dan tahan notifikasi.
4. Contoh awal alert utilisasi per arah di atas 85% selama tiga sampel, pulih di bawah 75% selama dua sampel. Semua ambang dapat diatur per grup.
5. Simpan sampel mentah 30 hari dan agregat per jam 12 bulan. Laporkan durasi Unknown dan maintenance terpisah dari downtime.

## Validasi pilot

- Jalankan selama 72 jam dengan 50 perangkat dan 500 interface. Target minimal 99% pekerjaan dimulai sesuai jadwal dengan toleransi 10% dari interval. Catat CPU, RAM, ukuran database dan durasi polling p95.
- Uji timeout, kredensial salah, reboot, perubahan indeks interface, putusnya poller dan kegagalan pengiriman notifikasi. Pastikan tidak ada lonjakan trafik palsu atau duplikasi insiden.
- Gunakan simulator untuk pengujian otomatis dan perangkat nyata untuk validasi vendor. Target kapasitas masih perlu dibuktikan.

## Prioritas profil vendor

| Vendor | Metrik yang akan divalidasi |
| --- | --- |
| F5 BIG-IP | CPU per TMM dan per core bila tersedia, HA, virtual server, pool dan member, masa berlaku sertifikat |
| Palo Alto | CPU management plane dan data plane, sesi aktif dan kapasitas, HA |
| Cisco | CPU, memori, suhu, power supply, status tetangga BGP dan OSPF |

Gunakan API read-only jika metrik tidak tersedia melalui SNMP. Tampilkan N/A untuk metrik yang tidak didukung.

## Sprint pertama

- [ ] Siapkan struktur backend, frontend, migrasi, CI dan simulator.
- [ ] Buat alur bootstrap admin, kontrol akses dan penyimpanan kredensial.
- [ ] Implementasikan inventaris, validasi CSV dan pengujian akses per peran.
- [ ] Demo instalasi bersih sampai perangkat pertama tersimpan dan siap dipolling.

NetFlow, backup konfigurasi dan analisis insiden berbasis AI masuk backlog setelah kualitas data dan alert pilot terukur.
