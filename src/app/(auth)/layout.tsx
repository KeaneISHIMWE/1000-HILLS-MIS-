import Link from "next/link";
import { ShieldCheck, Zap, LineChart } from "lucide-react";
import { Logo } from "@/components/shell/Logo";

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Secure by role",
    body: "Every record is scoped to what your role is permitted to see, and sensitive actions are logged.",
  },
  {
    icon: Zap,
    title: "Live across the company",
    body: "Approvals, assignments and updates appear the moment they happen — no refresh required.",
  },
  {
    icon: LineChart,
    title: "One operational picture",
    body: "Tasks, reports, attendance, payroll, customers and goals in a single system.",
  },
];

/**
 * Split layout: the form on the left where the eye lands first, the brand panel
 * on the right. The panel is where the synthwave budget is spent for the whole
 * app — grid, glow and horizon — because this is the one screen with nothing to
 * do but make an impression. Everything past the login is work surface.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-base">
      <div className="flex w-full flex-col justify-center px-6 py-12 lg:w-[46%] lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/login" className="mb-10 inline-block">
            <Logo />
          </Link>
          {children}
          <p className="mt-10 text-meta text-fg-subtle">
            © {new Date().getFullYear()} 1000 Hills Technology Ltd. Internal system
            — authorised personnel only.
          </p>
        </div>
      </div>

      <div className="relative hidden overflow-hidden border-l border-line-subtle bg-surface lg:flex lg:w-[54%]">
        <div className="surface-grid absolute inset-0" aria-hidden />
        <div
          className="ambient-glow -right-20 -top-20 size-[34rem] rounded-full"
          aria-hidden
        />
        <div
          className="ambient-glow -bottom-32 left-10 size-[28rem] rounded-full opacity-60"
          aria-hidden
        />

        {/* Horizon line — the one overt synthwave gesture in the product. */}
        <div
          className="absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-brand-500/30 to-transparent"
          aria-hidden
        />

        <div className="relative z-10 flex flex-col justify-center px-14 xl:px-20">
          <p className="text-eyebrow uppercase text-brand-500">
            Integrated Management System
          </p>
          <h2 className="mt-4 max-w-lg text-[2.25rem] font-semibold leading-[1.15] tracking-tight text-fg">
            The central digital workplace for{" "}
            <span className="text-brand-500">1000 Hills</span>.
          </h2>
          <p className="mt-4 max-w-md text-body leading-relaxed text-fg-muted">
            Engineering, solar, ICT and field operations — managed from one
            secure system.
          </p>

          <ul className="mt-12 space-y-6">
            {PILLARS.map((pillar) => (
              <li key={pillar.title} className="flex max-w-md gap-3.5">
                <span
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-brand-500/20 bg-brand-500/[0.08] text-brand-500"
                  aria-hidden
                >
                  <pillar.icon className="size-4" />
                </span>
                <div>
                  <p className="text-body font-medium text-fg">{pillar.title}</p>
                  <p className="mt-0.5 text-meta leading-relaxed text-fg-subtle">
                    {pillar.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
