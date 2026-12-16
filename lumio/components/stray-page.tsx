import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";

type Props = { title: string; text: string; actions: React.ReactNode; line: "lost" | "broken" };

// Pages for when the day line goes somewhere it shouldn't: it wanders off, or it snaps.
export function StrayPage({ title, text, actions, line }: Props) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="container flex h-header items-center">
        <Logo />
      </header>
      <main className="relative flex flex-1 flex-col justify-center overflow-hidden pb-16 pt-8">
        <div className="container">
          <h1>{title}</h1>
          <p className="mt-3 max-w-xl text-lg text-muted-foreground">{text}</p>
          <div className="mt-7 flex flex-wrap gap-3">{actions}</div>
        </div>
        <div aria-hidden className="container mt-14 sm:mt-20">
          <div className="relative h-44">{line === "lost" ? <Lost /> : <Broken />}</div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

const svg = "absolute left-0 top-0 overflow-visible fill-none stroke-2 [stroke-linecap:round]";
// Runs in from past the left edge of any screen.
const FROM_LEFT = "M-2000 40H";

const WANDER = `${FROM_LEFT}96Q112 40 112 56V120Q112 136 128 136H176Q192 136 192 120V88Q192 72 176 72H56Q40 72 40 88V152Q40 168 56 168H236Q252 168 252 152V36Q252 20 268 20`;

function Lost() {
  return (
    <>
      <LostLine path={`${WANDER}H282`} end={[291, 20]} className="lg:hidden" />
      {/* There's room to wander further on a wide screen. */}
      <LostLine
        path={`${WANDER}H520Q536 20 536 36V104Q536 120 552 120H696Q712 120 712 104V76Q712 60 696 60H632Q616 60 616 76V152Q616 168 632 168H884Q900 168 900 152V88`}
        end={[900, 78]}
        className="hidden lg:block"
      />
    </>
  );
}

function LostLine({ path, end, className }: { path: string; end: [number, number]; className: string }) {
  return (
    <svg width="300" height="176" className={`${svg} ${className}`}>
      <path d={path} pathLength={1} strokeDasharray={1} className="animate-draw stroke-primary" />
      <circle cx="28" cy="40" r="7" className="fill-primary stroke-background" strokeWidth="3" />
      <circle cx={end[0]} cy={end[1]} r="9" className="stroke-primary" strokeDasharray="3.5 5" />
    </svg>
  );
}

function Broken() {
  return (
    <svg width="300" height="176" className={svg}>
      <path d={`${FROM_LEFT}108Q124 40 124 56V75`} className="stroke-primary" />
      <path d="M114 80l20 -10" className="stroke-destructive" />
      <path d="M114 122l20 -10" className="stroke-destructive" />
      <path d="M124 117V128Q124 144 140 144H268" className="stroke-primary" strokeDasharray="2 8" />
      <circle cx="28" cy="40" r="7" className="fill-primary stroke-background" strokeWidth="3" />
      <circle cx="280" cy="144" r="7" className="fill-secondary" />
    </svg>
  );
}
