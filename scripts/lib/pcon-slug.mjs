// The constituency page slug, shared by scripts/build/build-pcon-dataset.mjs (Great
// Britain) and scripts/build/build-ni-pcon-dataset.mjs (Northern Ireland), so both
// nations' seats take their address by one rule. tests/pcon-slug.test.ts holds it.
//
// Accents are folded to their base letter first, so "Ynys Môn" gives "ynys-mon", the
// slug UK Elections uses. Without this the ô became a hyphen, the seat matched nothing
// and it was left out (found 27 November 2026). Apostrophes, full stops and commas are
// dropped, "&" reads "and", and any other run of characters becomes one hyphen.
export function slugifyConstituency(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[''.,]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
