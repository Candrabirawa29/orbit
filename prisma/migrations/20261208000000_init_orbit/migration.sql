-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('USER', 'MODERATOR', 'SUPERADMIN');

-- CreateEnum
CREATE TYPE "WorkspaceRole" AS ENUM ('OWNER', 'ADMIN', 'PJ', 'MEMBER');

-- CreateEnum
CREATE TYPE "WorkspaceType" AS ENUM ('CLASS', 'STUDY_GROUP', 'DORM', 'COMMUNITY', 'OTHER');

-- CreateEnum
CREATE TYPE "WorkspaceJoinPolicy" AS ENUM ('INVITE_ONLY', 'OPEN_CODE', 'CODE_WITH_APPROVAL');

-- CreateEnum
CREATE TYPE "JoinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "StudyShareMode" AS ENUM ('HIDDEN', 'SHARED');

-- CreateEnum
CREATE TYPE "ContentScope" AS ENUM ('PRIVATE', 'WORKSPACE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "TemplateScope" AS ENUM ('PRIVATE', 'WORKSPACE', 'PUBLIC', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ActivityScope" AS ENUM ('WORKSPACE', 'USER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('ANNOUNCEMENT', 'MATERIAL', 'WORKSPACE', 'STUDY_DOCUMENT', 'ROUTINE_TEMPLATE');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "TaskTargetType" AS ENUM ('ALL', 'SPECIFIC');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'REVIEW', 'DONE');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "MaterialType" AS ENUM ('PDF', 'DOC', 'PPT', 'LINK', 'NOTES');

-- CreateEnum
CREATE TYPE "MaterialProvider" AS ENUM ('CLOUDINARY', 'SUPABASE_STORAGE', 'DB_BACKUP', 'EXTERNAL');

-- CreateEnum
CREATE TYPE "MaterialVisibility" AS ENUM ('PUBLIC', 'AUTHENTICATED');

-- CreateEnum
CREATE TYPE "AnnouncementVisibility" AS ENUM ('PUBLIC', 'AUTHENTICATED');

-- CreateEnum
CREATE TYPE "ActivityAction" AS ENUM ('USER_LOGIN', 'WORKSPACE_CREATED', 'WORKSPACE_UPDATED', 'MEMBER_JOINED', 'MEMBER_REMOVED', 'OWNERSHIP_TRANSFERRED', 'TASK_CREATED', 'TASK_UPDATED', 'TASK_DELETED', 'TASK_ASSIGNED', 'MATERIAL_UPLOADED', 'MATERIAL_DELETED', 'ROLE_CHANGED', 'PASSWORD_RESET', 'CONTENT_REPORTED', 'DATA_EXPORTED', 'ACCOUNT_DELETED', 'CLIENT_ERROR', 'SYSTEM_ERROR', 'KNOWLEDGE_PUBLIC_MODERATED');

-- CreateEnum
CREATE TYPE "FocusMode" AS ENUM ('FOCUS', 'STOPWATCH');

