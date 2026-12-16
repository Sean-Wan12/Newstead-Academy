type Props = { title: string; text: string; action?: React.ReactNode };

// A day line with nothing on it yet, ending where the first moment would go.
export function EmptyState({ title, text, action }: Props) {
  return (
    <div className="flex max-w-xl flex-col items-start py-6 sm:py-12">
      <svg aria-hidden viewBox="0 0 120 56" className="mb-6 h-14 w-[7.5rem] fill-none stroke-2 text-line-day">
        <path d="M0 8H88Q104 8 104 24V32" className="stroke-current" />
        <circle cx="104" cy="43" r="10" className="stroke-current" strokeDasharray="4 4" />
      </svg>
      <h1>{title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
