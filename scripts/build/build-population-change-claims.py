"""First derivation path for the population change finding's claims ledger.
Reads population-change.json directly, works out every figure, and writes the
ledger with the printed form. tests/population-change-claims.test.ts is the second,
separate path (TypeScript, through src/lib/population-change.ts)."""
import json, re, sys
ROOT = sys.argv[1]
FILE = "src/content/findings/why-the-population-changed-2011-2025.md"
d = json.load(open(f"{ROOT}/src/data/live/population-change.json"))
succ = json.load(open(f"{ROOT}/src/data/live/census-2011-successors.json"))
text = open(f"{ROOT}/{FILE}").read()
A = d["areas"]; ew = d["englandAndWales"]; Y = d["years"]
idx = {y: i for i, y in enumerate(Y)}
def parts(a, f, t):
    i0, i1 = idx[f], idx[t]
    s = lambda k: sum(a[k][i0:i1])
    return {"births": s("births"), "deaths": s("deaths"), "natural": s("births") - s("deaths"),
            "internalNet": s("internalIn") - s("internalOut"), "internationalNet": s("internationalIn") - s("internationalOut"),
            "other": s("other"), "change": a["population"][i1] - a["population"][i0]}
def code_of(name):
    hits = [c for c, a in A.items() if a["name"] == name]
    assert len(hits) == 1, name
    return hits[0]
TESTS = {
    "naturalNegative": lambda p: p["natural"] < 0,
    "internalNegative": lambda p: p["internalNet"] < 0,
    "internationalPositive": lambda p: p["internationalNet"] > 0,
    "internationalNegative": lambda p: p["internationalNet"] < 0,
    "grew": lambda p: p["change"] > 0,
    "fell": lambda p: p["change"] < 0,
    "internationalExceedsGrowth": lambda p: p["change"] > 0 and p["internationalNet"] > p["change"],
    "otherExceedsFall": lambda p: p["change"] < 0 and p["other"] < p["change"],
}
def derive(rule, q):
    if rule == "ew.population": return ew["population"][idx[q["year"]]]
    if rule == "ew.part": return parts(ew, q["from"], q["to"])[q["part"]]
    if rule == "ew.share":
        p = parts(ew, q["from"], q["to"]); return 100 * p[q["part"]] / p["change"]
    if rule == "council.part": return parts(A[q["code"]], q["from"], q["to"])[q["part"]]
    if rule == "councils.count": return sum(1 for a in A.values() if TESTS[q["test"]](parts(a, q["from"], q["to"])))
    if rule == "councils.total": return len(A)
    if rule == "successors.count": return len(succ["areas"])
    raise KeyError(rule)
def fmt(v, form):
    if form == "count": return f"{v:,}"
    if form == "abs": return f"{abs(v):,}"
    if form == "signed": return f"{v:,}" if v >= 0 else f"−{-v:,}"
    if form == "pct1": return f"{v:.1f}"
    if form == "millions1": return f"{v / 1e6:.1f}"
    raise KeyError(form)
claims = []
def add(quote, rule, form="count", of="", **q):
    v = derive(rule, q)
    printed = fmt(v, form)
    assert text.count(quote) >= 1, f"quote not in file: {quote}"
    assert printed in quote, f"{printed} not in {quote}"
    claims.append({"id": f"why-change-{len(claims) + 1:03d}", "quote": quote, "printed": printed, "value": v, "of": of, "rule": rule, "params": q, "format": form})
F, T, L0 = Y[0], Y[-1], Y[-2]
SPAN = dict(**{"from": F, "to": T}); LAST = dict(**{"from": L0, "to": T})
# Headline, stat and summary.
add("added 4.4 million of", "ew.part", "millions1", "net international migration, England and Wales, mid-2011 to mid-2025, millions", part="internationalNet", **SPAN)
add("Wales's 5.8 million growth", "ew.part", "millions1", "change in population, England and Wales, mid-2011 to mid-2025, millions", part="change", **SPAN)
add('stat_value: "4,410,427"', "ew.part", "count", "net international migration, England and Wales, mid-2011 to mid-2025", part="internationalNet", **SPAN)
add("Wales grew by 5,839,066 people from mid-2011 to mid-2025. Net", "ew.part", "count", "change in population, England and Wales, mid-2011 to mid-2025", part="change", **SPAN)
add("Net international migration added 4,410,427 and", "ew.part", "count", "net international migration, mid-2011 to mid-2025", part="internationalNet", **SPAN)
add("births less deaths 1,553,036.", "ew.part", "count", "births less deaths, mid-2011 to mid-2025", part="natural", **SPAN)
add("births outnumbered deaths by 19,624", "ew.part", "count", "births less deaths, year to mid-2025", part="natural", **LAST)
add("and 180 of the 318 councils", "councils.count", "count", "councils with more deaths than births, year to mid-2025", test="naturalNegative", **LAST)
add("180 of the 318 councils", "councils.total", "count", "councils in population-change.json")
# Lead.
add("grew by 5,839,066 people from mid-2011 to mid-2025, from", "ew.part", "count", "change in population", part="change", **SPAN)
add("from 56,170,927 to", "ew.population", "count", "population, mid-2011", year=F)
add("to 62,009,993. Net", "ew.population", "count", "population, mid-2025", year=T)
add("Net international migration added 4,410,427, equal", "ew.part", "count", "net international migration, mid-2011 to mid-2025", part="internationalNet", **SPAN)
add("equal to 75.5% of the growth", "ew.share", "pct1", "net international migration as a percentage of the change in population", part="internationalNet", **SPAN)
add("Births less deaths added 1,553,036.", "ew.part", "count", "births less deaths, mid-2011 to mid-2025", part="natural", **SPAN)
add("Ireland took away 122,431", "ew.part", "abs", "net moves to and from Scotland and Northern Ireland, mid-2011 to mid-2025 (negative)", part="internalNet", **SPAN)
add("other changes took away 1,966.", "ew.part", "abs", "ONS other changes, mid-2011 to mid-2025 (negative)", part="other", **SPAN)
# Year table: every cell.
for y in Y[1:]:
    row = next(l for l in text.splitlines() if l.startswith(f"| {y} |"))
    yr = {"from": y - 1, "to": y}
    for part, form in [("births", "count"), ("deaths", "count"), ("natural", "signed"), ("internationalNet", "signed")]:
        add(row, "ew.part", form, f"England and Wales {part}, year to mid-{y}", part=part, **yr)
    add(row, "councils.count", "count", f"councils with more deaths than births, year to mid-{y}", test="naturalNegative", **yr)
