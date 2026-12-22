/** Runs in the preview and PDF frame, after fonts/images load. Keep self-contained for inline previews. */
export function paginateQuoteSheets(root: HTMLElement) {
  if (root.dataset["paginated"] === "true") return;
  const doc = root.ownerDocument;
  const table = root.querySelector<HTMLTableElement>(".items");
  if (!table) return;
  const rows = [...table.querySelectorAll<HTMLTableRowElement>("tr.it")];
  const first = rows.filter((row) => /^(panels|batteries)$/.test(row.dataset["category"] ?? ""));
  const rest = rows.filter((row) => !first.includes(row));
  [...first, ...rest].forEach((row, index) => { if (row.cells[0]) row.cells[0].textContent = String(index + 1); });
  const total = table.querySelector("tr.tot");
  const notes = root.querySelector(".notes");
  const footer = root.querySelector(".ft");
  const header = root.querySelector(".hdr");
  const info = root.querySelector(".info");
  root.replaceChildren();
  let sheetCount = 0;
  const makeSheet = () => {
    const sheet = doc.createElement("section");
    sheet.className = "quote-sheet";
    if (sheetCount === 0) {
      if (header) sheet.append(header);
      if (info) sheet.append(info);
    }
    sheetCount++;
    const items = table.cloneNode(false) as HTMLTableElement;
    const cols = table.querySelector("colgroup");
    const head = table.querySelector("thead");
    if (cols) items.append(cols.cloneNode(true));
    if (head) items.append(head.cloneNode(true));
    const body = doc.createElement("tbody");
    items.append(body);
    sheet.append(items);
    root.append(sheet);
    return { sheet, items, body };
  };
  const fits = (sheet: HTMLElement) => sheet.scrollHeight <= sheet.clientHeight + 1;
  // Every long row can continue on another sheet without dropping its specifications.
  const appendRow = (row: HTMLTableRowElement, current: ReturnType<typeof makeSheet>) => {
    current.body.append(row);
    if (fits(current.sheet)) return current;
    row.remove();
    if (current.body.children.length) current = makeSheet();
    current.body.append(row);
    if (fits(current.sheet)) return current;
    const specs = [...row.querySelectorAll<HTMLElement>(".sl")];
    if (!specs.length) throw new Error("محتوى الصنف يتجاوز صفحة A4");
    const pending: HTMLElement[] = [];
    while (!fits(current.sheet) && specs.length) {
      const spec = specs.pop()!;
      spec.remove();
      pending.unshift(spec);
    }
    if (!fits(current.sheet)) throw new Error("عنوان الصنف يتجاوز صفحة A4");
    const continuation = row.cloneNode(true) as HTMLTableRowElement;
    continuation.querySelector(".sp")?.replaceChildren(...pending);
    // Prices/quantities belong to the original row, not its continuation.
    [...continuation.cells].forEach((cell, index) => { if (index !== 1) cell.textContent = ""; });
    return appendRow(continuation, makeSheet());
  };
  let current = makeSheet();
  // Measure the complete first-page group before moving any product away.
  // Tighten whitespace first, then use one bounded type size across all sheets.
  current.body.append(...first);
  for (let density = 1; !fits(current.sheet) && density <= 4; density++) {
    root.style.setProperty("--quote-cell-pad", `${Math.max(3, 7 - density * 2)}px`);
    root.style.setProperty("--quote-spec-pad", density === 1 ? "0.5px" : "0px");
    root.style.setProperty("--quote-leading", density === 1 ? "1.45" : "1.35");
    root.style.setProperty("--quote-spec-size", `${11.5 - Math.max(0, density - 2) * 0.5}px`);
    root.style.setProperty("--quote-title-size", `${15 - Math.max(0, density - 2)}px`);
  }
  if (!fits(current.sheet)) {
    // Exceptionally long specifications still continue without loss or clipping.
    first.forEach((row) => row.remove());
    for (const row of first) current = appendRow(row, current);
  }
  if (first.length && (rest.length || total || footer)) current = makeSheet();
  for (const row of rest) current = appendRow(row, current);
  if (total) {
    current.body.append(total);
    if (!fits(current.sheet)) { total.remove(); current = makeSheet(); current.body.append(total); }
  }
  if (footer) {
    if (notes) current.sheet.append(notes);
    current.sheet.append(footer);
    if (!fits(current.sheet)) {
      footer.remove();
      notes?.remove();
      current = makeSheet();
      if (notes) current.sheet.append(notes);
      current.sheet.append(footer);
    }
  }
  const sheets = [...root.querySelectorAll<HTMLElement>(".quote-sheet")];
  sheets.forEach((sheet, index) => {
    const body = sheet.querySelector(".items tbody");
    const itemRows = [...sheet.querySelectorAll<HTMLTableRowElement>("tr.it")];
    // Fill all but the last page; the first product page is full even in a two-page quote.
    if (index < sheets.length - 1 && body && itemRows.length) {
      const used = Math.max(...[...sheet.children].map((child) => child.getBoundingClientRect().bottom)) - sheet.getBoundingClientRect().top;
      const extra = Math.max(0, sheet.clientHeight - used - 2) / itemRows.length;
      itemRows.forEach((row) => {
        const specs = [...row.querySelectorAll<HTMLElement>(".sl")];
        if (specs.length) specs.forEach((spec) => {
          const padding = parseFloat(doc.defaultView?.getComputedStyle(spec).paddingTop ?? "1") || 0;
          spec.style.paddingBlock = `${padding + extra / (2 * specs.length)}px`;
        });
        else row.style.height = `${row.getBoundingClientRect().height + extra}px`;
      });
    }
  });
  root.dataset["paginated"] = "true";
}