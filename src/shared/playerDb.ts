import { isViableBowler } from './squadValidator.js';
import type {
  AuctionMode,
  AuctionSetCategory,
  FranchiseCode,
  MatchupSplit,
  PhaseSplit,
  Player,
  PlayingRole,
  SeasonStat,
  Venue,
  VenueSplit,
  WindowSummaryStats,
} from './types.js';
import { AUCTION_MODE_RULES, AUCTION_POOL_SIZE, AUCTION_SET_ORDER, FRANCHISES } from './constants.js';
import { buildDerivedRatings } from './playerRatings.js';

export interface PlayerFilterOptions {
  search?: string;
  pool?: 'all' | 'modern' | 'legends';
  role?: PlayingRole | 'all';
  country?: string | 'all';
  franchise?: FranchiseCode | 'all';
  battingHand?: 'all' | 'Right-hand' | 'Left-hand';
  bowlingCategory?: 'all' | 'pace' | 'spin' | 'none';
  overseas?: 'all' | 'domestic' | 'overseas';
  setCategory?: AuctionSetCategory | 'all';
  season?: number | 'all';
  minPriceLakhs?: number;
  maxPriceLakhs?: number;
}

export type PlayerSortField =
  | 'overall'
  | 'batting'
  | 'bowling'
  | 'basePriceLakhs'
  | 'runs'
  | 'wickets'
  | 'strikeRate'
  | 'economy'
  | 'name';

export interface PlayerSortOptions {
  field: PlayerSortField;
  direction: 'asc' | 'desc';
}

