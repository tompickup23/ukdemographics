// A reader for one JSON-stat 2.0 dataset, as NISRA's PxStat API serves it, for
// scripts/build/build-ni-pcon-dataset.mjs and tests/ni-pcon.test.ts. A cell is found by
// one category id per dimension; its index in `value` is the row-major position over
// `id` and `size`, which is how JSON-stat lays the values out.

/** Parse the bytes of a JSON-stat 2.0 dataset into a small object with lookups. */
export function readJsonStat(bytes) {
  const d = JSON.parse(Buffer.isBuffer(bytes) ? bytes.toString("utf8") : bytes);
  if (d.class !== "dataset" || d.version !== "2.0") throw new Error("not a JSON-stat 2.0 dataset");
  const order = (dim) => {
    const idx = d.dimension[dim].category.index;
    return Array.isArray(idx) ? idx : Object.keys(idx).sort((a, b) => idx[a] - idx[b]);
  };
  const notes = (d.note ?? []).join("\n");
  return {
    matrix: d.extension?.matrix ?? null,
    label: d.label,
    updated: d.updated,
    note: notes,
    ids: d.id,
    sizes: d.size,
    values: d.value,
    categories: order,
    /** The category label NISRA gives, e.g. "Belfast East" for N05000001. */
    label(dim, id) { return d.dimension[dim].category.label?.[id] ?? null; },
    /** The one line of the notes that matches, with NISRA's markup and list number removed. */
    noteLine(re) {
      const line = notes.split(/\r?\n/).find((l) => re.test(l));
      return line ? line.replace(/\[\/?[a-z]+\]/g, "").replace(/^\s*\d+\.\s*/, "").trim() : null;
    },
    _order: Object.fromEntries(d.id.map((dim) => [dim, order(dim)])),
  };
}

/** The index in `values` of the cell at one category per dimension. */
export function cellIndex(table, coords) {
  let index = 0;
  table.ids.forEach((dim, i) => {
    const pos = table._order[dim].indexOf(String(coords[dim]));
    if (pos < 0) throw new Error(`${table.matrix}: ${dim} has no category ${coords[dim]}`);
    index = index * table.sizes[i] + pos;
  });
  return index;
}
