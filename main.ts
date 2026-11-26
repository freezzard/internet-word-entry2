// The Internet in One Word — entry 2.
//
// Quest: one single word that describes the whole internet, funniest and
// most fitting wins. A comedy-editor judge compares two words at a time and
// weighs five criteria, most important first:
//   1. one word that describes the whole internet
//   2. funny by itself, with no explanation needed
//   3. true about the internet as a whole, not one app, one site, one mood
//   4. surprising, not the first obvious word anyone would reach for
//   5. lands in one beat: spelled right, instantly readable, short
//
// Method: a local paired tournament over six fresh candidates. Every pair
// meets once. A pair is decided by the criteria in judge order: the first
// criterion where the two scores differ decides the bout. A bout tied on
// all five criteria goes to the higher total score. A bout tied on total
// goes to the candidate listed earlier, so the result stays deterministic
// with no clock, no random draw, no network call and no environment read.
// The candidate with the most bout wins is the champion. Ties on wins
// break by total score, then by seed order. Win counts come from the
// tournament itself and are printed per candidate, never assumed.
//
// Scores are checked before the tournament runs: every mark must sit in
// the 1 to 5 range, and the field must hold at least two candidates, so a
// typo in the table fails loudly instead of crowning a broken champion.
//
// Candidate scores, 1 to 5 per criterion, scored before any bout ran:
//   unread       5 4 5 4 5  total 23
//   unanswered   4 4 4 4 4  total 20
//   buffering    4 5 4 3 4  total 20
//   unsubscribed 3 4 3 4 3  total 17
//   refresh      3 2 3 2 4  total 14
//   loading      3 2 4 1 4  total 14
//
// Why unread wins: the whole internet is unread. Inboxes sit unread,
// group chats sit unread, tabs sit unread, notifications sit unread, the
// reading list sits unread. It names the entire internet in one word, it
// lands as a joke with no setup, and it surprises because the obvious
// reach is a loud word about noise or speed while unread points at the
// quiet pile nobody finishes. Six letters, one beat, spelled the way
// every reader already knows. It beats every rival on the first
// criterion alone, 5 against 4 or 3.
//
// The blocklist below holds words already spent by earlier entries or
// ruled out in the brief from the parent session. The champion must pass
// it, must be one lowercase dictionary word, and must fit 1 to 30 letters.
//
// Output: the champion word alone, no trailing newline, written to
// /output/entry.txt as UTF-8 text.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUTPUT_DIR = "/output";
const OUTPUT_FILE = "entry.txt";
const WORD_PATTERN = /^[a-z]{1,30}$/;
const MIN_SCORE = 1;
const MAX_SCORE = 5;
const MIN_CANDIDATES = 2;

// Words already spent by earlier entries or ruled out by the parent brief.
// The champion must not appear here.
const BLOCKLIST: ReadonlyArray<string> = [
  "groupchat",
  "unhinged",
  "feral",
  "unpaid",
  "unserious",
  "incognito",
  "unsourced",
  "unwell",
  "chaos",
  "endless",
  "addictive",
  "doomscrolling",
  "doomscroll",
  "memes",
  "infinite",
  "everything",
  "everyone",
  "distraction",
  "procrastination",
];

// One candidate: its word plus one score per judge criterion, in order.
interface WordCandidate {
  word: string;
  wholeInternet: number;
  funnyAlone: number;
  trueWhole: number;
  surprising: number;
  oneBeat: number;
  note: string;
}

// The six fresh candidates, listed in seed order. Seed order only breaks
// a bout tied on all five criteria and on total score.
const CANDIDATES: ReadonlyArray<WordCandidate> = [
  {
    word: "unread",
    wholeInternet: 5,
    funnyAlone: 4,
    trueWhole: 5,
    surprising: 4,
    oneBeat: 5,
    note: "Every inbox, chat, tab and feed on the internet sits unread.",
  },
  {
    word: "unanswered",
    wholeInternet: 4,
    funnyAlone: 4,
    trueWhole: 4,
    surprising: 4,
    oneBeat: 4,
    note: "Every message sent into the internet waits for an answer.",
  },
  {
    word: "buffering",
    wholeInternet: 4,
    funnyAlone: 5,
    trueWhole: 4,
    surprising: 3,
    oneBeat: 4,
    note: "The universal loading state of video, audio and pages.",
  },
  {
    word: "unsubscribed",
    wholeInternet: 3,
    funnyAlone: 4,
    trueWhole: 3,
    surprising: 4,
    oneBeat: 3,
    note: "The dream state of every inbox, chased and never reached.",
  },
  {
    word: "refresh",
    wholeInternet: 3,
    funnyAlone: 2,
    trueWhole: 3,
    surprising: 2,
    oneBeat: 4,
    note: "The reflex action of every feed reader, repeated all day.",
  },
  {
    word: "loading",
    wholeInternet: 3,
    funnyAlone: 2,
    trueWhole: 4,
    surprising: 1,
    oneBeat: 4,
    note: "The first word on every slow page, too obvious to surprise.",
  },
];

// The five criterion scores of one candidate, in judge order.
function criterionScores(candidate: WordCandidate): Array<number> {
  const scores: Array<number> = [
    candidate.wholeInternet,
    candidate.funnyAlone,
    candidate.trueWhole,
    candidate.surprising,
    candidate.oneBeat,
  ];
  return scores;
}

// Total score across the five criteria.
function totalScore(candidate: WordCandidate): number {
  const scores = criterionScores(candidate);
  let runningTotal = 0;
  for (const singleScore of scores) {
    runningTotal = runningTotal + singleScore;
  }
  return runningTotal;
}

