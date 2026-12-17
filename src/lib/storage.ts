import { Tournament } from "@/types/tournament";

const KEY = "dankville-cup:tournament";

export function loadTournament(): Tournament | null {
  try { const saved = window.localStorage.getItem(KEY); return saved ? JSON.parse(saved) as Tournament : null; }
  catch { return null; }
}

export function saveTournament(tournament: Tournament) {
  window.localStorage.setItem(KEY, JSON.stringify(tournament));
}

export function clearTournament() { window.localStorage.removeItem(KEY); }
