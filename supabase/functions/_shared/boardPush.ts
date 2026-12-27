// supabase/functions/_shared/boardPush.ts
// P226g: the texts of the pushes of Ideed ja vead. Pure; tests in src/test/boardPush.test.ts, which also keeps the
// status words equal to the app's (src/features/board/boardText.ts).
export type BoardPush = {
  readonly push_kind: "new" | "status" | "answer" | "comment";
  readonly item_id: string;
  readonly item_kind: "idea" | "bug";
  readonly title: string;
  readonly status: string;
};

export const STATUS_WORDS: Readonly<Record<string, readonly [idea: string, bug: string]>> = {
  new: ["Uus", "Uus"],
  review: ["Kaalumisel", "Vajab infot"],
  planned: ["Plaanis", "Kinnitatud"],
  doing: ["Arenduses", "Parandamisel"],
  done: ["Valmis", "Parandatud"],
  not_needed: ["Juba olemas", "Ei ole viga"],
  declined: ["Ei tee", "Ei tee"],
};

export function boardMessage(p: BoardPush): { title: string; body: string; url: string; tag: string } {
  const bug = p.item_kind === "bug";
  const title = {
    new: bug ? "Uus veateade" : "Uus idee",
    status: bug ? "Sinu veateate olek muutus" : "Sinu idee olek muutus",
    answer: bug ? "Sinu veateatele vastati" : "Sinu ideele vastati",
    comment: bug ? "Sinu veateadet kommenteeriti" : "Sinu ideed kommenteeriti",
  }[p.push_kind];
  const status = STATUS_WORDS[p.status]?.[bug ? 1 : 0];
  const withStatus = (p.push_kind === "status" || p.push_kind === "answer") && status;
  return { title, body: withStatus ? `${p.title}\nOlek: ${status}` : p.title, url: `/ideed/${p.item_id}`, tag: `ideed-${p.item_id}-${p.push_kind}` };
}
