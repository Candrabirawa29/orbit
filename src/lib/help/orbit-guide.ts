export type OrbitGuidePageId =
  | "knowledge"
  | "focus"
  | "breathing"
  | "tasks"
  | "routines"
  | "analytics"
  | "coach"
  | "workspace"
  | "home";

export interface OrbitGuideStep {
  step: string;
  title: string;
  detail: string;
}

export interface OrbitPageGuide {
  id: OrbitGuidePageId;
  pageLabel: string;
  headline: string;
  summary: string;
  steps: OrbitGuideStep[];
  quickTips: string[];
  relatedScienceIds: string[];
  primaryHref: string;
  primaryCta: string;
  keywords: string[];
}

export interface OrbitFaqItem {
  id: string;
  category: "Ruang Pengetahuan" | "Fokus & Napas" | "Analitik & AI" | "Privasi & Ruang";
  question: string;
  answer: string;
  actionLabel?: string;
  actionHref?: string;
  pageIds: OrbitGuidePageId[];
  keywords: string[];
}

export interface OrbitScienceInsight {
  id: string;
  title: string;
  featureBadge: string;
  featureHref: string;
  evidenceStrength: "Bukti Sangat Kuat" | "Bukti Kuat" | "Bukti Moderat–Kuat";
  myth: string;
  fact: string;
  howOrbitApplies: string;
  citations: string[];
  honestNote: string;
  keywords: string[];
}