export function getInitials(name: string): string {
  const parts = name.trim().replace(/\([^)]*\)/g, '').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function filterPlayers(
  players: readonly Player[],
  filters: PlayerFilterOptions
): Player[] {
  const query = (filters.search ?? '').trim().toLowerCase();

  return players.filter((p) => {
    if (filters.pool && filters.pool !== 'all' && p.pool !== filters.pool) {
      return false;
    }
    if (filters.role && filters.role !== 'all' && p.role !== filters.role) {
      return false;
    }
    if (filters.country && filters.country !== 'all' && p.country !== filters.country) {
      return false;
    }
    if (filters.franchise && filters.franchise !== 'all') {
      const playedFor =
        p.ipl2023To2025Teams?.includes(filters.franchise) ||
        p.historicalStats.recentSeasons.some((s) => s.team === filters.franchise);
      if (!playedFor) return false;
    }
    if (filters.battingHand && filters.battingHand !== 'all' && p.battingHand !== filters.battingHand) {
      return false;
    }
    if (filters.bowlingCategory && filters.bowlingCategory !== 'all' && p.bowlingCategory !== filters.bowlingCategory) {
      return false;
    }
    if (filters.overseas === 'domestic' && p.isOverseas) {
      return false;
    }
    if (filters.overseas === 'overseas' && !p.isOverseas) {
      return false;
    }
    if (
      filters.setCategory &&
      filters.setCategory !== 'all' &&
      p.auctionSet !== filters.setCategory
    ) {
      return false;
    }
    if (
      filters.minPriceLakhs !== undefined &&
      p.basePriceLakhs < filters.minPriceLakhs
    ) {
      return false;
    }
    if (
      filters.maxPriceLakhs !== undefined &&
      p.basePriceLakhs > filters.maxPriceLakhs
    ) {
      return false;
    }
    if (filters.season && filters.season !== 'all') {
      const hasSeason =
        p.historicalStats.recentSeasons.some((s) => s.season === filters.season) ||
        p.seasonsPlayed?.includes(filters.season);
      if (!hasSeason) return false;
    }
    if (query) {
      const haystack = `${p.name} ${p.country} ${p.role} ${p.bowlingStyle} ${
        p.ipl2023To2025Teams?.join(' ') ?? ''
      } ${p.derivedRatings.specialties?.join(' ') ?? ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function sortPlayers(
  players: readonly Player[],
  sort: PlayerSortOptions
): Player[] {
  const factor = sort.direction === 'asc' ? 1 : -1;
  const copy = [...players];
  const collator = new Intl.Collator(undefined, { sensitivity: 'base' });

  copy.sort((a, b) => {
    switch (sort.field) {
      case 'name':
        return factor * collator.compare(a.name, b.name);
      case 'basePriceLakhs':
        return factor * (a.basePriceLakhs - b.basePriceLakhs);
      case 'overall':
        return factor * (a.derivedRatings.overall - b.derivedRatings.overall);
      case 'batting':
        return factor * (a.derivedRatings.batting - b.derivedRatings.batting);
      case 'bowling':
        return factor * (a.derivedRatings.bowling - b.derivedRatings.bowling);
      case 'runs': {
        const ra = a.historicalStats.runs ?? -1;
        const rb = b.historicalStats.runs ?? -1;
        if (ra === -1 && rb === -1) return factor * (a.derivedRatings.batting - b.derivedRatings.batting);
        if (ra === -1) return 1;
        if (rb === -1) return -1;
        return factor * (ra - rb);
      }
      case 'wickets': {
        const wa = a.historicalStats.wickets ?? -1;
        const wb = b.historicalStats.wickets ?? -1;
        if (wa === -1 && wb === -1) return factor * (a.derivedRatings.bowling - b.derivedRatings.bowling);
        if (wa === -1) return 1;
        if (wb === -1) return -1;
        return factor * (wa - wb);
      }
      case 'strikeRate': {
        const sa = a.historicalStats.strikeRate ?? -1;
        const sb = b.historicalStats.strikeRate ?? -1;
        if (sa === -1 && sb === -1) return 0;
        if (sa === -1) return 1;
        if (sb === -1) return -1;
        return factor * (sa - sb);
      }
      case 'economy': {
        const ea = a.historicalStats.economy ?? 999;
        const eb = b.historicalStats.economy ?? 999;
        if (ea === 999 && eb === 999) return 0;
        if (ea === 999) return 1;
        if (eb === 999) return -1;
        return factor * (ea - eb);
      }
    }
  });
  return copy;
}

export function buildAuctionPool(
  allPlayers: readonly Player[],
  mode: AuctionMode
): Player[] {
  const eligible = allPlayers.filter((p) => {
    if (mode === 'legends') return p.pool === 'legends';
    if (mode === 'sprint5') {
      return p.pool === 'modern' && (p.isCapped || p.derivedRatings.overall >= 76);
    }
    return p.pool === 'modern';
  });

  const setRank = new Map<AuctionSetCategory, number>(
    AUCTION_SET_ORDER.map((cat, idx) => [cat, idx])
  );

  const ordered = [...eligible].sort((a, b) => {
    const rankDiff = (setRank.get(a.auctionSet) ?? 99) - (setRank.get(b.auctionSet) ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return b.derivedRatings.overall - a.derivedRatings.overall || a.id.localeCompare(b.id);
  });
  const limit = AUCTION_POOL_SIZE[mode];
  if (ordered.length <= limit) return ordered;
  if (mode !== 'sprint5') return ordered.slice(0, limit);

  // Keep a mix of roles in the short auction so all ten clubs can build a side.
  const quotas: Partial<Record<AuctionSetCategory, number>> = {
    Marquee: 12, 'Capped Batters': 9, 'Capped All-Rounders': 10,
    'Capped Wicketkeepers': 9, 'Capped Fast Bowlers': 12, 'Capped Spinners': 8,
  };
  const selected = new Set<string>();
  for (const [set, count] of Object.entries(quotas)) {
    for (const p of ordered.filter(p => p.auctionSet === set).slice(0, count)) selected.add(p.id);
  }
  for (const p of ordered) {
    if (selected.size >= limit) break;
    selected.add(p.id);
  }
  const overseasLimit = FRANCHISES.length * AUCTION_MODE_RULES[mode].maxOverseasSquad;
  let overseas = ordered.filter(p => selected.has(p.id) && p.isOverseas).length;
  for (const p of [...ordered].reverse()) {
    if (overseas <= overseasLimit) break;
    if (!p.isOverseas || !selected.has(p.id)) continue;
    const replacement = ordered.find(candidate => !candidate.isOverseas && !selected.has(candidate.id));
    if (!replacement) break;
    selected.delete(p.id);
    selected.add(replacement.id);
    overseas--;
  }
  // Sprint teams need three bowling options each. Keep enough domestic
  // options in the pool even if overseas slots are used by batters.
  const targetDomesticBowlers = FRANCHISES.length * Math.ceil(
    AUCTION_MODE_RULES[mode].matchOvers / AUCTION_MODE_RULES[mode].maxOversPerBowler
  );
  let domesticBowlers = ordered.filter(p => selected.has(p.id) && !p.isOverseas && isViableBowler(p)).length;
  for (const candidate of ordered) {
    if (domesticBowlers >= targetDomesticBowlers) break;
    if (selected.has(candidate.id) || candidate.isOverseas || !isViableBowler(candidate)) continue;
    const replace = [...ordered].reverse().find(p =>
      selected.has(p.id) && !isViableBowler(p) && !p.isWicketkeeper);
    if (!replace) break;
    selected.delete(replace.id);
    selected.add(candidate.id);
    domesticBowlers++;
  }
  return ordered.filter(p => selected.has(p.id));
}

export interface CricsheetMatchJSON {
  info?: {
    season?: string | number;
    dates?: string[];
    venue?: string;
    city?: string;
    teams?: string[];
    players?: Record<string, string[]>;
    registry?: {
      people?: Record<string, string>;
    };
  };
  innings?: Array<{
    team: string;
    overs?: Array<{
      over: number;
      deliveries?: Array<{
        batter: string;
        bowler: string;
        non_striker?: string;
        runs?: { batter?: number; extras?: number; total?: number };
        extras?: { wides?: number; noballs?: number; byes?: number; legbyes?: number };
        wickets?: Array<{
          kind?: string;
          player_out?: string;
          fielders?: Array<{ name?: string }>;
        }>;
      }>;
    }>;
  }>;
}

function mapTeamNameToCode(teamName: string | undefined): FranchiseCode | undefined {
  if (!teamName) return undefined;
  const t = teamName.toLowerCase();
  if (t.includes('mumbai')) return 'MI';
  if (t.includes('chennai')) return 'CSK';
  if (t.includes('bengaluru') || t.includes('bangalore')) return 'RCB';
  if (t.includes('kolkata')) return 'KKR';
  if (t.includes('delhi')) return 'DC';
  if (t.includes('punjab')) return 'PBKS';
  if (t.includes('rajasthan')) return 'RR';
  if (t.includes('hyderabad') || t.includes('deccan')) return 'SRH';
  if (t.includes('gujarat')) return 'GT';
  if (t.includes('lucknow')) return 'LSG';
  return undefined;
}

function mapVenueToId(venueName: string | undefined, city: string | undefined): string {
  const v = `${venueName ?? ''} ${city ?? ''}`.toLowerCase();
  if (v.includes('wankhede')) return 'wankhede';
  if (v.includes('chidambaram') || v.includes('chepauk') || v.includes('chennai')) return 'chepauk';
  if (v.includes('chinnaswamy') || v.includes('bengaluru') || v.includes('bangalore')) return 'chinnaswamy';
  if (v.includes('eden gardens') || v.includes('kolkata')) return 'eden_gardens';
  if (v.includes('arun jaitley') || v.includes('feroz shah') || v.includes('delhi')) return 'arun_jaitley';
  if (v.includes('mullanpur') || v.includes('maharaja yadavindra')) return 'mullanpur';
  if (v.includes('sawai mansingh') || v.includes('jaipur')) return 'sawai_mansingh';
  if (v.includes('rajiv gandhi') || v.includes('uppal') || v.includes('hyderabad')) return 'uppal';
  if (v.includes('narendra modi') || v.includes('motera') || v.includes('ahmedabad')) return 'narendra_modi';
  if (v.includes('ekana') || v.includes('lucknow')) return 'ekana';
  return 'other';
}

function stripSuffix(name: string): string {
  return name.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

const KNOWN_ALIASES: Record<string, string> = {
  'nithish kumar reddy': 'nitish kumar reddy',
  'v shankar': 'vijay shankar',
  'mp yadav': 'mayank yadav',
  'sh johnson': 'spencer johnson',
  'n thushara': 'nuwan thushara',
  's joseph': 'shamar joseph',
  'n burger': 'nandre burger',
  'j yadav': 'jayant yadav',
  'saurav chauhan': 'saurabh chauhan',
  'v suryavanshi': 'vaibhav suryavanshi',
  'as roy': 'anukul roy',
  'sb dubey': 'shubham dubey',
  'a manohar': 'abhinav manohar',
  'ms bhandage': 'manoj bhandage',
  'p dubey': 'praveen dubey',
  's gopal': 'shreyas gopal',
  'r goyal': 'raghav goyal',
  'k kartikeya': 'kumar kartikeya',
  'm vohra': 'manan vohra',
  'sn khan': 'sarfaraz khan',
  'subhransu senapati': 'subhranshu senapati',
  'rv patel': 'ripal patel',
  'm ashwin': 'murugan ashwin',
  's kaul': 'siddarth kaul',
  'sd lad': 'siddhesh lad',
  'r dhawan': 'rishi dhawan',
  'jalaj s saxena': 'jalaj saxena',
  'rr raje': 'rohan raje',
  'rk bhui': 'ricky bhui',
  'liton das': 'litton das',
  'mv boucher': 'mark boucher',
  'w jaffer': 'wasim jaffer',
  'sa asnodkar': 'swapnil asnodkar',
  'pc valthaty': 'paul valthaty',
  'ms bisla': 'manvinder bisla',
  'ss tiwary': 'saurabh tiwary',
  'am nayar': 'abhishek nayar',
  'tl suman': 'tirumalasetti suman',
  'sp goswami': 'shreevats goswami',
  'sk trivedi': 'siddharth trivedi',
  'ms gony': 'manpreet gony',
  'h klaasen': 'heinrich klaasen',
  'n pooran': 'nicholas pooran',
  'tm head': 'travis head',
  's dube': 'shivam dube',
  'jg bethell': 'jacob bethell',
  'rd rickelton': 'ryan rickelton',
  'd ferreira': 'donovan ferreira',
  'mj henry': 'matt henry',
  'pvd chameera': 'dushmantha chameera',
  'c sakariya': 'chetan sakariya',
  'am ghazanfar': 'allah ghazanfar',
  'ka maharaj': 'keshav maharaj',
  'au rashid': 'adil rashid',
  'vg arora': 'vaibhav arora',
  'a kamboj': 'anshul kamboj',
  'sk rasheed': 'shaik rasheed',
  'mk lomror': 'mahipal lomror',
  'r minz': 'robin minz',
  'ks rathore': 'kunal rathore',
  'mj suthar': 'manav suthar',
  'ds rathi': 'digvesh rathi',
  'v nigam': 'vipraj nigam',
  'v puthur': 'vignesh puthur',
  'va kulkarni': 'arshin kulkarni',
  'ra bawa': 'raj angad bawa',
  'sz mulani': 'shams mulani',
  'dg nalkande': 'darshan nalkande',
  'kr sen': 'kuldeep sen',
  'kl nagarkoti': 'kamlesh nagarkoti',
  'pvsn raju': 'satyanarayana raju',
  'kt maphaka': 'kwena maphaka',
  'dj jacobs': 'beon jacobs',
  'xc bartlett': 'xavier bartlett',
  'c connolly': 'cooper connolly',
  'yv dhull': 'yash dhull',
  'ph solanki': 'prashant solanki',
  'kk nair': 'karun nair',
  'ns naik': 'nikhil naik',
  'b indrajith': 'baba indrajith',
  'sp jackson': 'sheldon jackson',
  'v kaverappa': 'vidwath kaverappa',
  'pn mankad': 'prerak mankad',
  'ss prabhudessai': 'suyash prabhudessai',
  'li meriwala': 'lukman meriwala',
  'a mhatre': 'ayush mhatre',
  'mj owen': 'mitch owen',
  'rj gleeson': 'richard gleeson',
  'lb williams': 'lizaad williams',
  'sd hope': 'shai hope',
  'kr mayers': 'kyle mayers',
  'oc mccoy': 'obed mccoy',
  'md shanaka': 'dasun shanaka',
  'p nissanka': 'pathum nissanka',
  'fa allen': 'finn allen',
  'dr sams': 'daniel sams',
  'rp meredith': 'riley meredith',
  'sa abbott': 'sean abbott',
  'v kohli': 'virat kohli',
  'rg sharma': 'rohit sharma',
  'jj bumrah': 'jasprit bumrah',
  'sa yadav': 'suryakumar yadav',
  'hh pandya': 'hardik pandya',
  'ra jadeja': 'ravindra jadeja',
  'r ashwin': 'ravichandran ashwin',
  'ys chahal': 'yuzvendra chahal',
  'cv varun': 'varun chakaravarthy',
  'ybk jaiswal': 'yashasvi jaiswal',
  'sv samson': 'sanju samson',
  'rr pant': 'rishabh pant',
  'ss iyer': 'shreyas iyer',
  'jc buttler': 'jos buttler',
  'sp narine': 'sunil narine',
  'ad russell': 'andre russell',
  'ta boult': 'trent boult',
  'pj cummins': 'pat cummins',
  'ma starc': 'mitchell starc',
  'jr hazlewood': 'josh hazlewood',
  'rd gaikwad': 'ruturaj gaikwad',
  'sk raina': 'suresh raina',
  'ab de villiers': 'ab de villiers',
  'ch gayle': 'chris gayle',
  'sr tendulkar': 'sachin tendulkar',
  'v sehwag': 'virender sehwag',
  'g gambhir': 'gautam gambhir',
  's dhawan': 'shikhar dhawan',
  'ka pollard': 'kieron pollard',
  'dj bravo': 'dwayne bravo',
  'sl malinga': 'lasith malinga',
  'sr watson': 'shane watson',
  'da warner': 'david warner',
  'b kumar': 'bhuvneshwar kumar',
  'dl chahar': 'deepak chahar',
  'hv patel': 'harshal patel',
  'kk ahmed': 'khaleel ahmed',
  'mj santner': 'mitchell santner',
  'ls livingstone': 'liam livingstone',
  'sm curran': 'sam curran',
  'gj maxwell': 'glenn maxwell',
  'mp stoinis': 'marcus stoinis',
  'mr marsh': 'mitchell marsh',
  'ar patel': 'axar patel',
  'kh pandya': 'krunal pandya',
  'rm patidar': 'rajat patidar',
  'b sai sudharsan': 'sai sudharsan',
  'nt tilak varma': 'tilak varma',
  'rk singh': 'rinku singh',
  'sn thakur': 'shardul thakur',
  'f du plessis': 'faf du plessis',
  'da miller': 'david miller',
  'so hetmyer': 'shimron hetmyer',
  't stubbs': 'tristan stubbs',
  'th david': 'tim david',
  'dp conway': 'devon conway',
  'ak markram': 'aiden markram',
  'am rahane': 'ajinkya rahane',
  'vr iyer': 'venkatesh iyer',
  'n rana': 'nitish rana',
  'd padikkal': 'devdutt padikkal',
  'ra tripathi': 'rahul tripathi',
  'ma agarwal': 'mayank agarwal',
  'pp shaw': 'prithvi shaw',
  'mk pandey': 'manish pandey',
  'dj hooda': 'deepak hooda',
  'se rutherford': 'sherfane rutherford',
  'ks williamson': 'kane williamson',
  'q de kock': 'quinton de kock',
  'pd salt': 'phil salt',
  'dhruv jurel': 'dhruv jurel',
  'jm bairstow': 'jonny bairstow',
  'wp saha': 'wriddhiman saha',
  'kd karthik': 'dinesh karthik',
  'ms dhoni': 'ms dhoni',
  'kl rahul': 'kl rahul',
  'vijay shankar': 'vijay shankar',
  'r tewatia': 'rahul tewatia',
  'r parag': 'riyan parag',
  'm pathirana': 'matheesha pathirana',
  'a zampa': 'adam zampa',
  'm theekshana': 'maheesh theekshana',
  'pw hasaranga': 'wanindu hasaranga',
  'rd chahar': 'rahul chahar',
  'r sai kishore': 'r sai kishore',
  'pp chawla': 'piyush chawla',
  'kv sharma': 'karn sharma',
  'm markande': 'mayank markande',
  'mm sharma': 'mohit sharma',
  'm prasidh krishna': 'prasidh krishna',
  'ut yadav': 'umesh yadav',
  'i sharma': 'ishant sharma',
  'jd unadkat': 'jaydev unadkat',
  'tu deshpande': 'tushar deshpande',
  'jc archer': 'jofra archer',
  'lh ferguson': 'lockie ferguson',
  'a nortje': 'anrich nortje',
  'g coetzee': 'gerald coetzee',
  'nt ellis': 'nathan ellis',
  'ma wood': 'mark wood',
  'rjw topley': 'reece topley',
  'as joseph': 'alzarri joseph',
  'l ngidi': 'lungi ngidi',
  'jp behrendorff': 'jason behrendorff',
  'dw steyn': 'dale steyn',
  'b lee': 'brett lee',
  'mg johnson': 'mitchell johnson',
  'sk warne': 'shane warne',
  'm muralitharan': 'muttiah muralitharan',
  'a kumble': 'anil kumble',
  'harbhajan singh': 'harbhajan singh',
  'z khan': 'zaheer khan',
  'a nehra': 'ashish nehra',
  'jh kallis': 'jacques kallis',
  'ac gilchrist': 'adam gilchrist',
  'kc sangakkara': 'kumar sangakkara',
  'bb mccullum': 'brendon mccullum',
  'rv uthappa': 'robin uthappa',
  'pa patel': 'parthiv patel',
  'at rayudu': 'ambati rayudu',
  'r dravid': 'rahul dravid',
  'sc ganguly': 'sourav ganguly',
  'vvs laxman': 'vvs laxman',
  'se marsh': 'shaun marsh',
  'mek hussey': 'michael hussey',
  'ml hayden': 'matthew hayden',
  'a symonds': 'andrew symonds',
  'aj finch': 'aaron finch',
  'spd smith': 'steve smith',
  'kp pietersen': 'kevin pietersen',
  'ejg morgan': 'eoin morgan',
  'ba stokes': 'ben stokes',
  'ja morkel': 'albie morkel',
  'hm amla': 'hashim amla',
  'jp duminy': 'jp duminy',
  'ch morris': 'chris morris',
  'lrpl taylor': 'ross taylor',
  'dl vettori': 'daniel vettori',
  'shakib al hasan': 'shakib al hasan',
  'st jayasuriya': 'sanath jayasuriya',
  'dpm jayawardene': 'mahela jayawardene',
  'tm dilshan': 'tillakaratne dilshan',
  'ad mathews': 'angelo mathews',
  'wpu vaas': 'chaminda vaas',
  'shoaib akhtar': 'shoaib akhtar',
  'sohail tanvir': 'sohail tanvir',
  'umar gul': 'umar gul',
  'shahid afridi': 'shahid afridi',
  'misbah-ul-haq': 'misbah-ul-haq',
  'rt ponting': 'ricky ponting',
  'gc smith': 'graeme smith',
  'p kumar': 'praveen kumar',
  'mm patel': 'munaf patel',
  's sreesanth': 's sreesanth',
  'l balaji': 'laxmipathy balaji',
  'r vinay kumar': 'vinay kumar',
  'ds kulkarni': 'dhawal kulkarni',
  'pp ojha': 'pragyan ojha',
  'm kartik': 'murali kartik',
  'rr powar': 'ramesh powar',
  'iqbal abdulla': 'iqbal abdulla',
  'sb jakati': 'shadab jakati',
  'r bhatia': 'rajat bhatia',
  'str binny': 'stuart binny',
  'km jadhav': 'kedar jadhav',
  'mk tiwary': 'manoj tiwary',
  's badrinath': 'subramaniam badrinath',
  'ik pathan': 'irfan pathan',
  'yk pathan': 'yusuf pathan',
  'm vijay': 'murali vijay',
  'nv ojha': 'naman ojha',
  'gd mcgrath': 'glenn mcgrath',
  'sm pollock': 'shaun pollock',
  'm morkel': 'morne morkel',
  'imran tahir': 'imran tahir',
  'k rabada': 'kagiso rabada',
  'm shami': 'mohammed shami',
  'mm ali': 'moeen ali',
  'wg jacks': 'will jacks',
  'm jansen': 'marco jansen',
  'dj mitchell': 'daryl mitchell',
  'gd phillips': 'glenn phillips',
  'r ravindra': 'rachin ravindra',
  'hc brook': 'harry brook',
  'a rashid': 'adil rashid',
  't shamsi': 'tabraiz shamsi',
  'aj hosein': 'akeal hosein',
  'r powell': 'rovman powell',
  'r shepherd': 'romario shepherd',
  'jo holder': 'jason holder',
  'jp inglis': 'josh inglis',
  'ms wade': 'matthew wade',
  'at carey': 'alex carey',
  'tl seifert': 'tim seifert',
  'd brevis': 'dewald brevis',
  'mw short': 'matthew short',
  'rr rossouw': 'rilee rossouw',
  'd wiese': 'david wiese',
  'v sooryavanshi': 'vaibhav suryavanshi',
  'vaibhav sooryavanshi': 'vaibhav suryavanshi',
  'a mishra': 'amit mishra',
  'm siddharth': 'm siddharth',
  'jm sharma': 'jitesh sharma',
  'ks bharat': 'ks bharat',
  'ak sharma': 'abhishek sharma',
  'y dayal': 'yash dayal',
  'p arya': 'priyansh arya',
  'v arora': 'vaibhav arora',
  'm khan': 'mohsin khan',
  's sharma': 'sandeep sharma',
  'h brar': 'harpreet brar',
  's singh': 'shashank singh',
  'a samad': 'abdul samad',
  'a badoni': 'ayush badoni',
  'k sen': 'kuldeep sen',
  'r salam': 'rasikh salam',
  'm yadav': 'mayank yadav',
  'h rana': 'harshit rana',
  'r bishnoi': 'ravi bishnoi',
  'd jurel': 'dhruv jurel',
  'p singh': 'prabhsimran singh',
  'a porel': 'abishek porel',
  'n wadhera': 'nehal wadhera',
  'n dhir': 'naman dhir',
  'a raghuvanshi': 'angkrish raghuvanshi',
  'm shahrukh khan': 'shahrukh khan',
  'shashank singh': 'shashank singh',
  'suyash sharma': 'suyash sharma',
  'ashutosh sharma': 'ashutosh sharma',
  'yash thakur': 'yash thakur',
  'vyshak vijaykumar': 'vijaykumar vyshak',
  'vijaykumar vyshak': 'vijaykumar vyshak',
  'kuldeep yadav': 'kuldeep yadav',
  'arshdeep singh': 'arshdeep singh',
  't natarajan': 't natarajan',
  'avesh khan': 'avesh khan',
  'mukesh kumar': 'mukesh kumar',
  'mohammed siraj': 'mohammed siraj',
  'umran malik': 'umran malik',
  'yashasvi jaiswal': 'yashasvi jaiswal',
  'shubman gill': 'shubman gill',
  'ishaan kishan': 'ishan kishan',
  'ishan kishan': 'ishan kishan',
  'washington sundar': 'washington sundar',
  'shivam dube': 'shivam dube',
  'krunal pandya': 'krunal pandya',
  'rahul chahar': 'rahul chahar',
  'deepak chahar': 'deepak chahar',
  'noor ahmad': 'noor ahmad',
  'rahmanullah gurbaz': 'rahmanullah gurbaz',
  'fazalhaq farooqi': 'fazalhaq farooqi',
  'naveen-ul-haq': 'naveen-ul-haq',
  'mustafizur rahman': 'mustafizur rahman',
  'azmatullah omarzai': 'azmatullah omarzai',
  'mohammad nabi': 'mohammad nabi',
  'mujeeb ur rahman': 'mujeeb ur rahman',
  'sikandar raza': 'sikandar raza',
  'dushmantha chameera': 'dushmantha chameera',
  'nuwan thushara': 'nuwan thushara',
  'kusal mendis': 'kusal mendis',
  'nandre burger': 'nandre burger',
  'shamar joseph': 'shamar joseph',
  'ryan rickelton': 'ryan rickelton',
  'j fraser-mcgurk': 'jake fraser-mcgurk',
  'spencer johnson': 'spencer johnson',
  'mitch marsh': 'mitchell marsh',
  'nitish kumar reddy': 'nitish kumar reddy',
  'k nitish kumar reddy': 'nitish kumar reddy',
  'p salt': 'phil salt',
  'b saisu': 'sai sudharsan',
  'c green': 'cameron green',
  's rutherford': 'sherfane rutherford',
  'd conway': 'devon conway',
  'k maharaj': 'keshav maharaj',
  'j overton': 'jamie overton',
  'b carse': 'brydon carse',
  'l wood': 'luke wood',
  'c bosch': 'corbin bosch',
  'x bartlett': 'xavier bartlett',
  'k maphaka': 'kwena maphaka',
  'l pretorius': 'lhuan-dre pretorius',
  'r gleeson': 'richard gleeson',
  'l williams': 'lizaad williams',
  's hope': 'shai hope',
  'k mayers': 'kyle mayers',
  'o mccoy': 'obed mccoy',
  'g naib': 'gulbadin naib',
  'd shanaka': 'dasun shanaka',
  's atal': 'sediqullah atal',
  'e malinga': 'eshan malinga',
  's meredith': 'riley meredith',
  'r meredith': 'riley meredith',
  'd sams': 'daniel sams',
  's abbott': 'sean abbott',
  'a turner': 'ashton turner',
  'he van der dussen': 'rassie van der dussen',
  'r van der dussen': 'rassie van der dussen',
  'l das': 'litton das',
  'm henry': 'matt henry',
};

interface PhaseAcc {
  balls: number;
  runs: number;
  bowlBalls: number;
  bowlRuns: number;
  wickets: number;
}

interface MatchupAcc {
  balls: number;
  runs: number;
  dismissals: number;
}

interface VenueAcc {
  matches: Set<string>;
  runs: number;
  ballsFaced: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
}

interface SeasonAcc {
  matches: Set<string>;
  teams: Map<FranchiseCode, number>;
  batInnings: Set<string>;
  dismissedInnings: Set<string>;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  inningsScores: Map<string, { runs: number; notOut: boolean }>;
  bowlInnings: Set<string>;
  bowlBalls: number;
  bowlRuns: number;
  wickets: number;
  matchBowl: Map<string, { w: number; r: number }>;
  catches: number;
  runOuts: number;
  stumpings: number;
}

interface WindowAcc {
  matches: Set<string>;
  batInnings: Set<string>;
  dismissals: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  dotBallsFaced: number;
  wickets: number;
  bowlBalls: number;
  bowlRuns: number;
  pp: PhaseAcc;
  mid: PhaseAcc;
  death: PhaseAcc;
  vsPace: MatchupAcc;
  vsSpin: MatchupAcc;
  vsLeftArm: MatchupAcc;
  vsRightArm: MatchupAcc;
  vsLeftHand: MatchupAcc;
  vsRightHand: MatchupAcc;
}

interface PlayerAccumulator {
  cricsheetId?: string;
  matches: Set<string>;
  teams: Set<FranchiseCode>;
  batInnings: Set<string>;
  dismissedInnings: Set<string>;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  dotBallsFaced: number;
  dismissals: number;
  inningsScores: Map<string, { runs: number; notOut: boolean }>;
  bowlInnings: Set<string>;
  bowlBalls: number;
  bowlRuns: number;
  wickets: number;
  fourWickets: number;
  fiveWickets: number;
  bestWkts: number;
  bestRuns: number;
  catches: number;
  runOuts: number;
  stumpings: number;
  pp: PhaseAcc;
  mid: PhaseAcc;
  death: PhaseAcc;
  vsPace: MatchupAcc;
  vsSpin: MatchupAcc;
  vsLeftArm: MatchupAcc;
  vsRightArm: MatchupAcc;
  vsLeftHand: MatchupAcc;
  vsRightHand: MatchupAcc;
  venues: Map<string, VenueAcc>;
  seasons: Map<number, SeasonAcc>;
  recent2023: WindowAcc;
}

function makePhaseAcc(): PhaseAcc {
  return { balls: 0, runs: 0, bowlBalls: 0, bowlRuns: 0, wickets: 0 };
}

function makeMatchupAcc(): MatchupAcc {
  return { balls: 0, runs: 0, dismissals: 0 };
}

function makeWindowAcc(): WindowAcc {
  return {
    matches: new Set(),
    batInnings: new Set(),
    dismissals: 0,
    runs: 0,
    ballsFaced: 0,
    fours: 0,
    sixes: 0,
    dotBallsFaced: 0,
    wickets: 0,
    bowlBalls: 0,
    bowlRuns: 0,
    pp: makePhaseAcc(),
    mid: makePhaseAcc(),
    death: makePhaseAcc(),
    vsPace: makeMatchupAcc(),
    vsSpin: makeMatchupAcc(),
    vsLeftArm: makeMatchupAcc(),
    vsRightArm: makeMatchupAcc(),
    vsLeftHand: makeMatchupAcc(),
    vsRightHand: makeMatchupAcc(),
  };
}

function makeSeasonAcc(): SeasonAcc {
  return {
    matches: new Set(),
    teams: new Map(),
    batInnings: new Set(),
    dismissedInnings: new Set(),
    runs: 0,
    ballsFaced: 0,
    fours: 0,
    sixes: 0,
    inningsScores: new Map(),
    bowlInnings: new Set(),
    bowlBalls: 0,
    bowlRuns: 0,
    wickets: 0,
    matchBowl: new Map(),
    catches: 0,
    runOuts: 0,
    stumpings: 0,
  };
}

function getOrCreateAcc(map: Map<string, PlayerAccumulator>, key: string): PlayerAccumulator {
  let acc = map.get(key);
  if (!acc) {
    acc = {
      matches: new Set(),
      teams: new Set(),
      batInnings: new Set(),
      dismissedInnings: new Set(),
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      dotBallsFaced: 0,
      dismissals: 0,
      inningsScores: new Map(),
      bowlInnings: new Set(),
      bowlBalls: 0,
      bowlRuns: 0,
      wickets: 0,
      fourWickets: 0,
      fiveWickets: 0,
      bestWkts: 0,
      bestRuns: 999,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
      pp: makePhaseAcc(),
      mid: makePhaseAcc(),
      death: makePhaseAcc(),
      vsPace: makeMatchupAcc(),
      vsSpin: makeMatchupAcc(),
      vsLeftArm: makeMatchupAcc(),
      vsRightArm: makeMatchupAcc(),
      vsLeftHand: makeMatchupAcc(),
      vsRightHand: makeMatchupAcc(),
      venues: new Map(),
      seasons: new Map(),
      recent2023: makeWindowAcc(),
    };
    map.set(key, acc);
  }
  return acc;
}

function toPhaseSplit(p: PhaseAcc): PhaseSplit | null {
  if (p.balls === 0 && p.bowlBalls === 0) return null;
  return {
    balls: p.balls,
    runs: p.runs,
    strikeRate: p.balls > 0 ? Number(((p.runs / p.balls) * 100).toFixed(2)) : null,
    bowlBalls: p.bowlBalls,
    bowlRuns: p.bowlRuns,
    wickets: p.wickets,
    economy: p.bowlBalls > 0 ? Number(((p.bowlRuns / p.bowlBalls) * 6).toFixed(2)) : null,
  };
}

function toMatchupSplit(m: MatchupAcc, asBowler = false): MatchupSplit | null {
  if (m.balls === 0) return null;
  return {
    balls: m.balls,
    runs: m.runs,
    dismissals: m.dismissals,
    strikeRate: asBowler ? null : Number(((m.runs / m.balls) * 100).toFixed(2)),
    economy: asBowler ? Number(((m.runs / m.balls) * 6).toFixed(2)) : null,
    wickets: asBowler ? m.dismissals : null,
  };
}

function computeBattingMilestones(scores: Map<string, { runs: number; notOut: boolean }>) {
  let hs = 0;
  let hsNotOut = false;
  let fifties = 0;
  let hundreds = 0;
  let ducks = 0;
  let notOuts = 0;
  for (const s of scores.values()) {
    if (s.notOut) notOuts++;
    if (s.runs > hs || (s.runs === hs && s.notOut && !hsNotOut)) {
      hs = s.runs;
      hsNotOut = s.notOut;
    }
    if (s.runs >= 100) hundreds++;
    else if (s.runs >= 50) fifties++;
    if (s.runs === 0 && !s.notOut) ducks++;
  }
  return {
    highestScore: scores.size > 0 ? `${hs}${hsNotOut ? '*' : ''}` : null,
    fifties,
    hundreds,
    ducks,
    notOuts,
  };
}

/**
 * Matches a raw Cricsheet name to a canonical accumulator key.
 */
function resolveCanonicalKey(
  rawName: string,
  playerLookup: {
    byExact: Map<string, string>;
    byAlias: Map<string, string>;
  }
): string {
  const lower = rawName.trim().toLowerCase();
  if (playerLookup.byAlias.has(lower)) return playerLookup.byAlias.get(lower)!;
  if (playerLookup.byExact.has(lower)) return playerLookup.byExact.get(lower)!;
  return lower;
}

export interface CricsheetImportSummary {
  updatedPlayers: Player[];
  matchedCount: number;
  modernUpdated: number;
  legendsUpdated: number;
  missingPlayers: string[];
  processedMatches: number;
  seasonsCovered: number[];
}

/**
 * Parses Cricsheet IPL ball-by-ball JSON matches and updates matching players'
 * full verified statistics (career, season-by-season, 2023+ window, phase, matchup,
 * venue, fielding) and sample-size-adjusted derivedRatings.
 */
export function importCricsheetMatchesIntoPlayers(
  existingPlayers: readonly Player[],
  matches: readonly CricsheetMatchJSON[]
): CricsheetImportSummary {
  // Build lookup tables for exact, alias, and short-name matching
  const byExact = new Map<string, string>();
  const byAlias = new Map<string, string>();
  const byId = new Map<string, string>();
  const profileByNormName = new Map<string, Player>();

  for (const p of existingPlayers) {
    const clean = stripSuffix(p.name).toLowerCase();
    byExact.set(clean, clean);
    if (p.cricsheetId) byId.set(p.cricsheetId, clean);
    if (!profileByNormName.has(clean)) {
      profileByNormName.set(clean, p);
    }
  }
  for (const [alias, target] of Object.entries(KNOWN_ALIASES)) {
    byAlias.set(alias, target);
  }

  const accMap = new Map<string, PlayerAccumulator>();
  const seasonsSet = new Set<number>();
  let processedMatches = 0;

  matches.forEach((match, matchIdx) => {
    if (!match || !Array.isArray(match.innings)) return;
    processedMatches++;

    const matchId = `${match.info?.dates?.[0] ?? 'm'}_${matchIdx}`;
    const rawSeason = match.info?.season;
    const seasonYear =
      typeof rawSeason === 'number'
        ? rawSeason
        : parseInt(String(rawSeason ?? '2024').slice(0, 4), 10) || 2024;
    seasonsSet.add(seasonYear);
    const isModernWindow = seasonYear >= 2023;
    const venueId = mapVenueToId(match.info?.venue, match.info?.city);
    const registry = match.info?.registry?.people ?? {};
    const matchAliases = new Map(byAlias);
    for (const [name, id] of Object.entries(registry)) {
      const canonical = byId.get(id);
      if (canonical) matchAliases.set(name.toLowerCase(), canonical);
    }
    const lookup = { byExact, byAlias: matchAliases };

    // Register participating squads and their teams
    if (match.info?.players) {
      for (const [teamName, roster] of Object.entries(match.info.players)) {
        const teamCode = mapTeamNameToCode(teamName);
        for (const pName of roster) {
          const key = resolveCanonicalKey(pName, lookup);
          const acc = getOrCreateAcc(accMap, key);
          if (registry[pName] && !acc.cricsheetId) {
            acc.cricsheetId = registry[pName];
          }
          acc.matches.add(matchId);
          if (teamCode) acc.teams.add(teamCode);

          let sAcc = acc.seasons.get(seasonYear);
          if (!sAcc) {
            sAcc = makeSeasonAcc();
            acc.seasons.set(seasonYear, sAcc);
          }
          sAcc.matches.add(matchId);
          if (teamCode) {
            sAcc.teams.set(teamCode, (sAcc.teams.get(teamCode) ?? 0) + 1);
          }

          if (isModernWindow) acc.recent2023.matches.add(matchId);
          if (venueId !== 'other') {
            let vAcc = acc.venues.get(venueId);
            if (!vAcc) {
              vAcc = { matches: new Set(), runs: 0, ballsFaced: 0, wickets: 0, ballsBowled: 0, runsConceded: 0 };
              acc.venues.set(venueId, vAcc);
            }
            vAcc.matches.add(matchId);
          }
        }
      }
    }

    match.innings.forEach((inn, innIdx) => {
      const innKey = `${matchId}_inn${innIdx}`;
      const matchBowlingWkts = new Map<string, { w: number; r: number }>();

      for (const overObj of inn.overs ?? []) {
        const overNum = overObj.over;
        const phase = overNum < 6 ? 'pp' : overNum < 15 ? 'mid' : 'death';

        for (const del of overObj.deliveries ?? []) {
          const batKey = resolveCanonicalKey(del.batter, lookup);
          const bowlKey = resolveCanonicalKey(del.bowler, lookup);
          const batAcc = getOrCreateAcc(accMap, batKey);
          const bowlAcc = getOrCreateAcc(accMap, bowlKey);

          const batProfile = profileByNormName.get(batKey);
          const bowlProfile = profileByNormName.get(bowlKey);
          const isLeftHandBatter = batProfile?.battingHand === 'Left-hand';
          const isLeftArmBowler = bowlProfile?.bowlingStyle.toLowerCase().includes('left-arm') ?? false;
          const isSpinBowler = bowlProfile?.bowlingCategory === 'spin';

          batAcc.matches.add(matchId);
          bowlAcc.matches.add(matchId);
          batAcc.batInnings.add(innKey);
          bowlAcc.bowlInnings.add(innKey);

          let batS = batAcc.seasons.get(seasonYear);
          if (!batS) { batS = makeSeasonAcc(); batAcc.seasons.set(seasonYear, batS); }
          let bowlS = bowlAcc.seasons.get(seasonYear);
          if (!bowlS) { bowlS = makeSeasonAcc(); bowlAcc.seasons.set(seasonYear, bowlS); }
          batS.batInnings.add(innKey);
          bowlS.bowlInnings.add(innKey);

          if (!batAcc.inningsScores.has(innKey)) {
            batAcc.inningsScores.set(innKey, { runs: 0, notOut: true });
          }
          if (!batS.inningsScores.has(innKey)) {
            batS.inningsScores.set(innKey, { runs: 0, notOut: true });
          }

          if (isModernWindow) {
            batAcc.recent2023.batInnings.add(innKey);
          }

          const isWide = (del.extras?.wides ?? 0) > 0;
          const isNoBall = (del.extras?.noballs ?? 0) > 0;
          const isBye = (del.extras?.byes ?? 0) > 0;
          const isLegBye = (del.extras?.legbyes ?? 0) > 0;
          const batterRuns = del.runs?.batter ?? 0;
          const totalRuns = del.runs?.total ?? batterRuns;
          const bowlerConceded = isBye || isLegBye ? 0 : totalRuns;

          // Batting updates (wides don't count as ball faced)
          if (!isWide) {
            batAcc.ballsFaced += 1;
            batAcc.runs += batterRuns;
            batS.ballsFaced += 1;
            batS.runs += batterRuns;
            if (batterRuns === 4) { batAcc.fours += 1; batS.fours += 1; }
            if (batterRuns === 6) { batAcc.sixes += 1; batS.sixes += 1; }
            if (batterRuns === 0 && !isBye && !isLegBye) batAcc.dotBallsFaced += 1;

            batAcc.inningsScores.get(innKey)!.runs += batterRuns;
            batS.inningsScores.get(innKey)!.runs += batterRuns;

            const pAcc = batAcc[phase];
            pAcc.balls += 1;
            pAcc.runs += batterRuns;

            if (bowlProfile) {
              const vsCat = isSpinBowler ? batAcc.vsSpin : batAcc.vsPace;
              vsCat.balls += 1;
              vsCat.runs += batterRuns;
              const vsArm = isLeftArmBowler ? batAcc.vsLeftArm : batAcc.vsRightArm;
              vsArm.balls += 1;
              vsArm.runs += batterRuns;
            }

            if (isModernWindow) {
              batAcc.recent2023.ballsFaced += 1;
              batAcc.recent2023.runs += batterRuns;
              if (batterRuns === 4) batAcc.recent2023.fours += 1;
              if (batterRuns === 6) batAcc.recent2023.sixes += 1;
              if (batterRuns === 0 && !isBye && !isLegBye) batAcc.recent2023.dotBallsFaced += 1;
              batAcc.recent2023[phase].balls += 1;
              batAcc.recent2023[phase].runs += batterRuns;
              if (bowlProfile) {
                const wc = isSpinBowler ? batAcc.recent2023.vsSpin : batAcc.recent2023.vsPace;
                wc.balls += 1;
                wc.runs += batterRuns;
                const wa = isLeftArmBowler ? batAcc.recent2023.vsLeftArm : batAcc.recent2023.vsRightArm;
                wa.balls += 1;
                wa.runs += batterRuns;
              }
            }

            if (venueId !== 'other') {
              const va = batAcc.venues.get(venueId);
              if (va) {
                va.ballsFaced += 1;
                va.runs += batterRuns;
              }
            }
          }

          // Bowling updates
          if (!isWide && !isNoBall) {
            bowlAcc.bowlBalls += 1;
            bowlS.bowlBalls += 1;
            bowlAcc[phase].bowlBalls += 1;
            if (isModernWindow) {
              bowlAcc.recent2023.bowlBalls += 1;
              bowlAcc.recent2023[phase].bowlBalls += 1;
            }
            if (batProfile) {
              const vsH = isLeftHandBatter ? bowlAcc.vsLeftHand : bowlAcc.vsRightHand;
              vsH.balls += 1;
              vsH.runs += bowlerConceded;
              if (isModernWindow) {
                const wh = isLeftHandBatter ? bowlAcc.recent2023.vsLeftHand : bowlAcc.recent2023.vsRightHand;
                wh.balls += 1;
                wh.runs += bowlerConceded;
              }
            }
            if (venueId !== 'other') {
              const va = bowlAcc.venues.get(venueId);
              if (va) va.ballsBowled += 1;
            }
          }
          bowlAcc.bowlRuns += bowlerConceded;
          bowlS.bowlRuns += bowlerConceded;
          bowlAcc[phase].bowlRuns += bowlerConceded;
          if (isModernWindow) {
            bowlAcc.recent2023.bowlRuns += bowlerConceded;
            bowlAcc.recent2023[phase].bowlRuns += bowlerConceded;
          }
          if (venueId !== 'other') {
            const va = bowlAcc.venues.get(venueId);
            if (va) va.runsConceded += bowlerConceded;
          }

          const curMatchBowl = matchBowlingWkts.get(bowlKey) ?? { w: 0, r: 0 };
          curMatchBowl.r += bowlerConceded;
          const curSeasonBowl = bowlS.matchBowl.get(matchId) ?? { w: 0, r: 0 };
          curSeasonBowl.r += bowlerConceded;

          // Wickets & Fielding
          for (const wkt of del.wickets ?? []) {
            const isBowlerWicket =
              Boolean(wkt.kind) &&
              wkt.kind !== 'run out' &&
              wkt.kind !== 'retired hurt' &&
              wkt.kind !== 'retired out' &&
              wkt.kind !== 'obstructing the field';

            if (wkt.player_out) {
              const outKey = resolveCanonicalKey(wkt.player_out, lookup);
              const outAcc = getOrCreateAcc(accMap, outKey);
              let outS = outAcc.seasons.get(seasonYear);
              if (!outS) { outS = makeSeasonAcc(); outAcc.seasons.set(seasonYear, outS); }
              if (wkt.kind !== 'retired hurt') {
                outAcc.dismissals += 1;
                outAcc.dismissedInnings.add(innKey);
                outS.dismissedInnings.add(innKey);
                if (!outAcc.inningsScores.has(innKey)) {
                  outAcc.inningsScores.set(innKey, { runs: 0, notOut: false });
                } else {
                  outAcc.inningsScores.get(innKey)!.notOut = false;
                }
                if (!outS.inningsScores.has(innKey)) {
                  outS.inningsScores.set(innKey, { runs: 0, notOut: false });
                } else {
                  outS.inningsScores.get(innKey)!.notOut = false;
                }
                if (isModernWindow) outAcc.recent2023.dismissals += 1;
                if (isBowlerWicket && bowlProfile && outKey === batKey) {
                  const vsCat = isSpinBowler ? outAcc.vsSpin : outAcc.vsPace;
                  vsCat.dismissals += 1;
                  const vsArm = isLeftArmBowler ? outAcc.vsLeftArm : outAcc.vsRightArm;
                  vsArm.dismissals += 1;
                  if (isModernWindow) {
                    (isSpinBowler ? outAcc.recent2023.vsSpin : outAcc.recent2023.vsPace).dismissals += 1;
                    (isLeftArmBowler ? outAcc.recent2023.vsLeftArm : outAcc.recent2023.vsRightArm).dismissals += 1;
                  }
                }
              }
            }

            if (isBowlerWicket) {
              bowlAcc.wickets += 1;
              bowlS.wickets += 1;
              bowlAcc[phase].wickets += 1;
              curMatchBowl.w += 1;
              curSeasonBowl.w += 1;
              if (isModernWindow) {
                bowlAcc.recent2023.wickets += 1;
                bowlAcc.recent2023[phase].wickets += 1;
              }
              if (batProfile) {
                (isLeftHandBatter ? bowlAcc.vsLeftHand : bowlAcc.vsRightHand).dismissals += 1;
                if (isModernWindow) {
                  (isLeftHandBatter ? bowlAcc.recent2023.vsLeftHand : bowlAcc.recent2023.vsRightHand).dismissals += 1;
                }
              }
              if (venueId !== 'other') {
                const va = bowlAcc.venues.get(venueId);
                if (va) va.wickets += 1;
              }
            }

            // Fielding credits
            for (const f of wkt.fielders ?? []) {
              if (!f.name) continue;
              const fKey = resolveCanonicalKey(f.name, lookup);
              const fAcc = getOrCreateAcc(accMap, fKey);
              let fS = fAcc.seasons.get(seasonYear);
              if (!fS) { fS = makeSeasonAcc(); fAcc.seasons.set(seasonYear, fS); }
              if (wkt.kind === 'caught' || wkt.kind === 'caught and bowled') {
                fAcc.catches += 1;
                fS.catches += 1;
              } else if (wkt.kind === 'stumped') {
                fAcc.stumpings += 1;
                fS.stumpings += 1;
              } else if (wkt.kind === 'run out') {
                fAcc.runOuts += 1;
                fS.runOuts += 1;
              }
            }
          }

          matchBowlingWkts.set(bowlKey, curMatchBowl);
          bowlS.matchBowl.set(matchId, curSeasonBowl);
        }
      }

      // Per-match best bowling & 4w/5w hauls
      for (const [bKey, perf] of matchBowlingWkts.entries()) {
        const bowlAcc = accMap.get(bKey);
        if (!bowlAcc) continue;
        if (perf.w >= 5) bowlAcc.fiveWickets += 1;
        else if (perf.w >= 4) bowlAcc.fourWickets += 1;
        if (perf.w > bowlAcc.bestWkts || (perf.w === bowlAcc.bestWkts && perf.r < bowlAcc.bestRuns)) {
          bowlAcc.bestWkts = perf.w;
          bowlAcc.bestRuns = perf.r;
        }
      }
    });
  });

  const seasonsCovered = Array.from(seasonsSet).sort((a, b) => a - b);
  const nowIso = new Date().toISOString().slice(0, 10);
  let matchedCount = 0;
  let modernUpdated = 0;
  let legendsUpdated = 0;
  const missingPlayers: string[] = [];

  const updatedPlayers = existingPlayers.map((player) => {
    const normKey = stripSuffix(player.name).toLowerCase();
    const acc = accMap.get(normKey);
    if (!acc || acc.matches.size === 0) {
      missingPlayers.push(player.name);
      return player;
    }

    matchedCount++;
    if (player.pool === 'modern') modernUpdated++;
    else legendsUpdated++;

    const miles = computeBattingMilestones(acc.inningsScores);
    const battingAvg =
      acc.dismissals > 0
        ? Number((acc.runs / acc.dismissals).toFixed(2))
        : acc.runs > 0
        ? acc.runs
        : null;
    const strikeRate =
      acc.ballsFaced > 0 ? Number(((acc.runs / acc.ballsFaced) * 100).toFixed(2)) : null;
    const economy =
      acc.bowlBalls > 0 ? Number(((acc.bowlRuns / acc.bowlBalls) * 6).toFixed(2)) : null;
    const bowlingAvg =
      acc.wickets > 0 ? Number((acc.bowlRuns / acc.wickets).toFixed(2)) : null;
    const bowlingStrikeRate =
      acc.wickets > 0 ? Number((acc.bowlBalls / acc.wickets).toFixed(2)) : null;

    const boundaryPct =
      acc.ballsFaced > 0
        ? Number((((acc.fours + acc.sixes) / acc.ballsFaced) * 100).toFixed(1))
        : null;
    const dotBallPct =
      acc.ballsFaced > 0
        ? Number(((acc.dotBallsFaced / acc.ballsFaced) * 100).toFixed(1))
        : null;
    const dismissalFreq =
      acc.ballsFaced > 0
        ? Number((acc.dismissals / (acc.ballsFaced / 6)).toFixed(3))
        : null;

    // Season-by-season array
    const seasonStats: SeasonStat[] = Array.from(acc.seasons.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([season, s]) => {
        const sMiles = computeBattingMilestones(s.inningsScores);
        const sDismissals = s.dismissedInnings.size;
        let sBestW = 0;
        let sBestR = 999;
        let s4w = 0;
        let s5w = 0;
        for (const p of s.matchBowl.values()) {
          if (p.w >= 5) s5w++;
          else if (p.w >= 4) s4w++;
          if (p.w > sBestW || (p.w === sBestW && p.r < sBestR)) {
            sBestW = p.w;
            sBestR = p.r;
          }
        }
        const primaryTeam = Array.from(s.teams.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
        return {
          season,
          team: primaryTeam,
          matches: s.matches.size,
          innings: s.batInnings.size,
          notOuts: sMiles.notOuts,
          runs: s.runs,
          ballsFaced: s.ballsFaced,
          battingAvg: sDismissals > 0 ? Number((s.runs / sDismissals).toFixed(2)) : s.runs > 0 ? s.runs : null,
          strikeRate: s.ballsFaced > 0 ? Number(((s.runs / s.ballsFaced) * 100).toFixed(2)) : null,
          highestScore: sMiles.highestScore,
          fours: s.fours,
          sixes: s.sixes,
          fifties: sMiles.fifties,
          hundreds: sMiles.hundreds,
          ducks: sMiles.ducks,
          bowlingInnings: s.bowlInnings.size,
          ballsBowled: s.bowlBalls,
          runsConceded: s.bowlRuns,
          wickets: s.wickets,
          economy: s.bowlBalls > 0 ? Number(((s.bowlRuns / s.bowlBalls) * 6).toFixed(2)) : null,
          bowlingAvg: s.wickets > 0 ? Number((s.bowlRuns / s.wickets).toFixed(2)) : null,
          bowlingStrikeRate: s.wickets > 0 ? Number((s.bowlBalls / s.wickets).toFixed(2)) : null,
          bestBowling: sBestW > 0 || s.bowlBalls > 0 ? `${sBestW}/${sBestR === 999 ? 0 : sBestR}` : null,
          fourWickets: s4w,
          fiveWickets: s5w,
          catches: s.catches,
          runOuts: s.runOuts,
          stumpings: s.stumpings,
        };
      });

    // Recent 2023+ window summary
    const w = acc.recent2023;
    const recentWindow2023Plus: WindowSummaryStats | null =
      w.matches.size > 0
        ? {
            matches: w.matches.size,
            innings: w.batInnings.size,
            runs: w.runs,
            ballsFaced: w.ballsFaced,
            strikeRate: w.ballsFaced > 0 ? Number(((w.runs / w.ballsFaced) * 100).toFixed(2)) : null,
            battingAvg: w.dismissals > 0 ? Number((w.runs / w.dismissals).toFixed(2)) : w.runs > 0 ? w.runs : null,
            fours: w.fours,
            sixes: w.sixes,
            wickets: w.wickets,
            ballsBowled: w.bowlBalls,
            runsConceded: w.bowlRuns,
            economy: w.bowlBalls > 0 ? Number(((w.bowlRuns / w.bowlBalls) * 6).toFixed(2)) : null,
            bowlingAvg: w.wickets > 0 ? Number((w.bowlRuns / w.wickets).toFixed(2)) : null,
            boundaryPct: w.ballsFaced > 0 ? Number((((w.fours + w.sixes) / w.ballsFaced) * 100).toFixed(1)) : null,
            dotBallPct: w.ballsFaced > 0 ? Number(((w.dotBallsFaced / w.ballsFaced) * 100).toFixed(1)) : null,
            dismissalFreq: w.ballsFaced > 0 ? Number((w.dismissals / (w.ballsFaced / 6)).toFixed(3)) : null,
            phaseStats: {
              powerplay: toPhaseSplit(w.pp),
              middle: toPhaseSplit(w.mid),
              death: toPhaseSplit(w.death),
            },
            matchupStats: {
              vsPace: toMatchupSplit(w.vsPace),
              vsSpin: toMatchupSplit(w.vsSpin),
              vsLeftArm: toMatchupSplit(w.vsLeftArm),
              vsRightArm: toMatchupSplit(w.vsRightArm),
              vsLeftHand: toMatchupSplit(w.vsLeftHand, true),
              vsRightHand: toMatchupSplit(w.vsRightHand, true),
            },
          }
        : null;

    const venueStats: VenueSplit[] = Array.from(acc.venues.entries())
      .map(([vId, va]) => ({
        venueId: vId,
        matches: va.matches.size,
        runs: va.runs,
        ballsFaced: va.ballsFaced,
        strikeRate: va.ballsFaced > 0 ? Number(((va.runs / va.ballsFaced) * 100).toFixed(2)) : null,
        wickets: va.wickets,
        ballsBowled: va.ballsBowled,
        runsConceded: va.runsConceded,
        economy: va.ballsBowled > 0 ? Number(((va.runsConceded / va.ballsBowled) * 6).toFixed(2)) : null,
      }))
      .sort((a, b) => b.matches - a.matches);

    const historicalStats = {
      matches: acc.matches.size,
      innings: acc.batInnings.size,
      notOuts: miles.notOuts,
      runs: acc.runs,
      ballsFaced: acc.ballsFaced,
      battingAvg,
      strikeRate,
      highestScore: miles.highestScore,
      fours: acc.fours,
      sixes: acc.sixes,
      fifties: miles.fifties,
      hundreds: miles.hundreds,
      ducks: miles.ducks,
      bowlingInnings: acc.bowlInnings.size,
      ballsBowled: acc.bowlBalls,
      runsConceded: acc.bowlRuns,
      wickets: acc.wickets,
      bowlingAvg,
      economy,
      bowlingStrikeRate,
      bestBowling:
        acc.bestWkts > 0 || acc.bowlBalls > 0
          ? `${acc.bestWkts}/${acc.bestRuns === 999 ? 0 : acc.bestRuns}`
          : null,
      fourWickets: acc.fourWickets,
      fiveWickets: acc.fiveWickets,
      catches: acc.catches,
      runOuts: acc.runOuts,
      stumpings: acc.stumpings,
      boundaryPct,
      dotBallPct,
      dismissalFreq,
      recentSeasons: seasonStats,
      recentWindow2023Plus,
      venueStats,
      phaseStats: {
        powerplay: toPhaseSplit(acc.pp),
        middle: toPhaseSplit(acc.mid),
        death: toPhaseSplit(acc.death),
      },
      matchupStats: {
        vsPace: toMatchupSplit(acc.vsPace),
        vsSpin: toMatchupSplit(acc.vsSpin),
        vsLeftArm: toMatchupSplit(acc.vsLeftArm),
        vsRightArm: toMatchupSplit(acc.vsRightArm),
        vsLeftHand: toMatchupSplit(acc.vsLeftHand, true),
        vsRightHand: toMatchupSplit(acc.vsRightHand, true),
      },
      dataProvenance: {
        source: 'Cricsheet IPL Ball-by-Ball Dataset (via cricsheet.org / CC BY 3.0)',
        license: 'Creative Commons Attribution 3.0 Unported (CC BY 3.0)',
        status: 'cricsheet-imported' as const,
        lastUpdated: nowIso,
        seasonsCovered,
        notes: `Computed from ${acc.matches.size} verified Cricsheet IPL match(es) across seasons ${seasonStats[0]?.season ?? ''}–${seasonStats[seasonStats.length - 1]?.season ?? ''}.`,
      },
    };

    const derivedRatings = buildDerivedRatings({
      role: player.role,
      battingHand: player.battingHand,
      bowlingCategory: player.bowlingCategory,
      battingHint: player.derivedRatings.batting,
      bowlingHint: player.derivedRatings.bowling,
      fieldingHint: player.derivedRatings.fielding,
      recentForm: player.derivedRatings.recentForm,
      historicalStats,
      isFromCricsheet: true,
    });

    const teams2023Plus = Array.from(
      new Set(
        seasonStats
          .filter((s) => s.season >= 2023 && s.team)
          .map((s) => mapTeamNameToCode(s.team))
          .filter((code): code is FranchiseCode => code !== undefined)
      )
    );

    return {
      ...player,
      cricsheetId: acc.cricsheetId ?? player.cricsheetId,
      ipl2023To2025Teams: teams2023Plus.length > 0 ? teams2023Plus : player.ipl2023To2025Teams,
      seasonsPlayed: seasonStats.map((s) => s.season),
      historicalStats,
      derivedRatings,
    };
  });

  return {
    updatedPlayers,
    matchedCount,
    modernUpdated,
    legendsUpdated,
    missingPlayers,
    processedMatches,
    seasonsCovered,
  };
}

export function findVenueById(venues: readonly Venue[], id: string): Venue {
  return venues.find((v) => v.id === id) ?? venues[0];
}
