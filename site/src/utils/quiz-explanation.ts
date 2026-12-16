// A stored order maps the visible button to the original letter, never the reverse.
// Incomplete/legacy orders do not establish a safe translation.
type Order = Record<string, string> | string[] | null | undefined;
const letters = ['A', 'B', 'C', 'D'];
function inverse(order: Order) {
  if (!order || Array.isArray(order)) return null;
  const source = letters.map(letter => order[letter]);
  if (!letters.every(letter => source.includes(letter))) return null;
  return new Map(source.map((letter, i) => [letter, letters[i]]));
}

// Only translate the signed headings. Free prose, equipment letters and
// citations remain verbatim, with an explicit key for original references.
export function explanationKey(order: Order): string {
  const map = inverse(order);
  if (!map) return 'Original exam labels (no complete shuffle order saved).';
  if (letters.every(letter => map.get(letter) === letter)) return '';
  return 'Headings use quiz letters. Original exam → quiz: ' +
    letters.map(letter => `${letter} → ${map.get(letter)}`).join(' · ');
}

export function explanationText(text: string, order: Order): string {
  const map = inverse(order);
  if (!map) return text;
  return text.replace(/([✓✗]\s+)([A-D](?:\s*[&/]\s*[A-D])*)(?=\.|\s+\()/g,
    (_, mark, group: string) => mark + group.replace(/[A-D]/g, letter => map.get(letter)!));
}

export function explanationHtml(html: string, order: Order): string {
  if (!inverse(order)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  const rows = new Map<string, HTMLElement>();
  for (const heading of template.content.querySelectorAll('strong')) {
    const node = heading.firstChild;
    if (!node || node.nodeType !== Node.TEXT_NODE || !node.textContent) continue;
    node.textContent = explanationText(node.textContent, order);
    const letter = node.textContent.match(/^[✓✗]\s+([A-D])\./)?.[1];
    const row = heading.parentElement;
    if (letter && row?.tagName === 'DIV' && row.firstElementChild === heading) rows.set(letter, row);
  }
  // Move whole answer blocks only for a contiguous, unambiguous set. Keep
  // combined explanations, warnings and other editorial material in place.
  const parent = rows.get('A')?.parentElement;
  if (rows.size === 4 && parent) {
    const current = [...parent.children].filter(el => [...rows.values()].includes(el as HTMLElement));
    if (current.length === 4 && current.slice(1).every((el, i) => current[i].nextElementSibling === el)) {
      const after = current[3].nextSibling;
      for (const letter of letters) parent.insertBefore(rows.get(letter)!, after);
    }
  }
  return template.innerHTML;
}
