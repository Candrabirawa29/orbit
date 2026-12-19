"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

const OrbitHelpDrawerSheet = dynamic(
  () => import("./OrbitHelpDrawerSheet").then((m) => m.OrbitHelpDrawerSheet),
  { ssr: false }
);

export function OrbitHelpDrawer() {
  const [open, setOpen] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Shortcut keyboard Shift + ? (hanya jika tidak sedang mengetik di input/editor)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          Boolean(target.closest("[contenteditable='true']")))
      ) {
        return;
      }
      e.preventDefault();
      setHasLoaded(true);
      setOpen((prev) => !prev);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleOpen = () => {
    setHasLoaded(true);
    setOpen(true);
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleOpen}
        className="h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70"
        title="Panduan & Sains Belajar Orbit (Shift + ?)"
        aria-label="Buka Panduan & Sains Orbit"
      >
        <HelpCircle className="h-[18px] w-[18px]" />
      </Button>
      {hasLoaded ? <OrbitHelpDrawerSheet open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