export const ORBIT_PAGE_GUIDES: OrbitPageGuide[] = [
  {
    id: "knowledge",
    pageLabel: "Ruang Pengetahuan",
    headline: "Alur Lengkap: Catatan/Konsep → Uji Catatan → Kartu Recall → FSRS",
    summary:
      "Ruang Pengetahuan memisahkan tempat memahami materi (Word Editor penuh) dari latihan penguatan ingatan (Kartu Recall & penjadwal FSRS).",
    steps: [
      {
        step: "1",
        title: "Tulis di Catatan atau Konsep Pengetahuan",
        detail:
          "Gunakan tab Catatan untuk materi kuliah/ringkasan, dan tab Konsep Pengetahuan untuk hukum, istilah ilmiah, teori, atau mekanisme lintas disiplin — keduanya memakai Word Editor penuh dan tautan mata kuliah bersifat opsional.",
      },
      {
        step: "2",
        title: "Klik Uji Catatan di dalam Editor",
        detail:
          "Uji dirimu langsung dengan mode Uji Instan (tebak bagian kosong/cloze tanpa AI) atau pakai Ekstrak Kartu AI untuk mengubah poin penting menjadi 3–5 kartu tanya-jawab.",
      },
      {
        step: "3",
        title: "Simpan ke Bank Kartu Recall",
        detail:
          "Semua kartu hasil ekstrak AI maupun kartu manual tersimpan di tab Kartu Recall dalam format Depan (Pertanyaan/Konsep) → Belakang (Jawaban Inti) dan tetap tertaut ke dokumen aslinya.",
      },
      {
        step: "4",
        title: "Latih 3–5 Menit/Hari lewat Latih Recall (FSRS)",
        detail:
          "Buka jawaban setelah menebak di kepala, lalu beri nilai 1–4 (Lupa/Sulit/Ingat/Mudah). FSRS otomatis menghitung jadwal ulang tepat sebelum otakmu hampir lupa.",
      },
    ],
    quickTips: [
      "Punya catatan yang sebenarnya Konsep Pengetahuan? Buka dokumennya → ubah dropdown Tipe Konten di panel kanan dalam 1 klik.",
      "Mau latihan persiapan ujian besok meski kartu belum jatuh tempo? Centang Mode Latihan Bebas / Pra-Ujian di modal Latih Recall.",
    ],
    relatedScienceIds: ["fsrs-active-recall"],
    primaryHref: "/app/knowledge",
    primaryCta: "Buka Ruang Pengetahuan",
    keywords: [
      "catatan",
      "konsep",
      "pengetahuan",
      "kartu",
      "recall",
      "fsrs",
      "uji catatan",
      "cloze",
      "flashcard",
      "spaced repetition",
    ],
  },
  {
    id: "focus",
    pageLabel: "Ruang Fokus",
    headline: "Pilih Ritme Fokus yang Sesuai Berat Tugasmu",
    summary:
      "Orbit menyediakan Pomodoro, Flowtime (Adaptif), dan Stopwatch agar kamu tidak terpaksa memotong konsentrasi saat sedang mendalami tugas berat.",
    steps: [
      {
        step: "1",
        title: "Pilih Mode Timer",
        detail:
          "Pakai Pomodoro (25/5) saat butuh pemicu mulai untuk tugas ringan/rutin, atau Flowtime saat mengerjakan coding, riset, atau analisis mendalam agar aliran fokus tidak terpotong.",
      },
      {
        step: "2",
        title: "Tautkan Tugas / Mata Kuliah (Opsional)",
        detail:
          "Menautkan sesi fokus membantu Analitik memetakan pola belajarmu tanpa mengganggu privasi catatan.",
      },
      {
        step: "3",
        title: "Ambil Jeda Proporsional",
        detail:
          "Setelah selesai, ikuti saran jeda Work-Rest (5–18 menit) dan lepaskan pandangan dari layar sejenak agar atensi benar-benar pulih.",
      },
    ],
    quickTips: [
      "Widget timer tetap melayang saat kamu pindah ke Catatan atau Tugas sehingga sesi tidak putus.",
      "Audio ambient bersifat sintetis non-lirik (default hening) karena musik berlirik terbukti mengganggu pemahaman bacaan.",
    ],
    relatedScienceIds: ["adaptive-focus", "guided-breathing"],
    primaryHref: "/app/focus",
    primaryCta: "Buka Ruang Fokus",
    keywords: ["fokus", "pomodoro", "flowtime", "stopwatch", "timer", "istirahat", "break", "ambient"],
  },
  {
    id: "breathing",
    pageLabel: "Studio Napas",
    headline: "Reset Fokus & Turunkan Ketegangan dalam 1–2 Menit",
    summary:
      "Latihan pernapasan lambat membantu menenangkan sistem saraf sebelum ujian, presentasi, atau saat otak mulai penat di sela sesi fokus.",
    steps: [
      {
        step: "1",
        title: "Mulai dengan Cyclic Sighing (Default #1)",
        detail:
          "Dua tarikan napas lembut lalu embusan panjang perlahan tanpa menahan napas — paling aman dan unggul dalam uji klinis perbaikan mood & penurunan laju napas.",
      },
      {
        step: "2",
        title: "Pilih Slow 6 BPM atau Box Breathing",
        detail:
          "Slow 6 BPM (tarik 4 dtk, embus 6 dtk) optimal untuk menaikkan ketenangan fisiologis (HRV), sementara Box Breathing (4-4-4-4) tersedia jika kamu menyukai ritme simetris.",
      },
      {
        step: "3",
        title: "Berhenti Kapan Saja Jika Tidak Nyaman",
        detail:
          "Alat ini bersifat non-medis. Jika terasa pusing saat menahan napas, langsung pindah ke pola tanpa tahan napas atau hentikan sesi.",
      },
    ],
    quickTips: [
      "Cukup 1–3 menit di antara dua sesi fokus berat untuk membantu otak kembali jernih.",
    ],
    relatedScienceIds: ["guided-breathing", "adaptive-focus"],
    primaryHref: "/app/breathing",
    primaryCta: "Buka Studio Napas",
    keywords: ["napas", "breathing", "box breathing", "cyclic sighing", "stres", "panik", "tenang", "hrv"],
  },
  {
    id: "tasks",
    pageLabel: "Tugas & Perencanaan",
    headline: "Kelola Tenggat Pribadi & Tugas Ruang dalam 3 Tampilan",
    summary:
      "Semua tugas pribadimu jalan 100% mandiri (meski belum bergabung ke ruang belajar mana pun) dengan tampilan Daftar, Papan Kanban, dan Kalender.",
    steps: [
      {
        step: "1",
        title: "Catat Tugas & Prioritas",
        detail:
          "Tentukan tenggat dan prioritas agar tugas paling krusial selalu tampil di bagian atas.",
      },
      {
        step: "2",
        title: "Ganti Tampilan Daftar / Kanban / Kalender",
        detail:
          "Gunakan Kanban untuk memantau progres (Belum Mulai → Dikerjakan → Selesai) dan Kalender untuk melihat kepadatan deadline mingguan.",
      },
      {
        step: "3",
        title: "Eksekusi Langsung di Ruang Fokus",
        detail:
          "Buka tugas yang mau dikerjakan lalu mulai sesi fokus agar progres dan waktu belajar otomatis tercatat.",
      },
    ],
    quickTips: [
      "Tugas pribadi di /app/tasks tidak pernah terlihat oleh anggota ruang belajar lain.",
    ],
    relatedScienceIds: ["analytics-habits-srl"],
    primaryHref: "/app/tasks",
    primaryCta: "Buka Tugas Saya",
    keywords: ["tugas", "task", "kanban", "kalender", "deadline", "prioritas", "tenggat"],
  },
  {
    id: "routines",
    pageLabel: "Life Systems",
    headline: "Bangun Kebiasaan Bertahap Tanpa Jebakan Streak Rapuh",
    summary:
      "Life Systems dirancang untuk konsistensi realistis jangka panjang: mulai kecil (≤ 3–5 kebiasaan inti) dengan toleransi grace-day agar satu hari bolong tidak mematikan semangatmu.",
    steps: [
      {
        step: "1",
        title: "Fokus pada 3–5 Kebiasaan Inti",
        detail:
          "Terlalu banyak kebiasaan sekaligus justru menurunkan keberhasilan. Orbit memberi pengingat bila daftar harianmu mulai terlalu padat.",
      },
      {
        step: "2",
        title: "Gunakan Rencana If–Then",
        detail:
          "Kaitkan kebiasaan ke pemicu nyata (misal: 'Setelah sarapan, saya latihan 5 kartu FSRS selama 5 menit').",
      },
      {
        step: "3",
        title: "Pantau Konsistensi Mingguan Toleran",
        detail:
          "Absen 1 hari tidak merusak pembentukan kebiasaan secara ilmiah — yang penting langsung lanjut kembali keesokan harinya.",
      },
    ],
    quickTips: [
      "Template rutinitas bisa kamu pakai sendiri atau dibagikan di ruang belajar secara sukarela.",
    ],
    relatedScienceIds: ["analytics-habits-srl"],
    primaryHref: "/app/routines",
    primaryCta: "Buka Life Systems",
    keywords: ["rutinitas", "kebiasaan", "habit", "life systems", "streak", "konsistensi", "if-then"],
  },
  {
    id: "analytics",
    pageLabel: "Analitik Belajar",
    headline: "Evaluasi Hasil Belajar Nyata & Refleksi Mingguan",
    summary:
      "Jam duduk lama tidak otomatis berarti paham. Analitik Orbit menampilkan retensi FSRS, tren fokus, dan refleksi mingguan SRL agar kamu melihat progres belajar yang sesungguhnya.",
    steps: [
      {
        step: "1",
        title: "Baca Tren & Metrik Hasil",
        detail:
          "Lihat perbandingan tren jam fokus antarperiode sekaligus indikator hasil (retensi FSRS, penyelesaian tugas, dan konsistensi).",
      },
      {
        step: "2",
        title: "Lakukan Refleksi Mingguan (Weekly SRL)",
        detail:
          "Catat strategi apa yang berhasil minggu ini dan hambatan apa yang perlu diubah minggu depan.",
      },
      {
        step: "3",
        title: "Lanjutkan Diskusi ke AI Study Coach",
        detail:
          "Klik tombol AI Coach kapan saja untuk membedah pola belajarmu di ruang obrolan khusus (/app/coach).",
      },
    ],
    quickTips: [
      "Data analitik pribadimu tidak pernah terlihat oleh teman sekelas maupun pengelola ruang.",
    ],
    relatedScienceIds: ["analytics-habits-srl"],
    primaryHref: "/app/analytics",
    primaryCta: "Buka Analitik Belajar",
    keywords: ["analitik", "grafik", "tren", "refleksi", "srl", "metakognisi", "heatmap"],
  },
  {
    id: "coach",
    pageLabel: "AI Study Coach",
    headline: "Diskusi Materi & Evaluasi Belajar dengan Mode Sokratik",
    summary:
      "Halaman khusus AI Study Coach dirancang bersih tanpa distraksi untuk membedah konsep sulit, menguji pemahaman catatanmu, dan menyusun strategi belajar.",
    steps: [
      {
        step: "1",
        title: "Aktifkan Mode Sokratik Saat Belajar Materi Baru",
        detail:
          "Mode Sokratik membuat AI menahan jawaban instan dan memandumu berpikir bertahap lewat pertanyaan agar memori jangka panjang tetap terlatih.",
      },
      {
        step: "2",
        title: "Buat Obrolan Terpisah per Materi, Mata Kuliah, atau Catatan",
        detail:
          "Klik + Obrolan Baru lalu pilih sumber lewat tombol Sumber (atau langsung klik Tanya AI di dalam halaman materi mata kuliah) agar setiap topik punya ruang diskusi dan brainstorming sendiri seperti NotebookLM.",
      },
      {
        step: "3",
        title: "Kelola Memori, Ganti Nama, & Edit Pesan Kapan Saja",
        detail:
          "Setiap obrolan dapat diganti namanya atau dihapus dari daftar kiri. Kamu juga bisa mengedit pertanyaan sebelumnya, meminta jawaban ulang, atau mengatur memori belajar di tombol Memori.",
      },
    ],
    quickTips: [
      "Gunakan AI Coach untuk memahami 'mengapa' sebuah konsep bekerja—bukan untuk menyalin jawaban tugas mentah-mentah.",
    ],
    relatedScienceIds: ["socratic-ai"],
    primaryHref: "/app/coach",
    primaryCta: "Buka AI Study Coach",
    keywords: ["ai coach", "coach", "sokratik", "socratic", "chat", "mentor", "diskusi", "memori"],
  },
  {
    id: "workspace",
    pageLabel: "Ruang Belajar & Privasi",
    headline: "Kolaborasi Aman Tanpa Pengawasan & Tanpa Leaderboard",
    summary:
      "Ruang Belajar menyatukan materi, pengumuman, tugas kelas, dan check-in target mingguan sambil tetap menjaga privasi data belajar pribadimu.",
    steps: [
      {
        step: "1",
        title: "Privasi Default Selalu HIDDEN",
        detail:
          "Statistik fokus pribadimu tidak otomatis dibagikan ke ruang belajar. Kamu bisa mengaturnya kapan saja di Pengaturan Privasi (HIDDEN vs SHARED).",
      },
      {
        step: "2",
        title: "Kolaborasi Berbasis Tujuan Bersama",
        detail:
          "Gunakan Check-In Target Mingguan dan berbagi catatan secara sukarela — Orbit sengaja tidak menampilkan leaderboard jam belajar kompetitif.",
      },
      {
        step: "3",
        title: "Perlindungan k-Anonymity",
        detail:
          "Analitik agregat ruang tidak pernah menampilkan tabel menit per nama anggota dan menegakkan ambang anonimitas kelompok.",
      },
    ],
    quickTips: [
      "Menyimpan catatan di Ruang Pengetahuan tetap bersifat PRIVATE sampai kamu sendiri memilih membagikannya ke ruang belajar.",
    ],
    relatedScienceIds: ["collaborative-privacy"],
    primaryHref: "/app/settings",
    primaryCta: "Cek Pengaturan Privasi",
    keywords: ["ruang", "workspace", "kelas", "privasi", "hidden", "shared", "kolaborasi", "check-in", "anonymity"],
  },
  {
    id: "home",
    pageLabel: "Beranda Pribadi",
    headline: "Satu Ekosistem Belajar dari Mandiri hingga Kolaborasi",
    summary:
      "Seluruh alat belajar Orbit (Catatan, Konsep, FSRS, Fokus, Napas, Life Systems, Tugas, Analitik & AI Coach) berfungsi 100% tanpa perlu bergabung ke ruang belajar mana pun.",
    steps: [
      {
        step: "1",
        title: "Rencanakan di Tugas Saya",
        detail: "Pilih 1–3 prioritas utama hari ini lewat tampilan Daftar, Kanban, atau Kalender.",
      },
      {
        step: "2",
        title: "Eksekusi di Ruang Fokus + Studio Napas",
        detail: "Gunakan Pomodoro atau Flowtime, lalu ambil jeda napas 1–2 menit bila otak mulai lelah.",
      },
      {
        step: "3",
        title: "Simpan & Kunci Memori di Ruang Pengetahuan",
        detail: "Tulis catatan atau konsep pengetahuan, lalu ubah poin kunci jadi Kartu Recall berjadwal FSRS.",
      },
    ],
    quickTips: [
      "Tekan Shift + ? kapan saja untuk membuka panel Panduan & Sains Belajar ini.",
    ],
    relatedScienceIds: ["fsrs-active-recall", "adaptive-focus", "socratic-ai"],
    primaryHref: "/app",
    primaryCta: "Ke Beranda Pribadi",
    keywords: ["beranda", "mulai", "awal", "orbit", "onboarding", "panduan"],
  },
];

