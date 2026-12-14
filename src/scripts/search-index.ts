// One request per file per page load. The site search reads /search-index.json; the
// homepage area finders and the postcode page read /area-finder.json. The promises are
// held on globalThis, not in module scope, because Astro may bundle this module into
// more than one script chunk, and a module level variable would then exist once per chunk.

type Holder = Record<string, Promise<unknown> | undefined>;

function loadOnce<T>(key: string, url: string): Promise<T> {
  const holder = globalThis as unknown as Holder;
  if (!holder[key]) {
    const request = fetch(url).then((response) => {
      if (!response.ok) {
        throw new Error(`${url} request failed with ${response.status}`);
      }
      return response.json();
    });
    holder[key] = request;
    // A failed request may be retried by the next caller rather than cached for the page.
    request.catch(() => {
      delete holder[key];
    });
  }
  return holder[key] as Promise<T>;
}

export function loadSearchIndex<T = unknown>(): Promise<T> {
  return loadOnce<T>("__ukdSearchIndex", "/search-index.json");
}

export function loadAreaFinder<T = unknown>(): Promise<T> {
  return loadOnce<T>("__ukdAreaFinder", "/area-finder.json");
}
