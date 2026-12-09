import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  isAlreadyRegisteredAuthError,
  mapAuthCallbackErrorMessage,
  mapGoogleOAuthStartError,
  mapRegisterErrorMessage,
} from "../src/lib/auth/auth-errors";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Orbit Auth UX: Pesan Error Supabase, Google OAuth, Callback PKCE/OTP & Navbar Daftar", () => {
  test("1. isAlreadyRegisteredAuthError mengenali kode & pesan user sudah terdaftar", () => {
    assert.equal(isAlreadyRegisteredAuthError({ code: "user_already_exists" }), true);
    assert.equal(isAlreadyRegisteredAuthError({ message: "User already registered" }), true);
    assert.equal(isAlreadyRegisteredAuthError({ code: "email_address_invalid" }), false);
  });

  test("2. mapRegisterErrorMessage menerjemahkan email_address_invalid, rate limit, dan signup_disabled", () => {
    const invalidEmail = mapRegisterErrorMessage({
      code: "email_address_invalid",
      status: 400,
      message: 'Email address "tes1@gmail.com" is invalid',
    });
    assert.match(invalidEmail, /ditolak oleh sistem verifikasi/i);

    const rateLimit = mapRegisterErrorMessage({
      code: "over_email_send_rate_limit",
      status: 429,
      message: "Email rate limit exceeded",
    });
    assert.match(rateLimit, /Batas pengiriman email/i);

    const disabled = mapRegisterErrorMessage({ code: "signup_disabled" });
    assert.match(disabled, /dinonaktifkan/i);

    const fallback = mapRegisterErrorMessage({ code: "unknown_code" });
    assert.match(fallback, /Pendaftaran gagal diproses/i);
  });

  test("3. mapGoogleOAuthStartError & mapAuthCallbackErrorMessage memetakan status error ke bahasa Indonesia", () => {
    const providerOff = mapGoogleOAuthStartError({
      message: "Unsupported provider: provider is not enabled",
    });
    assert.match(providerOff, /belum diaktifkan/i);

    assert.equal(mapAuthCallbackErrorMessage(null), null);
    assert.match(mapAuthCallbackErrorMessage("deactivated") ?? "", /nonaktif/i);
    assert.match(mapAuthCallbackErrorMessage("callback_invalid") ?? "", /kedaluwarsa/i);
    assert.match(mapAuthCallbackErrorMessage("callback_missing_code") ?? "", /tidak lengkap/i);
  });

  test("4. Wiring Google OAuth, dual callback PKCE + token_hash OTP, dan tombol Daftar di Navbar terpasang", () => {
    const callbackSrc = readSrc("src/app/auth/callback/route.ts");
    assert.match(callbackSrc, /exchangeCodeForSession/);
    assert.match(callbackSrc, /verifyOtp/);
    assert.match(callbackSrc, /token_hash/);
    assert.match(callbackSrc, /BOOTSTRAP_SUPERADMIN_EMAIL/);

    const googleBtnSrc = readSrc("src/components/auth/GoogleOAuthButton.tsx");
    assert.match(googleBtnSrc, /signInWithOAuth/);
    assert.match(googleBtnSrc, /provider:\s*"google"/);
    assert.match(googleBtnSrc, /\/auth\/callback/);

    const loginSrc = readSrc("src/app/login/page.tsx");
    assert.match(loginSrc, /GoogleOAuthButton/);
    assert.match(loginSrc, /mapAuthCallbackErrorMessage/);

    const registerSrc = readSrc("src/app/register/page.tsx");
    assert.match(registerSrc, /GoogleOAuthButton/);

    const navbarSrc = readSrc("src/components/layout/Navbar.tsx");
    assert.match(navbarSrc, /href="\/register"/);
    assert.match(navbarSrc, /href="\/login"/);
  });
});