-- CreateEnum
CREATE TYPE "FocusSessionStatus" AS ENUM ('RUNNING', 'PAUSED', 'COMPLETED', 'STOPPED_EARLY', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FloatMode" AS ENUM ('PIP', 'IN_APP', 'OFF');

-- CreateEnum
CREATE TYPE "AlertIntensity" AS ENUM ('SOFT', 'NORMAL', 'STRONG');

-- CreateEnum
CREATE TYPE "CourseKind" AS ENUM ('REGULAR', 'EXTRA');

-- CreateEnum
CREATE TYPE "CourseScope" AS ENUM ('PRIVATE', 'WORKSPACE');

-- CreateEnum
CREATE TYPE "AiPersonaMode" AS ENUM ('COACH');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('NOTE', 'SUMMARY', 'CHEAT_SHEET', 'LECTURE_NOTE', 'STUDY_GUIDE', 'IDEA', 'RESOURCE');

-- CreateTable
CREATE TABLE "profiles" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "avatarUrl" TEXT,
    "platformRole" "PlatformRole" NOT NULL DEFAULT 'USER',
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "activatedAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "lastExportedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "WorkspaceType" NOT NULL DEFAULT 'STUDY_GROUP',
    "description" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "joinPolicy" "WorkspaceJoinPolicy" NOT NULL DEFAULT 'INVITE_ONLY',
    "inviteCode" TEXT,
    "storageUsedBytes" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_members" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "role" "WorkspaceRole" NOT NULL DEFAULT 'MEMBER',
    "studyShareMode" "StudyShareMode" NOT NULL DEFAULT 'HIDDEN',
    "analyticsConsentAt" TIMESTAMP(3),
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_invites" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "defaultRole" "WorkspaceRole" NOT NULL DEFAULT 'MEMBER',
    "maxUses" INTEGER,
    "useCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_join_requests" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "status" "JoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_join_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "description" TEXT,
    "lecturer" TEXT,
    "kind" "CourseKind" NOT NULL DEFAULT 'REGULAR',
    "scope" "CourseScope" NOT NULL DEFAULT 'WORKSPACE',
    "ownerId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_schedules" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "room" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_pjs" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_pjs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topics" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "topicId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "materialType" "MaterialType" NOT NULL DEFAULT 'PDF',
    "provider" "MaterialProvider" NOT NULL DEFAULT 'CLOUDINARY',
    "storagePath" TEXT,
    "fileUrl" TEXT,
    "publicId" TEXT,
    "fileName" TEXT,
    "fileSize" INTEGER,
    "externalUrl" TEXT,
    "visibility" "MaterialVisibility" NOT NULL DEFAULT 'AUTHENTICATED',
    "uploadedById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_backup_blobs" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "materialId" TEXT,
    "uploadedById" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "file_backup_blobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "courseId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "deadline" TIMESTAMP(3),
    "targetType" "TaskTargetType" NOT NULL DEFAULT 'ALL',
    "createdById" TEXT,
    "attachmentUrl" TEXT,
    "submissionUrl" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_assignments" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_progress" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "AnnouncementVisibility" NOT NULL DEFAULT 'AUTHENTICATED',
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_reports" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "reporterId" TEXT,
    "targetType" "ReportTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" VARCHAR(120) NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "scope" "ActivityScope" NOT NULL DEFAULT 'WORKSPACE',
    "actorId" TEXT,
    "action" "ActivityAction" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "focus_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "clientSessionId" TEXT NOT NULL,
    "courseId" TEXT,
    "taskId" TEXT,
    "mode" "FocusMode" NOT NULL DEFAULT 'FOCUS',
    "plannedSec" INTEGER NOT NULL,
    "initialPlannedSec" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "lastResumedAt" TIMESTAMP(3),
    "accumulatedSec" INTEGER NOT NULL DEFAULT 0,
    "lastSeenAt" TIMESTAMP(3),
    "isCorrected" BOOLEAN NOT NULL DEFAULT false,
    "endedAt" TIMESTAMP(3),
    "status" "FocusSessionStatus" NOT NULL DEFAULT 'RUNNING',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "focus_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_preferences" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "focusDuration" INTEGER NOT NULL DEFAULT 1500,
    "shortBreakDuration" INTEGER NOT NULL DEFAULT 300,
    "longBreakDuration" INTEGER NOT NULL DEFAULT 900,
    "longBreakInterval" INTEGER NOT NULL DEFAULT 4,
    "weeklyTargetMin" INTEGER NOT NULL DEFAULT 600,
    "minActiveDayMin" INTEGER NOT NULL DEFAULT 25,
    "showTargetRemaining" BOOLEAN NOT NULL DEFAULT true,
    "activeDaysTarget" INTEGER NOT NULL DEFAULT 5,
    "aiConsent" BOOLEAN NOT NULL DEFAULT false,
    "floatMode" "FloatMode" NOT NULL DEFAULT 'IN_APP',
    "alertIntensity" "AlertIntensity" NOT NULL DEFAULT 'NORMAL',
    "soundVolume" INTEGER NOT NULL DEFAULT 80,
    "lastCourseId" TEXT,
    "lastTaskId" TEXT,
    "lastMode" "FocusMode",
    "autoStartBreak" BOOLEAN NOT NULL DEFAULT true,
    "autoStartNextFocus" BOOLEAN NOT NULL DEFAULT false,
    "aiMode" "AiPersonaMode" NOT NULL DEFAULT 'COACH',
    "aiMemoryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "aiMemory" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usages" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_chat_messages" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "mode" "AiPersonaMode" NOT NULL DEFAULT 'COACH',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "glossary_terms" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "term" TEXT NOT NULL,
    "termKey" TEXT NOT NULL,
    "shortDefinition" TEXT,
    "body" TEXT NOT NULL,
    "courseId" TEXT,
    "tags" TEXT[],
    "source" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "box" INTEGER NOT NULL DEFAULT 1,
    "nextReviewAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "glossary_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "breathing_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "patternKey" TEXT NOT NULL,
    "inhaleSec" INTEGER NOT NULL,
    "holdInSec" INTEGER NOT NULL,
    "exhaleSec" INTEGER NOT NULL,
    "holdOutSec" INTEGER NOT NULL,
    "cycles" INTEGER NOT NULL,
    "durationSec" INTEGER NOT NULL,
    "moodBefore" TEXT,
    "moodAfter" TEXT,
    "source" TEXT NOT NULL DEFAULT 'STANDALONE',
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "breathing_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routine_templates" (
    "id" TEXT NOT NULL,
    "authorId" TEXT,
    "workspaceId" TEXT,
    "forkedFromId" TEXT,
    "slug" TEXT,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'SELF_DEVELOPMENT',
    "difficulty" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
    "durationDays" INTEGER NOT NULL DEFAULT 30,
    "version" INTEGER NOT NULL DEFAULT 1,
    "scope" "TemplateScope" NOT NULL DEFAULT 'PRIVATE',
    "publishStatus" "ModerationStatus" NOT NULL DEFAULT 'NONE',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routine_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routine_template_items" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "timeBlock" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 30,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area" TEXT NOT NULL,
    "linkedModule" TEXT NOT NULL DEFAULT 'NONE',
    "isEssential" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "routine_template_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_routines" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceTemplateId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "recoveryMode" BOOLEAN NOT NULL DEFAULT false,
    "targetDaysPerWeek" INTEGER NOT NULL DEFAULT 6,
    "adoptedVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_routines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_routine_items" (
    "id" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "sourceItemKey" TEXT,
    "timeBlock" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 30,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area" TEXT NOT NULL,
    "linkedModule" TEXT NOT NULL DEFAULT 'NONE',
    "isEssential" BOOLEAN NOT NULL DEFAULT true,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "user_routine_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routine_daily_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "routineItemId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedSource" TEXT,
    "note" TEXT,

    CONSTRAINT "routine_daily_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_folders" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_tags" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_documents" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "courseId" TEXT,
    "folderId" TEXT,
    "forkedFromId" TEXT,
    "title" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL DEFAULT 'NOTE',
    "content" JSONB NOT NULL,
    "plainText" TEXT NOT NULL DEFAULT '',
    "excerpt" TEXT,
    "visibility" "ContentScope" NOT NULL DEFAULT 'PRIVATE',
    "publishStatus" "ModerationStatus" NOT NULL DEFAULT 'NONE',
    "shareSlug" TEXT,
    "allowFork" BOOLEAN NOT NULL DEFAULT true,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "copyCount" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastAccessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_tag_relations" (
    "documentId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "document_tag_relations_pkey" PRIMARY KEY ("documentId","tagId")
);

-- CreateTable
CREATE TABLE "document_term_links" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_term_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_links" (
    "id" TEXT NOT NULL,
    "sourceDocId" TEXT NOT NULL,
    "targetDocId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");

-- CreateIndex
CREATE INDEX "profiles_platformRole_idx" ON "profiles"("platformRole");

-- CreateIndex
CREATE INDEX "profiles_deletedAt_idx" ON "profiles"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_slug_key" ON "workspaces"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_inviteCode_key" ON "workspaces"("inviteCode");

-- CreateIndex
CREATE INDEX "workspaces_slug_idx" ON "workspaces"("slug");

-- CreateIndex
CREATE INDEX "workspaces_isPublic_archivedAt_deletedAt_idx" ON "workspaces"("isPublic", "archivedAt", "deletedAt");

-- CreateIndex
CREATE INDEX "workspaces_createdById_idx" ON "workspaces"("createdById");

-- CreateIndex
CREATE INDEX "workspace_members_workspaceId_role_idx" ON "workspace_members"("workspaceId", "role");

-- CreateIndex
CREATE INDEX "workspace_members_profileId_idx" ON "workspace_members"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_members_workspaceId_profileId_key" ON "workspace_members"("workspaceId", "profileId");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_invites_tokenHash_key" ON "workspace_invites"("tokenHash");

-- CreateIndex
CREATE INDEX "workspace_invites_workspaceId_expiresAt_idx" ON "workspace_invites"("workspaceId", "expiresAt");

-- CreateIndex
CREATE INDEX "workspace_invites_createdById_idx" ON "workspace_invites"("createdById");

-- CreateIndex
CREATE INDEX "workspace_join_requests_workspaceId_status_idx" ON "workspace_join_requests"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "workspace_join_requests_profileId_idx" ON "workspace_join_requests"("profileId");

-- CreateIndex
CREATE INDEX "workspace_join_requests_reviewedById_idx" ON "workspace_join_requests"("reviewedById");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_join_requests_workspaceId_profileId_key" ON "workspace_join_requests"("workspaceId", "profileId");

-- CreateIndex
CREATE INDEX "courses_workspaceId_idx" ON "courses"("workspaceId");

-- CreateIndex
CREATE INDEX "courses_ownerId_idx" ON "courses"("ownerId");

-- CreateIndex
CREATE INDEX "courses_kind_scope_idx" ON "courses"("kind", "scope");

-- CreateIndex
CREATE INDEX "courses_deletedAt_idx" ON "courses"("deletedAt");

-- CreateIndex
CREATE INDEX "course_schedules_courseId_idx" ON "course_schedules"("courseId");

-- CreateIndex
CREATE INDEX "course_schedules_dayOfWeek_idx" ON "course_schedules"("dayOfWeek");

-- CreateIndex
CREATE INDEX "course_pjs_courseId_idx" ON "course_pjs"("courseId");

-- CreateIndex
CREATE INDEX "course_pjs_userId_idx" ON "course_pjs"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "course_pjs_courseId_userId_key" ON "course_pjs"("courseId", "userId");

-- CreateIndex
CREATE INDEX "topics_courseId_idx" ON "topics"("courseId");

-- CreateIndex
CREATE INDEX "topics_order_idx" ON "topics"("order");

-- CreateIndex
CREATE INDEX "materials_workspaceId_deletedAt_idx" ON "materials"("workspaceId", "deletedAt");

-- CreateIndex
CREATE INDEX "materials_courseId_idx" ON "materials"("courseId");

-- CreateIndex
CREATE INDEX "materials_topicId_idx" ON "materials"("topicId");

-- CreateIndex
CREATE INDEX "materials_visibility_idx" ON "materials"("visibility");

-- CreateIndex
CREATE INDEX "materials_uploadedById_idx" ON "materials"("uploadedById");

-- CreateIndex
CREATE INDEX "materials_createdAt_idx" ON "materials"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "file_backup_blobs_materialId_key" ON "file_backup_blobs"("materialId");

-- CreateIndex
CREATE INDEX "file_backup_blobs_workspaceId_idx" ON "file_backup_blobs"("workspaceId");

-- CreateIndex
CREATE INDEX "file_backup_blobs_uploadedById_idx" ON "file_backup_blobs"("uploadedById");

-- CreateIndex
CREATE INDEX "file_backup_blobs_expiresAt_idx" ON "file_backup_blobs"("expiresAt");

-- CreateIndex
CREATE INDEX "tasks_workspaceId_deletedAt_idx" ON "tasks"("workspaceId", "deletedAt");

-- CreateIndex
CREATE INDEX "tasks_courseId_idx" ON "tasks"("courseId");

-- CreateIndex
CREATE INDEX "tasks_status_idx" ON "tasks"("status");

-- CreateIndex
CREATE INDEX "tasks_priority_idx" ON "tasks"("priority");

-- CreateIndex
CREATE INDEX "tasks_deadline_idx" ON "tasks"("deadline");

-- CreateIndex
CREATE INDEX "tasks_targetType_idx" ON "tasks"("targetType");

-- CreateIndex
CREATE INDEX "tasks_createdById_idx" ON "tasks"("createdById");

-- CreateIndex
CREATE INDEX "task_assignments_taskId_idx" ON "task_assignments"("taskId");

-- CreateIndex
CREATE INDEX "task_assignments_profileId_idx" ON "task_assignments"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "task_assignments_taskId_profileId_key" ON "task_assignments"("taskId", "profileId");

-- CreateIndex
CREATE INDEX "task_progress_taskId_idx" ON "task_progress"("taskId");

-- CreateIndex
CREATE INDEX "task_progress_profileId_idx" ON "task_progress"("profileId");

-- CreateIndex
CREATE INDEX "task_progress_status_idx" ON "task_progress"("status");

-- CreateIndex
CREATE UNIQUE INDEX "task_progress_taskId_profileId_key" ON "task_progress"("taskId", "profileId");

-- CreateIndex
CREATE INDEX "announcements_workspaceId_deletedAt_idx" ON "announcements"("workspaceId", "deletedAt");

-- CreateIndex
CREATE INDEX "announcements_publishedAt_idx" ON "announcements"("publishedAt");

-- CreateIndex
CREATE INDEX "announcements_isPinned_idx" ON "announcements"("isPinned");

-- CreateIndex
CREATE INDEX "announcements_visibility_idx" ON "announcements"("visibility");

-- CreateIndex
CREATE INDEX "announcements_createdById_idx" ON "announcements"("createdById");

-- CreateIndex
CREATE INDEX "content_reports_workspaceId_status_idx" ON "content_reports"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "content_reports_reporterId_idx" ON "content_reports"("reporterId");

-- CreateIndex
CREATE INDEX "content_reports_targetType_targetId_idx" ON "content_reports"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "content_reports_reviewedById_idx" ON "content_reports"("reviewedById");

-- CreateIndex
CREATE INDEX "activity_logs_workspaceId_scope_createdAt_idx" ON "activity_logs"("workspaceId", "scope", "createdAt");

-- CreateIndex
CREATE INDEX "activity_logs_actorId_idx" ON "activity_logs"("actorId");

-- CreateIndex
CREATE INDEX "activity_logs_action_idx" ON "activity_logs"("action");

-- CreateIndex
CREATE INDEX "activity_logs_entityType_idx" ON "activity_logs"("entityType");

-- CreateIndex
CREATE INDEX "activity_logs_createdAt_idx" ON "activity_logs"("createdAt");

-- CreateIndex
CREATE INDEX "focus_sessions_userId_startedAt_idx" ON "focus_sessions"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "focus_sessions_userId_status_idx" ON "focus_sessions"("userId", "status");

-- CreateIndex
CREATE INDEX "focus_sessions_workspaceId_idx" ON "focus_sessions"("workspaceId");

-- CreateIndex
CREATE INDEX "focus_sessions_status_startedAt_idx" ON "focus_sessions"("status", "startedAt");

-- CreateIndex
CREATE INDEX "focus_sessions_startedAt_idx" ON "focus_sessions"("startedAt");

-- CreateIndex
CREATE INDEX "focus_sessions_courseId_idx" ON "focus_sessions"("courseId");

-- CreateIndex
CREATE INDEX "focus_sessions_taskId_idx" ON "focus_sessions"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "focus_sessions_userId_clientSessionId_key" ON "focus_sessions"("userId", "clientSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "study_preferences_userId_key" ON "study_preferences"("userId");

-- CreateIndex
CREATE INDEX "ai_usages_userId_idx" ON "ai_usages"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ai_usages_userId_date_key" ON "ai_usages"("userId", "date");

-- CreateIndex
CREATE INDEX "ai_chat_messages_userId_mode_createdAt_idx" ON "ai_chat_messages"("userId", "mode", "createdAt");

-- CreateIndex
CREATE INDEX "glossary_terms_userId_archivedAt_idx" ON "glossary_terms"("userId", "archivedAt");

-- CreateIndex
CREATE INDEX "glossary_terms_userId_workspaceId_idx" ON "glossary_terms"("userId", "workspaceId");

-- CreateIndex
CREATE INDEX "glossary_terms_userId_courseId_idx" ON "glossary_terms"("userId", "courseId");

-- CreateIndex
CREATE INDEX "glossary_terms_courseId_idx" ON "glossary_terms"("courseId");

-- CreateIndex
CREATE INDEX "glossary_terms_workspaceId_idx" ON "glossary_terms"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "glossary_terms_userId_termKey_key" ON "glossary_terms"("userId", "termKey");

-- CreateIndex
CREATE INDEX "breathing_sessions_userId_completedAt_idx" ON "breathing_sessions"("userId", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "routine_templates_slug_key" ON "routine_templates"("slug");

-- CreateIndex
CREATE INDEX "routine_templates_authorId_idx" ON "routine_templates"("authorId");

-- CreateIndex
CREATE INDEX "routine_templates_workspaceId_idx" ON "routine_templates"("workspaceId");

-- CreateIndex
CREATE INDEX "routine_templates_forkedFromId_idx" ON "routine_templates"("forkedFromId");

-- CreateIndex
CREATE INDEX "routine_templates_scope_publishStatus_category_deletedAt_idx" ON "routine_templates"("scope", "publishStatus", "category", "deletedAt");

-- CreateIndex
CREATE INDEX "routine_template_items_templateId_order_idx" ON "routine_template_items"("templateId", "order");

-- CreateIndex
CREATE INDEX "user_routines_userId_isActive_idx" ON "user_routines"("userId", "isActive");

-- CreateIndex
CREATE INDEX "user_routines_sourceTemplateId_idx" ON "user_routines"("sourceTemplateId");

-- CreateIndex
CREATE INDEX "user_routine_items_routineId_order_idx" ON "user_routine_items"("routineId", "order");

-- CreateIndex
CREATE INDEX "routine_daily_logs_userId_dayKey_idx" ON "routine_daily_logs"("userId", "dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "routine_daily_logs_routineItemId_dayKey_key" ON "routine_daily_logs"("routineItemId", "dayKey");

-- CreateIndex
CREATE INDEX "document_folders_ownerId_idx" ON "document_folders"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "document_folders_ownerId_name_key" ON "document_folders"("ownerId", "name");

-- CreateIndex
CREATE INDEX "document_tags_ownerId_idx" ON "document_tags"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "document_tags_ownerId_name_key" ON "document_tags"("ownerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "study_documents_shareSlug_key" ON "study_documents"("shareSlug");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_archivedAt_deletedAt_updatedAt_idx" ON "study_documents"("ownerId", "archivedAt", "deletedAt", "updatedAt");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_type_idx" ON "study_documents"("ownerId", "type");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_folderId_idx" ON "study_documents"("ownerId", "folderId");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_isFavorite_idx" ON "study_documents"("ownerId", "isFavorite");

-- CreateIndex
CREATE INDEX "study_documents_workspaceId_visibility_deletedAt_idx" ON "study_documents"("workspaceId", "visibility", "deletedAt");

-- CreateIndex
CREATE INDEX "study_documents_visibility_publishStatus_archivedAt_deleted_idx" ON "study_documents"("visibility", "publishStatus", "archivedAt", "deletedAt");

-- CreateIndex
CREATE INDEX "study_documents_courseId_idx" ON "study_documents"("courseId");

-- CreateIndex
CREATE INDEX "study_documents_folderId_idx" ON "study_documents"("folderId");

-- CreateIndex
CREATE INDEX "study_documents_forkedFromId_idx" ON "study_documents"("forkedFromId");

-- CreateIndex
CREATE INDEX "study_documents_reviewedById_idx" ON "study_documents"("reviewedById");

-- CreateIndex
CREATE INDEX "document_tag_relations_tagId_idx" ON "document_tag_relations"("tagId");

-- CreateIndex
CREATE INDEX "document_term_links_termId_idx" ON "document_term_links"("termId");

-- CreateIndex
CREATE UNIQUE INDEX "document_term_links_documentId_termId_key" ON "document_term_links"("documentId", "termId");

-- CreateIndex
CREATE INDEX "document_links_targetDocId_idx" ON "document_links"("targetDocId");

-- CreateIndex
CREATE UNIQUE INDEX "document_links_sourceDocId_targetDocId_key" ON "document_links"("sourceDocId", "targetDocId");

-- AddForeignKey
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_invites" ADD CONSTRAINT "workspace_invites_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_invites" ADD CONSTRAINT "workspace_invites_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_join_requests" ADD CONSTRAINT "workspace_join_requests_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_join_requests" ADD CONSTRAINT "workspace_join_requests_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_join_requests" ADD CONSTRAINT "workspace_join_requests_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_schedules" ADD CONSTRAINT "course_schedules_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_pjs" ADD CONSTRAINT "course_pjs_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_pjs" ADD CONSTRAINT "course_pjs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_backup_blobs" ADD CONSTRAINT "file_backup_blobs_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_backup_blobs" ADD CONSTRAINT "file_backup_blobs_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_backup_blobs" ADD CONSTRAINT "file_backup_blobs_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_progress" ADD CONSTRAINT "task_progress_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_progress" ADD CONSTRAINT "task_progress_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_preferences" ADD CONSTRAINT "study_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usages" ADD CONSTRAINT "ai_usages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_chat_messages" ADD CONSTRAINT "ai_chat_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "glossary_terms" ADD CONSTRAINT "glossary_terms_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "glossary_terms" ADD CONSTRAINT "glossary_terms_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "glossary_terms" ADD CONSTRAINT "glossary_terms_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breathing_sessions" ADD CONSTRAINT "breathing_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_templates" ADD CONSTRAINT "routine_templates_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_templates" ADD CONSTRAINT "routine_templates_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_templates" ADD CONSTRAINT "routine_templates_forkedFromId_fkey" FOREIGN KEY ("forkedFromId") REFERENCES "routine_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_template_items" ADD CONSTRAINT "routine_template_items_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "routine_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_routines" ADD CONSTRAINT "user_routines_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_routines" ADD CONSTRAINT "user_routines_sourceTemplateId_fkey" FOREIGN KEY ("sourceTemplateId") REFERENCES "routine_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_routine_items" ADD CONSTRAINT "user_routine_items_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "user_routines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_daily_logs" ADD CONSTRAINT "routine_daily_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_daily_logs" ADD CONSTRAINT "routine_daily_logs_routineItemId_fkey" FOREIGN KEY ("routineItemId") REFERENCES "user_routine_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_folders" ADD CONSTRAINT "document_folders_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_tags" ADD CONSTRAINT "document_tags_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "document_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_forkedFromId_fkey" FOREIGN KEY ("forkedFromId") REFERENCES "study_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_tag_relations" ADD CONSTRAINT "document_tag_relations_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_tag_relations" ADD CONSTRAINT "document_tag_relations_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "document_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_term_links" ADD CONSTRAINT "document_term_links_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_term_links" ADD CONSTRAINT "document_term_links_termId_fkey" FOREIGN KEY ("termId") REFERENCES "glossary_terms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_links" ADD CONSTRAINT "document_links_sourceDocId_fkey" FOREIGN KEY ("sourceDocId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_links" ADD CONSTRAINT "document_links_targetDocId_fkey" FOREIGN KEY ("targetDocId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ==============================================================================
-- ORBIT SECURITY, CONSTRAINTS, & DEFENSE-IN-DEPTH RLS BASELINE
-- ==============================================================================

-- 1. Domain Integrity & Cost-Control Constraints (GEMINI.md & src/lib/limits.ts)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'file_backup_blobs_byte_size_check'
  ) THEN
    ALTER TABLE "public"."file_backup_blobs"
      ADD CONSTRAINT "file_backup_blobs_byte_size_check"
      CHECK ("byteSize" > 0 AND "byteSize" <= 1048576);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workspaces_storage_used_nonnegative'
  ) THEN
    ALTER TABLE "public"."workspaces"
      ADD CONSTRAINT "workspaces_storage_used_nonnegative"
      CHECK ("storageUsedBytes" >= 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'focus_sessions_planned_nonnegative'
  ) THEN
    ALTER TABLE "public"."focus_sessions"
      ADD CONSTRAINT "focus_sessions_planned_nonnegative"
      CHECK ("plannedSec" >= 0 AND "accumulatedSec" >= 0);
  END IF;
END $$;

-- 2. Private Helper Schema (NOT exposed in PostgREST Data API)
CREATE SCHEMA IF NOT EXISTS "private";
REVOKE ALL ON SCHEMA "private" FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA "private" TO authenticated;

CREATE OR REPLACE FUNCTION "private"."is_workspace_member"(ws_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM "public"."workspace_members" wm
    WHERE wm."workspaceId" = ws_id
      AND wm."profileId" = (SELECT auth.uid())::text
  );
$$;

REVOKE ALL ON FUNCTION "private"."is_workspace_member"(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION "private"."is_workspace_member"(TEXT) TO authenticated;

-- 3. Enable Row Level Security on 100% of public tables (Defense-in-Depth)
ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspaces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_invites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_join_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."courses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."course_schedules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."course_pjs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."topics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."materials" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."file_backup_blobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."task_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."task_progress" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."announcements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."content_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."activity_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."focus_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."study_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ai_usages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ai_chat_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."glossary_terms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."breathing_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."routine_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."routine_template_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."user_routines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."user_routine_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."routine_daily_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."document_folders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."document_tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."study_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."document_tag_relations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."document_term_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."document_links" ENABLE ROW LEVEL SECURITY;

-- Revoke Data API access on server-only sensitive tables
REVOKE ALL ON TABLE "public"."workspace_invites" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."file_backup_blobs" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."activity_logs" FROM anon, authenticated;

-- 4. Strict Least-Privilege RLS Policies (zero USING (true), uses TO authenticated + (select auth.uid()))

-- Profiles: own profile only (never expose peer emails/platformRole over Data API)
CREATE POLICY "profiles_select_own" ON "public"."profiles"
  FOR SELECT TO authenticated
  USING ("id" = (SELECT auth.uid())::text);

CREATE POLICY "profiles_update_own" ON "public"."profiles"
  FOR UPDATE TO authenticated
  USING ("id" = (SELECT auth.uid())::text)
  WITH CHECK ("id" = (SELECT auth.uid())::text);

-- Workspaces & Membership: strictly authenticated active members (no anon/inviteCode exposure)
CREATE POLICY "workspaces_select_member" ON "public"."workspaces"
  FOR SELECT TO authenticated
  USING ("deletedAt" IS NULL AND (SELECT "private"."is_workspace_member"("id")));

CREATE POLICY "workspace_members_select_own" ON "public"."workspace_members"
  FOR SELECT TO authenticated
  USING ("profileId" = (SELECT auth.uid())::text);

CREATE POLICY "workspace_join_requests_select_own" ON "public"."workspace_join_requests"
  FOR SELECT TO authenticated
  USING ("profileId" = (SELECT auth.uid())::text);

-- Server-only tables: explicit deny policies (server-side Prisma uses postgres owner role)
CREATE POLICY "workspace_invites_server_only" ON "public"."workspace_invites"
  FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

CREATE POLICY "file_backup_blobs_server_only" ON "public"."file_backup_blobs"
  FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

CREATE POLICY "activity_logs_server_only" ON "public"."activity_logs"
  FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

-- Workspace Collaborative Entities (strict workspace membership scoping)
CREATE POLICY "courses_select_scoped" ON "public"."courses"
  FOR SELECT TO authenticated
  USING (
    "deletedAt" IS NULL AND (
      ("scope" = 'PRIVATE'::"CourseScope" AND "ownerId" = (SELECT auth.uid())::text)
      OR ("workspaceId" IS NOT NULL AND (SELECT "private"."is_workspace_member"("workspaceId")))
    )
  );

CREATE POLICY "course_schedules_select_scoped" ON "public"."course_schedules"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."courses" c
      WHERE c."id" = "courseId" AND c."deletedAt" IS NULL AND (
        (c."scope" = 'PRIVATE'::"CourseScope" AND c."ownerId" = (SELECT auth.uid())::text)
        OR (c."workspaceId" IS NOT NULL AND (SELECT "private"."is_workspace_member"(c."workspaceId")))
      )
    )
  );

CREATE POLICY "course_pjs_select_scoped" ON "public"."course_pjs"
  FOR SELECT TO authenticated
  USING (
    "userId" = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM "public"."courses" c
      WHERE c."id" = "courseId" AND c."deletedAt" IS NULL
        AND c."workspaceId" IS NOT NULL
        AND (SELECT "private"."is_workspace_member"(c."workspaceId"))
    )
  );

CREATE POLICY "topics_select_scoped" ON "public"."topics"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."courses" c
      WHERE c."id" = "courseId" AND c."deletedAt" IS NULL AND (
        (c."scope" = 'PRIVATE'::"CourseScope" AND c."ownerId" = (SELECT auth.uid())::text)
        OR (c."workspaceId" IS NOT NULL AND (SELECT "private"."is_workspace_member"(c."workspaceId")))
      )
    )
  );

CREATE POLICY "materials_select_member" ON "public"."materials"
  FOR SELECT TO authenticated
  USING ("deletedAt" IS NULL AND (SELECT "private"."is_workspace_member"("workspaceId")));

CREATE POLICY "tasks_select_member" ON "public"."tasks"
  FOR SELECT TO authenticated
  USING ("deletedAt" IS NULL AND (SELECT "private"."is_workspace_member"("workspaceId")));

CREATE POLICY "task_assignments_select_own" ON "public"."task_assignments"
  FOR SELECT TO authenticated
  USING ("profileId" = (SELECT auth.uid())::text);

CREATE POLICY "task_progress_all_own" ON "public"."task_progress"
  FOR ALL TO authenticated
  USING ("profileId" = (SELECT auth.uid())::text)
  WITH CHECK ("profileId" = (SELECT auth.uid())::text);

CREATE POLICY "announcements_select_member" ON "public"."announcements"
  FOR SELECT TO authenticated
  USING ("deletedAt" IS NULL AND (SELECT "private"."is_workspace_member"("workspaceId")));

CREATE POLICY "content_reports_own" ON "public"."content_reports"
  FOR SELECT TO authenticated
  USING ("reporterId" = (SELECT auth.uid())::text);

-- Strictly Private Personal Tools (owner-only; note column never shared with peers)
CREATE POLICY "focus_sessions_all_own" ON "public"."focus_sessions"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "study_preferences_all_own" ON "public"."study_preferences"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "ai_usages_select_own" ON "public"."ai_usages"
  FOR SELECT TO authenticated
  USING ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "ai_chat_messages_all_own" ON "public"."ai_chat_messages"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "glossary_terms_all_own" ON "public"."glossary_terms"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "breathing_sessions_all_own" ON "public"."breathing_sessions"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "user_routines_all_own" ON "public"."user_routines"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "user_routine_items_all_own" ON "public"."user_routine_items"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."user_routines" r
      WHERE r."id" = "routineId" AND r."userId" = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "public"."user_routines" r
      WHERE r."id" = "routineId" AND r."userId" = (SELECT auth.uid())::text
    )
  );

