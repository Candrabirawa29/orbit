/**
 * Eksperimen WB-06 (Feature-Flag Gated: `exp_readiness_checkin`):
 * Check-in kesiapan belajar singkat (1–5) opt-in & ketat non-diagnostik.
 * Tidak menyimpan data klinis/medis dan tidak menggantikan layanan kesehatan profesional.
 */

export type ReadinessLevel = 1 | 2 | 3 | 4 | 5;

export interface ReadinessCheckInRecommendation {
  level: ReadinessLevel;
  label: string;
  recommendedMode: "BREATHING_FIRST" | "MICRO_POMODORO" | "POMODORO_25" | "FLOWTIME";
  suggestedMinutes: number;
  guidance: string;
  nonMedicalNotice: string;
}

export const READINESS_NON_MEDICAL_NOTICE =
  "Check-in ini hanya membantu menyesuaikan durasi belajar dan bukan alat skrining atau diagnosis kesehatan mental/medis.";

export function evaluateStudyReadinessCheckIn(
  level: ReadinessLevel
): ReadinessCheckInRecommendation {
  switch (level) {
    case 1:
      return {
        level,
        label: "Sangat Lelah / Beban Tinggi",
        recommendedMode: "BREATHING_FIRST",
        suggestedMinutes: 10,
        guidance:
          "Mulai dengan 2 menit Cyclic Sighing (tanpa tahan napas), lalu cukup lakukan 1 langkah paling ringan selama 10 menit atau istirahat terlebih dahulu.",
        nonMedicalNotice: READINESS_NON_MEDICAL_NOTICE,
      };
    case 2:
      return {
        level,
        label: "Energi Rendah",
        recommendedMode: "MICRO_POMODORO",
        suggestedMinutes: 15,
        guidance:
          "Gunakan sesi pendek 15 menit (micro-sprint) atau tinjau 5 kartu FSRS ringan untuk membangun momentum tanpa memaksa.",
        nonMedicalNotice: READINESS_NON_MEDICAL_NOTICE,
      };
    case 3:
      return {
        level,
        label: "Stabil / Siap Belajar",
        recommendedMode: "POMODORO_25",
        suggestedMinutes: 25,
        guidance:
          "Ritme Pomodoro 25/5 menit cocok untuk menjaga fokus terstruktur pada satu tugas prioritas.",
        nonMedicalNotice: READINESS_NON_MEDICAL_NOTICE,
      };
    case 4:
      return {
        level,
        label: "Fokus Baik",
        recommendedMode: "FLOWTIME",
        suggestedMinutes: 45,
        guidance:
          "Gunakan mode Flowtime adaptif agar alur konsentrasi mendalam tidak terpotong di tengah jalan, lalu ambil jeda proporsional 8–12 menit.",
        nonMedicalNotice: READINESS_NON_MEDICAL_NOTICE,
      };
    case 5:
      return {
        level,
        label: "Sangat Siap (Deep Work)",
        recommendedMode: "FLOWTIME",
        suggestedMinutes: 55,
        guidance:
          "Kerjakan tugas tersulit atau latihan Active Recall utama dalam mode Flowtime, tetap jaga jeda pemulihan sebelum kelelahan.",
        nonMedicalNotice: READINESS_NON_MEDICAL_NOTICE,
      };
  }
}
