import { loadSearchIndex } from "./search-index";
import { figureText, prepare, search, typeText, type Hit, type Prepared, type SearchIndex } from "../lib/search-match";

/** Results drawn at once. The status line says how many matched in all. */
const SHOWN = 25;

interface Loaded {
  index: SearchIndex;
  prepared: Prepared[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatHint(): string {
  return navigator.userAgent.toLowerCase().includes("mac") ? "Cmd+K" : "Ctrl+K";
}

let loading: Promise<Loaded> | null = null;

function load(): Promise<Loaded> {
  if (!loading) {
    loading = loadSearchIndex<SearchIndex>().then((index) => {
      if (index?.version !== 2) throw new Error("Search index is not version 2");
      return { index, prepared: prepare(index) };
    });
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/** The start list: the entries named in index.start, in that order. */
function startHits(loaded: Loaded): Hit[] {
  const byPath = new Map(loaded.index.entries.map((e) => [e.path, e]));
  return loaded.index.start.flatMap((path) => {
    const entry = byPath.get(path);
    return entry ? [{ entry, path, quality: 0, rank: 0, title: entry.name }] : [];
  });
}

function renderHit(index: SearchIndex, hit: Hit): string {
  const figure = figureText(index, hit.entry);
  const subs = hit.sub ? [] : hit.entry.sub ?? [];
  const subLinks = subs
    .map((key) => {
      const sub = index.subs[key];
      const label = `${hit.entry.name} ${sub.label.toLowerCase()}`;
      return `<a href="${escapeHtml(hit.entry.path + sub.suffix)}" aria-label="${escapeHtml(label)}">${escapeHtml(sub.label)}</a>`;
    })
    .join("");
  return `
    <li class="site-search-result">
      <a class="site-search-link" href="${escapeHtml(hit.path)}">
        <strong>${escapeHtml(hit.title)}</strong>
        <span class="site-search-type">${escapeHtml(typeText(index, hit.entry, hit.sub))}</span>
        ${figure ? `<span class="site-search-figure">${escapeHtml(figure)}</span>` : ""}
      </a>
      ${subLinks ? `<p class="site-search-subs">${subLinks}</p>` : ""}
    </li>`;
}

function sourceNote(index: SearchIndex, hits: Hit[]): string {
  const keys = [...new Set(hits.flatMap((h) => (h.entry.pop ? [h.entry.pop[1]] : [])))];
  const lines = keys.map((k) => index.sources[k]?.line).filter(Boolean) as string[];
  return lines.length ? `<li class="site-search-sources"><p>Source of the figures. ${lines.map(escapeHtml).join(" ")}</p></li>` : "";
}

export function initSiteSearch(): void {
  const root = document.querySelector<HTMLElement>("[data-site-search]");

  if (!root) {
    return;
  }

  const panel = root.querySelector<HTMLElement>("[data-site-search-panel]");
  const openButtons = Array.from(document.querySelectorAll<HTMLElement>("[data-site-search-open]"));
  const closeButtons = Array.from(root.querySelectorAll<HTMLElement>("[data-site-search-close]"));
  const input = root.querySelector<HTMLInputElement>("[data-site-search-input]");
  const status = root.querySelector<HTMLElement>("[data-site-search-status]");
  const results = root.querySelector<HTMLElement>("[data-site-search-results]");
  const hint = root.querySelector<HTMLElement>("[data-site-search-hint]");

  if (!panel || !input || !status || !results) {
    return;
  }

  const rootElement = root;
  const panelElement = panel;
  const inputElement = input;
  const statusElement = status;
  const resultsElement = results;
  let lastFocusedElement: HTMLElement | null = null;
  let renderToken = 0;
  hint && (hint.textContent = formatHint());

  // Without script the search link goes to the council list; with it, the link opens this dialog.
  for (const button of openButtons) {
    if (button instanceof HTMLAnchorElement) button.setAttribute("role", "button");
  }

  function setOpen(nextOpen: boolean): void {
    rootElement.hidden = !nextOpen;
    rootElement.toggleAttribute("inert", !nextOpen);
    rootElement.setAttribute("aria-hidden", nextOpen ? "false" : "true");
    document.body.classList.toggle("site-search-open", nextOpen);
    for (const button of openButtons) button.setAttribute("aria-expanded", nextOpen ? "true" : "false");

    if (nextOpen) {
      lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      void renderResults(inputElement.value);
      window.requestAnimationFrame(() => {
        inputElement.focus();
        inputElement.select();
      });
      return;
    }

    inputElement.blur();
    lastFocusedElement?.focus();
  }

  async function renderResults(query: string): Promise<void> {
    const token = ++renderToken;
    if (!loading) statusElement.textContent = "Loading the search index";

    try {
      const loaded = await load();
      if (token !== renderToken) return;
      const trimmed = query.trim();

      if (!trimmed) {
        const hits = startHits(loaded);
        statusElement.textContent = "Type a council, constituency, region, county or topic";
        resultsElement.innerHTML = hits.map((h) => renderHit(loaded.index, h)).join("");
        return;
      }

      const hits = search(loaded.index, loaded.prepared, trimmed);
      if (hits.length === 0) {
        statusElement.textContent = `No results for ${trimmed}`;
        resultsElement.innerHTML = `
          <li class="site-search-empty">
            <strong>Nothing matches ${escapeHtml(trimmed)}</strong>
            <p>Try the name of a council, constituency, region or county, an area code, or a topic such as migration or births. <a href="/places/">All councils A to Z</a></p>
          </li>`;
        return;
      }

      const shown = hits.slice(0, SHOWN);
      statusElement.textContent =
        hits.length > shown.length
          ? `${hits.length} results, first ${shown.length} shown`
          : `${hits.length} result${hits.length === 1 ? "" : "s"}`;
      resultsElement.innerHTML = shown.map((h) => renderHit(loaded.index, h)).join("") + sourceNote(loaded.index, shown);
    } catch (error) {
      console.error(error);
      if (token !== renderToken) return;
      statusElement.textContent = "Search is not available just now";
      resultsElement.innerHTML = `
        <li class="site-search-empty">
          <strong>The search index did not load</strong>
          <p>The rest of the site still works. <a href="/places/">All councils A to Z</a></p>
        </li>`;
    }
  }

  const resultLinks = () => Array.from(resultsElement.querySelectorAll<HTMLAnchorElement>("a"));

  for (const button of openButtons) {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      setOpen(true);
    });
  }

  for (const button of closeButtons) {
    button.addEventListener("click", () => setOpen(false));
  }

  root.addEventListener("click", (event) => {
    const target = event.target;

    if (!(target instanceof Element)) {
      return;
    }

    if (target.closest("[data-site-search-panel]")) {
      if (target.closest("[data-site-search-results] a")) {
        setOpen(false);
      }
      return;
    }

    if (target.closest("[data-site-search-close]")) {
      return;
    }

    setOpen(false);
  });

  inputElement.addEventListener("input", () => {
    void renderResults(inputElement.value);
  });

  inputElement.form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    await renderResults(inputElement.value);
    const first = resultsElement.querySelector<HTMLAnchorElement>(".site-search-link");

    if (first) {
      window.location.href = first.href;
    }
  });

  // Arrow keys move between the input and the result links; Tab stays inside the dialog.
  panelElement.addEventListener("keydown", (event) => {
    const active = document.activeElement;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const links = resultLinks();
      if (links.length === 0) return;
      const at = active instanceof HTMLAnchorElement ? links.indexOf(active) : -1;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        links[Math.min(at + 1, links.length - 1)].focus();
      } else if (at >= 0) {
        event.preventDefault();
        if (at === 0) inputElement.focus();
        else links[at - 1].focus();
      }
      return;
    }
    if (event.key === "Tab") {
      const focusable = Array.from(panelElement.querySelectorAll<HTMLElement>("a[href], button, input"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTypingTarget =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    if ((event.key === "/" && !isTypingTarget) || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k")) {
      event.preventDefault();
      setOpen(true);
      return;
    }

    if (event.key === "Escape" && !rootElement.hidden) {
      event.preventDefault();
      setOpen(false);
    }
  });

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(() => {
      void load();
    });
  } else {
    globalThis.setTimeout(() => {
      void load();
    }, 1500);
  }

  rootElement.hidden = true;
  rootElement.toggleAttribute("inert", true);
  rootElement.setAttribute("aria-hidden", "true");
}
