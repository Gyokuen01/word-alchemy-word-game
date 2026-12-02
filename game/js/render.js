/* Word Alchemy — UI: screens, flasks, tiles, keyboard, demo shot states.
   Reads state from AlchemyGame; owns every DOM write. */

(function () {
  "use strict";

  var G = window.AlchemyGame;
  var state = null;
  var timerId = null;
  var locked = false;

  function $(id) { return document.getElementById(id); }

  var KEY_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

  function showScreen(name) {
    ["screenStart", "screenPlay", "screenEnd"].forEach(function (id) {
      $(id).classList.toggle("hidden", id !== "screen" + name);
    });
  }

  function buildKeyboard() {
    var board = $("keyboard");
    board.innerHTML = "";
    KEY_ROWS.forEach(function (row, rowIndex) {
      var div = document.createElement("div");
      div.className = "key-row";
      if (rowIndex === 2) {
        var back = document.createElement("button");
        back.className = "key wide";
        back.textContent = "⌫";
        back.addEventListener("click", function () { eraseLetter(); });
        div.appendChild(back);
      }
      row.split("").forEach(function (letter) {
        var key = document.createElement("button");
        key.className = "key";
        key.textContent = letter;
        key.addEventListener("click", function () { typeLetter(letter); });
        div.appendChild(key);
      });
      if (rowIndex === 2) {
        var enter = document.createElement("button");
        enter.className = "key wide";
        enter.textContent = "ENTER";
        enter.addEventListener("click", function () { brewGuess(); });
        div.appendChild(enter);
      }
      board.appendChild(div);
    });
  }

  function typeLetter(letter) {
    if (locked || !state || state.over) return;
    var input = $("guessInput");
    var round = G.currentRound(state);
    if (input.value.length < round.answer.length) input.value += letter;
    input.focus();
  }

  function eraseLetter() {
    var input = $("guessInput");
    input.value = input.value.slice(0, -1);
    input.focus();
  }

  function renderTop() {
    $("roundLabel").textContent = state.over
      ? state.rounds.length + "/" + state.rounds.length
      : (state.roundIndex + 1) + "/" + state.rounds.length;
    $("scoreLabel").textContent = String(state.score);
    $("timeLabel").textContent = G.formatTime(G.elapsedSeconds(state));
  }

  function renderRound() {
    var round = G.currentRound(state);
    var badge = $("roundKind");
    badge.textContent = round.kind === "fuse" ? "⚗️ FUSE" : "🔀 SPLIT";
    badge.classList.toggle("split", round.kind === "split");
    $("roundClue").textContent = round.clue;
    $("triesLeft").textContent = "❤️ " + G.triesLeft(state) + " " +
      (G.triesLeft(state) === 1 ? "try" : "tries") + " left";

    if (round.kind === "fuse") {
      $("flaskALabel").textContent = "Word A";
      $("flaskA").textContent = round.a;
      $("flaskOp").textContent = "+";
      $("flaskBLabel").textContent = "Word B";
      $("flaskB").textContent = round.b;
      $("flaskAnswer").textContent = "?".repeat(round.answer.length);
    } else {
      $("flaskALabel").textContent = "Fused word";
      $("flaskA").textContent = round.a;
      $("flaskOp").textContent = "−";
      $("flaskBLabel").textContent = "Known part";
      $("flaskB").textContent = round.b;
      $("flaskAnswer").textContent = "?".repeat(round.answer.length);
    }
    $("guessInput").maxLength = round.answer.length;
    $("guessInput").placeholder = round.answer.length + " LETTERS…";
    renderGuesses();
    setMessage("", "info");
    $("btnHint").disabled = false;
    $("btnGiveUp").disabled = false;
  }

  function renderGuesses() {
    var box = $("guessRows");
    box.innerHTML = "";
    var round = G.currentRound(state);
    state.guesses.forEach(function (guess, gi) {
      var marks = G.scoreGuess(guess, round.answer);
      box.appendChild(tileRow(guess, marks, null));
    });
    /* Hint row: revealed letters shown in blue, the rest as dots. */
    if (state.hintsRevealed.length > 0) {
      var letters = [];
      for (var i = 0; i < round.answer.length; i++) {
        letters.push(state.hintsRevealed.indexOf(i) !== -1 ? round.answer[i] : "·");
      }
      box.appendChild(tileRow(letters.join(""), null, state.hintsRevealed));
    }
    /* Empty slots for tries still open, so the player sees the runway. */
    var shown = state.guesses.length + (state.hintsRevealed.length > 0 ? 1 : 0);
    for (var r = shown; r < G.TRIES_PER_ROUND; r++) {
      box.appendChild(tileRow(" ".repeat(round.answer.length), null, null));
    }
  }

  function tileRow(text, marks, revealed) {
    var row = document.createElement("div");
    row.className = "guess-row";
    text.split("").forEach(function (ch, i) {
      var tile = document.createElement("div");
      tile.className = "tile";
      if (marks) tile.classList.add(marks[i]);
      else if (revealed && revealed.indexOf(i) !== -1) tile.classList.add("revealed");
      tile.textContent = ch === " " || ch === "·" ? "" : ch;
      if (ch === "·") tile.textContent = "·";
      row.appendChild(tile);
    });
    return row;
  }

  function setMessage(text, kind) {
    var el = $("message");
    el.textContent = text;
    el.className = "message " + (kind || "info");
  }

  function brewGuess() {
    if (locked || !state || state.over) return;
    var input = $("guessInput");
    var result = G.submitGuess(state, input.value);
    input.value = "";
    if (!result.ok) {
      setMessage(result.message, "bad");
      input.focus();
      return;
    }
    renderGuesses();
    renderTop();
    setMessage(result.message, result.kind === "win" ? "ok" : "bad");
    if (result.solved || G.triesLeft(state) <= 0) {
      locked = true;
      $("btnHint").disabled = true;
      $("btnGiveUp").disabled = true;
      setTimeout(function () {
        locked = false;
        if (!G.nextRound(state)) { finishGame(); return; }
        renderTop();
        renderRound();
        $("guessInput").focus();
      }, 1900);
    } else {
      input.focus();
    }
  }

  function hint() {
    if (locked || !state || state.over) return;
    var found = G.useHint(state);
    if (!found) { setMessage("Every letter is already revealed.", "info"); return; }
    renderGuesses();
    renderTop();
    setMessage("💡 Letter " + (found.position + 1) + " is “" + found.letter +
      "” (−" + 15 + " points from this round).", "info");
    $("guessInput").focus();
  }

  function giveUp() {
    if (locked || !state || state.over) return;
    var answer = G.giveUpRound(state);
    setMessage("The answer was " + answer + ". On to the next flask!", "bad");
    renderGuesses();
    locked = true;
    setTimeout(function () {
      locked = false;
      if (!G.nextRound(state)) { finishGame(); return; }
      renderTop();
      renderRound();
      $("guessInput").focus();
    }, 1900);
  }

  function finishGame() {
    clearInterval(timerId);
    timerId = null;
    renderTop();
    $("endRank").textContent = G.rankTitle(state.score, state.perfect);
    $("endScore").textContent = String(state.score);
    $("endCorrect").textContent = state.correct + "/" + state.rounds.length;
    $("endTime").textContent = G.formatTime(G.elapsedSeconds(state));
    $("endPerfect").textContent = String(state.perfect);
    var list = $("endList");
    list.innerHTML = "";
    state.history.forEach(function (h, i) {
      var line = document.createElement("div");
      var fused = h.round.kind === "fuse"
        ? h.round.a + " + " + h.round.b + " = " + h.round.answer
        : h.round.a + " − " + h.round.b + " = " + h.round.answer;
      line.innerHTML = "<span class=\"" + (h.solved ? "hit" : "miss") + "\">" +
        (h.solved ? "✓" : "✗") + "</span> Round " + (i + 1) + ": " + fused +
        (h.solved ? " · +" + h.points : " · unsolved");
      list.appendChild(line);
    });
    showScreen("End");
  }

  function startGame() {
    state = G.newGame(window.ALCHEMY_DECK);
    showScreen("Play");
    buildKeyboard();
    renderTop();
    renderRound();
    clearInterval(timerId);
    timerId = setInterval(renderTop, 1000);
    $("guessInput").value = "";
    $("guessInput").focus();
  }

  /* Demo states for screenshots: ?shot=start | play | end renders a fixed,
     readable state of the same app (no fake data beyond the game's own deck). */
  function applyShot() {
    var shot = new URLSearchParams(window.location.search).get("shot");
    if (!shot) return;
    if (shot === "start") { showScreen("Start"); return; }
    if (shot === "play") {
      state = G.newGame(window.ALCHEMY_DECK);
      /* Fixed deck order so the shot is stable: SMOG round first, 8 rounds total. */
      state.rounds = window.ALCHEMY_DECK.filter(function (r) { return r.answer === "SMOG"; })
        .concat(window.ALCHEMY_DECK.filter(function (r) { return r.answer !== "SMOG"; }))
        .slice(0, 8);
      state.roundIndex = 0;
      buildKeyboard();
      showScreen("Play");
      /* A mid-round moment: one wrong guess with visible tile feedback. */
      G.submitGuess(state, "SOMG");
      renderTop();
      renderRound();
      $("guessInput").value = "SMO";
      setMessage("Not quite — 2 letters in the right spot. 2 tries left.", "bad");
      return;
    }
    if (shot === "end") {
      state = G.newGame(window.ALCHEMY_DECK);
      state.score = 615;
      state.correct = 7;
      state.perfect = 4;
      state.over = true;
      state.startedAt = Date.now() - 214000;
      state.finishedAt = Date.now();
      state.history = state.rounds.slice(0, 8).map(function (r, i) {
        return { round: r, solved: i < 7, points: i < 7 ? 85 : 0, tries: 1 };
      });
      finishGame();
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("btnStart").addEventListener("click", startGame);
    $("btnAgain").addEventListener("click", startGame);
    $("btnBrew").addEventListener("click", brewGuess);
    $("btnHint").addEventListener("click", hint);
    $("btnGiveUp").addEventListener("click", giveUp);
    $("guessInput").addEventListener("keydown", function (event) {
      if (event.key === "Enter") { event.preventDefault(); brewGuess(); }
    });
    $("guessInput").addEventListener("input", function () {
      $("guessInput").value = $("guessInput").value.toUpperCase().replace(/[^A-Z]/g, "");
    });
    applyShot();
  });
})();
