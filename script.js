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
let totalKeys = 0;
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
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

//--------------------------- splits into lines and tag each one -------------------

const isUpper = (t) => /[A-Z]/.test(t) && t == t. toUpperCase();

function splitLines(text) {
  const raw = text.split("\n");
  let start = 0;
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

// ---------------------- Draws the current page ---------------------

function renderPage() {
  const pg = pages[pageIndex];
  textEl.innerHTML = "";
  spans = [];
  currentLineEl = null;
  const frag = document.createDocumentFragment();

  for (let li = pg.first; li <= pg.last; li++) {
    const l = lines[li];
    const div = document.createElement("div");
    div.className = "line " + l.type;
    for (let i = l.start; i < l.end; i++) {

      const span = document.createElement("span");
      if (script[i] === "\n") {span.textContent = "↵"; span.className = "enter";}  
      else span.textContent = script[i];

      if (status[i] === 1) span.classList.add("correct");
      else if   (status[i] === 2) span.classList.add("wrong");  
      div.appendChild(span);
      spans.push(span);

    
    }
    frag.appendChild(div);

    }
    textEl.appendChild(frag);
    
    // real scripts font numbah page 1 😎
    $("pageNum").textContent = pageIndex ? `${pageIndex + 1}.` : "";
    $("scriptTitle").textContent = title;
    markCurrent();
    updateStats();

    }

    function markCurrent() {
      textEl.querySelector(".current")?.classList.remove("current");
      const s = spans[pos - pages[pageIndex].start];
      if (!s) return;
      s.classList.add("current");

      // only scroll when you move to a new line 
      if (s.parentElement !== currentLineEl) {
        currentLineEl = s.parentElement;
        s.scrollIntoView({block: "center", behavior: reduceMotion ? "auto" : "smooth"});
      }
    }

    // ------------------------------- timer ------------------------

    const getTime = () => elapsedMs + (startedAt ? Date.now() - startedAt : 0);

    function startTimer() {
      if (startedAt || paused) return;
      startedAt = Date.now();
      timerId = setInterval(updateStats, 250);
      hintEl.textContent = " press ESC bozo to pause.";

    }

    function stopTimer() {
      if (!startedAt) return;
      elapsedMs = getTime();
      startedAt = null;
      clearInterval(timerId);

    }

    function formatTimer(ms) {
      const s = Math.floor(ms / 1000);
       const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
    }

    // ------------------ stats --------------------------

    function calcStats() {
      const minutes = getTime() / 60000;
      return {
        time: formatTimer(getTime()),
        wpm: minutes > 0 ? Math.round(correctCount / 5 / minutes) : 0,
        accuracy: totalKeys ? Math.max(0, Math.round(((totalKeys - mistakes) / totalKeys) * 100)) : 100,
      };

    }
    
    function updateStats() {
  const st = calcStats();
  $("time").textContent = st.time;
  $("wpm").textContent = st.wpm;
  $("accuracy").textContent = st.accuracy + "%";
  $("mistakes").textContent = mistakes;
  $("pageLabel").textContent = `Page ${pageIndex + 1} of ${pages.length}`;
  const pct = script.length ? Math.floor((pos / script.length) * 100) : 0;
  $("progressFill").style.width = pct + "%";
  $("percentLabel").textContent = `${pct}% of the script`;
}

//----------- key press ----------------------

document.addEventListener("keydown", (e) => {
  if (!playing || document.querySelector("dialog[open]")) return;
  if (e.target.closest?.("button, input, textarea")) return;

  if (e.key === "Escape") return togglePause();
  if (paused || e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === "Backspace") {
    e.preventDefault();
    if (pos > pages[pageIndex].start) {   // cantt go back past the top of the page
      pos--;
      if (status[pos] === 1) correctCount--;
      status[pos] = 0;                     // the mistake stays counted
      spans[pos - pages[pageIndex].start].classList.remove("correct", "wrong");
      markCurrent();
      updateStats();
    }
    return;
  }

  let typed = null;
  if (e.key === "Enter") typed = "\n";
  else if (e.key.length === 1) typed = e.key;  // letters, numbers, symbols, space
  if (typed === null) return;
  e.preventDefault();

  startTimer();
  totalKeys++;
  const span = spans[pos - pages[pageIndex].start];
  if (typed === script[pos]) {
    status[pos] = 1;
    correctCount++;
    span.classList.add("correct");
  } else {
    status[pos] = 2;
    mistakes++;
    span.classList.add("wrong");
  }
  pos++;

  if (pos >= pages[pageIndex].end) {
    if (pageIndex === pages.length - 1) return finishScript();
    pageIndex++;
    renderPage();
  } else {
    markCurrent();
  }
  updateStats();
  scheduleSave();
});

// ---------------- pause and finish ------------------

function togglePause() {
  if (!playing) return;
  paused = !paused;
  pageEl.classList.toggle("paused", paused);
  $("pauseBtn").textContent = paused ? "Resume" : "Pause";
  if (paused) {

    stopTimer();
    hintEl.textContent = "Paused. press esc to keep going big boi.";

  } else {
    hintEl.textContent = " keep typing to restart the timer.";
    pageEl.focus();

  }
  saveNow();
}

function finishScript() {
  playing = false;
  stopTimer();
  updateStats();
  const st = calcStats();
  $("rTitle").textContent = title;
  $("rPages").textContent = pages.length;
  $("rTime").textContent = st.time;
  $("rWpm").textContent = `${st.wpm} words per minute`;
  $("rAcc").textContent = st.accuracy + "%";
  $("rMistakes").textContent = mistakes;
  try { localStorage.removeItem("scriptTyperSave"); } catch (err) {}
  endDialog.showModal();
}

//----------------------- save and restore -----------------

const SAVE_KEY = "scriptTyperSave";
const scriptId = () => `${title}|${script.length}`;

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1500);

}

