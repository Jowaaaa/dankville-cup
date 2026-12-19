import { LiveMatch, LiveTurn, Match, Player, Standing, Tournament } from "@/types/tournament";

export function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createMatches(players: Player[], phase: Match["phase"]): Match[] {
  const matches: Match[] = [];
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      matches.push({
        id: makeId("match"),
        playerOneId: players[i].id,
        playerTwoId: players[j].id,
        playerOneScore: null,
        playerTwoScore: null,
        phase,
      });
    }
  }
  return matches;
}

export function createLiveMatch(matchId: string, matchIndex = 0, startingPlayer?: "one" | "two"): LiveMatch {
  const starter = startingPlayer ?? (matchIndex % 2 === 0 ? "one" : "two");
  return { matchId, legNumber: 1, legsWonOne: 0, legsWonTwo: 0, playerOneRemaining: 501, playerTwoRemaining: 501, currentPlayer: starter, matchStarter: starter, legStarter: starter, history: [] };
}

export function applyTurn(live: LiveMatch, score: number): LiveMatch {
  const player = live.currentPlayer;
  const before = player === "one" ? live.playerOneRemaining : live.playerTwoRemaining;
  const bust = score > before || before - score === 1;
  const after = bust ? before : before - score;
  const turn: LiveTurn = { player, score, before, after, bust };
  const history = [...live.history, turn];
  if (after === 0) {
    const legsWonOne = live.legsWonOne + (player === "one" ? 1 : 0);
    const legsWonTwo = live.legsWonTwo + (player === "two" ? 1 : 0);
    const nextStarter = live.legStarter === "one" ? "two" : "one";
    return { ...live, history, legsWonOne, legsWonTwo, legNumber: live.legNumber + 1, playerOneRemaining: 501, playerTwoRemaining: 501, currentPlayer: nextStarter, legStarter: nextStarter };
  }
  return { ...live, history, ...(player === "one" ? { playerOneRemaining: after } : { playerTwoRemaining: after }), currentPlayer: player === "one" ? "two" : "one" };
}

export function undoTurn(live: LiveMatch): LiveMatch {
  const history = live.history.slice(0, -1);
  if (!history.length) return createLiveMatch(live.matchId, live.matchStarter === "one" ? 0 : 1);
  let rebuilt = createLiveMatch(live.matchId, live.matchStarter === "one" ? 0 : 1);
  for (const turn of history) rebuilt = applyTurn(rebuilt, turn.score);
  return rebuilt;
}

export function liveMatchWinner(live: LiveMatch, bestOf: number) {
  const needed = Math.ceil(bestOf / 2);
  if (live.legsWonOne >= needed) return "one";
  if (live.legsWonTwo >= needed) return "two";
  return null;
}

export function standings(tournament: Tournament): Standing[] {
  const table = new Map<string, Standing>();
  tournament.players.forEach((player) => table.set(player.id, { ...player, played: 0, wins: 0, losses: 0, points: 0, legsFor: 0, legsAgainst: 0, legDifference: 0 }));

  tournament.roundRobinMatches.forEach((match) => {
    if (match.playerOneScore === null || match.playerTwoScore === null) return;
    const one = table.get(match.playerOneId)!;
    const two = table.get(match.playerTwoId)!;
    one.played += 1; two.played += 1;
    one.legsFor += match.playerOneScore; one.legsAgainst += match.playerTwoScore;
    two.legsFor += match.playerTwoScore; two.legsAgainst += match.playerOneScore;
    if (match.playerOneScore > match.playerTwoScore) { one.wins += 1; one.points += 2; two.losses += 1; }
    else { two.wins += 1; two.points += 2; one.losses += 1; }
  });

  const result = [...table.values()].map((player) => ({ ...player, legDifference: player.legsFor - player.legsAgainst }));
  const headToHead = (first: Standing, second: Standing) => {
    const match = tournament.roundRobinMatches.find((candidate) =>
      candidate.playerOneScore !== null && candidate.playerTwoScore !== null &&
      ((candidate.playerOneId === first.id && candidate.playerTwoId === second.id) ||
        (candidate.playerOneId === second.id && candidate.playerTwoId === first.id)));
    if (!match) return 0;
    const firstWon = match.playerOneId === first.id
      ? match.playerOneScore! > match.playerTwoScore!
      : match.playerTwoScore! > match.playerOneScore!;
    return firstWon ? -1 : 1;
  };

  return result.sort((a, b) => b.points - a.points || b.legDifference - a.legDifference || b.legsFor - a.legsFor || headToHead(a, b) || a.name.localeCompare(b.name));
}

export function allRoundRobinComplete(tournament: Tournament) {
  return tournament.roundRobinMatches.every((match) => match.playerOneScore !== null && match.playerTwoScore !== null);
}

export function advanceToKnockout(tournament: Tournament): Tournament {
  const top = standings(tournament).slice(0, 4);
  const makeMatch = (one: Player, two: Player, phase: Match["phase"]): Match => ({ id: makeId("match"), playerOneId: one.id, playerTwoId: two.id, playerOneScore: null, playerTwoScore: null, phase });
  return { ...tournament, phase: "knockout", semiFinals: [makeMatch(top[0], top[3], "semi-final"), makeMatch(top[1], top[2], "semi-final")] };
}

export function winnerOf(match: Match) {
  if (match.playerOneScore === null || match.playerTwoScore === null || match.playerOneScore === match.playerTwoScore) return null;
  return match.playerOneScore > match.playerTwoScore ? match.playerOneId : match.playerTwoId;
}

export function createFinal(tournament: Tournament): Tournament {
  const first = winnerOf(tournament.semiFinals[0]);
  const second = winnerOf(tournament.semiFinals[1]);
  if (!first || !second) return tournament;
  return { ...tournament, final: { id: makeId("match"), playerOneId: first, playerTwoId: second, playerOneScore: null, playerTwoScore: null, phase: "final" } };
}

export function playerName(tournament: Tournament, id: string) {
  return tournament.players.find((player) => player.id === id)?.name ?? "Unknown player";
}
