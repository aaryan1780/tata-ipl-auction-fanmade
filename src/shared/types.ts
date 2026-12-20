export type FranchiseCode =
  | 'MI'
  | 'CSK'
  | 'RCB'
  | 'KKR'
  | 'DC'
  | 'PBKS'
  | 'RR'
  | 'SRH'
  | 'GT'
  | 'LSG';

export interface Franchise {
  code: FranchiseCode;
  name: string;
  shortName: string;
  city: string;
  homeVenueId: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  motto: string;
}

export type AuctionMode = 'mega' | 'sprint5' | 'legends';

export type PlayingRole =
  | 'Opening batter'
  | 'Middle-order batter'
  | 'Finisher'
  | 'Wicketkeeper'
  | 'Batting all-rounder'
  | 'Bowling all-rounder'
  | 'Fast bowler'
  | 'Swing bowler'
  | 'Death bowler'
  | 'Off-spinner'
  | 'Leg-spinner'
  | 'Left-arm spinner';

export type BattingHand = 'Right-hand' | 'Left-hand' | 'Unknown';

export type BowlingCategory = 'pace' | 'spin' | 'none';

export type AuctionSetCategory =
  | 'Marquee'
  | 'Capped Batters'
  | 'Capped All-Rounders'
  | 'Capped Wicketkeepers'
  | 'Capped Fast Bowlers'
  | 'Capped Spinners'
  | 'Uncapped'
  | 'All-Time Legends';

export interface PhaseSplit {
  balls?: number | null;
  runs?: number | null;
  strikeRate?: number | null;
  wickets?: number | null;
  economy?: number | null;
  bowlBalls?: number | null;
  bowlRuns?: number | null;
}

export interface MatchupSplit {
  balls?: number | null;
  runs?: number | null;
  dismissals?: number | null;
  strikeRate?: number | null;
  economy?: number | null;
  wickets?: number | null;
}

export interface VenueSplit {
  venueId: string;
  matches: number;
  runs: number;
  ballsFaced: number;
  strikeRate: number | null;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  economy: number | null;
}

export interface SeasonStat {
  season: number;
  team?: string;
  matches: number;
  innings?: number | null;
  notOuts?: number | null;
  runs?: number | null;
  ballsFaced?: number | null;
  battingAvg?: number | null;
  strikeRate?: number | null;
  highestScore?: string | null;
  fours?: number | null;
  sixes?: number | null;
  fifties?: number | null;
  hundreds?: number | null;
  ducks?: number | null;
  bowlingInnings?: number | null;
  ballsBowled?: number | null;
  runsConceded?: number | null;
  wickets?: number | null;
  economy?: number | null;
  bowlingAvg?: number | null;
  bowlingStrikeRate?: number | null;
  bestBowling?: string | null;
  fourWickets?: number | null;
  fiveWickets?: number | null;
  catches?: number | null;
  runOuts?: number | null;
  stumpings?: number | null;
}

export interface WindowSummaryStats {
  matches: number;
  innings: number;
  runs: number;
  ballsFaced: number;
  strikeRate: number | null;
  battingAvg: number | null;
  fours: number;
  sixes: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  economy: number | null;
  bowlingAvg: number | null;
  boundaryPct: number | null;
  dotBallPct: number | null;
  dismissalFreq: number | null;
  phaseStats: {
    powerplay: PhaseSplit | null;
    middle: PhaseSplit | null;
    death: PhaseSplit | null;
  };
  matchupStats: {
    vsPace: MatchupSplit | null;
    vsSpin: MatchupSplit | null;
    vsLeftArm: MatchupSplit | null;
    vsRightArm: MatchupSplit | null;
    vsLeftHand: MatchupSplit | null;
    vsRightHand: MatchupSplit | null;
  };
}

