const { names, seasons } = window.FREETHROW;
const $ = (id) => document.getElementById(id);
const state = { season: Object.keys(seasons)[0], team: "" };
const LATEST = Object.keys(seasons).at(-1);
const FULL_SEASON = 82;

const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US");
const plural = (n, one, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;
const day = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const count = (list, result) => list.filter((g) => g.result === result).length;

function el(tag, attrs = {}, ...children) {
  const svg = ["svg", "g", "line", "circle", "text"].includes(tag);
  const node = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

/* ---------- tooltip ---------- */
function showTip(x, y, title, lines) {
  const tip = $("tip");
  tip.replaceChildren(el("b", {}, title), ...lines.map((line) => el("div", {}, line)));
  tip.hidden = false;
  const { width, height } = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - width - 8)) + "px";
  tip.style.top = (y + 16 + height > innerHeight ? Math.max(8, y - height - 14) : y + 16) + "px";
}
const hideTip = () => { $("tip").hidden = true; };

function table(target, headers, rows) {
  target.replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, ...headers.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", {}, ...rows.map((r) => el("tr", {}, ...r.map((c) => el("td", {}, String(c))))))));
}

/* ---------- chart 1: every loss ---------- */
const OUTCOME = { win: "Would have won", tie: "Would have gone to overtime", loss: "Still a loss" };

function drawGames(all) {
  const box = $("games");
  const W = box.clientWidth, narrow = W < 560, H = narrow ? 400 : 470;
  const pad = { l: 34, r: 14, t: 26, b: 44 };
  const biggest = Math.max(...all.map((g) => g.lostBy));
  // Phones: cut the long tail of blowouts, which free throws can't change, and say so.
  const xMax = narrow ? Math.min(25, biggest) : biggest;
  const yMax = Math.max(...all.map((g) => g.missed)) + 1;
  const x = (v) => pad.l + (v / (xMax + 1)) * (W - pad.l - pad.r);
  const y = (v) => H - pad.b - ((v + 0.5) / (yMax + 0.5)) * (H - pad.t - pad.b);

  const group = (games) => {
    const spots = new Map();
    for (const g of games) {
      if (g.lostBy > xMax) continue;
      const key = `${g.lostBy}|${g.missed}`;
      if (!spots.has(key)) spots.set(key, []);
      spots.get(key).push(g);
    }
    return [...spots.values()].sort((a, b) => a[0].lostBy - b[0].lostBy || a[0].missed - b[0].missed);
  };
  const everyone = group(all);
  const most = Math.max(...everyone.map((s) => s.length));
  const k = Math.min(4, (narrow ? 8 : 11) / Math.sqrt(most));   // dot area = number of games
  const r = (n) => k * Math.sqrt(n);

  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H, tabindex: 0, role: "img",
    "aria-label": "Losses by points lost by and free throws missed. Use the arrow keys to read each dot. The table below has every game." });
  for (let v = 0; v <= yMax; v += 5) {
    svg.append(el("line", { class: "grid", x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }),
      el("text", { x: pad.l - 8, y: y(v) + 4, "text-anchor": "end" }, v));
  }
  svg.append(el("line", { class: "axis", x1: pad.l, x2: W - pad.r, y1: H - pad.b, y2: H - pad.b }));
  for (const v of [1, ...Array.from({ length: Math.floor(xMax / (narrow ? 5 : 10)) }, (_, i) => (i + 1) * (narrow ? 5 : 10))])
    svg.append(el("text", { x: x(v), y: H - pad.b + 18, "text-anchor": "middle" }, v));
  svg.append(el("text", { x: 0, y: 10 }, "Free throws missed"),
    el("text", { x: W - pad.r, y: H - 6, "text-anchor": "end" }, "Points lost by →"));

  const mine = state.team ? group(all.filter((g) => g.team === state.team)) : everyone;
  const dot = (spot, cls) => el("circle", { cx: x(spot[0].lostBy), cy: y(spot[0].missed), r: r(spot.length), class: cls });
  if (state.team) for (const s of everyone) svg.append(dot(s, "faded"));

  const end = yMax;
  svg.append(el("line", { class: "ref", x1: x(0), y1: y(0), x2: x(end), y2: y(end) }));
  const label = el("text", { x: x(end) + 8, y: y(end) + 4 }, narrow ? "Missed = lost by" : "Missed as many as they lost by");
  svg.append(label);

  // A single team has few games per spot, so keep its dots easy to see.
  const marks = mine.map((s) => {
    const c = dot(s, s[0].result);
    if (state.team) c.setAttribute("r", Math.max(4.5, r(s.length)));
    svg.append(c);
    return { spot: s, c, x: x(s[0].lostBy), y: y(s[0].missed) };
  });

  let active = -1;
  const activate = (i) => {
    marks[active]?.c.classList.remove("on");
    active = i;
    if (i < 0) return hideTip();
    const { spot, c } = marks[i], g0 = spot[0];
    c.classList.add("on");
    const b = c.getBoundingClientRect();
    const lines = [`Lost by ${g0.lostBy}, missed ${plural(g0.missed, "free throw")}`];
    if (spot.length === 1) lines.push(`Score ${g0.pts}-${g0.oppPts}, free throws ${g0.ftm}/${g0.fta}`, day(g0.date));
    else {
      lines.push(...spot.slice(0, 5).map((g) => `${g.team} vs ${g.opp}, ${day(g.date)}`));
      if (spot.length > 5) lines.push(`and ${spot.length - 5} more`);
    }
    const title = spot.length === 1 ? `${g0.team} vs ${g0.opp}: ${OUTCOME[g0.result].toLowerCase()}` : `${spot.length} games: ${OUTCOME[g0.result].toLowerCase()}`;
    showTip(b.right, b.top, title, lines);
  };
  svg.addEventListener("pointermove", (e) => {
    const o = svg.getBoundingClientRect(), px = e.clientX - o.left, py = e.clientY - o.top;
    let best = -1, d = 24 ** 2;
    marks.forEach((m, i) => { const q = (m.x - px) ** 2 + (m.y - py) ** 2; if (q < d) { d = q; best = i; } });
    if (best !== active) activate(best);
  });
  svg.addEventListener("pointerleave", () => activate(-1));
  svg.addEventListener("blur", () => activate(-1));
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === "Escape") return activate(-1);
    if (!step || !marks.length) return;
    e.preventDefault();
    activate((active + step + marks.length) % marks.length);
  });
  box.replaceChildren(svg);

  const hidden = (state.team ? all.filter((g) => g.team === state.team) : all).filter((g) => g.lostBy > xMax).length;
  $("cap-games").textContent = "Bigger dots are more games with the same numbers." +
    (hidden ? ` ${plural(hidden, "loss", "losses")} by more than ${xMax} points ${hidden === 1 ? "is" : "are"} not drawn on small screens.` : "");
}

