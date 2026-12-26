// src/features/pesa/Numbers.tsx
// P218m/P218n: up to four big numbers side by side, on the sheets, the year page and Haruldused.
export function Numbers({ items, className = 'mt-4' }: { items: readonly (readonly [number, string] | null | false)[]; className?: string }) {
  return (
    <ul className={`${className} flex gap-2`}>
      {items.filter((x): x is readonly [number, string] => !!x).map(([n, text]) => (
        <li key={text} className="min-w-0 flex-1 rounded-lg bg-[#24483b] px-1 py-2.5 text-center">
          <b className="block text-[24px] leading-none tabular-nums text-[#ffd34d] min-[360px]:text-[26px]">{n}</b>
          <span className="mt-1.5 block hyphens-auto break-words text-[12px] leading-tight min-[360px]:text-[13px]">{text}</span>
        </li>
      ))}
    </ul>
  );
}