export interface HistoricalStats {
  matches: number | null;
  innings: number | null;
  notOuts?: number | null;
  runs: number | null;
  ballsFaced?: number | null;
  battingAvg: number | null;
  strikeRate: number | null;
  highestScore: string | null;
  fours?: number | null;
  sixes?: number | null;
  fifties: number | null;
  hundreds: number | null;
  ducks?: number | null;
  bowlingInnings?: number | null;
  ballsBowled?: number | null;
  runsConceded?: number | null;
  wickets: number | null;
  bowlingAvg: number | null;
  economy: number | null;
  bowlingStrikeRate: number | null;
  bestBowling: string | null;
  fourWickets?: number | null;
  fiveWickets?: number | null;
  catches?: number | null;
  runOuts?: number | null;
  stumpings?: number | null;
  boundaryPct?: number | null;
  dotBallPct?: number | null;
  dismissalFreq?: number | null;
  recentSeasons: SeasonStat[];
  recentWindow2023Plus?: WindowSummaryStats | null;
  venueStats?: VenueSplit[];
  phaseStats: {
    powerplay: PhaseSplit | null;
    middle: PhaseSplit | null;
    death: PhaseSplit | null;
  };
  matchupStats: {
    vsPace: MatchupSplit | null;
    vsSpin: MatchupSplit | null;
    vsLeftArm?: MatchupSplit | null;
    vsRightArm?: MatchupSplit | null;
    vsLeftHand: MatchupSplit | null;
    vsRightHand: MatchupSplit | null;
  };
  dataProvenance: {
    source: string;
    license: string;
    status: 'starter-curated' | 'cricsheet-imported' | 'custom-imported';
    lastUpdated: string;
    notes: string;
    seasonsCovered?: number[];
  };
}

export type FormTag = 'Hot' | 'Good' | 'Steady' | 'Cold';

export interface DerivedRatings {
  batting: number;
  bowling: number;
  fielding: number;
  overall: number;
  powerplayBat: number;
  middleBat: number;
  deathBat: number;
  powerplayBowl: number;
  middleBowl: number;
  deathBowl: number;
  vsPace: number;
  vsSpin: number;
  vsLeftHand: number;
  vsRightHand: number;
  recentForm: FormTag;
  formModifier: number;
  isEstimated: boolean;
  ratingSource: string;
  specialties?: string[];
  sampleSizeBalls?: number;
}

export interface Player {
  id: string;
  cricsheetId?: string;
  name: string;
  initials: string;
  country: string;
  nationality: string;
  isOverseas: boolean;
  isCapped: boolean;
  isWicketkeeper: boolean;
  role: PlayingRole;
  battingHand: BattingHand;
  bowlingStyle: string;
  bowlingCategory: BowlingCategory;
  age: number | null;
  dateOfBirth?: string | null;
  basePriceLakhs: number;
  pool: 'modern' | 'legends';
  auctionSet: AuctionSetCategory;
  ipl2023To2025Teams?: FranchiseCode[];
  seasonsPlayed?: number[];
  era?: string;
  referenceTotals?: { matches: number | null; runs: number | null; wickets: number | null; source: string };
  referenceRole?: 'Batter' | 'Wicket-keeper' | 'All-rounder' | 'Bowler';
  referenceSet?: string;
  historicalStats: HistoricalStats;
  internationalT20Stats?: HistoricalStats;
  domesticT20Stats?: HistoricalStats;
  derivedRatings: DerivedRatings;
}

export interface ChatMessage {
  id: string;
  clientId: string;
  managerName: string;
  franchise: FranchiseCode | null;
  text: string;
  timestamp: number;
}

export type AIPersonality =
  | 'aggressive'
  | 'budget'
  | 'balanced'
  | 'batting'
  | 'bowling'
  | 'youth';

export interface AcquiredPlayer {
  playerId: string;
  purchasePriceLakhs: number;
  acquiredVia: 'auction' | 'recall' | 'trade';
  setCategory: AuctionSetCategory;
}

export interface AuctionTeamState {
  franchise: FranchiseCode;
  managerName: string;
  isAI: boolean;
  isVacant?: boolean;
  isExcluded?: boolean;
  aiPersonality?: AIPersonality;
  isConnected: boolean;
  isReady: boolean;
  purseLakhs: number;
  roster: AcquiredPlayer[];
  recallsUsed: number;
  passedCurrentPlayer: boolean;
}

export interface BidEntry {
  id: string;
  playerId: string;
  playerName: string;
  franchise: FranchiseCode;
  amountLakhs: number;
  timestamp: number;
  isAI: boolean;
}

export type AuctionPhase =
  | 'lobby'
  | 'bidding'
  | 'sold_reveal'
  | 'unsold_reveal'
  | 'recall_selection'
  | 'completed';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'legendary';

export interface AuctionConfig {
  botDifficulty?: BotDifficulty;
  mode: AuctionMode;
  timerSeconds: number; // 3, 5, 7, 10, 15 or 20 seconds
  seed: number;
}

export interface AuctionState {
  config: AuctionConfig;
  phase: AuctionPhase;
  teams: Record<FranchiseCode, AuctionTeamState>;
  playerOrder: string[];
  currentIndex: number;
  currentPlayerId: string | null;
  currentBidLakhs: number;
  highestBidder: FranchiseCode | null;
  countdownRemaining: number;
  isPaused: boolean;
  bidHistory: BidEntry[];
  unsoldIds: string[];
  soldPlayerIds: string[];
  recallQueue: string[];
  recallTurnIndex: number;
  lastResolution: {
    playerId: string;
    playerName: string;
    status: 'sold' | 'unsold';
    winningTeam: FranchiseCode | null;
    priceLakhs: number;
    timestamp: number;
  } | null;
  resolutions?: NonNullable<AuctionState['lastResolution']>[];
}