/* ---------- chart 2: wins per team ---------- */
function drawTeams(teams) {
  const sorted = [...teams].sort((a, b) => b.perfect - a.perfect || b.wins - a.wins);
  const top = Math.max(...teams.map((t) => t.wins + t.perfect));
  const step = top > 50 ? 20 : 10, max = Math.ceil(top / step) * step;
  const pct = (v) => `left:${(v / max) * 100}%`;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);

  const head = el("div", { class: "row head", "aria-hidden": "true" }, el("span"),
    el("div", { class: "track" }, ...ticks.map((v) => el("span", { style: pct(v) }, v ? String(v) : "0 wins"))),
    el("span", { class: "gain" }, "Gain"));
  const rows = sorted.map((t) => {
    const now = t.wins + t.perfect;
    const row = el("button", { class: "row", type: "button", "aria-pressed": state.team === t.team,
      "aria-label": `${names[t.team]}: ${t.wins} wins, ${fmt(now)} with every free throw made` },
      el("span", {}, el("span", { class: "full" }, names[t.team]), el("span", { class: "short" }, t.team)),
      el("div", { class: "track" }, ...ticks.map((v) => el("i", { class: "g", style: pct(v) })),
        el("i", { class: "link", style: `${pct(t.wins)};width:${(t.perfect / max) * 100}%` }),
        el("i", { class: "pt", style: pct(t.wins) }), el("i", { class: "pt win", style: pct(now) })),
      el("span", { class: "gain" }, `+${fmt(t.perfect)}`));
    const tip = (px, py) => showTip(px, py, `${t.wins} wins → ${fmt(now)}`,
      [names[t.team], `${plural(t.games, "game")}, shooting ${(t.ftPct * 100).toFixed(1)}% on free throws`]);
    row.addEventListener("pointermove", (e) => tip(e.clientX, e.clientY));
    row.addEventListener("pointerleave", hideTip);
    row.addEventListener("focus", () => { if (row.matches(":focus-visible")) { const b = row.getBoundingClientRect(); tip(b.left + b.width / 2, b.bottom - 8); } });
    row.addEventListener("blur", hideTip);
    row.addEventListener("click", () => { state.team = state.team === t.team ? "" : t.team; render(); document.querySelector(`[data-team="${t.team}"]`)?.focus({ preventScroll: true }); });
    row.dataset.team = t.team;
    return row;
  });
  $("teams").className = state.team ? "dim" : "";
  $("teams").replaceChildren(head, ...rows);
}

