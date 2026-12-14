import Link from "next/link";
import { ShieldAlert, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";

export function MaintenanceNotice({ appName }: { appName: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md space-y-5 rounded-2xl border p-8 bg-card shadow-sm">
        <div className="mx-auto h-12 w-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
          <Wrench className="h-6 w-6 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold tracking-tight">
            {appName} Sedang Dalam Pemeliharaan
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Kami sedang melakukan pembaruan sistem terjadwal untuk menjaga keandalan dan keamanan
            data belajar Anda. Silakan kembali beberapa saat lagi.
          </p>
        </div>
        <div className="pt-2 flex justify-center">
          <Link href="/login">
            <Button variant="outline" size="sm" className="text-xs gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5" />
              Masuk sebagai Pengelola
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