export const ORBIT_FAQ_ITEMS: OrbitFaqItem[] = [
  {
    id: "faq-fsrs-flow",
    category: "Ruang Pengetahuan",
    question: "Bagaimana alur kerja Catatan, Uji Catatan, Kartu Recall, dan FSRS?",
    answer:
      "1) Tulis/paste materi di Catatan atau Konsep Pengetahuan. 2) Klik 'Uji Catatan' di dalam editor untuk tes instan (cloze) atau Ekstrak Kartu AI. 3) Kartu yang disimpan masuk ke tab Kartu Recall (format Depan → Belakang). 4) Setiap hari klik 'Latih Recall': algoritma FSRS otomatis menjadwalkan ulang tiap kartu tepat menjelang kamu hampir lupa berdasarkan penilaian 1–4.",
    actionLabel: "Buka Ruang Pengetahuan",
    actionHref: "/app/knowledge",
    pageIds: ["knowledge", "home"],
    keywords: ["fsrs", "uji catatan", "kartu recall", "alur", "cara pakai", "spaced repetition"],
  },
  {
    id: "faq-notes-vs-concepts",
    category: "Ruang Pengetahuan",
    question: "Apa bedanya tab Catatan, Konsep Pengetahuan, dan Kartu Recall?",
    answer:
      "Catatan dipakai untuk materi kuliah, ringkasan, cheat sheet, panduan belajar, atau ide proyek. Konsep Pengetahuan dipakai untuk hukum (misal Hukum Goodhart), istilah ilmiah, bias kognitif, atau mekanisme biologis/psikologis — keduanya memakai Word Editor penuh. Sedangkan Kartu Recall adalah bank flashcard ringkas (Pertanyaan → Jawaban) untuk latihan memori FSRS lintas semua catatan dan konsep.",
    actionLabel: "Lihat Konsep Pengetahuan",
    actionHref: "/app/knowledge",
    pageIds: ["knowledge"],
    keywords: ["beda", "catatan", "konsep pengetahuan", "kartu recall", "kamus", "editor"],
  },
  {
    id: "faq-recall-empty-doc",
    category: "Ruang Pengetahuan",
    question: "Kenapa di dropdown Latih Recall beberapa catatan tertulis 'belum ada kartu'?",
    answer:
      "Latih Recall (FSRS) melatih kartu tanya-jawab yang tertaut ke dokumen tersebut. Jika sebuah catatan atau konsep belum punya kartu, kamu tetap bisa memilihnya di dropdown lalu klik tombol 'Uji Instan / Ekstrak Kartu AI →' untuk langsung mengetes dirimu atau membuat kartu FSRS otomatis dalam sekali klik.",
    actionLabel: "Buka Ruang Pengetahuan",
    actionHref: "/app/knowledge",
    pageIds: ["knowledge"],
    keywords: ["belum ada kartu", "dropdown", "active recall", "ekstrak ai", "kosong"],
  },
  {
    id: "faq-optional-course",
    category: "Ruang Pengetahuan",
    question: "Apakah Catatan atau Konsep Pengetahuan wajib ditautkan ke mata kuliah?",
    answer:
      "Tidak wajib. Kolom Mata Kuliah selalu bersifat opsional ('Umum / Tanpa Mata Kuliah') sehingga kamu bebas mencatat pengetahuan umum, riset mandiri, maupun topik lintas disiplin.",
    pageIds: ["knowledge", "tasks"],
    keywords: ["mata kuliah", "matkul", "opsional", "wajib", "umum"],
  },
  {
    id: "faq-pomodoro-vs-flowtime",
    category: "Fokus & Napas",
    question: "Lebih bagus pakai Pomodoro atau Flowtime di Ruang Fokus?",
    answer:
      "Gunakan Pomodoro (25/5) ketika kamu sedang sulit memulai atau mengerjakan tugas rutin/administratif. Gunakan Flowtime (Adaptif) ketika mengerjakan tugas analitis mendalam seperti coding, menulis makalah, atau memecahkan soal sulit—riset Smits et al. (2025) menunjukkan jeda kaku 25/5 lebih cepat memicu kelelahan dibanding ritme swa-atur.",
    actionLabel: "Buka Ruang Fokus",
    actionHref: "/app/focus",
    pageIds: ["focus", "home"],
    keywords: ["pomodoro", "flowtime", "fokus", "timer", "lelah", "deep work"],
  },
  {
    id: "faq-cyclic-sighing-default",
    category: "Fokus & Napas",
    question: "Kenapa preset napas default-nya Cyclic Sighing, bukan Box Breathing?",
    answer:
      "Uji klinis RCT Balban et al. (2023) menunjukkan Cyclic Sighing (dua tarikan lembut + embusan panjang tanpa menahan napas) menghasilkan perbaikan mood dan penurunan laju napas lebih baik dibanding Box Breathing serta lebih aman bagi pengguna yang mudah pusing saat menahan napas. Box Breathing tetap tersedia sebagai pilihan preset.",
    actionLabel: "Coba Studio Napas",
    actionHref: "/app/breathing",
    pageIds: ["breathing", "focus"],
    keywords: ["cyclic sighing", "box breathing", "napas", "default", "pusing", "stres"],
  },
  {
    id: "faq-ai-coach-vs-extract",
    category: "Analitik & AI",
    question: "Apa bedanya AI Study Coach dengan Ekstrak Kartu AI di Catatan?",
    answer:
      "Ekstrak Kartu AI di dalam editor bertugas mengubah catatan panjang menjadi draf kartu Active Recall (Depan → Belakang) yang bisa kamu sunting sebelum disimpan. Sementara AI Study Coach di halaman /app/coach bertugas mengevaluasi pola belajarmu dan membimbing pemahaman konsep secara dialogis (Mode Sokratik) agar tidak memicu ketergantungan jawaban instan.",
    actionLabel: "Buka AI Study Coach",
    actionHref: "/app/coach",
    pageIds: ["coach", "analytics", "knowledge"],
    keywords: ["ai coach", "ekstrak kartu", "sokratik", "bedanya", "chatbot"],
  },
  {
    id: "faq-personal-zero-workspace",
    category: "Privasi & Ruang",
    question: "Apakah Orbit bisa dipakai 100% untuk belajar sendiri tanpa ruang/kelas?",
    answer:
      "Ya, 100% bisa. Orbit dirancang Personal-First: Beranda Pribadi, Tugas Saya (Daftar/Kanban/Kalender), Ruang Fokus, Studio Napas, Life Systems, Ruang Pengetahuan, dan Analitik & AI Coach semuanya berjalan penuh walau kamu memiliki 0 ruang belajar.",
    pageIds: ["home", "workspace", "tasks"],
    keywords: ["pribadi", "sendiri", "komunitas", "ruang", "workspace", "personal"],
  },
  {
    id: "faq-privacy-visibility",
    category: "Privasi & Ruang",
    question: "Apakah catatan pribadi dan jam fokus saya bisa dilihat teman sekelas atau admin?",
    answer:
      "Tidak. Catatan baru selalu berstatus PRIVATE sampai kamu sendiri memilih membagikannya. Statistik fokus di ruang belajar juga default HIDDEN; kalaupun kamu ubah ke SHARED, yang dibagikan hanyalah total agregat ruang tersebut (tanpa rincian per jam, tanpa catatan sesi, dan tanpa leaderboard menit per nama).",
    actionLabel: "Atur Privasi Akun",
    actionHref: "/app/settings",
    pageIds: ["workspace", "analytics", "home"],
    keywords: ["privasi", "private", "hidden", "shared", "dilihat", "admin", "leaderboard"],
  },
];

