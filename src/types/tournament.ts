export type Phase = "round-robin" | "knockout" | "complete";

export type Match = {
  id: string;
  playerOneId: string;
  playerTwoId: string;
  playerOneScore: number | null;
  playerTwoScore: number | null;
  phase: "round-robin" | "semi-final" | "final";
};

export type LiveTurn = {
  player: "one" | "two";
  score: number;
  before: number;
  after: number;
  bust: boolean;
};

export type LiveMatch = {
  matchId: string;
  legNumber: number;
  legsWonOne: number;
  legsWonTwo: number;
  playerOneRemaining: number;
  playerTwoRemaining: number;
  currentPlayer: "one" | "two";
  matchStarter: "one" | "two";
  legStarter: "one" | "two";
  history: LiveTurn[];
};

export type Player = { id: string; name: string };

export type Tournament = {
  id: string;
  name: string;
  players: Player[];
  phase: Phase;
  roundRobinBestOf: number;
  knockoutBestOf: number;
  roundRobinMatches: Match[];
  semiFinals: Match[];
  final: Match | null;
  activeMatchIds: [string | null, string | null];
  liveMatches: Record<string, LiveMatch>;
  createdAt: string;
};

export type Standing = Player & {
  played: number;
  wins: number;
  losses: number;
  points: number;
  legsFor: number;
  legsAgainst: number;
  legDifference: number;
};
