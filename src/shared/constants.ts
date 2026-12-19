import type {
  AuctionMode,
  AuctionSetCategory,
  Franchise,
  FranchiseCode,
  PlayingRole,
  UserSettings,
} from './types.js';

export const FRANCHISES: Franchise[] = [
  {
    code: 'MI',
    name: 'Mumbai Indians',
    shortName: 'Mumbai',
    city: 'Mumbai',
    homeVenueId: 'wankhede',
    primaryColor: '#004BA0',
    secondaryColor: '#D1AB3E',
    accentColor: '#38BDF8',
    motto: 'Duniya Hila Denge',
  },
  {
    code: 'CSK',
    name: 'Chennai Super Kings',
    shortName: 'Chennai',
    city: 'Chennai',
    homeVenueId: 'chepauk',
    primaryColor: '#FDB913',
    secondaryColor: '#0081E9',
    accentColor: '#FDE047',
    motto: 'Whistle Podu',
  },
  {
    code: 'RCB',
    name: 'Royal Challengers Bengaluru',
    shortName: 'Bengaluru',
    city: 'Bengaluru',
    homeVenueId: 'chinnaswamy',
    primaryColor: '#EC1C24',
    secondaryColor: '#D4AF37',
    accentColor: '#F87171',
    motto: 'Play Bold',
  },
  {
    code: 'KKR',
    name: 'Kolkata Knight Riders',
    shortName: 'Kolkata',
    city: 'Kolkata',
    homeVenueId: 'eden_gardens',
    primaryColor: '#3A225D',
    secondaryColor: '#B3A123',
    accentColor: '#C084FC',
    motto: 'Korbo Lorbo Jeetbo',
  },
  {
    code: 'DC',
    name: 'Delhi Capitals',
    shortName: 'Delhi',
    city: 'Delhi',
    homeVenueId: 'arun_jaitley',
    primaryColor: '#004C93',
    secondaryColor: '#EF1B23',
    accentColor: '#60A5FA',
    motto: 'Roar Macha',
  },
  {
    code: 'PBKS',
    name: 'Punjab Kings',
    shortName: 'Punjab',
    city: 'Mullanpur',
    homeVenueId: 'mullanpur',
    primaryColor: '#DD1F2D',
    secondaryColor: '#D7B56D',
    accentColor: '#FB7185',
    motto: 'Sadda Punjab',
  },
  {
    code: 'RR',
    name: 'Rajasthan Royals',
    shortName: 'Rajasthan',
    city: 'Jaipur',
    homeVenueId: 'sawai_mansingh',
    primaryColor: '#EA1A85',
    secondaryColor: '#254AA5',
    accentColor: '#F472B6',
    motto: 'Halla Bol',
  },
  {
    code: 'SRH',
    name: 'Sunrisers Hyderabad',
    shortName: 'Hyderabad',
    city: 'Hyderabad',
    homeVenueId: 'uppal',
    primaryColor: '#F26522',
    secondaryColor: '#1E293B',
    accentColor: '#FB923C',
    motto: 'Orange Army',
  },
  {
    code: 'GT',
    name: 'Gujarat Titans',
    shortName: 'Gujarat',
    city: 'Ahmedabad',
    homeVenueId: 'narendra_modi',
    primaryColor: '#1B2133',
    secondaryColor: '#B6924E',
    accentColor: '#38BDF8',
    motto: 'Aava De',
  },
  {
    code: 'LSG',
    name: 'Lucknow Super Giants',
    shortName: 'Lucknow',
    city: 'Lucknow',
    homeVenueId: 'ekana',
    primaryColor: '#0057E2',
    secondaryColor: '#F37021',
    accentColor: '#38BDF8',
    motto: 'Gazab Andaz',
  },
];

export const FRANCHISE_MAP: Record<FranchiseCode, Franchise> = Object.fromEntries(
  FRANCHISES.map((f) => [f.code, f])
) as Record<FranchiseCode, Franchise>;

export const AUCTION_POOL_SIZE: Record<AuctionMode, number> = {
  mega: 254,
  sprint5: 60,
  legends: 150,
};

