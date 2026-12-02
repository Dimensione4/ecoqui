import { AppHeader } from '@/components/shell/AppHeader';
import { BottomNav } from '@/components/shell/BottomNav';

/** Shell mobile: intestazione, contenuto a scorrimento e barra inferiore (Mappa, Segnala, Attività, Profilo). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh max-w-[var(--size-container-max)] flex-col">
      <AppHeader />
      <main id="main" className="relative min-h-0 flex-1 overflow-y-auto">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
