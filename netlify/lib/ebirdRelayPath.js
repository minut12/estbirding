// The only api.ebird.org paths the relay passes on. Tested in src/test/ebirdRelayPath.test.ts.
const ALLOWED = [
  /^\/data\/obs\/[A-Za-z0-9-]+\/recent(\/[A-Za-z0-9]+)?(\?.*)?$/,
  // P222b: Estonian checklists of a day, one checklist, taxonomy of named codes (ebird-lists-refresh).
  /^\/product\/lists\/EE(-\d{2})?\/\d{4}\/\d{1,2}\/\d{1,2}\?maxResults=200$/,
  /^\/product\/checklist\/view\/S\d{4,12}$/,
  /^\/ref\/taxonomy\/ebird\?fmt=json&species=[a-z0-9]+(,[a-z0-9]+)*$/,
];

export function isAllowedEbirdPath(path) {
  return ALLOWED.some((re) => re.test(path));
}