export const ORBIT_SCIENCE_INSIGHTS: OrbitScienceInsight[] = [
  {
    id: "fsrs-active-recall",
    title: "Active Recall & Penjadwalan FSRS",
    featureBadge: "Ruang Pengetahuan",
    featureHref: "/app/knowledge",
    evidenceStrength: "Bukti Sangat Kuat",
    myth: "Membaca ulang catatan dan menyorot teks berkali-kali sudah cukup untuk menghafal materi ujian.",
    fact: "Membaca ulang terasa lancar tetapi menciptakan ilusi paham. Memanggil ingatan secara aktif (active recall) disertai jeda berjarak meningkatkan retensi jangka panjang secara drastis (g = 0,50 hingga 1,01).",
    howOrbitApplies:
      "Orbit menyatukan editor catatan dengan tombol 'Uji Catatan' (Cloze & Ekstrak Kartu AI) serta penjadwal FSRS-4.5 yang menyesuaikan interval ulang tiap kartu sehingga beban review ~12,6% lebih hemat dibanding Leitner/SM-2 statis.",
    citations: [
      "Rowland (2014) — meta-analisis 159 effect sizes: testing effect g = 0,50 (jeda ≥ 24 jam g = 0,69).",
      "Adesope et al. (2017, 118 studi) — practice testing g = 0,61; Latimier et al. (2021) — spaced retrieval g = 1,01.",
      "Ye, Su & Cao (2022, KDD) — FSRS (D-S-R) menurunkan beban review ~12,6% untuk retensi setara.",
    ],
    honestNote:
      "Penilaian mandiri (self-rating) tetap bisa overconfident jika tidak jujur saat menilai; gunakan tombol 1 (Lupa) tanpa ragu saat benar-benar lupa.",
    keywords: ["active recall", "fsrs", "testing effect", "spaced repetition", "lupa", "retensi", "kartu", "memori"],
  },
  {
    id: "adaptive-focus",
    title: "Fokus Adaptif: Pomodoro vs Flowtime & Jeda",
    featureBadge: "Ruang Fokus",
    featureHref: "/app/focus",
    evidenceStrength: "Bukti Moderat–Kuat",
    myth: "Semua orang wajib belajar pakai blok kaku 25 menit fokus / 5 menit istirahat sambil dengar musik berlirik.",
    fact: "Jeda terstruktur memang menekan kelelahan, tetapi blok 25/5 yang kaku dapat memotong konsentrasi tugas berat dan lebih cepat melelahkan dibanding Flowtime. Musik berlirik juga mengganggu pemahaman bacaan (d = −0,19).",
    howOrbitApplies:
      "Ruang Fokus menyediakan Pomodoro, Flowtime (swa-atur), dan saran jeda proporsional Work-Rest (5–18 menit) dengan audio ambient non-lirik (default hening).",
    citations: [
      "Biwer et al. (2023) — jeda belajar sistematis menurunkan kelelahan dibanding tanpa struktur jeda.",
      "Smits et al. (2025, N = 94) — Pomodoro 25/5 kaku lebih cepat melelahkan dibanding Flowtime.",
      "Albulescu et al. (2022, N = 2.335) — micro-breaks ≤ 10 menit menaikkan vigor (d = 0,36); Vasilev et al. (2018) — musik berlirik ganggu bacaan (d = −0,19).",
    ],
    honestNote:
      "Bukti Flowtime masih dominan pada sesi jangka pendek (~2 jam); klaim siklus ultradian 90 menit universal sengaja tidak dipakai Orbit karena bukti empirisnya lemah.",
    keywords: ["pomodoro", "flowtime", "fokus", "jeda", "break", "musik", "kelelahan", "atensi"],
  },
  {
    id: "guided-breathing",
    title: "Regulasi Napas: Cyclic Sighing & Slow 6 BPM",
    featureBadge: "Studio Napas",
    featureHref: "/app/breathing",
    evidenceStrength: "Bukti Moderat–Kuat",
    myth: "Menahan napas lama di Box Breathing selalu menjadi teknik relaksasi terbaik untuk semua orang.",
    fact: "Embusan napas lebih panjang dari tarikan (Cyclic Sighing) dan ritme lambat ~6 napas/menit tanpa tahan napas lama terbukti lebih kuat memperbaiki mood, menurunkan laju napas, dan meningkatkan aktivitas vagal (HRV).",
    howOrbitApplies:
      "Studio Napas menempatkan Cyclic Sighing sebagai preset utama #1, Slow 6 BPM sebagai #2, dan Box Breathing sebagai #3, lengkap dengan peringatan non-medis.",
    citations: [
      "Balban et al. (2023, RCT 28 hari, N = 108) — Cyclic Sighing mengungguli Box Breathing dan Mindfulness pada perbaikan mood & laju napas.",
      "Laborde et al. (2022, 223 studi) — pernapasan lambat ~6 bpm konsisten meningkatkan aktivitas vagal / HRV.",
      "Fincham et al. (2023, 12 RCT, N = 785) — breathwork menurunkan stres swa-lapor (g = −0,35).",
    ],
    honestNote:
      "Bersifat alat regulasi non-medis dan bukan pengganti tenaga kesehatan/klinis.",
    keywords: ["napas", "cyclic sighing", "box breathing", "hrv", "stres", "mood", "vagal"],
  },
  {
    id: "analytics-habits-srl",
    title: "Metakognisi, Habit Toleran & Rencana If–Then",
    featureBadge: "Analitik & Life Systems",
    featureHref: "/app/analytics",
    evidenceStrength: "Bukti Kuat",
    myth: "Makin lama jam duduk belajar dan makin panjang streak tanpa putus, makin pasti nilai naik.",
    fact: "Durasi duduk mentah berkorelasi sangat lemah terhadap nilai (r = 0,01–0,19), sedangkan streak kaku yang patah justru memicu berhenti total. Rencana If–Then (d = 0,65) dan refleksi SRL (ES = 0,69) jauh lebih berdampak.",
    howOrbitApplies:
      "Orbit membatasi starter kebiasaan ke 3 inti + peringatan overload (>5), menerapkan konsistensi mingguan toleran, serta menonjolkan retensi FSRS & Weekly SRL Review di Analitik.",
    citations: [
      "Credé & Kuncel (2008) — waktu belajar mentah berkorelasi lemah terhadap nilai (r = 0,01) dan IPK (r = 0,12–0,19).",
      "Lally et al. (2010) & Silverman & Barasch (2023) — otomatisitas butuh median ~66 hari; absen 1 hari tidak merusak kebiasaan jika tidak dihukum streak kaku.",
      "Gollwitzer & Sheeran (2006, 94 studi) — If–Then d = 0,65; Harkin et al. (2016) & Matcha et al. (2020) — refleksi SRL ES = 0,69.",
    ],
    honestNote:
      "Korelasi metrik dalam aplikasi terhadap nilai ujian riil pengguna Orbit masih menjadi agenda evaluasi longitudinal tahap berikutnya.",
    keywords: ["metakognisi", "srl", "habit", "kebiasaan", "streak", "if-then", "analitik", "jam belajar"],
  },
  {
    id: "socratic-ai",
    title: "AI Sokratik vs Bahaya Cognitive Offloading",
    featureBadge: "AI Study Coach",
    featureHref: "/app/coach",
    evidenceStrength: "Bukti Kuat",
    myth: "Meminta AI langsung mengerjakan jawaban atau merangkum semua materi otomatis membuat belajar lebih cepat.",
    fact: "Chatbot AI tanpa pagar menaikkan skor latihan (+48%), tetapi menurunkan nilai ujian mandiri (−17%) karena memicu kemalasan metakognitif. Tutor AI Sokratik yang memberi petunjuk bertahap mencegah erosi belajar tersebut.",
    howOrbitApplies:
      "AI Study Coach menyediakan Mode Sokratik yang menahan jawaban instan, memandu langkah berpikir bertahap, serta hanya membaca catatan milikmu sendiri secara opt-in.",
    citations: [
      "Bastani et al. (2025, PNAS, N ≈ 1.000) — GPT tanpa pagar menurunkan nilai ujian mandiri −17%; GPT Tutor berpagar mencegah erosi nilai.",
      "Kestin et al. (2025, Scientific Reports, RCT Harvard) — tutor AI berpagar pedagogi mencapai > 2× median gain belajar jangka pendek.",
      "Fan et al. (2025, BJET, N = 117) — AI tanpa pagar memicu metacognitive laziness & ketergantungan kognitif.",
    ],
    honestNote:
      "AI tidak menggantikan verifikasi dosen/buku sumber; selalu cek ulang konsep kritis.",
    keywords: ["ai", "sokratik", "socratic", "cognitive offloading", "gpt", "chatgpt", "ketergantungan", "rag"],
  },
  {
    id: "collaborative-privacy",
    title: "Kolaborasi Aman Tanpa Leaderboard & Privasi UU PDP",
    featureBadge: "Ruang Belajar",
    featureHref: "/app/settings",
    evidenceStrength: "Bukti Kuat",
    myth: "Peringkat/leaderboard jam belajar antar mahasiswa membuat kelas lebih rajin dan termotivasi.",
    fact: "Leaderboard kompetitif justru menurunkan motivasi intrinsik pelajar, sementara kerja sama berbasis tujuan kolektif dalam suasana aman secara psikologis meningkatkan capaian (ES = 0,54).",
    howOrbitApplies:
      "Orbit menghapus leaderboard menit, menerapkan privasi default StudyShareMode.HIDDEN, melindungi analitik ruang dengan k-anonymity (n ≥ 15), serta mematuhi prinsip minimisasi data UU PDP.",
    citations: [
      "Kyndt et al. (2013) — cooperative learning ES = 0,54 ketika ada tujuan bersama & akuntabilitas individu.",
      "Hanus & Fox (2015) — leaderboard kompetitif kaku menurunkan motivasi intrinsik pelajar.",
      "Frazier et al. (2017) — psychological safety; Gursoy et al. (2017) — k-anonymity; UU No. 27 Tahun 2022 (UU PDP).",
    ],
    honestNote:
      "Agregat analitik ruang baru muncul saat jumlah peserta memenuhi ambang anonimitas agar identitas individu tidak bisa ditebak.",
    keywords: ["kolaborasi", "leaderboard", "privasi", "k-anonymity", "uu pdp", "ruang belajar", "motivasi"],
  },
];

