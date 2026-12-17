# SiProposal - Kecamatan Bunta (Smart Government Edition)

Sistem Informasi Pengajuan, Verifikasi, dan Pelacakan Proposal Kegiatan/Bantuan **Pemerintah Kecamatan Bunta, Kabupaten Banggai**.
*Develop by Djamaludin Musa, SKM*

## Fitur Utama Versi Terbaru
1. **Dashboard Admin Monitoring & Grafik (Chart.js):**
   - Kartu statistik ringkas (Total Proposal, Menunggu Verifikasi, Sedang Ditelaah, Disetujui/Direkomendasikan, Perlu Perbaikan, Total Anggaran).
   - Grafik interaktif khusus pada **Panel Admin**: Grafik Distribusi Status Proposal (Doughnut) & Grafik Sebaran per Seksi Penelaah (Bar Chart).
2. **Ekspor, Impor & Cetak Dokumen Resmi:**
   - **Export CSV/Excel** rekapitulasi seluruh proposal dari Panel Admin.
   - **Import CSV** batch proposal lama/baru langsung ke Supabase dari Panel Admin.
   - **Cetak Tanda Terima / Lembar Disposisi & Telaah Resmi** (siap print A4/F4 dengan kop Kantor Camat Bunta) serta tombol **Lihat / Unduh PDF Proposal** yang diunggah.
3. **Akses Pengusul: Edit / Perbaikan Proposal + Log Riwayat Audit (Audit Trail):**
   - Pada menu **Lacak Status Proposal**, pengusul yang memasukkan kode registrasi 3-karakter dapat **mengedit / memperbaiki data & unggah ulang revisi PDF** (selama belum berstatus final *Disetujui* atau *Ditolak*).
   - Setiap pengiriman awal, perbaikan oleh pengusul, maupun telaah/disposisi admin tercatat otomatis lengkap dengan **tanggal & jam (WITA)** pada **Riwayat Audit Perubahan (`history_log`)**.
4. **Identitas & Navigasi:**
   - Top bar header menampilkan `Develop by Djamaludin Musa, SKM`.
   - Fitur lihat ketikan password (Eye Toggle + Checkbox) pada Login Admin.
   - Navigasi `Back` 1 langkah (anti-close tab browser) dan tombol `Exit ✕` pada setiap jendela/submenu.
