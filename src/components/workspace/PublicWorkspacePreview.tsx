import Link from "next/link";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import {
  AnnouncementVisibility,
  MaterialProvider,
  MaterialType,
  MaterialVisibility,
  ReportTargetType,
  WorkspaceType,
} from "@prisma/client";
import { ReportContentButton } from "@/components/reports/ReportContentButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatWib } from "@/lib/datetime";
import { BookOpen, ExternalLink, Globe, Lock, LogIn, Megaphone, Pin } from "lucide-react";

export interface PublicWorkspacePreviewData {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  description: string | null;
  announcements: Array<{
    id: string;
    title: string;
    content: string;
    isPinned: boolean;
    publishedAt: Date | string;
  }>;
  materials: Array<{
    id: string;
    title: string;
    description: string | null;
    materialType: MaterialType;
    provider: MaterialProvider;
    externalUrl: string | null;
    fileUrl: string | null;
    fileName: string | null;
    createdAt: Date | string;
    course: {
      id: string;
      name: string;
      code: string | null;
    } | null;
  }>;
}

interface PublicWorkspacePreviewProps {
  preview: PublicWorkspacePreviewData;
  isLoggedIn: boolean;
}

export function PublicWorkspacePreview({
  preview,
  isLoggedIn,
}: PublicWorkspacePreviewProps) {
  const typeMeta = getWorkspaceTypeLabels(preview.type);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header Etalase Publik */}
      <Card className="bg-card">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={`text-[10px] ${typeMeta.badgeClass}`}>
                {typeMeta.typeLabel}
              </Badge>
              <Badge
                variant="outline"
                className="text-[10px] gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
              >
                <Globe className="h-3 w-3" />
                Halaman Publik Terbatas
              </Badge>
            </div>
            {isLoggedIn ? (
              <ReportContentButton
                workspaceId={preview.id}
                targetType={ReportTargetType.WORKSPACE}
                targetId={preview.id}
                targetTitle={preview.name}
                compact={false}
              />
            ) : (
              <Link href="/login">
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5">
                  <LogIn className="h-3.5 w-3.5" />
                  Masuk untuk Bergabung
                </Button>
              </Link>
            )}
          </div>
          <div>
            <CardTitle className="text-xl sm:text-2xl font-bold">{preview.name}</CardTitle>
            {preview.description && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
                {preview.description}
              </p>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-1 border-t">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            Tugas, jadwal internal, daftar anggota, dan statistik belajar ruang ini bersifat privat untuk anggota terundang.
          </p>
        </CardHeader>
      </Card>

      {/* Pengumuman PUBLIC */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-primary" />
          Pengumuman Publik ({preview.announcements.length})
        </h2>
        {preview.announcements.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-xs text-muted-foreground">
              Tidak ada pengumuman bertanda publik pada ruang ini.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {preview.announcements.map((ann) => (
              <Card key={ann.id}>
                <CardContent className="p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{ann.title}</span>
                      {ann.isPinned && (
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <Pin className="h-2.5 w-2.5" />
                          Disematkan
                        </Badge>
                      )}
                      <Badge variant="secondary" className="text-[10px]">
                        {AnnouncementVisibility.PUBLIC}
                      </Badge>
                    </div>
                    {isLoggedIn && (
                      <ReportContentButton
                        workspaceId={preview.id}
                        targetType={ReportTargetType.ANNOUNCEMENT}
                        targetId={ann.id}
                        targetTitle={ann.title}
                      />
                    )}
                  </div>
                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {ann.content}
                  </p>
                  <p className="text-[10px] text-muted-foreground pt-1">
                    Dipublikasikan {formatWib(ann.publishedAt, "datetime-short")}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Materi PUBLIC */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          Materi Publik ({preview.materials.length})
        </h2>
        {preview.materials.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-xs text-muted-foreground">
              Tidak ada materi bertanda publik pada ruang ini.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {preview.materials.map((mat) => {
              const targetHref = mat.externalUrl || mat.fileUrl;
              const isSafeHttps = Boolean(targetHref && targetHref.startsWith("https://"));
              return (
                <Card key={mat.id}>
                  <CardContent className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{mat.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {mat.course?.name ?? "Umum"}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {mat.materialType} · {MaterialVisibility.PUBLIC}
                      </Badge>
                    </div>
                    {mat.description && (
                      <p className="text-muted-foreground line-clamp-2">{mat.description}</p>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t text-[11px]">
                      <span className="text-muted-foreground">
                        {formatWib(mat.createdAt, "date-short")}
                      </span>
                      <div className="flex items-center gap-2">
                        {isLoggedIn && (
                          <ReportContentButton
                            workspaceId={preview.id}
                            targetType={ReportTargetType.MATERIAL}
                            targetId={mat.id}
                            targetTitle={mat.title}
                          />
                        )}
                        {isSafeHttps && targetHref && (
                          <a
                            href={targetHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            Buka Materi
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
