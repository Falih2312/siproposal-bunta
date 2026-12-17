# SiProposal - Kecamatan Bunta

Sistem Informasi Pengajuan, Verifikasi, dan Pelacakan Proposal Kegiatan/Bantuan **Pemerintah Kecamatan Bunta, Kabupaten Banggai**.
*Develop by Djamaludin Musa, SKM*

## Pembaruan Versi Terbaru
1. **Header Credit:** Menampilkan identitas pengembang `Develop by Djamaludin Musa, SKM` pada bilah atas header aplikasi.
2. **Fitur Lihat Password (Eye Toggle):** Tombol ikon mata pada halaman Login Admin untuk memeriksa hasil ketikan password sebelum menekan tombol Masuk Admin.
3. **Navigasi Riwayat Browser (Anti-Close) & Tombol Exit Submenu:**
   - Manajemen state `window.history.pushState` & `popstate` sehingga tombol *Back* pada browser/HP kembali **1 langkah** ke menu sebelumnya dan **tidak menutup tab/halaman browser**.
   - Tombol **Exit / Tutup Jendela (`✕`)** pada sudut kanan atas setiap jendela menu/submenu maupun modal.

## Struktur File Siap Deploy
- `index.html` — Antarmuka utama aplikasi (Landing, Form Pengajuan, Lacak Kode 3-Karakter, Login & Dashboard Admin).
- `app.js` — Logika aplikasi, integrasi Supabase (`proposals`, `admin_accounts`, storage PDF), navigasi history 1-langkah, dan toggle password.
- `tailwind-config.js` — Konfigurasi tema Tailwind CSS.
- `netlify.toml` — Konfigurasi deploy Netlify & penghapusan badge/iframe injeksi via CSP.