export function resolvePageGuideByPath(pathname: string): OrbitPageGuide {
  const path = (pathname || "").toLowerCase();

  let targetId: OrbitGuidePageId = "home";
  if (path.includes("/knowledge") || path.includes("/glossary") || path.includes("/kosakata")) {
    targetId = "knowledge";
  } else if (path.includes("/focus")) {
    targetId = "focus";
  } else if (path.includes("/breathing")) {
    targetId = "breathing";
  } else if (path.includes("/tasks")) {
    targetId = "tasks";
  } else if (path.includes("/routines")) {
    targetId = "routines";
  } else if (path.includes("/coach")) {
    targetId = "coach";
  } else if (path.includes("/analytics")) {
    targetId = "analytics";
  } else if (path.startsWith("/w/")) {
    targetId = "workspace";
  }

  return ORBIT_PAGE_GUIDES.find((g) => g.id === targetId) ?? ORBIT_PAGE_GUIDES[ORBIT_PAGE_GUIDES.length - 1];
}

export function filterOrbitHelpContent(rawQuery: string): {
  guides: OrbitPageGuide[];
  faqs: OrbitFaqItem[];
  insights: OrbitScienceInsight[];
} {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      guides: ORBIT_PAGE_GUIDES,
      faqs: ORBIT_FAQ_ITEMS,
      insights: ORBIT_SCIENCE_INSIGHTS,
    };
  }

  const matches = (parts: (string | undefined)[]) =>
    parts.some((p) => p && p.toLowerCase().includes(q));

  const guides = ORBIT_PAGE_GUIDES.filter((g) =>
    matches([
      g.pageLabel,
      g.headline,
      g.summary,
      ...g.keywords,
      ...g.steps.flatMap((s) => [s.title, s.detail]),
      ...g.quickTips,
    ])
  );

  const faqs = ORBIT_FAQ_ITEMS.filter((f) =>
    matches([f.category, f.question, f.answer, ...f.keywords])
  );

  const insights = ORBIT_SCIENCE_INSIGHTS.filter((s) =>
    matches([
      s.title,
      s.featureBadge,
      s.myth,
      s.fact,
      s.howOrbitApplies,
      ...s.citations,
      ...s.keywords,
    ])
  );

  return { guides, faqs, insights };
}
