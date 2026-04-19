export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 py-16 bg-bg text-ink">
      <section className="w-full max-w-md space-y-12 text-center">
        <header className="space-y-3">
          <h1 className="font-serif text-5xl font-semibold tracking-tight">
            Bitácora
          </h1>
          <p className="font-serif text-lg italic text-soft">
            Honest material for your next therapy session.
          </p>
        </header>

        <div className="space-y-4">
          <button
            type="button"
            disabled
            aria-label="Record — coming soon"
            className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-ink text-bg opacity-40"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </button>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted">
            Coming soon
          </p>
        </div>

        <footer className="space-y-1 border-t border-line pt-8 text-xs leading-relaxed text-muted">
          <p>An open-source voice notebook.</p>
          <p>Your words stay on your device.</p>
        </footer>
      </section>
    </main>
  );
}
