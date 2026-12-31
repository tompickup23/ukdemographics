/**
 * Does a robots.txt let an unnamed agent request a path? Reads the groups for "*",
 * with "*" and a trailing "$" in rules, the longest matching rule winning and Allow
 * winning a tie (RFC 9309).
 */
export function robotsVerdict(robotsTxt, pathname) {
  const rules = [];
  let crawlDelay = null;
  let agents = [];
  let inRules = false;
  for (const raw of String(robotsTxt).split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value);
      continue;
    }
    inRules = true;
    if (!agents.includes("*")) continue;
    if (field === "crawl-delay") crawlDelay = Number(value) || null;
    else if ((field === "allow" || field === "disallow") && value) rules.push({ allow: field === "allow", value });
  }
  let best = null;
  for (const rule of rules) {
    const anchored = rule.value.endsWith("$");
    const body = (anchored ? rule.value.slice(0, -1) : rule.value)
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    if (!new RegExp(`^${body}${anchored ? "$" : ""}`).test(pathname)) continue;
    const better = !best || rule.value.length > best.value.length || (rule.value.length === best.value.length && rule.allow);
    if (better) best = rule;
  }
  return { allowed: !best || best.allow, rule: best ? `${best.allow ? "Allow" : "Disallow"}: ${best.value}` : null, crawlDelay };
}
