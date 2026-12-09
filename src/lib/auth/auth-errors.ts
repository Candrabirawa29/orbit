export interface AuthErrorLike {
  code?: string | null;
  status?: number | null;
  message?: string | null;
}

export function isAlreadyRegisteredAuthError(error?: AuthErrorLike | null): boolean {
  if (!error) return false;
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();
  return code === "user_already_exists" || msg.includes("already registered");
}

export function mapRegisterErrorMessage(error?: AuthErrorLike | null): string {
  const code = (error?.code ?? "").toLowerCase();
  const msg = (error?.message ?? "").toLowerCase();
  const status = error?.status ?? 0;

  if (
    code === "email_address_invalid" ||
    msg.includes("is invalid") ||
    msg.includes("invalid email")
  ) {
    return "Alamat email ditolak oleh sistem verifikasi (hindari alamat uji seperti tes1@gmail.com atau domain fiktif). Gunakan alamat email aktif sungguhan atau lanjutkan dengan Google.";
  }

  if (
    code === "over_email_send_rate_limit" ||
    status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  ) {
    return "Batas pengiriman email sementara tercapai. Tunggu beberapa menit (atau aktifkan Custom SMTP / login dengan Google).";
  }

  if (code === "signup_disabled" || msg.includes("signups not allowed")) {
    return "Pendaftaran akun email saat ini sedang dinonaktifkan pada konfigurasi Supabase Auth.";
  }

  if (code === "weak_password" || msg.includes("password should be")) {
    return "Kata sandi terlalu lemah atau terdeteksi tidak aman. Gunakan kombinasi kata sandi yang lebih kuat.";
  }

  return "Pendaftaran gagal diproses. Pastikan email aktif valid dan coba beberapa saat lagi.";
}

export function mapGoogleOAuthStartError(error?: AuthErrorLike | null): string {
  const code = (error?.code ?? "").toLowerCase();
  const msg = (error?.message ?? "").toLowerCase();

  if (
    code === "provider_disabled" ||
    msg.includes("provider is not enabled") ||
    msg.includes("unsupported provider")
  ) {
    return "Login Google belum diaktifkan di Dashboard Supabase (Authentication → Sign In / Providers → Google).";
  }

  return "Gagal memulai autentikasi Google. Periksa konfigurasi OAuth atau coba lagi beberapa saat.";
}

export function mapAuthCallbackErrorMessage(
  errorCode?: string | null,
  errorDescription?: string | null
): string | null {
  const code = (errorCode ?? "").trim().toLowerCase();
  if (!code) return null;

  if (code === "deactivated") {
    return "Akun Anda saat ini nonaktif atau telah dihapus. Hubungi pengelola platform jika ini kekeliruan.";
  }
  if (code === "callback_missing_code") {
    return "Tautan verifikasi atau pemulihan tidak lengkap. Minta tautan baru atau masuk ulang.";
  }
  if (code === "callback_invalid" || code === "otp_expired" || code === "access_denied") {
    return "Tautan verifikasi/pemulihan sudah kedaluwarsa, pernah dipakai, atau proses Google dibatalkan.";
  }
  if (code === "provider_disabled" || code === "oauth_error") {
    const desc = errorDescription?.trim();
    if (desc && desc.toLowerCase().includes("not enabled")) {
      return "Login Google belum diaktifkan di Dashboard Supabase project ini.";
    }
    return "Autentikasi eksternal tidak dapat diselesaikan. Coba lagi atau gunakan email & kata sandi.";
  }

  return "Autentikasi gagal diselesaikan. Silakan coba masuk kembali.";
}
