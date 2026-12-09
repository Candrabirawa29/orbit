import {
  RoutineArea,
  RoutineCategory,
  RoutineDifficulty,
  RoutineItemInput,
  RoutineLinkedModule,
} from "./routine-logic";

export interface StarterRoutineTemplateSpec {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: RoutineCategory;
  difficulty: RoutineDifficulty;
  durationDays: number;
  tags: string[];
  items: RoutineItemInput[];
}

export const STARTER_ROUTINE_TEMPLATES: StarterRoutineTemplateSpec[] = [
  {
    slug: "starter-perfect-man",
    title: "Perfect Man Routine",
    subtitle: "Sistem terstruktur untuk membangun fisik, intelektual, mental, dan disiplin.",
    description:
      "Blueprint rutinitas harian seimbang yang menggabungkan pemanasan pagi, sesi deep work akademik & coding, latihan fisik sore, serta refleksi malam. Dilengkapi mode ringan (Recovery Mode) untuk hari kuliah padat.",
    category: "SELF_DEVELOPMENT",
    difficulty: "INTERMEDIATE",
    durationDays: 30,
    tags: ["Self Development", "Mahasiswa", "Balance", "Fisik & Otak"],
    items: [
      {
        sourceItemKey: "pm-wake-hydrate",
        timeBlock: "MORNING",
        startMinute: 315, // 05:15
        durationMin: 15,
        title: "Subuh, Hidrasi 500ml & Rapikan Kamar",
        description: "Awali hari tanpa menyentuh media sosial selama 20 menit pertama.",
        area: "DISCIPLINE" as RoutineArea,
        linkedModule: "NONE" as RoutineLinkedModule,
        isEssential: true,
        order: 1,
      },
      {
        sourceItemKey: "pm-morning-mobility",
        timeBlock: "MORNING",
        startMinute: 345, // 05:45
        durationMin: 20,
        title: "Mobilitas Pagi & Pemanasan Ringan",
        description: "Peregangan tulang belakang, push-up, dan paparan cahaya matahari pagi.",
        area: "PHYSICAL",
        linkedModule: "NONE",
        isEssential: false,
        order: 2,
      },
      {
        sourceItemKey: "pm-morning-breath",
        timeBlock: "MORNING",
        startMinute: 375, // 06:15
        durationMin: 5,
        title: "Box Breathing Reset Pagi (2 Menit)",
        description: "Stabilkan fokus dan kejernihan pikiran sebelum aktivitas kuliah.",
        area: "MENTAL",
        linkedModule: "BREATHING",
        isEssential: true,
        order: 3,
      },
      {
        sourceItemKey: "pm-deep-work",
        timeBlock: "LEARNING",
        startMinute: 480, // 08:00
        durationMin: 50,
        title: "Deep Work: Kuliah / Programming Practice",
        description: "2 blok Pomodoro fokus murni tanpa notifikasi HP.",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
        order: 4,
      },
      {
        sourceItemKey: "pm-kosakata",
        timeBlock: "LEARNING",
        startMinute: 735, // 12:15
        durationMin: 15,
        title: "Review Kosakata / Istilah Teknis",
        description: "Uji ingatan aktif 5–10 kartu kosakata di luar jam kelas.",
        area: "INTELLECTUAL",
        linkedModule: "KOSAKATA",
        isEssential: false,
        order: 5,
      },
      {
        sourceItemKey: "pm-workout",
        timeBlock: "AFTERNOON",
        startMinute: 990, // 16:30
        durationMin: 50,
        title: "Latihan Fisik (Gym / Taekwondo / Cardio)",
        description: "Jaga kekuatan fisik dan kebugaran sebagai penyeimbang kerja otak.",
        area: "PHYSICAL",
        linkedModule: "NONE",
        isEssential: true,
        order: 6,
      },
      {
        sourceItemKey: "pm-evening-tasks",
        timeBlock: "EVENING",
        startMinute: 1170, // 19:30
        durationMin: 30,
        title: "Audit Tugas & Rencana Besok",
        description: "Cek deadline tugas kelas dan tentukan 1–3 prioritas esok hari.",
        area: "DISCIPLINE",
        linkedModule: "TASK",
        isEssential: true,
        order: 7,
      },
      {
        sourceItemKey: "pm-sleep-prep",
        timeBlock: "EVENING",
        startMinute: 1290, // 21:30
        durationMin: 15,
        title: "Digital Sunset & Box Breathing Malam",
        description: "Turunkan ketegangan saraf dengan napas 4-7-8 sebelum tidur.",
        area: "MENTAL",
        linkedModule: "BREATHING",
        isEssential: false,
        order: 8,
      },
    ],
  },
  {
    slug: "starter-academic-weapon",
    title: "The Academic Weapon",
    subtitle: "Sistem belajar deep work, active recall, dan manajemen deadline kuliah.",
    description:
      "Dirancang untuk mahasiswa yang ingin menguasai materi kuliah, menjaga konsistensi belajar mingguan, dan mencegah SKS menumpuk lewat blok fokus terukur.",
    category: "ACADEMIC",
    difficulty: "INTERMEDIATE",
    durationDays: 21,
    tags: ["Academic", "Deep Work", "Pomodoro", "Kuliah"],
    items: [
      {
        sourceItemKey: "aw-plan-morning",
        timeBlock: "MORNING",
        startMinute: 390, // 06:30
        durationMin: 15,
        title: "Review Target & Deadline Kuliah Hari Ini",
        description: "Identifikasi tugas paling mendesak sebelum masuk perkuliahan.",
        area: "DISCIPLINE",
        linkedModule: "TASK",
        isEssential: true,
        order: 1,
      },
      {
        sourceItemKey: "aw-focus-block-1",
        timeBlock: "LEARNING",
        startMinute: 540, // 09:00
        durationMin: 50,
        title: "Sesi Fokus Utama #1 (Materi Inti)",
        description: "Jalankan timer Pomodoro + catat poin penting di catatan fokus.",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
        order: 2,
      },
      {
        sourceItemKey: "aw-breath-break",
        timeBlock: "AFTERNOON",
        startMinute: 810, // 13:30
        durationMin: 5,
        title: "Reset Otak Siang (Box Breathing)",
        description: "Hilangkan kantuk dan kelelahan mata pasca kelas siang.",
        area: "MENTAL",
        linkedModule: "BREATHING",
        isEssential: false,
        order: 3,
      },
      {
        sourceItemKey: "aw-focus-block-2",
        timeBlock: "AFTERNOON",
        startMinute: 960, // 16:00
        durationMin: 50,
        title: "Sesi Fokus #2: Praktik / Proyek Mandiri",
        description: "Bangun skill teknis atau kerjakan modul tugas bertahap.",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
        order: 4,
      },
      {
        sourceItemKey: "aw-active-recall",
        timeBlock: "EVENING",
        startMinute: 1200, // 20:00
        durationMin: 20,
        title: "Active Recall Kosakata & Ringkasan",
        description: "Ulangi materi dan kartu kosakata sebelum otak beristirahat.",
        area: "INTELLECTUAL",
        linkedModule: "KOSAKATA",
        isEssential: true,
        order: 5,
      },
    ],
  },
  {
    slug: "starter-athlete-study",
    title: "Athlete & Study Balance",
    subtitle: "Kombinasi latihan intensif, pemulihan fisik-mental, dan belajar efektif.",
    description:
      "Cocok untuk mahasiswa yang aktif di unit olahraga/gym sekaligus mengejar target akademik tanpa mengorbankan kualitas tidur.",
    category: "FITNESS",
    difficulty: "INTENSE",
    durationDays: 30,
    tags: ["Fitness", "Taekwondo", "Recovery", "Student Athlete"],
    items: [
      {
        sourceItemKey: "as-mobility",
        timeBlock: "MORNING",
        startMinute: 330, // 05:30
        durationMin: 25,
        title: "Dynamic Mobility & Core Activation",
        description: "Jaga fleksibilitas pinggul, bahu, dan kestabilan inti tubuh.",
        area: "PHYSICAL",
        linkedModule: "NONE",
        isEssential: true,
        order: 1,
      },
      {
        sourceItemKey: "as-study-focus",
        timeBlock: "LEARNING",
        startMinute: 600, // 10:00
        durationMin: 45,
        title: "Blok Belajar Efisien Tanpa Distraksi",
        description: "Selesaikan tugas lebih awal agar jadwal latihan sore tidak terganggu.",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
        order: 2,
      },
      {
        sourceItemKey: "as-main-training",
        timeBlock: "AFTERNOON",
        startMinute: 1020, // 17:00
        durationMin: 75,
        title: "Sesi Latihan Utama (Tanding / Gym)",
        description: "Latihan teknis, ketahanan, atau kekuatan sesuai program mingguan.",
        area: "PHYSICAL",
        linkedModule: "NONE",
        isEssential: true,
        order: 3,
      },
      {
        sourceItemKey: "as-recovery-breath",
        timeBlock: "EVENING",
        startMinute: 1230, // 20:30
        durationMin: 10,
        title: "Down-Regulation & Relaksasi 4-7-8",
        description: "Turunkan detak jantung dan kortisol setelah latihan berat.",
        area: "MENTAL",
        linkedModule: "BREATHING",
        isEssential: true,
        order: 4,
      },
      {
        sourceItemKey: "as-nutrition-sleep",
        timeBlock: "EVENING",
        startMinute: 1320, // 22:00
        durationMin: 15,
        title: "Evaluasi Nutrisi, Hidrasi & Tidur Tepat Waktu",
        description: "Pastikan pemulihan otot dan memori berjalan maksimal.",
        area: "DISCIPLINE",
        linkedModule: "NONE",
        isEssential: false,
        order: 5,
      },
    ],
  },
];
