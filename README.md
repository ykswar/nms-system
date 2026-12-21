# NMS System

Sistem monitoring jaringan untuk tim NOC. Dari dashboard, operator bisa melihat perangkat yang bermasalah, menelusuri grafik interface, lalu memeriksa riwayat alert.

**v0.1 · Pilot lokal** — Login, ringkasan inventaris, pencarian, filter site, tambah, hapus dan impor CSV. Polling serta alert belum aktif. Jumlah perangkat berasal dari database lokal.

## Menjalankan di Mac

Buka Docker Desktop dan jalankan dari folder proyek dengan Docker Compose serta OpenSSL tersedia.

```sh
sh start.sh
```

Buka [konsol lokal](http://127.0.0.1:8080) dan gunakan akun `admin`. Password acak ada di baris ADMIN_PASSWORD dalam file lokal `.env`. Jangan kirim file itu atau memasukkannya ke Git. Perintah pertama memerlukan internet untuk mengunduh image dan dependensi. Jika port 8080 dipakai, ubah port host di compose.yaml.

- Admin dapat menambah, mengimpor, dan menghapus perangkat. Tambahkan OPERATOR_PASSWORD dan VIEWER_PASSWORD yang berbeda ke .env untuk mengaktifkan akun `operator` dan `viewer` (minimal 14 karakter). Keduanya hanya dapat membaca inventaris pada rilis ini. Jalankan ulang `sh start.sh` setelah perubahan.
- Gunakan [example.csv](example.csv) sebagai contoh. Alamat IP contoh adalah data dokumentasi. Maksimum 500 perangkat dan 1 MiB per impor. IP yang sama pada site yang sama dilewati. Baris tidak valid membatalkan batch.
- Sesi disimpan di memori selama maksimal 8 jam. Restart aplikasi mengakhiri semua sesi. Skema PostgreSQL dibuat otomatis. Hentikan dengan `docker compose down` agar volume tetap tersimpan. Simpan .env selama volume masih digunakan.
- Pilot hanya mendengarkan di loopback host. Jangan buka ke internet. TLS, manajemen pengguna individual, audit dan penyimpanan kredensial perangkat belum tersedia. Jangan masukkan community string atau rahasia lain ke kolom inventaris.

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