// Confirm every mark in the table sits inside the 1 to 5 range and the
// field holds enough candidates for a real tournament. A bad table stops
// the program with a named message before any bout runs.
function validateTable(
  candidates: ReadonlyArray<WordCandidate>,
): boolean {
  let tableOk = true;
  if (candidates.length < MIN_CANDIDATES) {
    tableOk = false;
  }
  for (const candidate of candidates) {
    const scores = criterionScores(candidate);
    for (const singleScore of scores) {
      if (singleScore < MIN_SCORE) {
        tableOk = false;
      }
      if (singleScore > MAX_SCORE) {
        tableOk = false;
      }
    }
  }
  return tableOk;
}

// Decide one bout between two candidates. The verdict names the winner:
// "first" when the first candidate wins, "second" when the second wins,
// "draw" when the bout stays tied after every tiebreak. Criteria run in
// judge order, so a gap on an early criterion beats any gap later.
function comparePair(
  first: WordCandidate,
  second: WordCandidate,
): string {
  const firstScores = criterionScores(first);
  const secondScores = criterionScores(second);
  let verdict = "draw";
  let decided = false;
  for (let index = 0; index < firstScores.length; index = index + 1) {
    if (decided) {
      break;
    }
    const firstMark = firstScores[index];
    const secondMark = secondScores[index];
    if (firstMark > secondMark) {
      verdict = "first";
      decided = true;
    }
    if (firstMark < secondMark) {
      verdict = "second";
      decided = true;
    }
  }
  if (decided === false) {
    const firstTotal = totalScore(first);
    const secondTotal = totalScore(second);
    if (firstTotal > secondTotal) {
      verdict = "first";
    }
    if (firstTotal < secondTotal) {
      verdict = "second";
    }
  }
  return verdict;
}

// Tournament outcome: the ranking plus the counted bout wins per word.
interface TournamentResult {
  ranked: Array<WordCandidate>;
  winCount: Map<string, number>;
}

// Run the round-robin: every pair meets once, wins are counted from the
// bouts themselves, and the ranking sorts by wins, then by total score,
// then by seed order.
function runTournament(
  candidates: ReadonlyArray<WordCandidate>,
): TournamentResult {
  const winCount = new Map<string, number>();
  for (const candidate of candidates) {
    winCount.set(candidate.word, 0);
  }
  for (let firstIndex = 0; firstIndex < candidates.length; firstIndex = firstIndex + 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < candidates.length; secondIndex = secondIndex + 1) {
      const first = candidates[firstIndex];
      const second = candidates[secondIndex];
      const verdict = comparePair(first, second);
      if (verdict === "first") {
        const currentWins = winCount.get(first.word) as number;
        winCount.set(first.word, currentWins + 1);
      }
      if (verdict === "second") {
        const currentWins = winCount.get(second.word) as number;
        winCount.set(second.word, currentWins + 1);
      }
    }
  }
  const ranked = [...candidates];
  ranked.sort((left, right) => {
    const leftWins = winCount.get(left.word) as number;
    const rightWins = winCount.get(right.word) as number;
    let order = rightWins - leftWins;
    if (order === 0) {
      order = totalScore(right) - totalScore(left);
    }
    if (order === 0) {
      order = candidates.indexOf(left) - candidates.indexOf(right);
    }
    return order;
  });
  const result: TournamentResult = { ranked: ranked, winCount: winCount };
  return result;
}

// Check the champion word against every gate the quest seals: one word,
// lowercase letters only, 1 to 30 characters, not only whitespace, and
// absent from the blocklist of spent words.
function validateWord(word: string): boolean {
  let valid = true;
  if (WORD_PATTERN.test(word) === false) {
    valid = false;
  }
  if (word.trim().length === 0) {
    valid = false;
  }
  if (BLOCKLIST.includes(word)) {
    valid = false;
  }
  return valid;
}

// Write the champion word alone to /output/entry.txt, UTF-8, with no
// trailing newline and no extra text.
function writeEntry(word: string): string {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const targetPath = join(OUTPUT_DIR, OUTPUT_FILE);
  writeFileSync(targetPath, word, { encoding: "utf8" });
  return targetPath;
}

function main(): void {
  const tableOk = validateTable(CANDIDATES);
  if (tableOk === false) {
    const failureMessage = "Candidate score table failed validation.";
    throw new Error(failureMessage);
  }
  const tournament = runTournament(CANDIDATES);
  const ranked = tournament.ranked;
  const winCount = tournament.winCount;
  const championFound = ranked.length > 0;
  if (championFound === false) {
    const failureMessage = "Tournament produced no ranked candidate.";
    throw new Error(failureMessage);
  }
  const champion = ranked[0];
  const championWord = champion.word;
  const championTotal = totalScore(champion);
  const championWins = winCount.get(championWord) as number;
  const wordOk = validateWord(championWord);
  if (wordOk === false) {
    const failureMessage = "Champion word failed validation: " + championWord;
    throw new Error(failureMessage);
  }
  const targetPath = writeEntry(championWord);
  console.log("Tournament champion: " + championWord);
  console.log("Champion total score: " + String(championTotal));
  console.log("Champion bout wins: " + String(championWins));
  console.log("Champion note: " + champion.note);
  console.log("Wrote entry to: " + targetPath);
  for (const placed of ranked) {
    const placedWins = winCount.get(placed.word) as number;
    console.log(
      "Placed: " + placed.word +
      " wins " + String(placedWins) +
      " total " + String(totalScore(placed)),
    );
  }
}

main();
