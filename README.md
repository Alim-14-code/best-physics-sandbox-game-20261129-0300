# RUNTUH — Sandbox Fisika 2D

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Alim-14-code/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Alim-14-code/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**RUNTUH** adalah sandbox fisika 2D yang berjalan di browser desktop: bangun menara,
jembatan, katapel, dan kendaraan dari balok, beam, roda, bola, dan tali — lalu uji
sampai runtuh. Mesin fisikanya ditulis sendiri dari nol (tanpa library): gravitasi,
tumbukan, tumpukan, sendi/joint yang bisa putus, dan ledakan.

## Cara main

Jalankan `node serve.ts`, lalu buka http://localhost:8080 di desktop Chrome.
Tidak ada build step, tidak ada network request — semua file statis di `game/`.

1. **Pilih alat** di toolbar, lalu klik / seret di arena untuk meletakkan bagian.
2. **Pegang** (alat 1) untuk menyeret bagian yang sudah ada; **← →** mengemudikan
   kendaraan (roda berputar).
3. **Preset** sekali klik: Menara, Jembatan, Katapel, Kendaraan.
4. Tekan **UJI RUNTUH** (T): angin kencang mengguncang bangunan selama 4 detik,
   lalu muncul hasil — tinggi yang bertahan, bagian yang masih berdiri, dan
   persentase keruntuhan.
5. **Bom** (7) meledakkan apa pun di sekitarnya; **F** menembakkan katapel.

## Kontrol

| Input | Aksi |
| --- | --- |
| 1–8 | Pilih alat: Pegang, Balok, Beam, Roda, Bola, Tali, Bom, Hapus |
| Klik / seret | Letakkan bagian, tarik tali, pegang benda, ledakkan |
| ← → / A D | Mengemudi (roda kendaraan) |
| Spasi / P | Jeda / lanjut |
| T | Uji runtuh |
| F | Tembak katapel |
| C | Bersihkan arena |
| Slider | Gravitasi (0–3×) dan angin |

## Fitur fisika

- **Mesin rigid-body sendiri** (`game/src/physics.js`): kotak & lingkaran, tumbukan
  SAT dengan manifold kontak, impulse solver dengan gesekan & restitusi, koreksi
  posisi agar tumpukan stabil.
- **Joint/sendi** (`createJoint`): tali, as roda, lengan katapel — bisa putus kalau
  gaya melewati batas (jembatan punya sambungan tengah yang memang lemah).
- **Runtuh & skor** (`game/src/world.js`): tiap bagian mengingat posisi awalnya;
  hasil uji menunjukkan tinggi bertahan (meter), bagian berdiri x/y, dan meter
  keruntuhan.
- **Preset deterministik**: `?shot=start|play|end&seed=N` menampilkan adegan yang
  sama setiap kali — dipakai untuk screenshot.
- **Suasana**: langit, awan bergerak, bukit, bayangan tanah, partikel debu &
  ledakan, dan guncangan layar saat bom meledak.

## Struktur kode

- `game/index.html` — toolbar & HUD (DOM) + canvas
- `game/src/config.js` — semua angka tuning & palet material
- `game/src/random.js` — RNG seed (mulberry32)
- `game/src/physics.js` — mesin fisika: body, tumbukan, solver, joint, ledakan
- `game/src/world.js` — state, spawn, preset, skor & uji runtuh
- `game/src/render.js` — gambar: material bertekstur, partikel, panel
- `game/src/input.js` — mouse & keyboard
- `game/src/shots.js` — adegan screenshot deterministik
- `game/src/main.js` — boot, loop, wiring toolbar
- `main.ts` — menyalin `game/` + `screenshots/` ke `/output` dan menulis dossier
- `serve.ts` — server statis lokal untuk play-testing

Lisensi: MIT.
