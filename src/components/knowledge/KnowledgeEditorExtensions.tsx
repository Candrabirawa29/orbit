"use client";

import React, { useMemo, useState } from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewContent,
  NodeViewProps,
  NodeViewWrapper,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import { CharacterCount } from "@tiptap/extension-character-count";
import katex from "katex";
import { AlertTriangle, BookOpen, Info, Lightbulb, Check, X } from "lucide-react";

type CalloutTone = "info" | "tip" | "warning" | "note";

const CALLOUT_TONES: Record<
  CalloutTone,
  { label: string; wrapperClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  info: {
    label: "Info",
    wrapperClass:
      "border-indigo-200 bg-indigo-50/70 text-indigo-950 dark:border-indigo-900/70 dark:bg-indigo-950/35 dark:text-indigo-100",
    icon: Info,
  },
  tip: {
    label: "Tips",
    wrapperClass:
      "border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-100",
    icon: Lightbulb,
  },
  warning: {
    label: "Penting",
    wrapperClass:
      "border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-100",
    icon: AlertTriangle,
  },
  note: {
    label: "Catatan",
    wrapperClass:
      "border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100",
    icon: BookOpen,
  },
};

function CalloutNodeView({ node, updateAttributes, editor }: NodeViewProps) {
  const tone = ((node.attrs.tone as CalloutTone) || "info") in CALLOUT_TONES
    ? (node.attrs.tone as CalloutTone)
    : "info";
  const cfg = CALLOUT_TONES[tone];
  const Icon = cfg.icon;

  return (
    <NodeViewWrapper
      className={`my-4 rounded-xl border p-4 transition-colors ${cfg.wrapperClass}`}
      data-type="callout"
      data-tone={tone}
    >
      <div
        className="mb-2 flex items-center justify-between gap-2 select-none"
        contentEditable={false}
      >
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider opacity-80">
          <Icon className="h-4 w-4 shrink-0" />
          <span>{cfg.label}</span>
        </div>
        {editor.isEditable && (
          <div className="flex items-center gap-1">
            {(Object.keys(CALLOUT_TONES) as CalloutTone[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => updateAttributes({ tone: key })}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  tone === key
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "opacity-60 hover:opacity-100"
                }`}
              >
                {CALLOUT_TONES[key].label}
              </button>
            ))}
          </div>
        )}
      </div>
      <NodeViewContent className="prose prose-sm dark:prose-invert max-w-none focus:outline-none [&>p:first-child]:mt-0 [&>p:last-child]:mb-0" />
    </NodeViewWrapper>
  );
}

export const CalloutBlock = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: "info",
        parseHTML: (element) => element.getAttribute("data-tone") || "info",
        renderHTML: (attributes) => ({ "data-tone": attributes.tone || "info" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "callout" }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

function renderKatexSafe(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex || "\\text{...}", {
      throwOnError: false,
      displayMode,
      strict: false,
    });
  } catch {
    return latex;
  }
}

function MathInlineNodeView({ node, updateAttributes, editor }: NodeViewProps) {
  const latex = String(node.attrs.latex ?? "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(latex);

  const html = useMemo(() => renderKatexSafe(latex, false), [latex]);

  const commit = () => {
    updateAttributes({ latex: draft.trim() || "x" });
    setEditing(false);
  };

  if (editing && editor.isEditable) {
    return (
      <NodeViewWrapper as="span" className="inline-flex items-center gap-1 rounded-md border border-indigo-400 bg-white px-1.5 py-0.5 align-middle shadow-sm dark:bg-slate-900">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setDraft(latex);
              setEditing(false);
            }
          }}
          autoFocus
          placeholder="LaTeX inline..."
          className="w-44 bg-transparent font-mono text-xs text-slate-900 focus:outline-none dark:text-slate-100"
        />
        <button
          type="button"
          onClick={commit}
          title="Simpan rumus"
          className="rounded p-0.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(latex);
            setEditing(false);
          }}
          title="Batal"
          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="span"
      onClick={() => {
        if (editor.isEditable) {
          setDraft(latex);
          setEditing(true);
        }
      }}
      title={editor.isEditable ? "Klik untuk edit rumus LaTeX" : latex}
      className="mx-0.5 inline-block cursor-pointer rounded px-1 py-0.5 align-baseline hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
    >
      <span dangerouslySetInnerHTML={{ __html: html }} />
    </NodeViewWrapper>
  );
}

export const MathInline = Node.create({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: "E = mc^2",
        parseHTML: (element) => element.getAttribute("data-latex") || "E = mc^2",
        renderHTML: (attributes) => ({ "data-latex": attributes.latex || "" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="math-inline"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "math-inline" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathInlineNodeView);
  },
});

function MathBlockNodeView({ node, updateAttributes, editor }: NodeViewProps) {
  const latex = String(node.attrs.latex ?? "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(latex);

  const html = useMemo(() => renderKatexSafe(editing ? draft : latex, true), [editing, draft, latex]);

  const commit = () => {
    updateAttributes({ latex: draft.trim() || "\\sum_{i=1}^{n} x_i" });
    setEditing(false);
  };

  return (
    <NodeViewWrapper
      className="my-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
      data-type="math-block"
    >
      {editing && editor.isEditable ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Blok Rumus LaTeX (KaTeX)</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={commit}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Check className="h-3.5 w-3.5" />
                Simpan
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(latex);
                  setEditing(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                Batal
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            placeholder="Contoh: \\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}"
            className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="overflow-x-auto rounded-lg border border-dashed border-slate-200 bg-white p-3 text-center dark:border-slate-700 dark:bg-slate-950">
            <div dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </div>
      ) : (
        <div
          onClick={() => {
            if (editor.isEditable) {
              setDraft(latex);
              setEditing(true);
            }
          }}
          title={editor.isEditable ? "Klik untuk edit blok rumus" : undefined}
          className="cursor-pointer overflow-x-auto py-1 text-center transition hover:opacity-85"
        >
          <div dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const MathBlock = Node.create({
  name: "mathBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: "\\sum_{i=1}^{n} x_i",
        parseHTML: (element) => element.getAttribute("data-latex") || "\\sum_{i=1}^{n} x_i",
        renderHTML: (attributes) => ({ "data-latex": attributes.latex || "" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="math-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "math-block" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockNodeView);
  },
});

export function createKnowledgeEditorExtensions(placeholderText?: string) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          class:
            "text-indigo-600 dark:text-indigo-400 underline underline-offset-4 cursor-pointer",
        },
      },
      underline: {},
      codeBlock: {
        HTMLAttributes: {
          class:
            "rounded-xl bg-slate-950 text-slate-100 p-4 font-mono text-sm overflow-x-auto my-3",
        },
      },
    }),
    Placeholder.configure({
      placeholder:
        placeholderText ??
        "Mulai menulis catatan, ringkasan, atau ketik '/' untuk perintah blok...",
    }),
    TaskList.configure({
      HTMLAttributes: {
        class: "not-prose pl-1 space-y-1.5 my-3",
      },
    }),
    TaskItem.configure({
      nested: true,
      HTMLAttributes: {
        class: "flex items-start gap-2",
      },
    }),
    Table.configure({
      resizable: false,
      HTMLAttributes: {
        class: "border-collapse table-auto w-full my-4 text-sm",
      },
    }),
    TableRow,
    TableHeader.configure({
      HTMLAttributes: {
        class:
          "border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-3 py-2 text-left font-semibold",
      },
    }),
    TableCell.configure({
      HTMLAttributes: {
        class: "border border-slate-200 dark:border-slate-700 px-3 py-2 align-top",
      },
    }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
    }),
    Image.configure({
      inline: false,
      allowBase64: false,
      HTMLAttributes: {
        class:
          "rounded-xl max-h-[480px] object-contain mx-auto my-4 border border-slate-200 dark:border-slate-800",
      },
    }),
    CharacterCount,
    CalloutBlock,
    MathInline,
    MathBlock,
  ];
}
