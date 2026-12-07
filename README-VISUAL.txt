ALIGHT MOTION TOOLS - UPDATE

- Fitur AM PREM dihapus (tab, input, tombol, bantuan, kode, CSS).
- Fitur cari (Link Video dan Judul Lagu) tidak lagi memanggil API langsung dari browser,
  jadi tidak muncul "Failed to fetch". Panggilan lewat /api/am (Vercel Function).
- /api/am mencoba API lama dulu, kalau gagal pakai jalur cadangan (tikwm) dan mengambil
  link preset dari caption + komentar video.
- Opsional: set env AM_API_BASE dan AM_API_KEY di Vercel kalau punya API sendiri.

Deploy ulang ke Vercel agar folder api/ ikut terpasang (tidak jalan kalau dibuka lewat file:// biasa).