export interface SquadLineup {
  franchise: FranchiseCode;
  playingXI: string[];
  playingSlots?: (string | null)[];
  impactPool: string[]; // up to 4-5 eligible substitutes
  captainId: string | null;
  viceCaptainId: string | null;
  wicketkeeperId: string | null;
  powerplayBowlers: string[];
  deathBowlers: string[];
  bowlingOrderPlan: string[]; // preferred overs 1..20 or 1..5
}

export interface TradeProposal {
  id: string;
  fromFranchise: FranchiseCode;
  toFranchise: FranchiseCode;
  offeredPlayerId: string;
  requestedPlayerId: string;
  cashAdjustmentLakhs: number; // positive = fromFranchise pays toFranchise
  status: 'pending' | 'accepted' | 'rejected';
  reason?: string;
}

export interface Venue {
  id: string;
  name: string;
  city: string;
  homeFranchises: FranchiseCode[];
  paceAssistance: number; // 0.7 - 1.3
  spinAssistance: number; // 0.7 - 1.3
  battingFriendly: number; // 0.8 - 1.25
  boundarySizeFactor: number; // 0.85 (small like Chinnaswamy) - 1.15 (large like Ekana/Modi)
  dewProbability: number; // 0 - 1
  averageFirstInningsScore: number;
}

export interface MatchConditions {
  venueId: string;
  isNightMatch: boolean;
  hasDew: boolean;
  pitchType: 'pace' | 'spin' | 'batting' | 'balanced';
  weather: 'clear' | 'humid' | 'overcast';
  seasonRuleYear: 2023 | 2024 | 2025;
  impactPlayerEnabled: boolean;
}

export type DeliveryOutcomeType =
  | 'dot'
  | 'single'
  | 'two'
  | 'three'
  | 'four'
  | 'six'
  | 'wicket'
  | 'wide'
  | 'noball'
  | 'bye'
  | 'legbye'
  | 'runout';

export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'stumped'
  | 'run out'
  | 'hit wicket';

export interface BallEvent {
  id: string;
  innings: 1 | 2;
  over: number; // 0-indexed completed over number
  ballInOver: number; // legal ball index 1..6 (or current legal count)
  legalBallIndex: number; // 1..totalLegalBalls
  bowlerId: string;
  batterId: string;
  nonStrikerId: string;
  outcome: DeliveryOutcomeType;
  runsOffBat: number;
  extras: number;
  totalRunsOnBall: number;
  isLegalDelivery: boolean;
  isFreeHit: boolean;
  isWicket: boolean;
  dismissedBatterId?: string;
  dismissalType?: DismissalType;
  fielderId?: string;
  scoreAfter: number;
  wicketsAfter: number;
  oversDisplayAfter: string;
  commentary: string;
  winProbabilityBatting: number;
}

export interface BatterInningsScorecard {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText: string;
  ballsSettled: number;
  confidence: number;
}

export interface BowlerInningsScorecard {
  playerId: string;
  name: string;
  oversBalls: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  dots: number;
  wides: number;
  noBalls: number;
}

export interface PartnershipRecord {
  batter1Id: string;
  batter2Id: string;
  runs: number;
  balls: number;
  wicketNumber: number;
}

export interface WicketFall {
  wicketNumber: number;
  score: number;
  oversDisplay: string;
  batterId: string;
  batterName: string;
  dismissalText: string;
}

export interface InningsState {
  inningsNumber: 1 | 2;
  battingTeam: FranchiseCode;
  bowlingTeam: FranchiseCode;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  maxOvers: number;
  maxOversPerBowler: number;
  maxWickets: number;
  target: number | null;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
  battingOrder: string[];
  strikerId: string | null;
  nonStrikerId: string | null;
  nextBatterIndex: number;
  currentBowlerId: string | null;
  lastBowlerId: string | null;
  batters: Record<string, BatterInningsScorecard>;
  bowlers: Record<string, BowlerInningsScorecard>;
  currentOverBalls: BallEvent[];
  currentOverRunsConceded: number;
  allBalls: BallEvent[];
  partnerships: PartnershipRecord[];
  activePartnership: PartnershipRecord | null;
  fallOfWickets: WicketFall[];
  freeHitNext: boolean;
  impactSubUsed: boolean;
  impactSubOutId: string | null;
  impactSubInId: string | null;
  isCompleted: boolean;
}

