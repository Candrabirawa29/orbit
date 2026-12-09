"use client";

import React, { useMemo } from "react";
import type { Editor } from "@tiptap/react";
import {
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  Info,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Sigma,
  Table2,
} from "lucide-react";

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  run: (editor: Editor, helpers?: { openImageDialog?: () => void }) => void;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: "paragraph",
    title: "Paragraf",
    description: "Teks biasa tanpa format judul",
    keywords: ["paragraph", "teks", "normal", "p"],
    icon: Pilcrow,
    run: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    id: "heading1",
    title: "Heading 1",
    description: "Judul utama bagian besar",
    keywords: ["h1", "heading", "judul", "title"],
    icon: Heading1,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: "heading2",
    title: "Heading 2",
    description: "Subjudul topik pembahasan",
    keywords: ["h2", "heading", "subjudul"],
    icon: Heading2,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: "heading3",
    title: "Heading 3",
    description: "Subbagian detail materi",
    keywords: ["h3", "heading", "subbagian"],
    icon: Heading3,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: "bulletList",
    title: "Daftar Poin",
    description: "Bullet list untuk poin-poin penting",
    keywords: ["bullet", "list", "poin", "ul"],
    icon: List,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: "orderedList",
    title: "Daftar Bernomor",
    description: "Urutan langkah atau daftar bernomor",
    keywords: ["number", "ordered", "angka", "ol"],
    icon: ListOrdered,
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: "taskList",
    title: "Checklist Belajar",
    description: "Daftar tugas dengan kotak centang",
    keywords: ["todo", "check", "checklist", "task"],
    icon: CheckSquare,
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: "callout",
    title: "Callout / Highlight",
    description: "Kotak sorotan untuk konsep penting atau tips",
    keywords: ["callout", "info", "tips", "note", "penting", "box"],
    icon: Info,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { tone: "info" },
          content: [{ type: "paragraph", content: [{ type: "text", text: "Tulis poin penting di sini..." }] }],
        })
        .run(),
  },
  {
    id: "blockquote",
    title: "Kutipan (Blockquote)",
    description: "Sorot definisi, kutipan buku, atau teorema",
    keywords: ["quote", "blockquote", "kutipan"],
    icon: Quote,
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    id: "codeBlock",
    title: "Blok Kode",
    description: "Potongan kode program atau sintaks",
    keywords: ["code", "kode", "snippet", "program"],
    icon: Code2,
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: "table",
    title: "Tabel (3×3)",
    description: "Sisipkan tabel perbandingan atau ringkasan",
    keywords: ["table", "tabel", "grid"],
    icon: Table2,
    run: (editor) =>
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: "mathBlock",
    title: "Blok Rumus (LaTeX)",
    description: "Persamaan matematika atau rumus ilmiah",
    keywords: ["math", "rumus", "latex", "katex", "formula"],
    icon: Sigma,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({
          type: "mathBlock",
          attrs: { latex: "\\sum_{i=1}^{n} x_i" },
        })
        .run(),
  },
  {
    id: "divider",
    title: "Garis Pemisah",
    description: "Pemisah visual antar bagian dokumen",
    keywords: ["divider", "hr", "garis", "line"],
    icon: Minus,
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
  {
    id: "image",
    title: "Gambar / Diagram",
    description: "Unggah gambar atau sisipkan tautan gambar",
    keywords: ["image", "gambar", "foto", "diagram"],
    icon: ImageIcon,
    run: (_editor, helpers) => {
      helpers?.openImageDialog?.();
    },
  },
];

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.title.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q) ||
      cmd.keywords.some((kw) => kw.includes(q))
  );
}

interface SlashCommandMenuProps {
  open: boolean;
  query: string;
  selectedIndex: number;
  position: { top: number; left: number };
  onSelect: (item: SlashCommandItem) => void;
  onHoverIndex: (index: number) => void;
}

export function SlashCommandMenu({
  open,
  query,
  selectedIndex,
  position,
  onSelect,
  onHoverIndex,
}: SlashCommandMenuProps) {
  const items = useMemo(() => filterSlashCommands(query), [query]);

  if (!open) return null;

  return (
    <div
      style={{ top: position.top, left: position.left }}
      className="fixed z-50 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
      role="listbox"
      aria-label="Menu perintah blok"
    >
      <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">
        Sisipkan Blok {query ? `· "${query}"` : ""}
      </div>
      <div className="max-h-72 overflow-y-auto p-1.5">
        {items.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-slate-500">
            Perintah tidak ditemukan. Tekan Esc untuk menutup.
          </div>
        ) : (
          items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(item);
                }}
                onMouseEnter={() => onHoverIndex(idx)}
                className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                  active
                    ? "bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                }`}
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                    active
                      ? "border-indigo-200 bg-white text-indigo-600 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-400"
                      : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-tight">{item.title}</div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
