import type { Page } from "@playwright/test";

export async function stabilizePage(page: Page, options?: { blockFonts?: boolean }) {
  if (options?.blockFonts ?? true) {
    await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
    await page.route("https://fonts.gstatic.com/**", (route) => route.abort());
  }
}

export async function waitForFonts(page: Page) {
  await page.evaluate(async () => {
    if (document.fonts) {
      await document.fonts.ready;
    }
  });
}

const NO_MOTION_CSS = `
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
`;

// Specs call this in beforeEach, before page.goto. A style tag added then belongs to the
// blank page and is gone once the spec navigates, so links kept their colour transition and
// axe could read a contrast part-way through a change of colour scheme. The init script adds
// the same rule to every page the test loads; the style tag covers a page already open.
export async function disableMotion(page: Page) {
  await page.addInitScript((css) => {
    const add = () => {
      const style = document.createElement("style");
      style.setAttribute("data-test-no-motion", "");
      style.textContent = css;
      document.head.appendChild(style);
    };
    if (document.head) add();
    else document.addEventListener("DOMContentLoaded", add, { once: true });
  }, NO_MOTION_CSS);
  await page.addStyleTag({ content: NO_MOTION_CSS });
}

export async function limitToTopOfPage(page: Page, keepTopLevelNodes = 5) {
  await page.addStyleTag({
    content: `
      main > :nth-child(n+${keepTopLevelNodes + 1}) {
        display: none !important;
      }
    `
  });
}

const LINE_CHARTS = ".projection-chart svg, .scenario-chart, .nino-history-chart svg";

/**
 * For each visible place page line chart: its smallest text in screen pixels, any two
 * labels printed over each other, and any label outside the picture.
 */
export async function measureLineCharts(page: Page) {
  return page.evaluate((sel) => {
    const out: Array<{ chart: string; minPx: number; overlaps: string[]; outside: string[] }> = [];
    document.querySelectorAll<SVGSVGElement>(sel).forEach((svg) => {
      const box = svg.getBoundingClientRect();
      if (box.width === 0) return;
      const scale = box.width / svg.viewBox.baseVal.width;
      const texts = [...svg.querySelectorAll("text")].filter((t) => t.textContent!.trim());
      const rects = texts.map((t) => ({ t: t.textContent!.trim(), r: t.getBoundingClientRect(), px: parseFloat(getComputedStyle(t).fontSize) * scale }));
      const overlaps: string[] = [];
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i].r, b = rects[j].r;
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5)
            overlaps.push(`${rects[i].t} / ${rects[j].t}`);
        }
      const outside = rects
        .filter(({ r }) => r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5)
        .map(({ t }) => t);
      out.push({ chart: svg.getAttribute("class") ?? svg.closest("figure")?.className ?? "", minPx: Math.min(...rects.map((x) => x.px)), overlaps, outside });
    });
    return out;
  }, LINE_CHARTS);
}
