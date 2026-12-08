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


