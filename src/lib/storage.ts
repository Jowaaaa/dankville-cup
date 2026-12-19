import { Tournament } from "@/types/tournament";

const KEY = "dankville-cup:tournament";

export function loadTournament(): Tournament | null {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (!saved) return null;
    const tournament = JSON.parse(saved) as Tournament;
    return { ...tournament, activeMatchIds: tournament.activeMatchIds ?? [null, null], liveMatches: tournament.liveMatches ?? {} };
  }
  catch { return null; }
}

export function saveTournament(tournament: Tournament) {
  window.localStorage.setItem(KEY, JSON.stringify(tournament));
}

export function clearTournament() { window.localStorage.removeItem(KEY); }
