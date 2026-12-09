import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  ActivityAction,
  ActivityScope,
  AnnouncementVisibility,
  ContentScope,
  CourseKind,
  CourseScope,
  DocumentType,
  FocusMode,
  FocusSessionStatus,
  MaterialProvider,
  MaterialType,
  MaterialVisibility,
  ModerationStatus,
  PlatformRole,
  Prisma,
  PrismaClient,
  StudyShareMode,
  TaskPriority,
  TaskStatus,
  TaskTargetType,
  TemplateScope,
  WorkspaceJoinPolicy,
  WorkspaceRole,
  WorkspaceType,
} from "@prisma/client";
import { offsetDateKey, wibDayKey } from "../src/lib/datetime";
import { getStarterDocumentContent } from "../src/lib/knowledge/knowledge-logic";
import { STARTER_ROUTINE_TEMPLATES } from "../src/lib/routines/starter-templates";

export interface DemoAccountSpec {
  key: "owner" | "member" | "pj" | "mandiri" | "superadmin";
  email: `${string}@demo.example`;
  name: string;
  platformRole: PlatformRole;
  description: string;
}

export interface DemoWorkspaceMemberSpec {
  accountKey: DemoAccountSpec["key"];
  role: WorkspaceRole;
  studyShareMode: StudyShareMode;
}

export interface DemoWorkspaceSpec {
  key: "workspaceA" | "workspaceB" | "workspaceC";
  name: string;
  slug: string;
  type: WorkspaceType;
  description: string;
  isPublic: boolean;
  joinPolicy: WorkspaceJoinPolicy;
  inviteCode: string;
  ownerAccountKey: DemoAccountSpec["key"];
  members: DemoWorkspaceMemberSpec[];
}

export const DEMO_ACCOUNTS: readonly DemoAccountSpec[] = [
  {
    key: "owner",
    email: "owner.demo@demo.example",
    name: "Nadia Pratama",
    platformRole: PlatformRole.USER,
    description: "OWNER ruang Algoritma Pagi dan MEMBER ruang Riset PKWN.",
  },
  {
    key: "member",
    email: "member.demo@demo.example",
    name: "Bima Kusuma",
    platformRole: PlatformRole.USER,
    description:
      "MEMBER ruang Algoritma Pagi (studyShareMode=SHARED), punya sesi fokus pribadi di luar ruang, non-anggota ruang B & C.",
  },
  {
    key: "pj",
    email: "pj.demo@demo.example",
    name: "Siti Rahmawati",
    platformRole: PlatformRole.USER,
    description:
      "PJ mata kuliah Struktur Data di Algoritma Pagi serta OWNER ruang Riset PKWN dan Asrama Sains.",
  },
  {
    key: "mandiri",
    email: "mandiri.demo@demo.example",
    name: "Rafi Santoso",
    platformRole: PlatformRole.USER,
    description:
      "Pengguna mandiri dengan 0 keanggotaan ruang untuk membuktikan independensi fitur /app/*.",
  },
  {
    key: "superadmin",
    email: "superadmin.demo@demo.example",
    name: "Admin Platform Demo",
    platformRole: PlatformRole.SUPERADMIN,
    description: "Pengelola tata kelola platform & audit log sistem dengan 0 keanggotaan ruang.",
  },
] as const;

export const DEMO_WORKSPACES: readonly DemoWorkspaceSpec[] = [
  {
    key: "workspaceA",
    name: "Algoritma Pagi",
    slug: "algoritma-pagi",
    type: WorkspaceType.STUDY_GROUP,
    description:
      "Kelompok belajar terstruktur untuk struktur data, basis data, dan latihan fokus harian.",
    isPublic: false,
    joinPolicy: WorkspaceJoinPolicy.CODE_WITH_APPROVAL,
    inviteCode: "ALGO2026",
    ownerAccountKey: "owner",
    members: [
      { accountKey: "owner", role: WorkspaceRole.OWNER, studyShareMode: StudyShareMode.SHARED },
      { accountKey: "pj", role: WorkspaceRole.PJ, studyShareMode: StudyShareMode.HIDDEN },
      { accountKey: "member", role: WorkspaceRole.MEMBER, studyShareMode: StudyShareMode.SHARED },
    ],
  },
  {
    key: "workspaceB",
    name: "Riset PKWN",
    slug: "riset-pkwn",
    type: WorkspaceType.CLASS,
    description:
      "Kelas kolaborasi riset dan pengujian arsitektur aplikasi web dengan kebijakan gabung kode terbuka.",
    isPublic: false,
    joinPolicy: WorkspaceJoinPolicy.OPEN_CODE,
    inviteCode: "PKWN2026",
    ownerAccountKey: "pj",
    members: [
      { accountKey: "pj", role: WorkspaceRole.OWNER, studyShareMode: StudyShareMode.HIDDEN },
      { accountKey: "owner", role: WorkspaceRole.MEMBER, studyShareMode: StudyShareMode.HIDDEN },
    ],
  },
  {
    key: "workspaceC",
    name: "Asrama Sains",
    slug: "asrama-sains",
    type: WorkspaceType.DORM,
    description:
      "Etalase publik ruang pembinaan literasi ilmiah. Hanya pengumuman & materi PUBLIC yang tampil tanpa login.",
    isPublic: true,
    joinPolicy: WorkspaceJoinPolicy.INVITE_ONLY,
    inviteCode: "ASRM2026",
    ownerAccountKey: "pj",
    members: [
      { accountKey: "pj", role: WorkspaceRole.OWNER, studyShareMode: StudyShareMode.HIDDEN },
    ],
  },
] as const;

export const DEMO_EXTERNAL_URLS = {
  algoSortSpec: "https://example.org/orbit-demo/algoritma/merge-quicksort-spec",
  bigONotes: "https://example.org/orbit-demo/algoritma/kompleksitas-big-o",
  dfsBfsGuide: "https://example.org/orbit-demo/algoritma/dfs-bfs-traversal",
  postgresRlsDocs: "https://www.postgresql.org/docs/current/ddl-rowsecurity.html",
  pkwnRubric: "https://example.org/orbit-demo/riset-pkwn/rubrik-pengujian",
  asramaPublicGuide: "https://example.org/orbit-demo/asrama-sains/pedoman-etika-terbuka",
  asramaInternalNotes: "https://example.org/orbit-demo/asrama-sains/inventaris-internal",
} as const;

export function deterministicUuid(seedKey: string): string {
  const hash = crypto.createHash("sha256").update(`orbit-demo:${seedKey}`).digest("hex");
  // Format sebagai UUID v4-kompatibel (version 4, variant 8) agar diterima validator UUID Postgres & Zod
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join("-");
}