CREATE POLICY "routine_daily_logs_all_own" ON "public"."routine_daily_logs"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid())::text)
  WITH CHECK ("userId" = (SELECT auth.uid())::text);

CREATE POLICY "routine_templates_select_scoped" ON "public"."routine_templates"
  FOR SELECT TO authenticated
  USING (
    "deletedAt" IS NULL AND (
      "authorId" = (SELECT auth.uid())::text
      OR "scope" = 'SYSTEM'::"TemplateScope"
      OR (
        "scope" = 'WORKSPACE'::"TemplateScope"
        AND "workspaceId" IS NOT NULL
        AND (SELECT "private"."is_workspace_member"("workspaceId"))
      )
    )
  );

CREATE POLICY "routine_template_items_select_scoped" ON "public"."routine_template_items"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."routine_templates" t
      WHERE t."id" = "templateId" AND t."deletedAt" IS NULL AND (
        t."authorId" = (SELECT auth.uid())::text
        OR t."scope" = 'SYSTEM'::"TemplateScope"
        OR (
          t."scope" = 'WORKSPACE'::"TemplateScope"
          AND t."workspaceId" IS NOT NULL
          AND (SELECT "private"."is_workspace_member"(t."workspaceId"))
        )
      )
    )
  );

CREATE POLICY "document_folders_all_own" ON "public"."document_folders"
  FOR ALL TO authenticated
  USING ("ownerId" = (SELECT auth.uid())::text)
  WITH CHECK ("ownerId" = (SELECT auth.uid())::text);

