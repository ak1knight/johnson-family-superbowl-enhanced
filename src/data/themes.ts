// Each value is a daisyUI theme in tailwind.config.ts.
export const defaultTheme = { name: 'Family colors', value: 'mytheme' };

export const teamThemes = [
    { division: 'AFC East', teams: [
        { name: 'Buffalo Bills', value: 'buffalobills' },
        { name: 'Miami Dolphins', value: 'miamidolphins' },
        { name: 'New England Patriots', value: 'nepatriots' },
        { name: 'New York Jets', value: 'nyjets' },
    ] },
    { division: 'AFC North', teams: [
        { name: 'Baltimore Ravens', value: 'baltimoreravens' },
        { name: 'Cincinnati Bengals', value: 'cincinnatibengals' },
        { name: 'Cleveland Browns', value: 'clevelandbrowns' },
        { name: 'Pittsburgh Steelers', value: 'pittsburghsteelers' },
    ] },
    { division: 'AFC South', teams: [
        { name: 'Houston Texans', value: 'houstontexans' },
        { name: 'Indianapolis Colts', value: 'indianapoliscolts' },
        { name: 'Jacksonville Jaguars', value: 'jacksonvillejaguars' },
        { name: 'Tennessee Titans', value: 'tennesseetitans' },
    ] },
    { division: 'AFC West', teams: [
        { name: 'Denver Broncos', value: 'denverbroncos' },
        { name: 'Kansas City Chiefs', value: 'kcchiefs' },
        { name: 'Las Vegas Raiders', value: 'lvraiders' },
        { name: 'Los Angeles Chargers', value: 'lachargers' },
    ] },
    { division: 'NFC East', teams: [
        { name: 'Dallas Cowboys', value: 'dallascowboys' },
        { name: 'New York Giants', value: 'nygiants' },
        { name: 'Philadelphia Eagles', value: 'phieagles' },
        { name: 'Washington Commanders', value: 'washingtoncommanders' },
    ] },
    { division: 'NFC North', teams: [
        { name: 'Chicago Bears', value: 'chicagobears' },
        { name: 'Detroit Lions', value: 'detroitlions' },
        { name: 'Green Bay Packers', value: 'greenbaypackers' },
        { name: 'Minnesota Vikings', value: 'minnesotavikings' },
    ] },
    { division: 'NFC South', teams: [
        { name: 'Atlanta Falcons', value: 'atlantafalcons' },
        { name: 'Carolina Panthers', value: 'carolinapanthers' },
        { name: 'New Orleans Saints', value: 'neworleanssaints' },
        { name: 'Tampa Bay Buccaneers', value: 'tampabaybuccaneers' },
    ] },
    { division: 'NFC West', teams: [
        { name: 'Arizona Cardinals', value: 'arizonacardinals' },
        { name: 'Los Angeles Rams', value: 'larams' },
        { name: 'San Francisco 49ers', value: 'sf49ers' },
        { name: 'Seattle Seahawks', value: 'seaseahawks' },
    ] },
];

export const findTheme = (value: string | null) => [defaultTheme, ...teamThemes.flatMap(d => d.teams)].find(t => t.value === value);
