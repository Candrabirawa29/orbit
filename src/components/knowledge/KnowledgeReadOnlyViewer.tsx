"use client";

import React, { useMemo } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { createKnowledgeEditorExtensions } from "./KnowledgeEditorExtensions";

interface KnowledgeReadOnlyViewerProps {
  content: Record<string, unknown>;
  fallbackPlainText?: string;
}

export function KnowledgeReadOnlyViewer({
  content,
  fallbackPlainText,
}: KnowledgeReadOnlyViewerProps) {
  const extensions = useMemo(() => createKnowledgeEditorExtensions(""), []);

  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions,
    content,
    editorProps: {
      attributes: {
        class:
          "prose prose-slate dark:prose-invert max-w-none focus:outline-none px-1 py-2 prose-headings:scroll-mt-20 prose-a:text-indigo-600 dark:prose-a:text-indigo-400",
      },
    },
  });

  if (!editor) {
    return (
      <div className="space-y-3 py-2 text-sm leading-relaxed text-muted-foreground">
        {fallbackPlainText ? (
          <p className="whitespace-pre-line">{fallbackPlainText}</p>
        ) : (
          <div className="h-32 animate-pulse rounded-xl bg-muted/40" />
        )}
      </div>
    );
  }

  return <EditorContent editor={editor} />;
}