CREATE POLICY "document_tags_all_own" ON "public"."document_tags"
  FOR ALL TO authenticated
  USING ("ownerId" = (SELECT auth.uid())::text)
  WITH CHECK ("ownerId" = (SELECT auth.uid())::text);

CREATE POLICY "study_documents_select_scoped" ON "public"."study_documents"
  FOR SELECT TO authenticated
  USING (
    "deletedAt" IS NULL AND (
      "ownerId" = (SELECT auth.uid())::text
      OR (
        "visibility" = 'WORKSPACE'::"ContentScope"
        AND "workspaceId" IS NOT NULL
        AND (SELECT "private"."is_workspace_member"("workspaceId"))
      )
    )
  );

CREATE POLICY "study_documents_insert_own" ON "public"."study_documents"
  FOR INSERT TO authenticated
  WITH CHECK ("ownerId" = (SELECT auth.uid())::text);

CREATE POLICY "study_documents_update_own" ON "public"."study_documents"
  FOR UPDATE TO authenticated
  USING ("ownerId" = (SELECT auth.uid())::text)
  WITH CHECK ("ownerId" = (SELECT auth.uid())::text);

CREATE POLICY "study_documents_delete_own" ON "public"."study_documents"
  FOR DELETE TO authenticated
  USING ("ownerId" = (SELECT auth.uid())::text);

CREATE POLICY "document_tag_relations_all_own" ON "public"."document_tag_relations"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."study_documents" d
      WHERE d."id" = "documentId" AND d."ownerId" = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "public"."study_documents" d
      WHERE d."id" = "documentId" AND d."ownerId" = (SELECT auth.uid())::text
    )
  );

CREATE POLICY "document_term_links_all_own" ON "public"."document_term_links"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."study_documents" d
      WHERE d."id" = "documentId" AND d."ownerId" = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "public"."study_documents" d
      WHERE d."id" = "documentId" AND d."ownerId" = (SELECT auth.uid())::text
    )
  );

CREATE POLICY "document_links_all_own" ON "public"."document_links"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "public"."study_documents" d
      WHERE d."id" = "sourceDocId" AND d."ownerId" = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "public"."study_documents" d
      WHERE d."id" = "sourceDocId" AND d."ownerId" = (SELECT auth.uid())::text
    )
  );