export interface ModeRules {
  mode: AuctionMode;
  label: string;
  tagline: string;
  purseLakhs: number;
  minSquad: number;
  maxSquad: number;
  maxOverseasSquad: number;
  playingXISize: number;
  maxOverseasXI: number;
  matchOvers: number;
  maxOversPerBowler: number;
  powerplayOvers: number;
  maxWickets: number;
  impactPlayerAllowed: boolean;
  maxRecallsPerTeam: number;
  minReservePerSlotLakhs: number;
}

export const AUCTION_MODE_RULES: Record<AuctionMode, ModeRules> = {
  mega: {
    mode: 'mega',
    label: 'Mega Auction',
    tagline: '₹120 Cr Purse • 18–25 Players • Max 8 Overseas • Full 20-Over IPL',
    purseLakhs: 12000, // ₹120 Cr
    minSquad: 18,
    maxSquad: 25,
    maxOverseasSquad: 8,
    playingXISize: 11,
    maxOverseasXI: 4,
    matchOvers: 20,
    maxOversPerBowler: 4,
    powerplayOvers: 6,
    maxWickets: 10,
    impactPlayerAllowed: true,
    maxRecallsPerTeam: 3,
    minReservePerSlotLakhs: 30,
  },
  sprint5: {
    mode: 'sprint5',
    label: 'Sprint 5',
    tagline: '₹60 Cr Purse • Exactly 5 Players • Max 2 Overseas • 5-Over Mini Blitz',
    purseLakhs: 6000, // ₹60 Cr
    minSquad: 5,
    maxSquad: 5,
    maxOverseasSquad: 2,
    playingXISize: 5,
    maxOverseasXI: 2,
    matchOvers: 5,
    maxOversPerBowler: 2,
    powerplayOvers: 1,
    maxWickets: 4,
    impactPlayerAllowed: false,
    maxRecallsPerTeam: 3,
    minReservePerSlotLakhs: 50,
  },
  legends: {
    mode: 'legends',
    label: 'All-Time Legends',
    tagline: '₹90 Cr Purse • Exactly 11 Players • Max 4 Overseas • Classic Icons',
    purseLakhs: 9000, // ₹90 Cr
    minSquad: 11,
    maxSquad: 11,
    maxOverseasSquad: 4,
    playingXISize: 11,
    maxOverseasXI: 4,
    matchOvers: 20,
    maxOversPerBowler: 4,
    powerplayOvers: 6,
    maxWickets: 10,
    impactPlayerAllowed: false,
    maxRecallsPerTeam: 3,
    minReservePerSlotLakhs: 50,
  },
};

export const BID_THRESHOLD_LAKHS = 500; // ₹5 Cr
export const BID_INCREMENT_LOW_LAKHS = 20; // ₹20 L below ₹5 Cr
export const BID_INCREMENT_HIGH_LAKHS = 25; // ₹25 L at/above ₹5 Cr
export const MIN_PLAYER_RESERVE_LAKHS = 30; // minimum uncapped base price reserve

export const ALL_PLAYING_ROLES: PlayingRole[] = [
  'Opening batter',
  'Middle-order batter',
  'Finisher',
  'Wicketkeeper',
  'Batting all-rounder',
  'Bowling all-rounder',
  'Fast bowler',
  'Swing bowler',
  'Death bowler',
  'Off-spinner',
  'Leg-spinner',
  'Left-arm spinner',
];

export const AUCTION_SET_ORDER: AuctionSetCategory[] = [
  'Marquee',
  'Capped Batters',
  'Capped All-Rounders',
  'Capped Wicketkeepers',
  'Capped Fast Bowlers',
  'Capped Spinners',
  'Uncapped',
  'All-Time Legends',
];

export const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  announcerEnabled: false,
  announcerVoiceURI: '',
  animationsEnabled: true,
  defaultTimerSeconds: 10,
  seasonRuleYear: 2025,
  autoSaveEnabled: true,
};

export function formatCurrencyLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    const crores = lakhs / 100;
    const formatted = crores % 1 === 0 ? crores.toFixed(0) : crores.toFixed(2).replace(/0$/, '');
    return `₹${formatted} Cr`;
  }
  return `₹${lakhs} L`;
}
