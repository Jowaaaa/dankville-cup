"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { clearTournament, loadTournament, saveTournament } from "@/lib/storage";
import {
  advanceToKnockout,
  allRoundRobinComplete,
  applyTurn,
  createFinal,
  createLiveMatch,
  createMatches,
  liveMatchWinner,
  makeId,
  playerName,
  standings,
  undoTurn,
  winnerOf,
} from "@/lib/tournament";
import { LiveMatch, Match, Player, Tournament } from "@/types/tournament";

const defaultNames = ["", "", "", "", "", ""];

function bestOfOptions() {
  return [3, 5, 7];
}

export default function Home() {
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setTournament(loadTournament());
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (hydrated && tournament) saveTournament(tournament);
  }, [tournament, hydrated]);

  if (!hydrated)
    return (
      <main className="splash">
        <span className="mark">D</span>
        <p>Loading board...</p>
      </main>
    );
  if (!tournament) return <Setup onCreate={setTournament} />;
  return (
    <TournamentBoard tournament={tournament} setTournament={setTournament} />
  );
}

function Setup({ onCreate }: { onCreate: (tournament: Tournament) => void }) {
  const [name, setName] = useState("DANKVILLE CUP");
  const [players, setPlayers] = useState(defaultNames);
  const [roundRobinBestOf, setRoundRobinBestOf] = useState(3);
  const [knockoutBestOf, setKnockoutBestOf] = useState(3);
  const filled = players.map((player) => player.trim()).filter(Boolean);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (filled.length < 4) return;
    const playerList: Player[] = filled.map((player) => ({
      id: makeId("player"),
      name: player,
    }));
    onCreate({
      id: makeId("tournament"),
      name: name.trim() || "DANKVILLE CUP",
      players: playerList,
      phase: "round-robin",
      roundRobinBestOf,
      knockoutBestOf,
      roundRobinMatches: createMatches(playerList, "round-robin"),
      semiFinals: [],
      final: null,
      activeMatchIds: [null, null],
      liveMatches: {},
      createdAt: new Date().toISOString(),
    });
  }

  return (
    <main className="setup-page">
      <div className="setup-card">
        <div className="brand">
          <span className="mark">D</span>
          <span>DANKVILLE CUP</span>
        </div>
        <div className="eyebrow">DARTS TOURNAMENT CONTROL</div>
        <h1>
          Make the
          <br />
          <em>bracket.</em>
        </h1>
        <p className="intro">
          Set up the players, then let the board handle the rest.
        </p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="tournament-name">
            Tournament name
          </label>
          <input
            id="tournament-name"
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="section-heading">
            <span>Players</span>
            <small>{filled.length} added · minimum 4</small>
          </div>
          <div className="player-inputs">
            {players.map((player, index) => (
              <div className="player-input" key={index}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <input
                  aria-label={`Player ${index + 1}`}
                  placeholder={`Player ${index + 1}`}
                  value={player}
                  onChange={(e) =>
                    setPlayers(
                      players.map((value, i) =>
                        i === index ? e.target.value : value,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            className="add-player"
            onClick={() => setPlayers([...players, ""])}
          >
            + Add another player
          </button>
          <div className="format-grid">
            <FormatSelect
              label="Round robin"
              value={roundRobinBestOf}
              onChange={setRoundRobinBestOf}
            />
            <FormatSelect
              label="Knockout"
              value={knockoutBestOf}
              onChange={setKnockoutBestOf}
            />
          </div>
          <button className="primary-button" disabled={filled.length < 4}>
            Start tournament <span>→</span>
          </button>
        </form>
        <p className="storage-note">
          <span className="dot" /> Saved automatically on this device
        </p>
      </div>
    </main>
  );
}

function FormatSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="format-select">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {bestOfOptions().map((option) => (
          <option key={option} value={option}>
            Best of {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function TournamentBoard({
  tournament,
  setTournament,
}: {
  tournament: Tournament;
  setTournament: (tournament: Tournament | null) => void;
}) {
  const table = useMemo(() => standings(tournament), [tournament]);
  const completed = tournament.roundRobinMatches.filter(
    (match) => match.playerOneScore !== null,
  ).length;
  const total = tournament.roundRobinMatches.length;
  const champion = tournament.final ? winnerOf(tournament.final) : null;

  function updateMatch(
    matchId: string,
    one: number | null,
    two: number | null,
  ) {
    const update = (match: Match) =>
      match.id === matchId
        ? { ...match, playerOneScore: one, playerTwoScore: two }
        : match;
    setTournament({
      ...tournament,
      roundRobinMatches: tournament.roundRobinMatches.map(update),
      semiFinals: tournament.semiFinals.map(update),
      final:
        tournament.final?.id === matchId
          ? update(tournament.final)
          : tournament.final,
    });
  }
  function advance() {
    setTournament(advanceToKnockout(tournament));
  }
  function finalizeSemis() {
    setTournament(createFinal(tournament));
  }
  function finishFinal() {
    if (tournament.final && winnerOf(tournament.final))
      setTournament({ ...tournament, phase: "complete" });
  }
  function reset() {
    if (window.confirm("Start over and delete this tournament?")) {
      clearTournament();
      setTournament(null);
    }
  }
  function startLiveMatch(
    slot: 0 | 1,
    matchId: string,
    startingPlayer: "one" | "two",
  ) {
    if (
      tournament.activeMatchIds.some(
        (id, index) => id === matchId && index !== slot,
      )
    )
      return;
    const activeMatchIds: [string | null, string | null] = [
      ...tournament.activeMatchIds,
    ] as [string | null, string | null];
    activeMatchIds[slot] = matchId || null;
    const liveMatches = { ...tournament.liveMatches };
    if (matchId && !liveMatches[matchId])
      liveMatches[matchId] = createLiveMatch(matchId, slot, startingPlayer);
    setTournament({ ...tournament, activeMatchIds, liveMatches });
  }
  function submitLiveScore(matchId: string, score: number) {
    const live = tournament.liveMatches[matchId];
    if (!live || !Number.isInteger(score) || score < 0 || score > 180) return;
    const updatedLive = applyTurn(live, score);
    const winner = liveMatchWinner(updatedLive, tournament.roundRobinBestOf);
    if (!winner) {
      setTournament({
        ...tournament,
        liveMatches: { ...tournament.liveMatches, [matchId]: updatedLive },
      });
      return;
    }
    const match = tournament.roundRobinMatches.find(
      (candidate) => candidate.id === matchId,
    );
    if (!match) return;
    const completedMatch = {
      ...match,
      playerOneScore: updatedLive.legsWonOne,
      playerTwoScore: updatedLive.legsWonTwo,
    };
    setTournament({
      ...tournament,
      roundRobinMatches: tournament.roundRobinMatches.map((candidate) =>
        candidate.id === matchId ? completedMatch : candidate,
      ),
      activeMatchIds: tournament.activeMatchIds.map((id) =>
        id === matchId ? null : id,
      ) as [string | null, string | null],
      liveMatches: Object.fromEntries(
        Object.entries(tournament.liveMatches).filter(([id]) => id !== matchId),
      ),
    });
  }
  function undoLiveScore(matchId: string) {
    const live = tournament.liveMatches[matchId];
    if (!live?.history.length) return;
    setTournament({
      ...tournament,
      liveMatches: { ...tournament.liveMatches, [matchId]: undoTurn(live) },
    });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="mark">D</span>
          <span>DANKVILLE CUP</span>
        </div>
        <button className="reset-button" onClick={reset}>
          Reset <span>↻</span>
        </button>
      </header>
      <div className="content">
        <div className="tournament-header">
          <div>
            <div className="eyebrow">
              {tournament.phase === "round-robin"
                ? "ROUND 01 / ROUND ROBIN"
                : tournament.phase === "complete"
                  ? "TOURNAMENT COMPLETE"
                  : "ROUND 02 / KNOCKOUT"}
            </div>
            <h1>{tournament.name}</h1>
          </div>
          <div className="live-pill">
            <span className="dot" /> Live
          </div>
        </div>
        {champion ? (
          <Champion tournament={tournament} champion={champion} />
        ) : tournament.phase === "round-robin" ? (
          <RoundRobin
            tournament={tournament}
            table={table}
            completed={completed}
            total={total}
            updateMatch={updateMatch}
            advance={advance}
            startLiveMatch={startLiveMatch}
            submitLiveScore={submitLiveScore}
            undoLiveScore={undoLiveScore}
          />
        ) : (
          <Knockout
            tournament={tournament}
            updateMatch={updateMatch}
            finalizeSemis={finalizeSemis}
            finishFinal={finishFinal}
          />
        )}
      </div>
    </main>
  );
}

function RoundRobin({
  tournament,
  table,
  completed,
  total,
  updateMatch,
  advance,
  startLiveMatch,
  submitLiveScore,
  undoLiveScore,
}: {
  tournament: Tournament;
  table: ReturnType<typeof standings>;
  completed: number;
  total: number;
  updateMatch: (id: string, one: number | null, two: number | null) => void;
  advance: () => void;
  startLiveMatch: (
    slot: 0 | 1,
    matchId: string,
    startingPlayer: "one" | "two",
  ) => void;
  submitLiveScore: (matchId: string, score: number) => void;
  undoLiveScore: (matchId: string) => void;
}) {
  const pendingMatches = tournament.roundRobinMatches.filter(
    (match) => match.playerOneScore === null,
  );
  return (
    <>
      <section className="hero-panel">
        <div>
          <span className="phase-number">01</span>
          <h2>
            Everyone
            <br />
            <em>plays everyone.</em>
          </h2>
        </div>
        <div className="progress-wrap">
          <div className="progress-label">
            <span>Matches played</span>
            <strong>
              {completed} / {total}
            </strong>
          </div>
          <div className="progress">
            <span
              style={{ width: `${total ? (completed / total) * 100 : 0}%` }}
            />
          </div>
          <p>
            {total - completed === 0
              ? "Round robin complete"
              : `${total - completed} matches left to play`}
          </p>
        </div>
      </section>
      <section className="section-block live-section">
        <div className="section-heading">
          <span>Live matches</span>
          <small>501 · best of {tournament.roundRobinBestOf}</small>
        </div>
        <div className="live-grid">
          {([0, 1] as const).map((slot) => {
            const matchId = tournament.activeMatchIds[slot];
            const match = matchId
              ? tournament.roundRobinMatches.find(
                  (candidate) => candidate.id === matchId,
                )
              : null;
            return (
              <div className="live-slot" key={slot}>
                {match && tournament.liveMatches[match.id] ? (
                  <LiveMatchPanel
                    match={match}
                    live={tournament.liveMatches[match.id]}
                    tournament={tournament}
                    submitScore={submitLiveScore}
                    undoScore={undoLiveScore}
                  />
                ) : (
                  <CourtPicker
                    slot={slot}
                    matches={pendingMatches.filter(
                      (candidate) =>
                        !tournament.activeMatchIds.includes(candidate.id),
                    )}
                    tournament={tournament}
                    startMatch={startLiveMatch}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>
      <section className="section-block">
        <div className="section-heading">
          <span>Standings</span>
          <small>Live ranking</small>
        </div>
        <Standings table={table} />
      </section>
      <section className="section-block matches-section">
        <div className="section-heading">
          <span>Matches</span>
          <small>Best of {tournament.roundRobinBestOf}</small>
        </div>
        <div className="match-list">
          {tournament.roundRobinMatches.map((match, index) => (
            <MatchCard
              key={match.id}
              match={match}
              tournament={tournament}
              updateMatch={updateMatch}
              index={index}
            />
          ))}
        </div>
      </section>
      <button
        className="advance-button"
        disabled={!allRoundRobinComplete(tournament)}
        onClick={advance}
      >
        Lock standings & start knockout <span>→</span>
      </button>
    </>
  );
}

function CourtPicker({
  slot,
  matches,
  tournament,
  startMatch,
}: {
  slot: 0 | 1;
  matches: Match[];
  tournament: Tournament;
  startMatch: (
    slot: 0 | 1,
    matchId: string,
    startingPlayer: "one" | "two",
  ) => void;
}) {
  const [matchId, setMatchId] = useState("");
  const [startingPlayer, setStartingPlayer] = useState<"one" | "two">("one");
  const selectedMatch = matches.find((match) => match.id === matchId);
  return (
    <div className="court-picker">
      <span>BOARD {slot + 1}</span>
      <select
        value={matchId}
        onChange={(event) => {
          setMatchId(event.target.value);
          setStartingPlayer("one");
        }}
      >
        <option value="">Choose a match...</option>
        {matches.map((match) => (
          <option key={match.id} value={match.id}>
            {playerName(tournament, match.playerOneId)} vs{" "}
            {playerName(tournament, match.playerTwoId)}
          </option>
        ))}
      </select>
      {selectedMatch && (
        <select
          value={startingPlayer}
          onChange={(event) =>
            setStartingPlayer(event.target.value as "one" | "two")
          }
        >
          <option value="one">
            {playerName(tournament, selectedMatch.playerOneId)} starts
          </option>
          <option value="two">
            {playerName(tournament, selectedMatch.playerTwoId)} starts
          </option>
        </select>
      )}
      <button
        className="start-court-button"
        disabled={!selectedMatch}
        onClick={() =>
          selectedMatch && startMatch(slot, selectedMatch.id, startingPlayer)
        }
      >
        Start match
      </button>
      <small>Choose the first thrower before scoring.</small>
    </div>
  );
}

function LiveMatchPanel({
  match,
  live,
  tournament,
  submitScore,
  undoScore,
}: {
  match: Match;
  live: LiveMatch;
  tournament: Tournament;
  submitScore: (matchId: string, score: number) => void;
  undoScore: (matchId: string) => void;
}) {
  const [score, setScore] = useState("");
  const currentName = playerName(
    tournament,
    live.currentPlayer === "one" ? match.playerOneId : match.playerTwoId,
  );
  function submit(event: FormEvent) {
    event.preventDefault();
    if (score !== "") {
      submitScore(match.id, Number(score));
      setScore("");
    }
  }
  return (
    <div className="live-panel">
      <div className="live-panel-top">
        <span>BOARD {tournament.activeMatchIds.indexOf(match.id) + 1}</span>
        <span className="on-air">
          <span className="dot" /> scoring
        </span>
      </div>
      <div className="live-match-names">
        <div className={live.currentPlayer === "one" ? "throwing" : ""}>
          <strong>{playerName(tournament, match.playerOneId)}</strong>
          <b>{live.playerOneRemaining}</b>
          <small>{live.legsWonOne} legs</small>
        </div>
        <span className="versus">VS</span>
        <div className={live.currentPlayer === "two" ? "throwing" : ""}>
          <strong>{playerName(tournament, match.playerTwoId)}</strong>
          <b>{live.playerTwoRemaining}</b>
          <small>{live.legsWonTwo} legs</small>
        </div>
      </div>
      <div className="turn-label">
        <span>Turn {live.history.length + 1}</span>
        <strong>{currentName} throws</strong>
      </div>
      <form className="turn-form" onSubmit={submit}>
        <input
          autoComplete="off"
          inputMode="numeric"
          max="180"
          min="0"
          aria-label={`${currentName} turn score`}
          placeholder="0"
          value={score}
          onChange={(event) =>
            setScore(event.target.value.replace(/\D/g, "").slice(0, 3))
          }
        />
        <button disabled={score === ""}>Add score</button>
        <button
          type="button"
          className="undo-button"
          disabled={!live.history.length}
          onClick={() => undoScore(match.id)}
        >
          Undo
        </button>
      </form>
      <p className="scoring-help">
        Enter the total for this visit. A bust keeps the player&apos;s score
        unchanged.
      </p>
    </div>
  );
}

function Standings({ table }: { table: ReturnType<typeof standings> }) {
  return (
    <div className="standings">
      <div className="standing-row heading">
        <span>#</span>
        <span>Player</span>
        <span>W</span>
        <span>Pts</span>
        <span>+/-</span>
      </div>
      {table.map((player, index) => (
        <div
          className={`standing-row ${index < 4 ? "qualifies" : ""}`}
          key={player.id}
        >
          <span className="rank">{index + 1}</span>
          <strong>{player.name}</strong>
          <span>{player.wins}</span>
          <span className="points">{player.points}</span>
          <span className={player.legDifference >= 0 ? "positive" : "negative"}>
            {player.legDifference > 0 ? "+" : ""}
            {player.legDifference}
          </span>
        </div>
      ))}
    </div>
  );
}

function MatchCard({
  match,
  tournament,
  updateMatch,
  index,
}: {
  match: Match;
  tournament: Tournament;
  updateMatch: (id: string, one: number | null, two: number | null) => void;
  index?: number;
}) {
  const [one, setOne] = useState(
    match.playerOneScore === null ? "" : String(match.playerOneScore),
  );
  const [two, setTwo] = useState(
    match.playerTwoScore === null ? "" : String(match.playerTwoScore),
  );
  useEffect(() => {
    setOne(match.playerOneScore === null ? "" : String(match.playerOneScore));
    setTwo(match.playerTwoScore === null ? "" : String(match.playerTwoScore));
  }, [match.playerOneScore, match.playerTwoScore]);
  const bestOf =
    match.phase === "round-robin"
      ? tournament.roundRobinBestOf
      : tournament.knockoutBestOf;
  const winningScore = Math.ceil(bestOf / 2);
  function scoreChanged(value: string, setter: (score: string) => void) {
    setter(value.replace(/\D/g, "").slice(0, 2));
  }
  function save() {
    const first = one === "" ? null : Number(one);
    const second = two === "" ? null : Number(two);
    const valid =
      (first === null && second === null) ||
      (first !== null &&
        second !== null &&
        first !== second &&
        Math.max(first, second) === winningScore &&
        Math.min(first, second) < winningScore);
    if (valid) updateMatch(match.id, first, second);
  }
  return (
    <div
      className={`match-card ${match.playerOneScore !== null ? "is-complete" : ""}`}
    >
      <div className="match-meta">
        <span>
          {index !== undefined
            ? `MATCH ${String(index + 1).padStart(2, "0")}`
            : match.phase === "final"
              ? "FINAL"
              : "SEMI-FINAL"}
        </span>
        {match.playerOneScore !== null && (
          <span className="result-tag">Final</span>
        )}
      </div>
      <div className="match-players">
        <span>{playerName(tournament, match.playerOneId)}</span>
        <div className="score-inputs">
          <input
            aria-label={`${playerName(tournament, match.playerOneId)} score`}
            inputMode="numeric"
            min="0"
            max={winningScore}
            value={one}
            onChange={(e) => scoreChanged(e.target.value, setOne)}
            onBlur={save}
            placeholder="-"
          />
          <b>:</b>
          <input
            aria-label={`${playerName(tournament, match.playerTwoId)} score`}
            inputMode="numeric"
            min="0"
            max={winningScore}
            value={two}
            onChange={(e) => scoreChanged(e.target.value, setTwo)}
            onBlur={save}
            placeholder="-"
          />
        </div>
        <span className="player-two">
          {playerName(tournament, match.playerTwoId)}
        </span>
      </div>
    </div>
  );
}

function Knockout({
  tournament,
  updateMatch,
  finalizeSemis,
  finishFinal,
}: {
  tournament: Tournament;
  updateMatch: (id: string, one: number | null, two: number | null) => void;
  finalizeSemis: () => void;
  finishFinal: () => void;
}) {
  const semisDone = tournament.semiFinals.every((match) => winnerOf(match));
  return (
    <>
      <section className="hero-panel knockout-hero">
        <div>
          <span className="phase-number">02</span>
          <h2>
            Four enter.
            <br />
            <em>One remains.</em>
          </h2>
        </div>
        <div className="qualifier-note">
          <span>TOP 4 QUALIFIED</span>
          <p>Semifinals are seeded from the final round-robin standings.</p>
        </div>
      </section>
      <section className="section-block">
        <div className="section-heading">
          <span>Semifinals</span>
          <small>Best of {tournament.knockoutBestOf}</small>
        </div>
        <div className="knockout-matches">
          {tournament.semiFinals.map((match, index) => (
            <MatchCard
              key={match.id}
              match={match}
              tournament={tournament}
              updateMatch={updateMatch}
              index={index}
            />
          ))}
        </div>
        {semisDone && !tournament.final && (
          <button className="advance-button" onClick={finalizeSemis}>
            Set up the final <span>→</span>
          </button>
        )}
      </section>
      {tournament.final && (
        <section className="section-block final-block">
          <div className="section-heading">
            <span>The final</span>
            <small>Best of {tournament.knockoutBestOf}</small>
          </div>
          <MatchCard
            match={tournament.final}
            tournament={tournament}
            updateMatch={updateMatch}
          />
          {winnerOf(tournament.final) && (
            <button className="primary-button" onClick={finishFinal}>
              Crown the champion <span>→</span>
            </button>
          )}
        </section>
      )}
    </>
  );
}

function Champion({
  tournament,
  champion,
}: {
  tournament: Tournament;
  champion: string;
}) {
  return (
    <section className="champion">
      <span className="trophy">✦</span>
      <div className="eyebrow">CHAMPION</div>
      <h2>{playerName(tournament, champion)}</h2>
      <p>{tournament.name} is complete.</p>
      <div className="champion-line" />
    </section>
  );
}