export function canRunDemoSeed(
  env: Record<string, string | undefined> = process.env
): {
  allowed: boolean;
  reason?: string;
} {
  if (env.NODE_ENV === "production" && env.ALLOW_DEMO_SEED !== "true") {
    return {
      allowed: false,
      reason:
        "Refusing to run demo seeder in production. Set ALLOW_DEMO_SEED=true explicitly if targeting staging/demo.",
    };
  }
  return { allowed: true };
}

export function resolveDemoSeedPassword(
  env: Record<string, string | undefined> = process.env
): {
  password: string;
  source: "env" | "generated";
} {
  const fromEnv = env.DEMO_SEED_PASSWORD?.trim();
  if (fromEnv) {
    if (fromEnv.length < 8) {
      throw new Error("DEMO_SEED_PASSWORD minimal 8 karakter.");
    }
    return { password: fromEnv, source: "env" };
  }
  const generated = `${crypto.randomBytes(12).toString("base64url")}!9Aa`;
  return { password: generated, source: "generated" };
}

function isSafeHttpsDemoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.startsWith("127.") ||
      host.startsWith("192.168.") ||
      host.startsWith("10.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateDemoDataset(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const emails = new Set<string>();

  for (const account of DEMO_ACCOUNTS) {
    if (!account.email.endsWith("@demo.example")) {
      errors.push(`Akun ${account.key} wajib memakai domain @demo.example.`);
    }
    if (emails.has(account.email)) {
      errors.push(`Duplikat email demo: ${account.email}`);
    }
    emails.add(account.email);
  }

  const membershipCountByAccount = new Map<DemoAccountSpec["key"], number>();
  for (const ws of DEMO_WORKSPACES) {
    if (ws.key !== "workspaceC" && ws.isPublic) {
      errors.push(`Workspace ${ws.slug} wajib privat secara default.`);
    }
    if (ws.key === "workspaceC" && !ws.isPublic) {
      errors.push("Workspace Asrama Sains harus publik untuk etalase non-login.");
    }
    for (const member of ws.members) {
      membershipCountByAccount.set(
        member.accountKey,
        (membershipCountByAccount.get(member.accountKey) ?? 0) + 1
      );
    }
  }

  if ((membershipCountByAccount.get("mandiri") ?? 0) !== 0) {
    errors.push("Akun mandiri.demo wajib memiliki 0 keanggotaan ruang.");
  }
  if ((membershipCountByAccount.get("superadmin") ?? 0) !== 0) {
    errors.push("Akun superadmin.demo wajib memiliki 0 keanggotaan ruang.");
  }

  const wsA = DEMO_WORKSPACES.find((w) => w.key === "workspaceA");
  const wsB = DEMO_WORKSPACES.find((w) => w.key === "workspaceB");
  const wsC = DEMO_WORKSPACES.find((w) => w.key === "workspaceC");
  const memberInA = wsA?.members.find((m) => m.accountKey === "member");
  if (!memberInA || memberInA.studyShareMode !== StudyShareMode.SHARED) {
    errors.push("member.demo di Algoritma Pagi wajib memakai studyShareMode SHARED.");
  }
  if (wsB?.members.some((m) => m.accountKey === "member")) {
    errors.push("member.demo tidak boleh masuk ke Riset PKWN sebelum demo join PKWN2026.");
  }
  if (wsC?.members.some((m) => m.accountKey === "member")) {
    errors.push("member.demo tidak boleh menjadi anggota Asrama Sains (untuk demo IDOR & etalase publik).");
  }

  for (const [label, url] of Object.entries(DEMO_EXTERNAL_URLS)) {
    if (!isSafeHttpsDemoUrl(url)) {
      errors.push(`URL demo tidak aman (${label}): ${url}`);
    }
  }

  return { ok: errors.length === 0, errors };
}

