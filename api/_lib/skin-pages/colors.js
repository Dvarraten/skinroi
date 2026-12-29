// Which skins count as which colour, for the colour lists and the loadouts. The
// skin data has no colour, so this is our own pick (the pages say so). A name
// that isn't in the catalog is caught by the tests.
export const COLORS = ['red', 'blue', 'green', 'yellow', 'black', 'white', 'purple', 'pink'];

// Knife finishes, on every knife that has them. A Doppler's colour depends on
// its phase, so it is left out.
export const KNIFE_FINISHES = {
  red: ['Slaughter', 'Crimson Web', 'Autotronic'],
  blue: ['Blue Steel', 'Bright Water'],
  green: ['Gamma Doppler', 'Boreal Forest', 'Forest DDPAT'],
  yellow: ['Lore', 'Tiger Tooth'],
  black: ['Night', 'Night Stripe', 'Black Laminate'],
  white: ['Urban Masked'],
  purple: ['Ultraviolet'],
  pink: ['Fade'],
};

const list = (weapon, finishes) => finishes.split(', ').map((f) => `${weapon} | ${f}`);

export const GLOVE_COLORS = {
  red: [
    ...list('Driver Gloves', 'Crimson Weave, Rezan the Red'), ...list('Specialist Gloves', 'Crimson Kimono, Crimson Web'),
    ...list('Sport Gloves', 'Scarlet Shamagh, Slingshot'), ...list('Hand Wraps', 'Slaughter'), ...list('Moto Gloves', 'Blood Pressure'),
  ],
  blue: [
    ...list('Sport Gloves', 'Superconductor, Amphibious'), ...list('Moto Gloves', 'Polygon'),
    ...list('Hand Wraps', 'Cobalt Skulls'),
  ],
  green: [
    ...list('Sport Gloves', 'Hedge Maze'), ...list('Driver Gloves', 'Racing Green'), ...list('Specialist Gloves', 'Emerald Web, Forest DDPAT'),
    ...list('Broken Fang Gloves', 'Jade'), ...list('Hand Wraps', 'Arboreal'),
  ],
  yellow: [
    ...list('Sport Gloves', 'Omega'), ...list('Moto Gloves', 'POW!'),
    ...list('Hand Wraps', 'CAUTION!'), ...list('Broken Fang Gloves', 'Yellow-banded'),
  ],
  black: [
    ...list('Driver Gloves', 'Black Tie'), ...list('Moto Gloves', 'Smoke Out, Eclipse'), ...list('Sport Gloves', 'Nocts'),
  ],
  white: [...list('Driver Gloves', 'King Snake, Snow Leopard'), ...list('Sport Gloves', 'Frosty'), ...list('Moto Gloves', 'Transport')],
  purple: [...list('Sport Gloves', "Pandora's Box, Violet Beadwork, Ultra Violent"), ...list('Driver Gloves', 'Imperial Plaid, Plum Quill')],
  pink: list('Sport Gloves', 'Vice'),
};

// Guns: what each colour can use in each slot of a loadout.
export const GUN_COLORS = {
  red: {
    'AK-47': 'Redline, Bloodsport, Red Laminate, Orbit Mk01',
    'M4A4': 'Hellfire, Red DDPAT', 'M4A1-S': 'Cyrex, Blood Tiger, Chantico\'s Fire',
    'AWP': 'Redline, Wildfire', 'Desert Eagle': 'Code Red, Crimson Web', 'USP-S': 'Kill Confirmed', 'Glock-18': 'Candy Apple',
  },
  blue: {
    'AK-47': 'Blue Laminate, Aquamarine Revenge, Frontside Misty',
    'M4A4': 'Poseidon, Bullet Rain', 'M4A1-S': 'Bright Water, Blue Phosphor, Dark Water',
    'AWP': 'Electric Hive, Corticera, Lightning Strike, Gungnir', 'Desert Eagle': 'Cobalt Disruption, Blue Ply', 'USP-S': 'Royal Blue, Blueprint, Dark Water', 'Glock-18': 'Blue Fissure, Bunsen Burner',
  },
  green: {
    'AK-47': 'Green Laminate, Hydroponic, Jungle Spray, Wild Lotus',
    'M4A4': 'Jungle Tiger', 'M4A1-S': 'Welcome to the Jungle',
    'AWP': 'Atheris, Containment Breach', 'Desert Eagle': 'Emerald Jörmungandr', 'USP-S': 'Para Green, Forest Leaves, Overgrowth', 'Glock-18': 'Groundwater, Green Line, Gamma Doppler',
  },
  yellow: {
    'AK-47': 'Fuel Injector, Gold Arabesque',
    'M4A4': 'Buzz Kill, Daybreak', 'M4A1-S': 'Golden Coil',
    'AWP': 'Sun in Leo, Dragon Lore', 'Desert Eagle': 'Bronze Deco, Hand Cannon', 'Glock-18': 'Brass',
  },
  black: {
    'AK-47': 'Slate, Elite Build, Black Laminate',
    'M4A1-S': 'Night Terror, Nightmare',
    'AWP': 'Graphite, Redline', 'Desert Eagle': 'Night', 'USP-S': 'Night Ops, Lead Conduit', 'Glock-18': 'Night',
  },
  white: {
    'AK-47': 'Asiimov, X-Ray',
    'M4A4': 'Asiimov', 'M4A1-S': 'Printstream',
    'AWP': 'Asiimov, Printstream', 'Desert Eagle': 'Printstream, Urban DDPAT', 'USP-S': 'Whiteout, Printstream', 'Glock-18': 'Winterized',
  },
  purple: {
    'AK-47': 'Neon Rider, Nightwish, Phantom Disruptor, Baroque Purple',
    'M4A4': 'Desolate Space', 'M4A1-S': 'Decimator, Vaporwave',
    'AWP': 'Fever Dream, Neo-Noir', 'Desert Eagle': 'Mulberry', 'USP-S': 'Purple DDPAT', 'Glock-18': 'Moonrise, Twilight Galaxy',
  },
  pink: {
    'AK-47': 'Neon Rider',
    'M4A4': 'Neo-Noir, Temukau', 'M4A1-S': 'Vaporwave, Rose Hex',
    'AWP': 'Pink DDPAT, Neo-Noir', 'Desert Eagle': 'Mulberry', 'USP-S': 'Neo-Noir, Cortex', 'Glock-18': 'Pink DDPAT, Vogue, Bullet Queen',
  },
};
