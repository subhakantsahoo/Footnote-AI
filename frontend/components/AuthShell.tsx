import { Logo } from "./ui";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="flex flex-col px-6 py-8 sm:px-12 lg:px-16 xl:px-24">
        <Logo />
        <div className="flex flex-1 items-center">
          <div className="w-full max-w-sm py-12">
            <h1 className="text-[2rem] font-semibold leading-tight tracking-tight">{title}</h1>
            <p className="mt-2 text-graphite">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-6 text-sm text-graphite">{footer}</div>
          </div>
        </div>
      </section>

      <aside
        aria-hidden
        className="hidden items-center justify-center border-l border-rule bg-shade p-12 lg:flex xl:p-20"
      >
        <SamplePage />
      </aside>
    </main>
  );
}

function SamplePage() {
  return (
    <div className="relative w-full max-w-md">
      <div className="absolute -left-10 -top-16 z-10 w-72 rounded-control border border-rule bg-sheet px-5 py-4 shadow-[0_16px_40px_-20px_rgb(28_35_51/0.35)] xl:-left-16">
        <p className="text-sm font-semibold">How long does dispatch take now?</p>
        <p className="mt-2 font-read text-[15px] leading-relaxed">
          About 22 hours, down from 31.
          <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-[3px] bg-highlight px-1 align-[0.12em] font-ui text-[11px] font-semibold ring-1 ring-ink/20">
            1
          </span>
        </p>
      </div>
      <div className="mt-16 rotate-[-1.25deg] rounded-sheet border border-rule bg-sheet px-10 py-12 shadow-[0_1px_0_var(--color-rule),0_24px_48px_-24px_rgb(28_35_51/0.25)]">
        <p className="font-ui text-xs text-graphite">Northfield warehouse Q3 review, page 1</p>
        <div className="mt-5 space-y-4 font-read text-[15px] leading-[1.7] text-ink/85">
          <p>
            Orders shipped rose to 48,200 for the quarter, up 14% on the previous quarter. Most of the growth came
            from repeat business customers.
          </p>
          <p>
            <span className="sweep text-ink">
              The average time from order to dispatch fell from 31 hours to 22 hours.
            </span>{" "}
            The improvement followed the move to two picking shifts in August.
          </p>
          <p className="text-ink/50">
            Returns stayed flat at 3.1% of orders. Damaged packaging remained the most common reason given.
          </p>
        </div>
      </div>
      <p className="mt-10 max-w-xs text-sm leading-relaxed text-graphite">
        Every answer links to the line it came from. If your documents don&apos;t say, Gist tells you instead of
        guessing.
      </p>
    </div>
  );
}
