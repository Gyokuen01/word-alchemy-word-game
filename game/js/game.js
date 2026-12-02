/* Word Alchemy — game logic: rounds, tries, scoring, hints, timer.
   Pure state + rules; render.js owns the DOM. No network, no storage. */

(function () {
  "use strict";

  var ROUNDS_PER_GAME = 8;
  var TRIES_PER_ROUND = 3;
  var POINTS_PERFECT = 100;
  var POINTS_PER_EXTRA_TRY = 25;
  var POINTS_PER_HINT = 15;
  var POINTS_STREAK_BONUS = 10;

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy;
  }

  /* Score one letter of a guess against the answer, Wordle-style:
     "good" right letter right spot, "warm" in the word elsewhere,
     "cold" not in the word. Handles repeated letters fairly. */
  function scoreGuess(guess, answer) {
    var marks = [];
    var left = {};
    var i;
    for (i = 0; i < answer.length; i++) {
      marks.push("cold");
      left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (i = 0; i < guess.length && i < answer.length; i++) {
      if (guess[i] === answer[i]) {
        marks[i] = "good";
        left[guess[i]] -= 1;
      }
    }
    for (i = 0; i < guess.length && i < answer.length; i++) {
      if (marks[i] === "good") continue;
      if ((left[guess[i]] || 0) > 0) {
        marks[i] = "warm";
        left[guess[i]] -= 1;
      }
    }
    return marks;
  }

  function countMarks(marks, kind) {
    var n = 0;
    marks.forEach(function (m) { if (m === kind) n += 1; });
    return n;
  }

  function rankTitle(score, perfect) {
    if (score >= 700) return "🏆 Grand Master Alchemist";
    if (score >= 550) return "🥇 Master Alchemist";
    if (score >= 400) return "🥈 Senior Alchemist";
    if (score >= 250) return "🥉 Journeyman Alchemist";
    if (perfect > 0) return "⚗️ Apprentice Alchemist";
    return "🧪 Lab Assistant — keep brewing!";
  }

  function newGame(deck) {
    var picked = shuffle(deck).slice(0, ROUNDS_PER_GAME);
    return {
      rounds: picked,
      roundIndex: 0,
      score: 0,
      correct: 0,
      perfect: 0,
      streak: 0,
      bestStreak: 0,
      triesUsed: 0,
      hintsUsed: 0,
      hintsRevealed: [],
      guesses: [],
      startedAt: Date.now(),
      finishedAt: null,
      over: false,
      history: [],
    };
  }

  function currentRound(state) {
    return state.rounds[state.roundIndex];
  }

  function triesLeft(state) {
    return TRIES_PER_ROUND - state.triesUsed;
  }

  function roundPoints(state) {
    var base = POINTS_PERFECT
      - POINTS_PER_EXTRA_TRY * state.triesUsed
      - POINTS_PER_HINT * state.hintsUsed;
    var streakBonus = state.streak > 0 ? POINTS_STREAK_BONUS * state.streak : 0;
    return Math.max(10, base + streakBonus);
  }

  function cleanGuess(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z]/g, "");
  }

  /* One guess. Returns { ok, marks, solved, message, kind }.
     kind: "win" | "wrong" | "invalid" | "done" */
  function submitGuess(state, rawGuess) {
    if (state.over) return { ok: false, kind: "done", message: "The game is over." };
    var guess = cleanGuess(rawGuess);
    var round = currentRound(state);
    if (!guess) return { ok: false, kind: "invalid", message: "Type a word first!" };
    if (guess.length !== round.answer.length) {
      return { ok: false, kind: "invalid",
        message: "The answer has " + round.answer.length + " letters — yours has " + guess.length + "." };
    }
    if (state.guesses.indexOf(guess) !== -1) {
      return { ok: false, kind: "invalid", message: "You already tried " + guess + "." };
    }
    var marks = scoreGuess(guess, round.answer);
    state.guesses.push(guess);
    state.triesUsed += 1;

    if (guess === round.answer) {
      var pts = roundPoints(state);
      state.score += pts;
      state.correct += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
      if (state.triesUsed === 1 && state.hintsUsed === 0) state.perfect += 1;
      state.history.push({ round: round, solved: true, points: pts, tries: state.triesUsed });
      var bonusNote = state.streak > 1 ? " (streak ×" + state.streak + ")" : "";
      return { ok: true, kind: "win", marks: marks, solved: true,
        message: "✨ " + guess + " — fused! +" + pts + " points" + bonusNote + "." };
    }
    if (triesLeft(state) <= 0) {
      state.streak = 0;
      state.history.push({ round: round, solved: false, points: 0, tries: state.triesUsed });
      return { ok: true, kind: "wrong", marks: marks, solved: false,
        message: "Out of tries — it was " + round.answer + "." };
    }
    var good = countMarks(marks, "good");
    var warm = countMarks(marks, "warm");
    return { ok: true, kind: "wrong", marks: marks, solved: false,
      message: "Not quite — " + good + " green, " + warm + " amber. " +
        triesLeft(state) + " " + (triesLeft(state) === 1 ? "try" : "tries") + " left." };
  }

  /* Reveal the next unrevealed letter of the answer. Costs points. */
  function useHint(state) {
    if (state.over) return null;
    var round = currentRound(state);
    var hidden = [];
    for (var i = 0; i < round.answer.length; i++) {
      if (state.hintsRevealed.indexOf(i) === -1) hidden.push(i);
    }
    if (hidden.length === 0) return null;
    var pos = hidden[Math.floor(Math.random() * hidden.length)];
    state.hintsRevealed.push(pos);
    state.hintsUsed += 1;
    return { position: pos, letter: round.answer[pos] };
  }

  function giveUpRound(state) {
    var round = currentRound(state);
    state.streak = 0;
    state.history.push({ round: round, solved: false, points: 0, tries: state.triesUsed });
    return round.answer;
  }

  function nextRound(state) {
    state.roundIndex += 1;
    state.triesUsed = 0;
    state.hintsUsed = 0;
    state.hintsRevealed = [];
    state.guesses = [];
    if (state.roundIndex >= state.rounds.length) {
      state.over = true;
      state.finishedAt = Date.now();
    }
    return !state.over;
  }

  function elapsedSeconds(state) {
    var end = state.finishedAt || Date.now();
    return Math.floor((end - state.startedAt) / 1000);
  }

  function formatTime(totalSeconds) {
    var m = Math.floor(totalSeconds / 60);
    var s = totalSeconds % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  window.AlchemyGame = {
    ROUNDS_PER_GAME: ROUNDS_PER_GAME,
    TRIES_PER_ROUND: TRIES_PER_ROUND,
    newGame: newGame,
    currentRound: currentRound,
    triesLeft: triesLeft,
    roundPoints: roundPoints,
    submitGuess: submitGuess,
    useHint: useHint,
    giveUpRound: giveUpRound,
    nextRound: nextRound,
    elapsedSeconds: elapsedSeconds,
    formatTime: formatTime,
    rankTitle: rankTitle,
    scoreGuess: scoreGuess,
  };
})();
