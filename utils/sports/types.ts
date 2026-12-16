export type MatchStatus =
  | 'upcoming'
  | 'live'
  | 'halftime'
  | 'finished'
  | 'postponed'
  | 'cancelled'
  | 'unknown';

export type MatchBroadcaster = {
  id?: number;
  name: string;
  country?: string;
  countryCode?: string;
  logoUrl?: string;
};

export type Match = {
  id: string;
  name: string;
  homeTeam: string;
  awayTeam: string;
  league: string;
  leagueLogoUrl?: string;
  startTime: string;
  timestamp?: number;
  status: MatchStatus;
  minute?: number | null;
  homeScore?: number | null;
  awayScore?: number | null;
  broadcasters: MatchBroadcaster[];
};

// النوع الخاص بمصدر مباريات اليوم الخارجي.
export type ExternalMatch = {
  id: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  time: string;
  status: string;
  channel: string;
  commentator: string;
};

export type ExternalMatchesResponse = {
  status: string;
  timezone: string;
  lastUpdated: string;
  totalMatches: number;
  matches: ExternalMatch[];
};

export type LeagueGroup = {
  league: string;
  matches: ExternalMatch[];
};
