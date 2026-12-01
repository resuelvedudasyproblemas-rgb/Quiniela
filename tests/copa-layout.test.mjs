import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const baseCss = read("styles.css");
const protectedCss = read("qg-copa-layout.css");
const worker = read("sw.js");

const playStart = html.indexOf('return \`<article class="qg-match-card \${qgIsCupCompetition(m)?"is-cup":""}');
const playEnd = html.indexOf("\n  }).join(\"\");", playStart);
const playCard = playStart < 0 || playEnd < 0 ? "" : html.slice(playStart, playEnd);

function rule(selector) {
  const pos = protectedCss.indexOf(selector + "{");
  assert.notEqual(pos, -1, "Falta regla protegida: " + selector);
  return protectedCss.slice(pos, protectedCss.indexOf("}", pos) + 1);
}

test("Copa detectada por competición, sin limitar por fechas o jornadas", () => {
  const start = html.indexOf("function qgIsCupCompetition(comp){");
  assert.ok(start >= 0);
  const end = html.indexOf("\n}", start);
  const detector = html.slice(start, end);
  assert.match(detector, /competition_id/);
  assert.match(detector, /copa del rey/i);
  assert.doesNotMatch(detector, /kickoff|draw_date|Date\(|20\d\d|selectedJourney/i);
});

test("Todas las tarjetas de Copa usan la misma disposición independiente del estado", () => {
  assert.ok(playCard.length > 200);
  assert.ok(playCard.includes('class="qg-match-card \${qgIsCupCompetition(m)?"is-cup":""}'));
  assert.ok(playCard.includes('class="qg-card-fixture \${qgIsCupCompetition(m)?"qg-cup-header-fixture":""}'));
  assert.equal((playCard.match(/<div class="qg-card-team">/g) || []).length, 2);
  assert.equal((playCard.match(/<div class="qg-goal-team">/g) || []).length, 2);
});

test("SELAE/JUGADO no comparten la columna del logo de la competición", () => {
  assert.ok(playCard.includes('qgIsCupCompetition(m)?"":qgExceptionBadgeHtml(m)'));
  assert.ok(playCard.includes('qgIsCupCompetition(m)&&qgExceptionBadgeHtml(m)'));
  assert.ok(playCard.includes('class="qg-cup-resolution-row"'));
  assert.match(rule(".qg-match-card.is-cup>.qg-cup-resolution-row"), /display:flex!important/);
});

test("La cabecera tiene columnas independientes de competición, equipos y resultado", () => {
  assert.match(rule(".qg-match-card.is-cup .qg-card-head>.qg-index-competition"), /grid-column:1!important/);
  assert.match(rule(".qg-match-card.is-cup .qg-card-head>.qg-cup-header-fixture"), /grid-column:2!important/);
  assert.match(rule(".qg-match-card.is-cup .qg-card-head>.qg-live-header-score"), /grid-column:3!important/);
  assert.match(rule(".qg-match-card.is-cup .qg-card-head>.qg-index-competition"), /flex-wrap:nowrap!important/);
  assert.match(protectedCss, /@media\s*\(max-width:430px\)/);
  assert.match(protectedCss, /grid-template-columns:34px minmax\(0,1fr\) max-content!important/);
});

test("Escudos dobles como antes, posiciones de liga solo arriba", () => {
  assert.ok(playCard.includes('teamHtml(m.home,m.home_logo_url,m.home_position,m)}'));
  assert.ok(playCard.includes('teamHtml(m.away,m.away_logo_url,m.away_position,m)}'));
  assert.ok(playCard.includes('teamHtml(m.home,m.home_logo_url,m.home_position,m,false)}'));
  assert.ok(playCard.includes('teamHtml(m.away,m.away_logo_url,m.away_position,m,false)}'));
  const positionFunc = html.slice(html.indexOf("function qgPositionForMatch("), html.indexOf("\n}", html.indexOf("function qgPositionForMatch(")) + 2);
  assert.match(positionFunc, /qgIsCupCompetition\(m\)\?null:position/);
});

test("Hoja de Copa se carga la última y está incluida en la caché offline", () => {
  const stylesheets = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)].map(x => x[0]);
  assert.match(stylesheets.at(-1), /qg-copa-layout\.css\?v=1/);
  assert.match(stylesheets.at(-2), /styles\.css\?v=230/);
  assert.ok(worker.includes('"qg-copa-layout.css?v=1"'));
  assert.ok(worker.includes('"styles.css?v=230"'));
  assert.ok(!baseCss.includes("Quinigol Copa v273:"));
  assert.ok(protectedCss.includes("Quinigol Copa v273:"));
});
