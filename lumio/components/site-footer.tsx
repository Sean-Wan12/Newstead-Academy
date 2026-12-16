import { Logo } from "@/components/logo";
import { CopyrightYear } from "@/components/copyright-year";
import { CENTRES, SITE } from "@/lib/site";

const link = "inline-flex min-h-11 items-center rounded-control underline-offset-4 hover:text-foreground hover:underline";

const OUTSIDE = [
  { href: SITE.website, label: "Website" },
  { href: SITE.privacy, label: "Privacy" },
  { href: SITE.contact, label: "Contact" },
];

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="container grid gap-x-8 gap-y-5 py-8 sm:py-10 text-[0.9375rem] text-muted-foreground sm:grid-cols-2 xl:grid-cols-[1fr_auto_auto_auto] xl:gap-0">
        <div className="flex flex-col items-start gap-1 xl:pr-8">
          <Logo className="text-foreground" />
          <p>© <CopyrightYear built={new Date().getFullYear()} /> {SITE.centre}</p>
        </div>
        {CENTRES.map((c) => (
          <address key={c.name} className="flex flex-col items-start not-italic [&>a]:-mt-1.5 xl:border-l xl:px-8">
            <span className="flex min-h-11 items-center font-semibold text-foreground">{c.name}</span>
            <a href={`tel:${c.tel}`} className={link}>{c.phone}</a>
            <a href={`mailto:${c.email}`} className={`${link}`}>{c.email}</a>
          </address>
        ))}
        <ul className="flex items-start gap-x-6 sm:flex-col sm:[&>li+li]:-mt-1.5 xl:border-l xl:pl-8">
          {OUTSIDE.map((o) => (
            <li key={o.label}>
              <a href={o.href} target="_blank" rel="noopener" className={link}>
                {o.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