export interface MatchState {
  id: string;
  mode: AuctionMode;
  roundLabel: string;
  homeTeam: FranchiseCode;
  awayTeam: FranchiseCode;
  conditions: MatchConditions;
  tossWinner: FranchiseCode;
  tossDecision: 'bat' | 'bowl';
  battingFirst: FranchiseCode;
  bowlingFirst: FranchiseCode;
  currentInnings: 1 | 2;
  innings1: InningsState;
  innings2: InningsState | null;
  status: 'scheduled' | 'in_progress' | 'completed';
  winner: FranchiseCode | 'TIE' | null;
  resultSummary: string;
  playerOfTheMatchId: string | null;
  superOver?: {
    winner: FranchiseCode;
    rounds: Array<{
      first: { team: FranchiseCode; runs: number; wickets: number; balls: number; deliveries: string[] };
      second: { team: FranchiseCode; runs: number; wickets: number; balls: number; deliveries: string[] };
    }>;
  };
  seed: number;
  rngState: number;
  teamXIs: Record<FranchiseCode, string[]>;
  impactPools: Record<FranchiseCode, string[]>;
  captainIds: Record<FranchiseCode, string | null>;
  viceCaptainIds?: Partial<Record<FranchiseCode, string | null>>;
  keeperIds: Record<FranchiseCode, string | null>;
  bowlingPlans: Record<FranchiseCode, string[]>;
}

export interface TournamentFixture {
  id: string;
  matchNumber: number;
  stage: 'league' | 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';
  round: number;
  homeTeam: FranchiseCode | null;
  awayTeam: FranchiseCode | null;
  venueId: string;
  isNightMatch: boolean;
  status: 'pending' | 'live' | 'completed';
  matchState?: MatchState;
  resultSummary?: string;
  winner?: FranchiseCode | 'TIE' | null;
}

export interface PointsTableRow {
  franchise: FranchiseCode;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  runsScored: number;
  oversFacedBalls: number;
  runsConceded: number;
  oversBowledBalls: number;
  nrr: number;
  form: ('W' | 'L' | 'T')[];
}

export interface TournamentPlayerStats {
  playerId: string;
  name: string;
  franchise: FranchiseCode;
  matches: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  highestScore: number;
  highestScoreNotOut: boolean;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  catchesAndRunOuts: number;
  mvpPoints: number;
}

export interface TournamentState {
  id: string;
  mode: AuctionMode;
  seasonYear: 2023 | 2024 | 2025;
  fixtures: TournamentFixture[];
  pointsTable: PointsTableRow[];
  playerStats: Record<string, TournamentPlayerStats>;
  bestPartnership: {
    runs: number;
    balls: number;
    batter1Name: string;
    batter2Name: string;
    franchise: FranchiseCode;
  } | null;
  champion: FranchiseCode | null;
  runnerUp: FranchiseCode | null;
  seed: number;
}

export interface UserSettings {
  soundEnabled: boolean;
  announcerEnabled?: boolean;
  announcerVoiceURI?: string;
  announcerFinalCall?: boolean;
  announcerRate?: number;
  unsoldSoundEnabled?: boolean;
  animationsEnabled: boolean;
  defaultTimerSeconds: number;
  seasonRuleYear: 2023 | 2024 | 2025;
  autoSaveEnabled: boolean;
}

export interface SavedGameState {
  version: number;
  savedAt: string;
  managerName: string;
  userFranchise: FranchiseCode;
  auctionMode: AuctionMode;
  auctionState: AuctionState | null;
  squads: Record<FranchiseCode, SquadLineup>;
  trades: TradeProposal[];
  tournament: TournamentState | null;
  settings: UserSettings;
}

export interface MultiplayerRoomSummary {
  roomCode: string;
  hostName: string;
  hostClientId?: string;
  mode: AuctionMode;
  timerSeconds: number;
  phase: AuctionPhase;
  humanCount: number;
  aiCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MultiplayerParticipant {
  clientId: string;
  managerName: string;
  franchise: FranchiseCode | null;
  isHost: boolean;
  isReady: boolean;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface MultiplayerRoomState {
  roomCode: string;
  hostClientId: string;
  config: AuctionConfig;
  participants: Record<string, MultiplayerParticipant>;
  auctionState: AuctionState;
  squads: Record<FranchiseCode, SquadLineup>;
  confirmedSquads: FranchiseCode[];
  trades: TradeProposal[];
  tradingLocked: boolean;
  tournament: TournamentState | null;
  chatMessages?: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}