function saveNow() {
  if (!playing) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      id: scriptId(), pos, mistakes, totalKeys,
      elapsedMs: getTime(),
      status: Array.from(status.subarray(0, pos)).join(""),
    }));
  } catch (err) { /* storage blocked or full: the game still works */ }
}

function restoreSave() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!data || data.id !== scriptId() || !data.pos) return false;
    pos = data.pos;
    mistakes = data.mistakes;
    totalKeys = data.totalKeys;
    elapsedMs = data.elapsedMs;
    for (let i = 0; i < data.status.length; i++) {
      status[i] = Number(data.status[i]);
      if (status[i] === 1) correctCount++;
    }
    pageIndex = Math.max(0, pages.findIndex((p) => pos >= p.start && pos < p.end));
    return true;
  } catch (err) { return false; }
}

// ----------  Set up the script and reset everything ----------
function setupScript() {
  script = cleanScript(SCRIPT_TEXT);
  title = SCRIPT_TITLE;
  lines = splitLines(script);
  tagLines(lines);
  pages = makePages(lines);
}
function resetProgress() {
  stopTimer();
  status = new Uint8Array(script.length);
  pageIndex = 0; pos = 0; correctCount = 0; mistakes = 0; totalKeys = 0; elapsedMs = 0;
  paused = false;
  pageEl.classList.remove("paused");
  $("pauseBtn").textContent = "Pause";
}

// Press Play: hide the title page and show the script
function play() {
  playing = true;
  pageEl.classList.remove("on-title");
  $("pauseBtn").disabled = false;
  $("restartBtn").disabled = false;
  renderPage();
  hintEl.textContent = pos ? "Welcome back. You're where you left off." : "Start typing. The timer starts on your first key.";
  pageEl.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

// Restart: back to the first letter, timer and mistakes reset
function restart() {
  resetProgress();
  try { localStorage.removeItem(SAVE_KEY); } catch (err) {}
  play();
}

// ----------  Buttons ----------
$("playBtn").onclick = play;
$("restartBtn").onclick = restart;
$("pauseBtn").onclick = togglePause;
$("againBtn").onclick = () => { endDialog.close(); restart(); };

pageEl.onclick = () => playing && pageEl.focus({ preventScroll: true });
pageEl.addEventListener("blur", () => {
  if (playing && !paused) hintEl.textContent = "Click the page to keep typing.";
});
pageEl.addEventListener("focus", () => {
  if (playing && !paused) hintEl.textContent = startedAt ? "Press Esc to pause." : "Start typing. The timer starts on your first key.";
});
window.addEventListener("beforeunload", saveNow);

// ---------- On page load: show the title page ----------
setupScript();
resetProgress();
const resumed = restoreSave();
$("scriptTitle").textContent = title;
$("tpTitle").textContent = title;
$("tpAuthor").textContent = SCRIPT_AUTHOR;
$("playBtn").textContent = resumed ? "Continue" : "Play";
$("tpNote").textContent = resumed
  ? `You stopped on page ${pageIndex + 1} of ${pages.length}.`
  : "The timer starts on your first key.";
$("pauseBtn").disabled = true;    
$("restartBtn").disabled = !resumed;
pageEl.classList.add("on-title");
updateStats();
hintEl.textContent = resumed ? "Press Continue to pick up where you left off." : "Press Play to start.";
$("playBtn").focus({ preventScroll: true });