# Prose under the table.
add("Births were 729,408 in the year", "ew.part", "count", "births, year to mid-2012", part="births", **{"from": F, "to": F + 1})
add("mid-2012 and 587,976 in", "ew.part", "count", "births, year to mid-2025", part="births", **LAST)
add("deaths were 493,637 and", "ew.part", "count", "deaths, year to mid-2012", part="deaths", **{"from": F, "to": F + 1})
add("and 568,352. In", "ew.part", "count", "deaths, year to mid-2025", part="deaths", **LAST)
add("outnumbered deaths by 401.", "ew.part", "count", "births less deaths, year to mid-2023", part="natural", **{"from": 2022, "to": 2023})
add("Wales grew by 224,874.", "ew.part", "count", "change in population, year to mid-2025", part="change", **LAST)
add("migration added 211,691 and", "ew.part", "count", "net international migration, year to mid-2025", part="internationalNet", **LAST)
add("births less deaths 19,624; net", "ew.part", "count", "births less deaths, year to mid-2025", part="natural", **LAST)
add("took away 5,940 and", "ew.part", "abs", "net moves to and from Scotland and Northern Ireland, year to mid-2025 (negative)", part="internalNet", **LAST)
add("other changes 501.", "ew.part", "abs", "other changes, year to mid-2025 (negative)", part="other", **LAST)
# Councils.
add("of the 318 councils of England and Wales:", "councils.total", "count", "councils")
add("- 136 had more deaths", "councils.count", "count", "councils with more deaths than births, mid-2011 to mid-2025", test="naturalNegative", **SPAN)
add("- 113 lost more people", "councils.count", "count", "councils with net moves within the UK below zero", test="internalNegative", **SPAN)
add("- 309 gained more people", "councils.count", "count", "councils with net international migration above zero", test="internationalPositive", **SPAN)
add("and 9 lost more.", "councils.count", "count", "councils with net international migration below zero", test="internationalNegative", **SPAN)
add("- 305 grew", "councils.count", "count", "councils with more residents at mid-2025 than mid-2011", test="grew", **SPAN)
add("in 69 of those", "councils.count", "count", "councils that grew where net international migration exceeded the change", test="internationalExceedsGrowth", **SPAN)
add("- 13 had fewer residents", "councils.count", "count", "councils with fewer residents at mid-2025 than mid-2011", test="fell", **SPAN)
add("alone, 180 councils", "councils.count", "count", "councils with more deaths than births, year to mid-2025", test="naturalNegative", **LAST)
add("and 83 lost more people", "councils.count", "count", "councils with net international migration below zero, year to mid-2025", test="internationalNegative", **LAST)
add("These are the 13 councils", "councils.count", "count", "councils that fell", test="fell", **SPAN)
# Fell table: every cell.
for line in text.splitlines():
    m = re.match(r"^\| \[([^\]]+)\]\(", line)
    if not m: continue
    code = code_of(m.group(1))
    for part in ["change", "natural", "internalNet", "internationalNet", "other"]:
        add(line, "council.part", "signed", f"{m.group(1)} {part}, mid-2011 to mid-2025", code=code, part=part, **SPAN)
add("In 10 of the 13", "councils.count", "count", "councils that fell where other changes were below the change", test="otherExceedsFall", **SPAN)
add("10 of the 13, other", "councils.count", "count", "councils that fell", test="fell", **SPAN)
cam = code_of("Camden")
add("Camden's other changes were −40,120,", "council.part", "signed", "Camden other changes, mid-2011 to mid-2025", code=cam, part="other", **SPAN)
add("of which −40,099 fell", "council.part", "signed", "Camden other changes, mid-2011 to mid-2021", code=cam, part="other", **{"from": F, "to": 2021})
add("the 318 in place since April 2023", "councils.total", "count", "councils")
add("The 11 councils formed", "successors.count", "count", "councils formed by merger since 2011 (census-2011-successors.json)")
out = {
    "description": "Every figure in src/content/findings/why-the-population-changed-2011-2025.md, with the rule that derives it from src/data/live/population-change.json (ONS MYEB3). Written by scripts/build/build-population-change-claims.py, the first derivation path; tests/population-change-claims.test.ts derives each figure again through src/lib/population-change.ts and checks that every number in the finding is covered by a claim. Rules: ew.population (the England and Wales population at a year), ew.part (a part of change summed over mid-from to mid-to), ew.share (a part as a percentage of the change), council.part (the same for one council), councils.count (councils passing a named test over the run), councils.total and successors.count. Formats: count, abs (the size of a negative figure, printed as 'took away'), signed (a minus sign for negatives), pct1, millions1.",
    "created": "2026-12-24",
    "file": FILE,
    "claims": claims,
}
json.dump(out, open(f"{ROOT}/src/data/lookups/population-change-claims.json", "w"), indent=2, ensure_ascii=False)
open(f"{ROOT}/src/data/lookups/population-change-claims.json", "a").write("\n")
print(len(claims), "claims")
