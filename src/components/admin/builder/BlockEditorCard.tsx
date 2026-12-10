"use client";

import {
  ALLOWED_BLOCK_ICONS,
  type AllowedBlockIcon,
  type SiteBlock,
} from "@/lib/platform/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from "lucide-react";

interface BlockEditorCardProps {
  block: SiteBlock;
  index: number;
  total: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onChange: (next: SiteBlock) => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
}

const BLOCK_TYPE_LABELS: Record<SiteBlock["type"], string> = {
  hero: "Hero Utama",
  banner: "Banner Pengumuman",
  feature_grid: "Grid Fitur",
  stats: "Statistik Ekosistem",
  faq: "Daftar FAQ",
  cta: "Call to Action",
};

export function BlockEditorCard({
  block,
  index,
  total,
  expanded,
  onToggleExpand,
  onChange,
  onMove,
  onDelete,
}: BlockEditorCardProps) {
  const summary =
    block.type === "hero"
      ? block.props.title
      : block.type === "banner"
        ? block.props.text
        : block.type === "feature_grid"
          ? `${block.props.heading} (${block.props.items.length} item)`
          : block.type === "stats"
            ? `${block.props.heading || "Statistik"} (${block.props.items.length} metrik)`
            : block.type === "faq"
              ? `${block.props.heading} (${block.props.items.length} tanya-jawab)`
              : block.props.title;

  return (
    <div
      className={`rounded-xl border transition-colors ${
        block.visible ? "bg-card" : "bg-muted/30 opacity-75"
      }`}
    >
      {/* Header row */}
      <div className="p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          <Badge variant="outline" className="text-[10px] font-mono shrink-0">
            {BLOCK_TYPE_LABELS[block.type]}
          </Badge>
          <span className="text-xs font-medium truncate">{summary}</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title={block.visible ? "Sembunyikan blok" : "Tampilkan blok"}
            onClick={() => onChange({ ...block, visible: !block.visible })}
          >
            {block.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={index === 0}
            title="Geser ke atas"
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={index === total - 1}
            title="Geser ke bawah"
            onClick={() => onMove(1)}
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-red-600 hover:text-red-700"
            disabled={total <= 1}
            title="Hapus blok"
            onClick={onDelete}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Body fields */}
      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t space-y-3 text-xs">
          {block.type === "hero" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Badge Atas (Opsional)</Label>
                  <Input
                    value={block.props.badge ?? ""}
                    onChange={(e) =>
                      onChange({ ...block, props: { ...block.props, badge: e.target.value } })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Perataan Teks</Label>
                  <select
                    value={block.props.alignment}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: { ...block.props, alignment: e.target.value as "left" | "center" },
                      })
                    }
                    className="w-full h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    <option value="center">Tengah (Center)</option>
                    <option value="left">Rata Kiri (Left)</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Judul Hero</Label>
                <Input
                  value={block.props.title}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, title: e.target.value } })
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Subjudul</Label>
                <Textarea
                  rows={2}
                  value={block.props.subtitle}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, subtitle: e.target.value } })
                  }
                  className="text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Label Tombol Utama</Label>
                  <Input
                    value={block.props.primaryCta.label}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          primaryCta: { ...block.props.primaryCta, label: e.target.value },
                        },
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Tautan Utama (/... atau https://...)</Label>
                  <Input
                    value={block.props.primaryCta.href}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          primaryCta: { ...block.props.primaryCta, href: e.target.value },
                        },
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Label Tombol Sekunder (Opsional)</Label>
                  <Input
                    value={block.props.secondaryCta?.label ?? ""}
                    onChange={(e) => {
                      const label = e.target.value;
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          secondaryCta: label
                            ? { label, href: block.props.secondaryCta?.href || "/research" }
                            : null,
                        },
                      });
                    }}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Tautan Sekunder</Label>
                  <Input
                    value={block.props.secondaryCta?.href ?? ""}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          secondaryCta: block.props.secondaryCta
                            ? { ...block.props.secondaryCta, href: e.target.value }
                            : { label: "Pelajari", href: e.target.value },
                        },
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {block.type === "banner" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Nada Banner</Label>
                  <select
                    value={block.props.tone}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          tone: e.target.value as "info" | "accent" | "warning",
                        },
                      })
                    }
                    className="w-full h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    <option value="info">Info Netral</option>
                    <option value="accent">Aksen Brand</option>
                    <option value="warning">Peringatan (Amber)</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-[11px]">Teks Banner</Label>
                  <Input
                    value={block.props.text}
                    onChange={(e) =>
                      onChange({ ...block, props: { ...block.props, text: e.target.value } })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Label Tautan (Opsional)</Label>
                  <Input
                    value={block.props.linkLabel ?? ""}
                    onChange={(e) =>
                      onChange({ ...block, props: { ...block.props, linkLabel: e.target.value } })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">URL Tautan</Label>
                  <Input
                    value={block.props.linkHref ?? ""}
                    onChange={(e) =>
                      onChange({ ...block, props: { ...block.props, linkHref: e.target.value } })
                    }
                    placeholder="/p/changelog"
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {block.type === "feature_grid" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-[11px]">Judul Seksi</Label>
                  <Input
                    value={block.props.heading}
                    onChange={(e) =>
                      onChange({ ...block, props: { ...block.props, heading: e.target.value } })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Kolom Desktop</Label>
                  <select
                    value={block.props.columns}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: { ...block.props, columns: Number(e.target.value) as 2 | 3 },
                      })
                    }
                    className="w-full h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    <option value={3}>3 Kolom</option>
                    <option value={2}>2 Kolom</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Subjudul Seksi</Label>
                <Input
                  value={block.props.subheading ?? ""}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, subheading: e.target.value } })
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold">
                    Kartu Fitur ({block.props.items.length}/9)
                  </Label>
                  {block.props.items.length < 9 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] gap-1"
                      onClick={() =>
                        onChange({
                          ...block,
                          props: {
                            ...block.props,
                            items: [
                              ...block.props.items,
                              {
                                icon: "sparkles",
                                title: "Fitur Baru",
                                description: "Deskripsi singkat manfaat fitur bagi pembelajar.",
                              },
                            ],
                          },
                        })
                      }
                    >
                      <Plus className="h-3 w-3" />
                      Tambah Kartu
                    </Button>
                  )}
                </div>
                {block.props.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border p-2.5 space-y-2 bg-muted/20"
                  >
                    <div className="flex items-center gap-2">
                      <select
                        value={item.icon}
                        onChange={(e) => {
                          const nextItems = [...block.props.items];
                          nextItems[idx] = { ...item, icon: e.target.value as AllowedBlockIcon };
                          onChange({ ...block, props: { ...block.props, items: nextItems } });
                        }}
                        className="h-7 rounded-md border bg-background px-2 text-[11px]"
                      >
                        {ALLOWED_BLOCK_ICONS.map((ic) => (
                          <option key={ic} value={ic}>
                            {ic}
                          </option>
                        ))}
                      </select>
                      <Input
                        value={item.title}
                        onChange={(e) => {
                          const nextItems = [...block.props.items];
                          nextItems[idx] = { ...item, title: e.target.value };
                          onChange({ ...block, props: { ...block.props, items: nextItems } });
                        }}
                        className="h-7 text-xs flex-1"
                        placeholder="Judul fitur"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-red-600"
                        disabled={block.props.items.length <= 1}
                        onClick={() => {
                          const nextItems = block.props.items.filter((_, i) => i !== idx);
                          onChange({ ...block, props: { ...block.props, items: nextItems } });
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    <Input
                      value={item.description}
                      onChange={(e) => {
                        const nextItems = [...block.props.items];
                        nextItems[idx] = { ...item, description: e.target.value };
                        onChange({ ...block, props: { ...block.props, items: nextItems } });
                      }}
                      className="h-7 text-xs"
                      placeholder="Deskripsi fitur"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {block.type === "stats" && (
            <>
              <div className="space-y-1">
                <Label className="text-[11px]">Judul Seksi Statistik</Label>
                <Input
                  value={block.props.heading ?? ""}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, heading: e.target.value } })
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold">
                    Metrik ({block.props.items.length}/4)
                  </Label>
                  {block.props.items.length < 4 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] gap-1"
                      onClick={() =>
                        onChange({
                          ...block,
                          props: {
                            ...block.props,
                            items: [
                              ...block.props.items,
                              { label: "Metrik Baru", value: "100%", source: "static" },
                            ],
                          },
                        })
                      }
                    >
                      <Plus className="h-3 w-3" />
                      Tambah Metrik
                    </Button>
                  )}
                </div>
                {block.props.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <Input
                      value={item.label}
                      onChange={(e) => {
                        const nextItems = [...block.props.items];
                        nextItems[idx] = { ...item, label: e.target.value };
                        onChange({ ...block, props: { ...block.props, items: nextItems } });
                      }}
                      className="col-span-5 h-7 text-xs"
                      placeholder="Label"
                    />
                    <select
                      value={item.source}
                      onChange={(e) => {
                        const nextItems = [...block.props.items];
                        nextItems[idx] = {
                          ...item,
                          source: e.target.value as
                            | "static"
                            | "live_users"
                            | "live_workspaces"
                            | "live_focus_hours",
                        };
                        onChange({ ...block, props: { ...block.props, items: nextItems } });
                      }}
                      className="col-span-4 h-7 rounded-md border bg-background px-1.5 text-[11px]"
                    >
                      <option value="static">Teks Statis</option>
                      <option value="live_users">Live: Total User</option>
                      <option value="live_workspaces">Live: Ruang Aktif</option>
                      <option value="live_focus_hours">Live: Jam Fokus</option>
                    </select>
                    <Input
                      value={item.value}
                      disabled={item.source !== "static"}
                      onChange={(e) => {
                        const nextItems = [...block.props.items];
                        nextItems[idx] = { ...item, value: e.target.value };
                        onChange({ ...block, props: { ...block.props, items: nextItems } });
                      }}
                      className="col-span-2 h-7 text-xs font-mono"
                      placeholder="Nilai"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="col-span-1 h-7 w-7 text-red-600"
                      disabled={block.props.items.length <= 1}
                      onClick={() => {
                        const nextItems = block.props.items.filter((_, i) => i !== idx);
                        onChange({ ...block, props: { ...block.props, items: nextItems } });
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}

          {block.type === "faq" && (
            <>
              <div className="space-y-1">
                <Label className="text-[11px]">Judul FAQ</Label>
                <Input
                  value={block.props.heading}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, heading: e.target.value } })
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold">
                    Item FAQ ({block.props.items.length}/12)
                  </Label>
                  {block.props.items.length < 12 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] gap-1"
                      onClick={() =>
                        onChange({
                          ...block,
                          props: {
                            ...block.props,
                            items: [
                              ...block.props.items,
                              {
                                question: "Pertanyaan baru?",
                                answer: "Jawaban ringkas dan transparan untuk pengguna.",
                              },
                            ],
                          },
                        })
                      }
                    >
                      <Plus className="h-3 w-3" />
                      Tambah FAQ
                    </Button>
                  )}
                </div>
                {block.props.items.map((item, idx) => (
                  <div key={idx} className="rounded-lg border p-2.5 space-y-2 bg-muted/20">
                    <div className="flex items-center gap-2">
                      <Input
                        value={item.question}
                        onChange={(e) => {
                          const nextItems = [...block.props.items];
                          nextItems[idx] = { ...item, question: e.target.value };
                          onChange({ ...block, props: { ...block.props, items: nextItems } });
                        }}
                        className="h-7 text-xs flex-1"
                        placeholder="Pertanyaan"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-red-600"
                        disabled={block.props.items.length <= 1}
                        onClick={() => {
                          const nextItems = block.props.items.filter((_, i) => i !== idx);
                          onChange({ ...block, props: { ...block.props, items: nextItems } });
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    <Textarea
                      rows={2}
                      value={item.answer}
                      onChange={(e) => {
                        const nextItems = [...block.props.items];
                        nextItems[idx] = { ...item, answer: e.target.value };
                        onChange({ ...block, props: { ...block.props, items: nextItems } });
                      }}
                      className="text-xs"
                      placeholder="Jawaban"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {block.type === "cta" && (
            <>
              <div className="space-y-1">
                <Label className="text-[11px]">Judul Ajakan (CTA)</Label>
                <Input
                  value={block.props.title}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, title: e.target.value } })
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Subjudul</Label>
                <Input
                  value={block.props.subtitle ?? ""}
                  onChange={(e) =>
                    onChange({ ...block, props: { ...block.props, subtitle: e.target.value } })
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Label Tombol</Label>
                  <Input
                    value={block.props.button.label}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          button: { ...block.props.button, label: e.target.value },
                        },
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Tautan Tombol</Label>
                  <Input
                    value={block.props.button.href}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: {
                          ...block.props,
                          button: { ...block.props.button, href: e.target.value },
                        },
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Gaya Kartu</Label>
                  <select
                    value={block.props.tone}
                    onChange={(e) =>
                      onChange({
                        ...block,
                        props: { ...block.props, tone: e.target.value as "default" | "accent" },
                      })
                    }
                    className="w-full h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    <option value="accent">Aksen Brand</option>
                    <option value="default">Netral</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