function createSupabaseAdminOrThrow() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia untuk sinkronisasi akun Auth demo."
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function listAllAuthUsersByEmail(
  supabaseAdmin: ReturnType<typeof createSupabaseAdminOrThrow>
): Promise<Map<string, string>> {
  const byEmail = new Map<string, string>();
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Gagal membaca daftar user Supabase Auth: ${error.message}`);
    }
    const users = data?.users ?? [];
    for (const user of users) {
      if (user.email) {
        byEmail.set(user.email.toLowerCase(), user.id);
      }
    }
    if (users.length < perPage) break;
    page += 1;
  }

  return byEmail;
}

async function withDbRetry<T>(prisma: PrismaClient, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const code = (error as { code?: string })?.code;
      const message = error instanceof Error ? error.message : String(error);
      const transient =
        code === "P1017" ||
        code === "P1001" ||
        code === "P1008" ||
        message.includes("Server has closed the connection") ||
        message.includes("Can't reach database server") ||
        message.includes("ECONNRESET") ||
        message.includes("ETIMEDOUT");
      if (!transient || attempt === 4) {
        throw error;
      }
      await prisma.$disconnect().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      await prisma.$connect().catch(() => {});
    }
  }
  throw new Error("Unreachable DB retry failure");
}

async function runBatched<T>(
  prisma: PrismaClient,
  items: readonly T[],
  fn: (item: T, index: number) => Promise<unknown>,
  batchSize = 4
): Promise<void> {
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    await withDbRetry(prisma, () =>
      Promise.all(chunk.map((item, offset) => fn(item, i + offset)))
    );
  }
}

async function ensureDemoAuthAccounts(
  prisma: PrismaClient,
  supabaseAdmin: ReturnType<typeof createSupabaseAdminOrThrow>,
  password: string
): Promise<Record<DemoAccountSpec["key"], string>> {
  const existingByEmail = await listAllAuthUsersByEmail(supabaseAdmin);
  const now = new Date();
  const profileIds = {} as Record<DemoAccountSpec["key"], string>;
  const resolvedAccounts: { account: DemoAccountSpec; normalizedEmail: string; userId: string }[] = [];

  for (const account of DEMO_ACCOUNTS) {
    const normalizedEmail = account.email.toLowerCase();
    let userId = existingByEmail.get(normalizedEmail);

    if (userId) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password,
        email_confirm: true,
        user_metadata: {
          name: account.name,
          full_name: account.name,
          demoAccount: true,
        },
      });
      if (error) {
        throw new Error(`Gagal memperbarui auth user ${account.email}: ${error.message}`);
      }
    } else {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        user_metadata: {
          name: account.name,
          full_name: account.name,
          demoAccount: true,
        },
      });
      if (error || !data.user) {
        throw new Error(`Gagal membuat auth user ${account.email}: ${error?.message ?? "unknown"}`);
      }
      userId = data.user.id;
    }

    profileIds[account.key] = userId;
    resolvedAccounts.push({ account, normalizedEmail, userId });
  }

  await runBatched(prisma, resolvedAccounts, ({ account, normalizedEmail, userId }) =>
    prisma.profile.upsert({
      where: { id: userId },
      update: {
        email: normalizedEmail,
        name: account.name,
        platformRole: account.platformRole,
        mustChangePassword: false,
        isActive: true,
        activatedAt: now,
        deletedAt: null,
      },
      create: {
        id: userId,
        email: normalizedEmail,
        name: account.name,
        platformRole: account.platformRole,
        mustChangePassword: false,
        isActive: true,
        activatedAt: now,
      },
    })
  );

  return profileIds;
}

async function ensureStarterSystemTemplates(prisma: PrismaClient): Promise<string | null> {
  const slugs = STARTER_ROUTINE_TEMPLATES.map((s) => s.slug);
  const existing = await withDbRetry(prisma, () =>
    prisma.routineTemplate.findMany({
      where: { slug: { in: slugs } },
      select: { id: true, slug: true },
    })
  );
  const idBySlug = new Map(
    existing.filter((e): e is { id: string; slug: string } => Boolean(e.slug)).map((e) => [e.slug, e.id])
  );

  const missing = STARTER_ROUTINE_TEMPLATES.filter((s) => !idBySlug.has(s.slug));
  for (const spec of missing) {
    const created = await withDbRetry(prisma, () =>
      prisma.routineTemplate.create({
        data: {
          slug: spec.slug,
          authorId: null,
          workspaceId: null,
          title: spec.title,
          subtitle: spec.subtitle,
          description: spec.description,
          category: spec.category,
          difficulty: spec.difficulty,
          durationDays: spec.durationDays,
          version: 1,
          scope: TemplateScope.SYSTEM,
          publishStatus: ModerationStatus.APPROVED,
          tags: spec.tags,
          items: {
            create: spec.items.map((item, idx) => ({
              timeBlock: item.timeBlock,
              startMinute: item.startMinute,
              durationMin: item.durationMin,
              title: item.title,
              description: item.description ?? null,
              area: item.area,
              linkedModule: item.linkedModule,
              isEssential: item.isEssential,
              order: item.order ?? idx + 1,
            })),
          },
        },
        select: { id: true },
      })
    );
    idBySlug.set(spec.slug, created.id);
  }

  return idBySlug.get(STARTER_ROUTINE_TEMPLATES[0]?.slug ?? "") ?? null;
}

async function seedWorkspacesAndContent(
  prisma: PrismaClient,
  profileIds: Record<DemoAccountSpec["key"], string>
) {
  const now = new Date();
  const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const inFiveDays = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const workspaceIds = {} as Record<DemoWorkspaceSpec["key"], string>;

  const memberOps: { workspaceId: string; wsSlug: string; member: DemoWorkspaceMemberSpec }[] = [];

  await runBatched(prisma, DEMO_WORKSPACES, async (ws) => {
    const wsId = deterministicUuid(`workspace:${ws.slug}`);
    const saved = await prisma.workspace.upsert({
      where: { slug: ws.slug },
      update: {
        name: ws.name,
        type: ws.type,
        description: ws.description,
        isPublic: ws.isPublic,
        joinPolicy: ws.joinPolicy,
        inviteCode: ws.inviteCode,
        createdById: profileIds[ws.ownerAccountKey],
        archivedAt: null,
        deletedAt: null,
      },
      create: {
        id: wsId,
        name: ws.name,
        slug: ws.slug,
        type: ws.type,
        description: ws.description,
        isPublic: ws.isPublic,
        joinPolicy: ws.joinPolicy,
        inviteCode: ws.inviteCode,
        createdById: profileIds[ws.ownerAccountKey],
      },
      select: { id: true },
    });

    workspaceIds[ws.key] = saved.id;
    for (const member of ws.members) {
      memberOps.push({ workspaceId: saved.id, wsSlug: ws.slug, member });
    }
  });

  await runBatched(prisma, memberOps, ({ workspaceId, wsSlug, member }) => {
    const profileId = profileIds[member.accountKey];
    return prisma.workspaceMember.upsert({
      where: {
        workspaceId_profileId: {
          workspaceId,
          profileId,
        },
      },
      update: {
        role: member.role,
        studyShareMode: member.studyShareMode,
        analyticsConsentAt: member.studyShareMode === StudyShareMode.SHARED ? now : null,
      },
      create: {
        id: deterministicUuid(`member:${wsSlug}:${member.accountKey}`),
        workspaceId,
        profileId,
        role: member.role,
        studyShareMode: member.studyShareMode,
        analyticsConsentAt: member.studyShareMode === StudyShareMode.SHARED ? now : null,
      },
    });
  });

  // Pastikan akun mandiri & superadmin benar-benar bebas dari keanggotaan ruang
  await withDbRetry(prisma, () =>
    prisma.workspaceMember.deleteMany({
      where: {
        profileId: { in: [profileIds.mandiri, profileIds.superadmin] },
      },
    })
  );

  // Courses Workspace A
  const algoCourseId = deterministicUuid("course:wsA:sda201");
  const dbCourseId = deterministicUuid("course:wsA:abd204");
  const pkwnCourseId = deterministicUuid("course:wsB:mrk301");
  const asramaCourseId = deterministicUuid("course:wsC:pli101");

  const courses = [
    {
      id: algoCourseId,
      workspaceId: workspaceIds.workspaceA,
      name: "Struktur Data & Algoritma",
      code: "SDA201",
      description: "Pembahasan asimtotik, sorting, pohon biner, dan penelusuran graf.",
      lecturer: "Dr. Hendra Wijaya",
      kind: CourseKind.REGULAR,
      scope: CourseScope.WORKSPACE,
      ownerId: profileIds.owner,
    },
    {
      id: dbCourseId,
      workspaceId: workspaceIds.workspaceA,
      name: "Arsitektur Basis Data",
      code: "ABD204",
      description: "Desain relasional, indeks komposit, dan kebijakan Row Level Security.",
      lecturer: "Rina Hartati, M.Kom",
      kind: CourseKind.REGULAR,
      scope: CourseScope.WORKSPACE,
      ownerId: profileIds.owner,
    },
    {
      id: pkwnCourseId,
      workspaceId: workspaceIds.workspaceB,
      name: "Metodologi Riset & Evaluasi Sistem",
      code: "MRK301",
      description: "Validasi fitur, pengukuran performa, dan analisis audit keamanan aplikasi.",
      lecturer: "Prof. Bagus Santosa",
      kind: CourseKind.REGULAR,
      scope: CourseScope.WORKSPACE,
      ownerId: profileIds.pj,
    },
    {
      id: asramaCourseId,
      workspaceId: workspaceIds.workspaceC,
      name: "Pembinaan Literasi Ilmiah",
      code: "PLI101",
      description: "Materi pembinaan internal penghuni asrama (tidak tampil di etalase publik).",
      lecturer: "Siti Rahmawati",
      kind: CourseKind.REGULAR,
      scope: CourseScope.WORKSPACE,
      ownerId: profileIds.pj,
    },
  ];

  await runBatched(prisma, courses, (c) =>
    prisma.course.upsert({
      where: { id: c.id },
      update: { ...c, archivedAt: null, deletedAt: null },
      create: c,
    })
  );

  // CoursePJ untuk pj.demo pada SDA201 di Workspace A
  await withDbRetry(prisma, () =>
    prisma.coursePJ.upsert({
      where: {
        courseId_userId: {
          courseId: algoCourseId,
          userId: profileIds.pj,
        },
      },
      update: {},
      create: {
        id: deterministicUuid("course-pj:sda201:pj"),
        courseId: algoCourseId,
        userId: profileIds.pj,
      },
    })
  );

  // Schedules
  const schedules = [
    {
      id: deterministicUuid("schedule:sda201:mon"),
      courseId: algoCourseId,
      dayOfWeek: 1,
      startMinute: 480,
      endMinute: 580,
      room: "Lab Komputasi A",
    },
    {
      id: deterministicUuid("schedule:sda201:wed"),
      courseId: algoCourseId,
      dayOfWeek: 3,
      startMinute: 600,
      endMinute: 700,
      room: "Ruang 204",
    },
    {
      id: deterministicUuid("schedule:abd204:tue"),
      courseId: dbCourseId,
      dayOfWeek: 2,
      startMinute: 540,
      endMinute: 640,
      room: "Ruang 302",
    },
    {
      id: deterministicUuid("schedule:pli101:fri"),
      courseId: asramaCourseId,
      dayOfWeek: 5,
      startMinute: 1140,
      endMinute: 1230,
      room: "Aula Pembinaan",
    },
  ];
  await runBatched(prisma, schedules, (sched) =>
    prisma.courseSchedule.upsert({
      where: { id: sched.id },
      update: sched,
      create: sched,
    })
  );

  // Topics
  const topicComplexityId = deterministicUuid("topic:sda201:complexity");
  const topicGraphId = deterministicUuid("topic:sda201:graph");
  const topicRlsId = deterministicUuid("topic:abd204:rls");
  const topicAsramaPublicId = deterministicUuid("topic:pli101:public");

  const topics = [
    {
      id: topicComplexityId,
      courseId: algoCourseId,
      title: "Kompleksitas Waktu & Asimtotik",
      description: "Analisis Big-O, rekurensi divide-and-conquer, dan trade-off memori.",
      order: 1,
    },
    {
      id: topicGraphId,
      courseId: algoCourseId,
      title: "Penelusuran Graf (DFS & BFS)",
      description: "Representasi adjacency list dan algoritma lintasan terpendek.",
      order: 2,
    },
    {
      id: topicRlsId,
      courseId: dbCourseId,
      title: "Multi-Tenant Isolation & RLS",
      description: "Mengunci akses data lintas ruang dengan kebijakan PostgreSQL.",
      order: 1,
    },
    {
      id: topicAsramaPublicId,
      courseId: asramaCourseId,
      title: "Literasi Akademik Terbuka",
      description: "Rangkuman panduan terbuka untuk diskusi umum.",
      order: 1,
    },
  ];
  await runBatched(prisma, topics, (t) =>
    prisma.topic.upsert({
      where: { id: t.id },
      update: t,
      create: t,
    })
  );

  // Materials (semua URL strict https://)
  const materials = [
    {
      id: deterministicUuid("material:wsA:big-o"),
      workspaceId: workspaceIds.workspaceA,
      courseId: algoCourseId,
      topicId: topicComplexityId,
      title: "Panduan Ringkas Kompleksitas Big-O",
      description: "Referensi cepat membandingkan O(n log n) dan O(n^2) pada dataset skala besar.",
      materialType: MaterialType.LINK,
      provider: MaterialProvider.EXTERNAL,
      externalUrl: DEMO_EXTERNAL_URLS.bigONotes,
      visibility: MaterialVisibility.AUTHENTICATED,
      uploadedById: profileIds.pj,
    },
    {
      id: deterministicUuid("material:wsA:dfs-bfs"),
      workspaceId: workspaceIds.workspaceA,
      courseId: algoCourseId,
      topicId: topicGraphId,
      title: "Lembar Latihan Penelusuran Graf DFS & BFS",
      description: "Contoh kasus penelusuran graf berarah dan pohon keputusan.",
      materialType: MaterialType.LINK,
      provider: MaterialProvider.EXTERNAL,
      externalUrl: DEMO_EXTERNAL_URLS.dfsBfsGuide,
      visibility: MaterialVisibility.AUTHENTICATED,
      uploadedById: profileIds.pj,
    },
    {
      id: deterministicUuid("material:wsA:rls-docs"),
      workspaceId: workspaceIds.workspaceA,
      courseId: dbCourseId,
      topicId: topicRlsId,
      title: "Dokumentasi Resmi PostgreSQL Row Security",
      description: "Rujukan kebijakan RLS pada skema public.",
      materialType: MaterialType.LINK,
      provider: MaterialProvider.EXTERNAL,
      externalUrl: DEMO_EXTERNAL_URLS.postgresRlsDocs,
      visibility: MaterialVisibility.AUTHENTICATED,
      uploadedById: profileIds.owner,
    },
    {
      id: deterministicUuid("material:wsB:pkwn-rubric"),
      workspaceId: workspaceIds.workspaceB,
      courseId: pkwnCourseId,
      topicId: null,
      title: "Rubrik Audit Fitur & Kinerja Aplikasi Web",
      description: "Instrumen evaluasi reliabilitas alur pengguna dan keamanan multi-tenant.",
      materialType: MaterialType.LINK,
      provider: MaterialProvider.EXTERNAL,
      externalUrl: DEMO_EXTERNAL_URLS.pkwnRubric,
      visibility: MaterialVisibility.AUTHENTICATED,
      uploadedById: profileIds.pj,
    },
    {
      id: deterministicUuid("material:wsC:public-guide"),
      workspaceId: workspaceIds.workspaceC,
      courseId: asramaCourseId,
      topicId: topicAsramaPublicId,
      title: "Pedoman Etika Akademik Terbuka (Publik)",
      description: "Materi berlabel PUBLIC yang aman diakses dari etalase /w/asrama-sains.",
      materialType: MaterialType.LINK,
      provider: MaterialProvider.EXTERNAL,
      externalUrl: DEMO_EXTERNAL_URLS.asramaPublicGuide,
      visibility: MaterialVisibility.PUBLIC,
      uploadedById: profileIds.pj,
    },
    {
      id: deterministicUuid("material:wsC:internal-notes"),
      workspaceId: workspaceIds.workspaceC,
      courseId: asramaCourseId,
      topicId: null,
      title: "Daftar Inventaris & Modul Internal Asrama",
      description: "Materi berlabel AUTHENTICATED — tidak boleh muncul di etalase publik.",
      materialType: MaterialType.LINK,
      provider: MaterialProvider.EXTERNAL,
      externalUrl: DEMO_EXTERNAL_URLS.asramaInternalNotes,
      visibility: MaterialVisibility.AUTHENTICATED,
      uploadedById: profileIds.pj,
    },
  ];
  await runBatched(prisma, materials, (m) =>
    prisma.material.upsert({
      where: { id: m.id },
      update: { ...m, deletedAt: null, deletedById: null },
      create: m,
    })
  );

  // Tasks & Assignments
  const taskSortId = deterministicUuid("task:wsA:sort");
  const taskGraphId = deterministicUuid("task:wsA:graph");
  const taskDbId = deterministicUuid("task:wsA:rls");
  const taskAsramaPrivateId = deterministicUuid("task:wsC:internal");

  const tasks = [
    {
      id: taskSortId,
      workspaceId: workspaceIds.workspaceA,
      courseId: algoCourseId,
      title: "Implementasi Merge Sort & Quicksort",
      description: "Bandingkan waktu eksekusi pada 10.000 data acak dan data hampir terurut.",
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.HIGH,
      deadline: inThreeDays,
      targetType: TaskTargetType.ALL,
      createdById: profileIds.pj,
      attachmentUrl: DEMO_EXTERNAL_URLS.algoSortSpec,
    },
    {
      id: taskGraphId,
      workspaceId: workspaceIds.workspaceA,
      courseId: algoCourseId,
      title: "Review Uji Kasus Graph Shortest Path",
      description: "Tugas spesifik untuk verifikasi kasus tepi graf tak terhubung.",
      status: TaskStatus.TODO,
      priority: TaskPriority.URGENT,
      deadline: inFiveDays,
      targetType: TaskTargetType.SPECIFIC,
      createdById: profileIds.pj,
      attachmentUrl: null,
    },
    {
      id: taskDbId,
      workspaceId: workspaceIds.workspaceA,
      courseId: dbCourseId,
      title: "Desain Skema Multi-Tenant & RLS",
      description: "Pastikan setiap query menyertakan workspaceId tanpa mengandalkan cookie global.",
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      deadline: inSevenDays,
      targetType: TaskTargetType.ALL,
      createdById: profileIds.owner,
      attachmentUrl: null,
    },
    {
      id: taskAsramaPrivateId,
      workspaceId: workspaceIds.workspaceC,
      courseId: asramaCourseId,
      title: "Kurasi Referensi Bacaan Mingguan (Internal)",
      description: "Tugas internal anggota ruang — tersembunyi dari etalase publik.",
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      deadline: inFiveDays,
      targetType: TaskTargetType.ALL,
      createdById: profileIds.pj,
      attachmentUrl: null,
    },
  ];
  await runBatched(prisma, tasks, (task) =>
    prisma.task.upsert({
      where: { id: task.id },
      update: { ...task, deletedAt: null, deletedById: null },
      create: task,
    })
  );

  await withDbRetry(prisma, () =>
    Promise.all([
      prisma.taskAssignment.upsert({
        where: {
          taskId_profileId: {
            taskId: taskGraphId,
            profileId: profileIds.member,
          },
        },
        update: {},
        create: {
          id: deterministicUuid("task-assign:graph:member"),
          taskId: taskGraphId,
          profileId: profileIds.member,
        },
      }),
      prisma.taskProgress.upsert({
        where: {
          taskId_profileId: {
            taskId: taskSortId,
            profileId: profileIds.member,
          },
        },
        update: {
          status: TaskStatus.IN_PROGRESS,
          progress: 60,
          notes: "Implementasi Merge Sort selesai; sedang benchmark Quicksort median-of-three.",
        },
        create: {
          id: deterministicUuid("task-progress:sort:member"),
          taskId: taskSortId,
          profileId: profileIds.member,
          status: TaskStatus.IN_PROGRESS,
          progress: 60,
          notes: "Implementasi Merge Sort selesai; sedang benchmark Quicksort median-of-three.",
        },
      }),
    ])
  );

  // Announcements
  const announcements = [
    {
      id: deterministicUuid("announcement:wsA:pinned"),
      workspaceId: workspaceIds.workspaceA,
      title: "Jadwal Diskusi Mingguan & Review Modul",
      content:
        "Silakan selesaikan implementasi Merge Sort sebelum sesi Rabu dan catat kendala pada progres tugas.",
      isPinned: true,
      visibility: AnnouncementVisibility.AUTHENTICATED,
      publishedAt: now,
      createdById: profileIds.owner,
    },
    {
      id: deterministicUuid("announcement:wsB:welcome"),
      workspaceId: workspaceIds.workspaceB,
      title: "Selamat Datang di Ruang Riset PKWN",
      content:
        "Ruang ini terbuka memakai kode undangan PKWN2026 untuk menguji kolaborasi lintas kelas.",
      isPinned: true,
      visibility: AnnouncementVisibility.AUTHENTICATED,
      publishedAt: now,
      createdById: profileIds.pj,
    },
    {
      id: deterministicUuid("announcement:wsC:public"),
      workspaceId: workspaceIds.workspaceC,
      title: "Diskusi Terbuka Literasi Ilmiah — Terbuka untuk Publik",
      content:
        "Etalase ini menampilkan pengumuman berlabel PUBLIC saja. Jadwal, tugas, dan daftar anggota tetap terlindungi.",
      isPinned: true,
      visibility: AnnouncementVisibility.PUBLIC,
      publishedAt: now,
      createdById: profileIds.pj,
    },
    {
      id: deterministicUuid("announcement:wsC:internal"),
      workspaceId: workspaceIds.workspaceC,
      title: "Agenda Internal Pengurus Asrama",
      content:
        "Pengumuman AUTHENTICATED ini tidak boleh bocor ke pengunjung publik di /w/asrama-sains.",
      isPinned: false,
      visibility: AnnouncementVisibility.AUTHENTICATED,
      publishedAt: now,
      createdById: profileIds.pj,
    },
  ];
  await runBatched(prisma, announcements, (a) =>
    prisma.announcement.upsert({
      where: { id: a.id },
      update: { ...a, deletedAt: null, deletedById: null },
      create: a,
    })
  );

  return { workspaceIds, algoCourseId, taskSortId };
}

async function seedPersonalAndPrivacyDemoData(
  prisma: PrismaClient,
  profileIds: Record<DemoAccountSpec["key"], string>,
  context: {
    workspaceIds: Record<DemoWorkspaceSpec["key"], string>;
    algoCourseId: string;
    taskSortId: string;
    starterTemplateId: string | null;
  }
) {
  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  // StudyPreferences & Course EXTRA PRIVATE milik mandiri.demo (tanpa workspaceId)
  const mandiriCourseId = deterministicUuid("course:mandiri:ext-eng");
  await withDbRetry(prisma, () =>
    Promise.all([
      prisma.studyPreference.upsert({
        where: { userId: profileIds.mandiri },
        update: {
          aiConsent: true,
          weeklyTargetMin: 450,
          minActiveDayMin: 25,
          activeDaysTarget: 5,
        },
        create: {
          id: deterministicUuid("pref:mandiri"),
          userId: profileIds.mandiri,
          aiConsent: true,
          weeklyTargetMin: 450,
          minActiveDayMin: 25,
          activeDaysTarget: 5,
        },
      }),
      prisma.studyPreference.upsert({
        where: { userId: profileIds.member },
        update: { aiConsent: false },
        create: {
          id: deterministicUuid("pref:member"),
          userId: profileIds.member,
          aiConsent: false,
        },
      }),
      prisma.course.upsert({
        where: { id: mandiriCourseId },
        update: {
          workspaceId: null,
          ownerId: profileIds.mandiri,
          name: "Bahasa Inggris Akademik & Penulisan Ilmiah",
          code: "EXT-ENG",
          description: "Materi belajar tambahan mandiri di luar ruang kerja mana pun.",
          lecturer: null,
          kind: CourseKind.EXTRA,
          scope: CourseScope.PRIVATE,
          archivedAt: null,
          deletedAt: null,
        },
        create: {
          id: mandiriCourseId,
          workspaceId: null,
          ownerId: profileIds.mandiri,
          name: "Bahasa Inggris Akademik & Penulisan Ilmiah",
          code: "EXT-ENG",
          description: "Materi belajar tambahan mandiri di luar ruang kerja mana pun.",
          kind: CourseKind.EXTRA,
          scope: CourseScope.PRIVATE,
        },
      }),
    ])
  );

  // FocusSessions: memverifikasi pemisahan workspaceId vs null & kerahasiaan note
  const focusSessions = [
    // member.demo IN Workspace A (shared aggregate: total menit & jumlah sesi saja, note tersembunyi)
    {
      id: deterministicUuid("focus:member:wsA-1"),
      userId: profileIds.member,
      workspaceId: context.workspaceIds.workspaceA,
      clientSessionId: "demo-member-wsA-1",
      courseId: context.algoCourseId,
      taskId: context.taskSortId,
      mode: FocusMode.FOCUS,
      plannedSec: 1500,
      initialPlannedSec: 1500,
      startedAt: fourHoursAgo,
      lastResumedAt: fourHoursAgo,
      accumulatedSec: 1500,
      lastSeenAt: new Date(fourHoursAgo.getTime() + 1500 * 1000),
      endedAt: new Date(fourHoursAgo.getTime() + 1500 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Catatan pribadi fokus SDA #1 — tidak boleh pernah tampil ke admin ruang.",
    },
    {
      id: deterministicUuid("focus:member:wsA-2"),
      userId: profileIds.member,
      workspaceId: context.workspaceIds.workspaceA,
      clientSessionId: "demo-member-wsA-2",
      courseId: context.algoCourseId,
      taskId: null,
      mode: FocusMode.FOCUS,
      plannedSec: 1500,
      initialPlannedSec: 1500,
      startedAt: oneDayAgo,
      lastResumedAt: oneDayAgo,
      accumulatedSec: 1500,
      lastSeenAt: new Date(oneDayAgo.getTime() + 1500 * 1000),
      endedAt: new Date(oneDayAgo.getTime() + 1500 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Catatan pribadi fokus SDA #2 — hanya untuk refleksi pribadi.",
    },
    // member.demo PERSONAL (workspaceId: null -> TIDAK masuk agregasi Workspace A)
    {
      id: deterministicUuid("focus:member:personal-1"),
      userId: profileIds.member,
      workspaceId: null,
      clientSessionId: "demo-member-personal-1",
      courseId: null,
      taskId: null,
      mode: FocusMode.FOCUS,
      plannedSec: 1800,
      initialPlannedSec: 1800,
      startedAt: twoHoursAgo,
      lastResumedAt: twoHoursAgo,
      accumulatedSec: 1800,
      lastSeenAt: new Date(twoHoursAgo.getTime() + 1800 * 1000),
      endedAt: new Date(twoHoursAgo.getTime() + 1800 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Sesi pribadi di luar ruang kerja — harus tetap terisolasi dari statistik Algoritma Pagi.",
    },
    // owner.demo IN Workspace A
    {
      id: deterministicUuid("focus:owner:wsA-1"),
      userId: profileIds.owner,
      workspaceId: context.workspaceIds.workspaceA,
      clientSessionId: "demo-owner-wsA-1",
      courseId: context.algoCourseId,
      taskId: null,
      mode: FocusMode.FOCUS,
      plannedSec: 1500,
      initialPlannedSec: 1500,
      startedAt: oneDayAgo,
      lastResumedAt: oneDayAgo,
      accumulatedSec: 1500,
      lastSeenAt: new Date(oneDayAgo.getTime() + 1500 * 1000),
      endedAt: new Date(oneDayAgo.getTime() + 1500 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Review kode algoritma bersama kelompok.",
    },
    // mandiri.demo (0 workspaces)
    {
      id: deterministicUuid("focus:mandiri:1"),
      userId: profileIds.mandiri,
      workspaceId: null,
      clientSessionId: "demo-mandiri-1",
      courseId: mandiriCourseId,
      taskId: null,
      mode: FocusMode.FOCUS,
      plannedSec: 1500,
      initialPlannedSec: 1500,
      startedAt: twoHoursAgo,
      lastResumedAt: twoHoursAgo,
      accumulatedSec: 1500,
      lastSeenAt: new Date(twoHoursAgo.getTime() + 1500 * 1000),
      endedAt: new Date(twoHoursAgo.getTime() + 1500 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Latihan membaca jurnal akademik bahasa Inggris (1 blok).",
    },
    {
      id: deterministicUuid("focus:mandiri:2"),
      userId: profileIds.mandiri,
      workspaceId: null,
      clientSessionId: "demo-mandiri-2",
      courseId: mandiriCourseId,
      taskId: null,
      mode: FocusMode.STOPWATCH,
      plannedSec: 1800,
      initialPlannedSec: 1800,
      startedAt: oneDayAgo,
      lastResumedAt: oneDayAgo,
      accumulatedSec: 2100,
      lastSeenAt: new Date(oneDayAgo.getTime() + 2100 * 1000),
      endedAt: new Date(oneDayAgo.getTime() + 2100 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Menulis ringkasan abstrak riset.",
    },
    {
      id: deterministicUuid("focus:mandiri:3"),
      userId: profileIds.mandiri,
      workspaceId: null,
      clientSessionId: "demo-mandiri-3",
      courseId: null,
      taskId: null,
      mode: FocusMode.FOCUS,
      plannedSec: 1500,
      initialPlannedSec: 1500,
      startedAt: twoDaysAgo,
      lastResumedAt: twoDaysAgo,
      accumulatedSec: 1500,
      lastSeenAt: new Date(twoDaysAgo.getTime() + 1500 * 1000),
      endedAt: new Date(twoDaysAgo.getTime() + 1500 * 1000),
      status: FocusSessionStatus.COMPLETED,
      note: "Active recall kosakata metodologi.",
    },
  ];

  await runBatched(prisma, focusSessions, (fsRow) =>
    prisma.focusSession.upsert({
      where: {
        userId_clientSessionId: {
          userId: fsRow.userId,
          clientSessionId: fsRow.clientSessionId,
        },
      },
      update: fsRow,
      create: fsRow,
    })
  );

  // BreathingSessions untuk mandiri.demo
  const breathingSessions = [
    {
      id: deterministicUuid("breathing:mandiri:1"),
      userId: profileIds.mandiri,
      patternKey: "box-4444",
      inhaleSec: 4,
      holdInSec: 4,
      exhaleSec: 4,
      holdOutSec: 4,
      cycles: 6,
      durationSec: 96,
      moodBefore: "Tegang",
      moodAfter: "Tenang & Fokus",
      source: "STANDALONE",
      completedAt: twoHoursAgo,
    },
    {
      id: deterministicUuid("breathing:mandiri:2"),
      userId: profileIds.mandiri,
      patternKey: "relax-478",
      inhaleSec: 4,
      holdInSec: 7,
      exhaleSec: 8,
      holdOutSec: 0,
      cycles: 4,
      durationSec: 76,
      moodBefore: "Lelah",
      moodAfter: "Rileks",
      source: "POST_FOCUS",
      completedAt: oneDayAgo,
    },
  ];
  await runBatched(prisma, breathingSessions, (b) =>
    prisma.breathingSession.upsert({
      where: { id: b.id },
      update: b,
      create: b,
    })
  );

  // GlossaryTerms untuk mandiri.demo
  const glossaryTerms = [
    {
      id: deterministicUuid("glossary:mandiri:spaced-repetition"),
      userId: profileIds.mandiri,
      workspaceId: null,
      courseId: mandiriCourseId,
      term: "Spaced Repetition",
      termKey: "spaced-repetition",
      shortDefinition: "Teknik mengulang materi dengan interval waktu yang makin panjang.",
      body: "Metode belajar berbasis kurva lupa Ebbinghaus menggunakan sistem kotak Leitner agar retensi jangka panjang meningkat.",
      tags: ["Kognitif", "Memori"],
      source: "MANUAL",
      verified: true,
      box: 2,
      nextReviewAt: now,
    },
    {
      id: deterministicUuid("glossary:mandiri:active-recall"),
      userId: profileIds.mandiri,
      workspaceId: null,
      courseId: mandiriCourseId,
      term: "Active Recall",
      termKey: "active-recall",
      shortDefinition: "Menguji ingatan secara aktif tanpa membaca catatan langsung.",
      body: "Menarik kembali informasi dari memori meningkatkan jalur retrieval lebih kuat dibanding membaca ulang secara pasif.",
      tags: ["Strategi Belajar"],
      source: "MANUAL",
      verified: true,
      box: 1,
      nextReviewAt: now,
    },
    {
      id: deterministicUuid("glossary:mandiri:synthesis"),
      userId: profileIds.mandiri,
      workspaceId: null,
      courseId: mandiriCourseId,
      term: "Literature Synthesis",
      termKey: "literature-synthesis",
      shortDefinition: "Penggabungan temuan lintas jurnal menjadi argumen terpadu.",
      body: "Menghubungkan persamaan, kontradiksi, dan celah penelitian antar makalah ilmiah dalam kerangka konseptual.",
      tags: ["Akademik", "Riset"],
      source: "MANUAL",
      verified: true,
      box: 1,
      nextReviewAt: now,
    },
  ];
  await runBatched(prisma, glossaryTerms, (g) =>
    prisma.glossaryTerm.upsert({
      where: {
        userId_termKey: {
          userId: g.userId,
          termKey: g.termKey,
        },
      },
      update: { ...g, archivedAt: null },
      create: g,
    })
  );

  // DocumentFolder & StudyDocument PRIVATE milik mandiri.demo
  const folder = await withDbRetry(prisma, () =>
    prisma.documentFolder.upsert({
      where: {
        ownerId_name: {
          ownerId: profileIds.mandiri,
          name: "Catatan Mandiri",
        },
      },
      update: { color: "sky" },
      create: {
        id: deterministicUuid("folder:mandiri:catatan-mandiri"),
        ownerId: profileIds.mandiri,
        name: "Catatan Mandiri",
        color: "sky",
      },
      select: { id: true },
    })
  );

  const starterContent = getStarterDocumentContent("SUMMARY");
  const docTitle = "Ringkasan Strategi Deep Work & Active Recall";
  const docPlainText =
    "Ringkasan strategi deep work dan active recall untuk sesi belajar mandiri tanpa gangguan notifikasi.";

  const routineId = deterministicUuid("routine:mandiri:active");
  const starterSpec = STARTER_ROUTINE_TEMPLATES[0];

  await withDbRetry(prisma, () =>
    Promise.all([
      prisma.studyDocument.upsert({
        where: { id: deterministicUuid("studydoc:mandiri:summary") },
        update: {
          ownerId: profileIds.mandiri,
          workspaceId: null,
          courseId: mandiriCourseId,
          folderId: folder.id,
          title: docTitle,
          type: DocumentType.SUMMARY,
          content: starterContent as unknown as Prisma.InputJsonValue,
          plainText: docPlainText,
          excerpt: docPlainText,
          visibility: ContentScope.PRIVATE,
          publishStatus: ModerationStatus.NONE,
          wordCount: 15,
          archivedAt: null,
          deletedAt: null,
        },
        create: {
          id: deterministicUuid("studydoc:mandiri:summary"),
          ownerId: profileIds.mandiri,
          workspaceId: null,
          courseId: mandiriCourseId,
          folderId: folder.id,
          title: docTitle,
          type: DocumentType.SUMMARY,
          content: starterContent as unknown as Prisma.InputJsonValue,
          plainText: docPlainText,
          excerpt: docPlainText,
          visibility: ContentScope.PRIVATE,
          publishStatus: ModerationStatus.NONE,
          wordCount: 15,
        },
      }),
      prisma.userRoutine.upsert({
        where: { id: routineId },
        update: {
          userId: profileIds.mandiri,
          sourceTemplateId: context.starterTemplateId,
          title: starterSpec.title,
          description: starterSpec.subtitle,
          isActive: true,
          recoveryMode: false,
          targetDaysPerWeek: 6,
        },
        create: {
          id: routineId,
          userId: profileIds.mandiri,
          sourceTemplateId: context.starterTemplateId,
          title: starterSpec.title,
          description: starterSpec.subtitle,
          isActive: true,
          recoveryMode: false,
          targetDaysPerWeek: 6,
        },
      }),
    ])
  );

  const routineItemEntries = starterSpec.items.map((item, idx) => ({
    item,
    idx,
    itemId: deterministicUuid(`routine-item:mandiri:${item.sourceItemKey ?? idx}`),
  }));
  const seededItemIds = routineItemEntries.map((entry) => entry.itemId);

  await runBatched(prisma, routineItemEntries, ({ item, idx, itemId }) =>
    prisma.userRoutineItem.upsert({
      where: { id: itemId },
      update: {
        routineId,
        sourceItemKey: item.sourceItemKey ?? null,
        timeBlock: item.timeBlock,
        startMinute: item.startMinute,
        durationMin: item.durationMin,
        title: item.title,
        description: item.description ?? null,
        area: item.area,
        linkedModule: item.linkedModule,
        isEssential: item.isEssential,
        isEnabled: true,
        order: item.order ?? idx + 1,
      },
      create: {
        id: itemId,
        routineId,
        sourceItemKey: item.sourceItemKey ?? null,
        timeBlock: item.timeBlock,
        startMinute: item.startMinute,
        durationMin: item.durationMin,
        title: item.title,
        description: item.description ?? null,
        area: item.area,
        linkedModule: item.linkedModule,
        isEssential: item.isEssential,
        isEnabled: true,
        order: item.order ?? idx + 1,
      },
    })
  );

  const todayKey = wibDayKey(now);
  const yesterdayKey = offsetDateKey(todayKey, -1);
  if (seededItemIds[0] && seededItemIds[2]) {
    await withDbRetry(prisma, () =>
      Promise.all([
        prisma.routineDailyLog.upsert({
          where: {
            routineItemId_dayKey: {
              routineItemId: seededItemIds[0],
              dayKey: todayKey,
            },
          },
          update: {
            userId: profileIds.mandiri,
            verifiedSource: "MANUAL",
          },
          create: {
            id: deterministicUuid(`routine-log:mandiri:0:${todayKey}`),
            userId: profileIds.mandiri,
            routineItemId: seededItemIds[0],
            dayKey: todayKey,
            verifiedSource: "MANUAL",
          },
        }),
        prisma.routineDailyLog.upsert({
          where: {
            routineItemId_dayKey: {
              routineItemId: seededItemIds[2],
              dayKey: yesterdayKey,
            },
          },
          update: {
            userId: profileIds.mandiri,
            verifiedSource: "BREATHING_SESSION",
          },
          create: {
            id: deterministicUuid(`routine-log:mandiri:2:${yesterdayKey}`),
            userId: profileIds.mandiri,
            routineItemId: seededItemIds[2],
            dayKey: yesterdayKey,
            verifiedSource: "BREATHING_SESSION",
          },
        }),
      ])
    );
  }

  // Sample ActivityLog (SYSTEM scope untuk SUPERADMIN + WORKSPACE scope untuk Workspace A)
  const activityLogs = [
    {
      id: deterministicUuid("activity:system:seed-demo"),
      workspaceId: null,
      scope: ActivityScope.SYSTEM,
      actorId: profileIds.superadmin,
      action: ActivityAction.WORKSPACE_CREATED,
      entityType: "SYSTEM_SEED",
      entityId: "demo-staging",
      metadata: JSON.stringify({ event: "demo_environment_initialized", workspaces: 3, accounts: 5 }),
    },
    {
      id: deterministicUuid("activity:wsA:init"),
      workspaceId: context.workspaceIds.workspaceA,
      scope: ActivityScope.WORKSPACE,
      actorId: profileIds.owner,
      action: ActivityAction.WORKSPACE_CREATED,
      entityType: "WORKSPACE",
      entityId: context.workspaceIds.workspaceA,
      metadata: JSON.stringify({ slug: "algoritma-pagi" }),
    },
  ];
  await runBatched(prisma, activityLogs, (log) =>
    prisma.activityLog.upsert({
      where: { id: log.id },
      update: log,
      create: log,
    })
  );
}

export async function main() {
  const guard = canRunDemoSeed();
  if (!guard.allowed) {
    console.error(`[seed-demo] ${guard.reason}`);
    process.exitCode = 1;
    return;
  }

  const datasetCheck = validateDemoDataset();
  if (!datasetCheck.ok) {
    throw new Error(`Validasi dataset demo gagal:\n- ${datasetCheck.errors.join("\n- ")}`);
  }

  const { password, source } = resolveDemoSeedPassword();
  const prisma = new PrismaClient();
  const supabaseAdmin = createSupabaseAdminOrThrow();

  try {
    console.log("[seed-demo] Menyiapkan 5 akun fiktif @demo.example di Supabase Auth & Profile...");
    const profileIds = await ensureDemoAuthAccounts(prisma, supabaseAdmin, password);

    console.log("[seed-demo] Memastikan RoutineTemplate SYSTEM starter tersedia...");
    const starterTemplateId = await ensureStarterSystemTemplates(prisma);

    console.log("[seed-demo] Menyiapkan 3 ruang kerja (Algoritma Pagi, Riset PKWN, Asrama Sains)...");
    const wsContext = await seedWorkspacesAndContent(prisma, profileIds);

    console.log("[seed-demo] Menyiapkan data alat pribadi (0-workspace) & isolasi privasi...");
    await seedPersonalAndPrivacyDemoData(prisma, profileIds, {
      ...wsContext,
      starterTemplateId,
    });

    console.log("[seed-demo] Selesai! Ringkasan skenario demo:");
    console.log("  - Akun      : owner.demo, member.demo, pj.demo, mandiri.demo, superadmin.demo (@demo.example)");
    console.log("  - Workspace : algoritma-pagi (ALGO2026), riset-pkwn (PKWN2026), asrama-sains (publik)");
    console.log(
      source === "env"
        ? "  - Password  : diambil dari env DEMO_SEED_PASSWORD."
        : "  - Password  : dibuat acak khusus sesi ini (jalankan ulang dengan env DEMO_SEED_PASSWORD jika ingin menyetel nilai khusus)."
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isCliEntrypoint =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path.basename(process.argv[1]).startsWith("seed-demo.");

if (isCliEntrypoint) {
  main().catch((error) => {
    console.error("[seed-demo] Gagal menjalankan seeder demo:", error);
    process.exitCode = 1;
  });
}