/* ---------- words and tables ---------- */
function render() {
  hideTip();
  const { teams, losses, through } = seasons[state.season];
  const partial = teams.some((t) => t.games < FULL_SEASON);
  const when = partial ? `so far in ${state.season}` : `in ${state.season}`;
  const team = teams.find((t) => t.team === state.team);
  const mine = team ? losses.filter((g) => g.team === team.team) : losses;
  const wins = count(mine, "win"), ties = count(mine, "tie");
  const ranked = [...teams].sort((a, b) => b.perfect - a.perfect);
  const best = ranked[0], least = ranked.at(-1);
  const scale = (t, key) => (t[key] * FULL_SEASON) / t.games;
  const avgPerfect = mean(teams.map((t) => scale(t, "perfect"))), avg5 = mean(teams.map((t) => scale(t, "plus5")));

  $("season").value = state.season;
  $("team").value = state.team;
  $("lede").textContent = `Making every free throw would be worth about ${Math.round(avgPerfect)} extra wins over a full season for a typical NBA team. ` +
    `Shooting 5 percentage points better, a more realistic goal, is worth ${fmt(avg5)}.` + (partial ? ` (${state.season} pace, games through ${day(through)}.)` : "");

  $("h-games").textContent = team
    ? `${names[team.team]}: ${wins} of ${plural(mine.length, "loss", "losses")} would have been ${wins === 1 ? "a win" : "wins"}`
    : `${wins.toLocaleString("en-US")} of ${mine.length.toLocaleString("en-US")} losses would have been wins`;
  $("p-games").textContent = `Every loss ${when}, placed by its numbers. Above the dashed line, the losing team missed more free throws than the points it lost by, so making them all would have won the game.`;
  $("legend").replaceChildren(...[["win", wins], ["tie", ties], ["loss", mine.length - wins - ties]].map(([key, n]) =>
    el("li", {}, el("span", { class: `dot ${key}` }), `${OUTCOME[key]}: ${n.toLocaleString("en-US")}`)));

  $("h-teams").textContent = team
    ? `${names[team.team]}: from ${team.wins} wins to ${fmt(team.wins + team.perfect)}`
    : `${names[best.team]} would gain the most: ${plural(best.perfect, "win")}`;
  $("p-teams").textContent = (team ? `That is ${plural(team.perfect, "extra win")} ${when}, number ${1 + teams.filter((t) => t.perfect > team.perfect).length} in the league. ` : "") +
    (team === best ? "" : `The ${names[best.team]} would go from ${best.wins} wins to ${fmt(best.wins + best.perfect)}. `) +
    (team === least ? "" : least.perfect ? `At the other end, the ${names[least.team]} would gain only ${fmt(least.perfect)}. ` : `At the other end, the ${ranked.filter((t) => !t.perfect).map((t) => names[t.team]).join(", ").replace(/, ([^,]*)$/, " and $1")} would gain nothing. `) +
    `The biggest gains tend to go to teams that lose a lot of close games and miss a lot of free throws in them.` +
    (partial ? ` Teams have played ${Math.min(...teams.map((t) => t.games))} to ${Math.max(...teams.map((t) => t.games))} games, so expect these to move around.` : "");

  $("p-reality").textContent = `Shooting 5 percentage points better is already a big improvement for a team, and over a full season it is worth about ${fmt(avg5)} wins on average, not ${fmt(avgPerfect)}.` +
    (team ? ` For ${names[team.team]}, it would have meant ${fmt(team.plus5)} extra wins ${when}.` : "");

  drawGames(losses);
  drawTeams(teams);
  if ($("d-games").open) gamesTable();
  table($("d-teams").querySelector(".scroll"), ["Team", "Games", "Free throw %", "Wins", "With every free throw", "Gain", "Gain if 5 points better"],
    ranked.map((t) => [names[t.team], t.games, (t.ftPct * 100).toFixed(1), t.wins, fmt(t.wins + t.perfect), fmt(t.perfect), fmt(t.plus5)]));
}

function gamesTable() {
  const list = seasons[state.season].losses.filter((g) => !state.team || g.team === state.team)
    .sort((a, b) => (b.missed - b.lostBy) - (a.missed - a.lostBy));
  table($("d-games").querySelector(".scroll"), ["Date", "Team", "Opponent", "Score", "Lost by", "Free throws", "Missed", "If they made them all"],
    list.map((g) => [day(g.date), g.team, g.opp, `${g.pts}-${g.oppPts}`, g.lostBy, `${g.ftm}/${g.fta}`, g.missed, OUTCOME[g.result]]));
}

$("season").append(...Object.keys(seasons).map((s) => el("option", { value: s }, s === LATEST && seasons[s].teams.some((t) => t.games < FULL_SEASON) ? `${s} so far` : s)));
$("team").append(el("option", { value: "" }, "All teams"),
  ...Object.entries(names).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => el("option", { value: code }, name)));
$("season").addEventListener("change", (e) => { state.season = e.target.value; render(); });
$("team").addEventListener("change", (e) => { state.team = e.target.value; render(); });
$("d-games").addEventListener("toggle", () => { if ($("d-games").open) gamesTable(); });

let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; drawGames(seasons[state.season].losses); } });
addEventListener("scroll", hideTip, { passive: true });
render();
