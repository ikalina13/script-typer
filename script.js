// ------- ELEMENT BUTTCHEEKS GRABBER --------

const $ = (id) => document.getElementById(id);
const pageEl = $("page"), textEl = $("text"), hintEl = $("hint");
const endDialog = $("endDialog");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// --------- SETTINGS ------------------------

const ROWS_PER_PAGE = 52;

// -------------- How mnay characters fit on the row 

const WIDTH = { action: 60, scene: 60, transition: 60, blank: 60, character: 38, dialogue: 35, paren:25 };

// ----------- GAME STATE---------------------------------

let script = "", title = "";
let lines = [];
let pages = [];
let pageIndex = 0;
let pos = 0;
let status = null;
let correctCount = 0;
let mistakes = 0;
let totalkeys = 0;
let elapsedMs = 0, startedAt = null, timerId = null;
let paused = false;
let spans = [];
let currentLineEl = null;
let saveTimer= null;
let playing = false;

//--------------------- Cleaner ------------

function cleanScript(raw) {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "--")
    .replace(/\u2026/g, "...")
    .replace(/[\t\u00A0]/g, " ")
    .split("\n")
    .map((line) => line.replace(/ +/g, " ").trim()) 
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

//--------------------------- splits into lines and tag each one -------------------

const isUpper = (t) => /[A-Z]/.test(t) && t == t. toUpperCase();

function splitLines(text) {
  return raw.map((t, i) => {
    const end = start + t.length + (i < raw.length - 1 ? 1 : 0); // +1 for the Enter
    const line = { text: t, start, end, type: "action" };
    start = end;
    return line;
  });
}

function tagLines(ls) {
  let inDialogue = false;
  ls.forEach((l, i) => {
    const t = l.text, prev = ls[i - 1], next = ls[i + 1];
    if (!t) { l.type = "blank"; inDialogue = false; }
    else if (/^(INT|EXT|I\/E|INT\.\/EXT)[.\s/]/.test(t)) { l.type = "scene"; inDialogue = false; }
    else if (isUpper(t) && /(TO:|FADE OUT[.:]?|FADE TO BLACK\.?|INTERCUT WITH:)$/.test(t)) { l.type = "transition"; inDialogue = false; }
    else if (inDialogue) l.type = /^\(.*\)$/.test(t) ? "paren" : "dialogue";
    else if (isUpper(t) && t.length <= 38 && (!prev || !prev.text) && next && next.text && !/:$/.test(t)) {
      l.type = "character";
      inDialogue = true;
    }
    else l.type = "action";
  });
}

// ----------------------------- Groups Lines into pages -------------------

const rowsOf = (l) => Math.max(1, Math.ceil(l.text.length / WIDTH[l.type]));

function makePages(ls) {
  const result = [];
  const add = (a, b) => result.push({first: a, last: b, start: ls[a].start, end: ls[b].end});
  let first = 0, rows = 0;
  for (let i = 0; i < ls.length; i++) {
    const r = rowsOf(ls[i]);
    if (rows + r > ROWS_PER_PAGE && i > first) {
      let cut = i;

      // dont leave a character alone at the bottom of the paper
      if (ls[cut - 1].type === "character" && cut - 1 > first) cut--;
      //dont start a new paper with an empty line 
      else if (ls[cut].type === "blank") cut++;
      add(first, cut - 1);
      first = cut;
      rows = 0;
      for (let j = cut; j < i; j++) rows += rowsOf(ls[j]);
      if (cut > i) continue;

    }
    rows += r;
  }
  if (first < ls.length) add(first, ls.length - 1);
  return result;
}