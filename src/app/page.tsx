const WAVEFORM_BARS = [
  2, 5, 10, 18, 28, 36, 48, 52, 44, 32, 40, 50, 42, 28, 16, 22, 34, 40, 32, 22,
  14, 8, 4, 2,
];

function Waveform() {
  return (
    <svg
      viewBox="0 0 240 80"
      width="240"
      height="80"
      fill="none"
      aria-hidden
      className="text-accent"
    >
      {WAVEFORM_BARS.map((h, i) => (
        <rect
          key={i}
          x={i * 10 + 2}
          y={40 - h / 2}
          width="4"
          height={h}
          rx="2"
          fill="currentColor"
          opacity={0.35 + (h / 52) * 0.65}
        />
      ))}
    </svg>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col bg-bg text-ink">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-14 pb-10">
        <div className="flex justify-center" aria-hidden>
          <Waveform />
        </div>

        <header className="mt-10 text-center">
          <h1 className="font-serif text-[44px] font-semibold leading-[1.05] tracking-[-0.02em]">
            Bitácora
          </h1>
          <p className="mt-2 font-sans text-[11px] uppercase tracking-[0.2em] text-soft">
            Voice notebook · Open source
          </p>
        </header>

        <p className="mt-12 text-center font-serif text-[22px] leading-[1.3] text-ink">
          Record what you want. We organize it
          <br className="hidden sm:inline" /> so you can bring it to your session.
        </p>

        <p className="mt-5 text-center font-sans text-[15px] leading-[1.55] text-soft">
          This is not therapy. It's a voice notebook for getting more out of
          your time with your psychologist — not for replacing them.
        </p>

        <aside className="mt-7 rounded-card bg-accent-soft px-5 py-4">
          <p className="font-sans text-[13px] leading-[1.55] text-accent">
            <span className="font-semibold">Radical privacy.</span> Your audio
            never passes through our servers. Your API key stays only on your
            device.
          </p>
        </aside>

        <div className="mt-8">
          <a
            href="/prototype/"
            className="block w-full rounded-btn bg-ink py-[14px] text-center font-sans text-[15px] font-semibold text-bg transition-opacity hover:opacity-90"
          >
            Try the prototype →
          </a>
        </div>

        <p className="mt-4 text-center font-sans text-[12px] text-muted">
          Spanish · functional · bring your own API key
        </p>

        <footer className="mt-auto pt-14 space-y-1 text-center font-sans text-[11px] uppercase tracking-[0.15em] text-muted">
          <p>Open source · AGPL-3.0</p>
          <p className="normal-case tracking-normal text-[12px]">
            Your words stay on your device.
          </p>
        </footer>
      </div>
    </main>
  );
}
