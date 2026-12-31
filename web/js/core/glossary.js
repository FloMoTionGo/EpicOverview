// What the Glossary tab says: units, setup, Diplomatic Levels. Texts only, no DOM. Dowries and houses come from
// houses.js, the Small Council from data.js. Sources: EPIC rules v1.75 p. 3–4, 9–11, 15, base game p. 4, 7–9, 28,
// Mother of Dragons p. 3–8.
import { TRACKS, houseName } from './data.js';
import { STANDS_FOR, infoOf, isOfficial } from './houses.js';
import { on, setupOf, playersOf, vassalsOf, isPlayer, hasAbility, withExtra, startOrder } from './setup.js';

// facts: [name, value, need]; rules: [text, need]. need as in views/round.js: a module, '!module' or a function.
const targaryen = (g) => isPlayer(g, 'targaryen');
const raiders = (g) => hasAbility(g, 'greyjoy', 'raiders');
export const needed = (g, need) => !need || (typeof need === 'function' ? need(g) : need[0] === '!' ? !on(g, need.slice(1)) : on(g, need));
const only = (g, list, i) => list.filter((x) => typeof x === 'string' || needed(g, x[i]));

export const UNITS = [
  { id: 'footman', name: 'Footman', text: 'The basic land unit.', facts: [['Strength', '1'], ['Cost', '1 mustering point'], ['Per house', '10']],
    rules: [['Everything that names Footmen means Archers too.', 'battles'], 'Can be upgraded to a Knight or a Siege Engine for 1 point.'] },
  { id: 'knight', name: 'Knight', text: 'The strong land unit.', facts: [['Strength', '2'], ['Cost', '2 points, or 1 to upgrade a Footman'], ['Per house', '5']],
    rules: [['Strength 1 in a siege, and after Ship transport in the same march.', 'battles'],
      ['May move 2 areas with one March order if neither move starts a battle. It is Routed afterwards.', 'battles'],
      ['Counts 1 this round after marching over a Swamp border, and gets no second move.', 'battles']] },
  { id: 'siege', name: 'Siege Engine', text: 'Breaks castles, useless in the open.', facts: [['Strength', '0; in a siege 4 attacking, 2 defending', 'battles'], ['Strength', '4 when attacking a Castle or Stronghold, or supporting such an attack; otherwise 0', '!battles'], ['Cost', '2 points, or 1 to upgrade a Footman'], ['Per house', '2']],
    rules: [['4 also when supporting the attacker of a siege; 0 when supporting the defender.', 'battles'], ['The first one in an army does not count for Supply. An army still holds at most 4 units.', 'battles'],
      ['Destroyed when it has to retreat, or stands alone in an area without a Stronghold, Castle or Fortification. It can’t be chosen as a casualty.', 'battles'],
      ['Can’t retreat: it is destroyed instead.', '!battles']] },
  { id: 'ship', name: 'Ship', text: 'The sea unit. Also stands in ports.', facts: [['Strength', '1'], ['Cost', '1 mustering point'], ['Per house', '6']],
    rules: ['Carries land units: areas next to a chain of your ships count as adjacent.', ['In an Alliance or Dynasty you may use each other’s ships for transport.', 'diplomacy'], ['Everything that names Ships means Flagships too.', 'battles']] },
  { id: 'archer', name: 'Archer', need: 'battles', text: 'A Footman on an upgrade disk: strong on the defence.', facts: [['Strength', '1'], ['Cost', '2 mustering points'], ['Per house', '6 disks, shared with Flagships']],
    rules: ['An army with at least one Archer gets +1 with a Defense or Support order, and in every siege.', 'Counts as a Footman for every rule and card.'] },
  { id: 'flagship', name: 'Flagship', need: 'battles', text: 'A Ship on an upgrade disk: strong at sea.', facts: [['Strength', '1; 0 when supporting a land battle'], ['Cost', '2 mustering points'], ['Per house', '6 disks, shared with Archers']],
    rules: ['A fleet with at least one Flagship gets +1 in sea battles.', 'Counts as a Ship for every rule and card.'] },
  { id: 'merc', name: 'Mercenary units', need: 'mercs', text: 'Bought with Gold in the Spend Gold step, or placed by a Mercenary card.', facts: [['Strength', 'as the house unit of that kind'], ['Cost', 'Footman or Ship 2 Gold; Knight or Siege Engine 3 Gold'], ['In the game', '12 Footmen, 6 Knights, 6 Ships, 3 Siege Engines, 6 disks']],
    rules: ['Placed at once in an area you control.', 'They don’t count for Supply, and there is no limit to them in an army.', 'Destroyed as soon as no other unit or Power token of yours is in their area.'] },
  { id: 'raider', name: 'Raider', house: 'greyjoy', need: raiders, text: 'Greyjoy musters Raiders instead of Knights.', facts: [['Strength', '1; 2 with Greyjoy Ships in an adjacent area'], ['Cost', '2 points, or 1 to upgrade a Footman'], ['Per house', '5']],
    rules: ['By Ship transport it may move 2 areas if neither move starts a battle.', 'Counts as a Knight for every rule and card.'] },
  { id: 'dragon', name: 'Dragon', house: 'targaryen', need: targaryen, text: 'Targaryen has three. They grow with the rounds.', facts: [['Strength', '0 at the start; 1 more in rounds 2, 4, 6, 8 and 10'], ['Cost', 'cannot be mustered'], ['In the game', '3']],
    rules: ['Each counts as one unit for Supply.', 'With a March order it marches, or flies to any land area.', 'A destroyed Dragon is out of the game.'] }
];
// One unit as this game plays it. A unit that is not in the game keeps all its rules.
export function unitIn(g, u) {
  const inPlay = needed(g, u.need);
  return { ...u, inPlay, facts: only(g, u.facts, 2), rules: (inPlay ? only(g, u.rules, 1) : u.rules).map((x) => (typeof x === 'string' ? x : x[0])) };
}

// ---- Diplomatic Levels, EPIC p. 9–11. Every level includes what the levels below it say.
export const LEVEL_INFO = [
  { name: 'War', bonus: 'nothing', price: '–', limit: 'any number of houses', rules: ['Where every pair of houses starts.', 'Everything is allowed against each other.'] },
  { name: 'Truce', bonus: '1 Power each round', price: '3', limit: 'at most 3 friendly levels in all', rules: ['No March and no Support order against each other. Raids are still allowed.', ['You may show and trade Intrigue cards.', 'intrigue'], 'A Truce binds only the two of you: a third house can be at War with one and in a Truce with the other.'] },
  { name: 'Alliance', bonus: '3 Power each round', price: '5', limit: 'at most 2', rules: ['No Raids against each other.', ['No hostages of each other: such a card goes back at once, for free.', 'hostages'], 'You may use each other’s Ships for transport.', 'You may trade land areas that hold a Power token and no unit, if the receiver controls an area next to it.', 'Alliances chain: whoever joins must reach an Alliance with both partners in the same phase.'] },
  { name: 'Dynasty', bonus: '5 Power each round', price: '8', limit: '1, and then no Alliance', rules: ['Neither may refuse a call for support.', ['You may show and trade Objectives, one for one.', 'objectives'], ['You can win together: 10 Victory Points and 10 castles between the two of you.', 'wins']] }
];
export const levelRules = (g, l) => only(g, l.rules, 1).map((x) => (typeof x === 'string' ? x : x[0]));
export const LEVEL_MOVES = [
  ['Raise', 'One step, if both agree. Each pays Power equal to the number of areas between your closest castles, less 1 for each of your stars on the King’s Court track.'],
  ['Lower', 'One step, free. One of the two is enough.'],
  ['Once per round', 'A level changes by one step per round, up or down.'],
  ['Break', 'Whoever does what the level forbids breaks it: back to War at once. That house pays the price in Power, in steps on the Supply track, or a mix of both.'],
  ['Marriage', 'Spend your ring to propose. If accepted, the level rises one step for free and both hand over their dowry cards. If declined, the ring is gone.', 'marriage']
];

// ---- setup, step by step for this line-up: [{ title, lines: [text], list: [[house, text]] }]
const NEUTRAL = { 6: 'the neutral force tokens marked “4-6”', 5: 'the 9 neutral force tokens marked “4-6” and “4-5”', 4: 'the 12 neutral force tokens marked “4-6”, “4-5” and “4”', 3: 'the 14 neutral force tokens marked “3”' };
const names = (list) => list.map(houseName).join(', ');

export function setupGuide(g) {
  const s = setupOf(g), players = playersOf(g), vassals = vassalsOf(g);
  const printed = s.preset === 'base' || s.preset === 'mod', mod = s.preset === 'mod';
  const drag = targaryen(g), n = players.length;
  const cardHouses = withExtra(g, 'cards');
  const steps = [
    { title: 'Houses', lines: [`Players: ${names(players)}.`, vassals.length ? `Vassals: ${names(vassals)}. They stand on the board without a player.` : '',
      mod ? 'Put The Eyrie and The Bite overlays on the board.' : '', mod && drag ? 'Put the Essos board to the right of it.' : ''] },
    { title: 'Westeros cards', lines: [
      on(g, 'westeros') ? `The app shuffles and holds decks I to IV${drag ? ' and the Targaryen deck' : ''}: leave the cards in the box.`
        : printed ? `Shuffle Westeros decks I, II and III${drag ? ', and deck IV for Targaryen,' : ''} and put them face down next to the board.` : `Shuffle Westeros decks I to IV${drag ? ' and the Targaryen deck' : ''} and put them face down on the board.`,
      printed && !on(g, 'westeros') ? 'Shuffle the wildling cards. The wildling threat token starts on 2.' : '', 'The round marker starts on 1.', drag ? 'Put a Dragon strength token on rounds 2, 4, 6, 8 and 10.' : ''] },
    { title: 'Other decks', lines: [listOf(g, [['Mercenary', 'mercs'], ['Objective', 'objectives'], ['Intrigue', 'intrigue']], (x) => `Shuffle the ${x} cards and put them at the bottom of the board.`),
      on(g, 'loans') ? 'Put the 5 Gold loans and the 5 Red loans on their places above Braavos. Red cards are chosen face up here; the printed rule shuffles them.' : '',
      drag && !on(g, 'loans') ? 'Iron Bank: shuffle the loan cards and put the first one face up on the space marked 7.' : '',
      on(g, 'tides') ? 'Shuffle the Tides of Battle cards.' : '', on(g, 'council') ? 'Lay out the 7 Small Council cards. All seats are empty.' : ''] },
    { title: 'What each player takes', lines: [`Player screen, order tokens, House cards, Influence and Supply tokens, garrison token, all units and Power tokens of the house.`,
      listOf(g, [['14 Tactic cards', 'tactics'], ['3 Diplomatic tokens', 'diplomacy'], ['1 marriage ring', 'marriage'], ['1 holding cell', 'hostages'], ['6 upgrade disks', 'battles'], ['2 Victory Point tokens', 'wins']], (x) => `For the EPIC rules also: ${x}.`),
      extra(g, 'tactic', 'its House Tactic card'), extra(g, 'objective', 'its House Objective card'), extra(g, 'dowry', 'its dowry card')] },
    { title: 'Tracks', lines: [
      players.every(isOfficial) ? '' : 'Bolton stands where Stark stands on the setup cards, White Targaryen where Baratheon does, Red Targaryen where Targaryen does. Your table may agree on another order.',
      ...TRACKS.map((t) => `${t.id === 'raven' ? "King's Court" : t.id === 'blade' ? 'Fiefdoms' : 'Iron Throne'}: ${names(startOrder(s, t.id))}.`),
      'The first house on each track takes its token: Iron Throne, Valyrian Steel Blade, Messenger Raven.',
      (s.preset === 'base' && n < 5) ? 'With 3 or 4 players: King’s Court overlay on the first four places of that track.' : '',
      on(g, 'wins') ? 'Put a die showing 1 to the left of each track. Every house gets a token on the Victory Points and on the Castles track.' : 'Put each house’s token on the victory track as its screen says.',
      vassals.length && mod ? 'Supply: as printed on the screens; every vassal starts on 4.' : 'Supply: as printed for each house.'] },
    { title: 'Units and tokens on the board', lines: [printed ? `Place your units as shown on your player screen${vassals.length ? ', and the vassals’ units as shown on their setup cards' : ''}.` : 'Place these units:',
    ], list: printed ? [] : [...players.map((h) => [h, startUnits(g, h)]), ...vassals.map((h) => [h, `${infoOf(h).vassal} (vassal)`])],
    after: ['Put each garrison token on the home area of its house.',
      s.preset === 'base' ? `Place ${NEUTRAL[n] || 'the neutral force tokens for your number of players'}.` : `Place the neutral force token${drag || !printed ? 's of King’s Landing and Braavos' : ' of King’s Landing'}.`,
      drag ? 'Put a Loyalty token in King’s Landing.' : ''] },
    { title: 'Cards in hand', lines: [
      cardHouses.length ? `${cardHouses.length === n ? 'House cards' : `House cards of ${names(cardHouses)}`}: set A in hand, set B aside. They change places at the start of round 7.` : 'Take all your House cards in hand.',
      on(g, 'objectives') ? 'Objectives: draw 5, keep 1 and pass the rest to the left, until you hold 5. Keep 3 of them; the others go back into the deck.' : '',
      on(g, 'tactics') ? 'Tactics: choose 3 for your hand. The rest, shuffled, is your deck.' : '',
      on(g, 'intrigue') ? `Intrigue: draw 2, keep 1.${hasAbility(g, 'lannister', 'intrigue') ? ' Lannister keeps both (Masters of Intrigue).' : ''}` : '',
      drag && !on(g, 'objectives') ? '' : drag ? 'Targaryen takes no Objectives: its Loyalty tokens stand in for them.' : ''] },
    { title: on(g, 'gold') ? 'Power and Gold' : 'Power', lines: [`Every player house takes ${s.power} Power${on(g, 'gold') ? ' and 1 Gold' : ''}.${hasAbility(g, 'lannister', 'gold') ? ' Lannister starts with 6 Gold instead (The Gold of the Westerlands).' : ''}`,
      drag ? 'Targaryen starts with 1 Victory Point for Pentos.' : '', vassals.length ? 'Vassals take no Power; their tokens only mark areas.' : ''] },
    { title: 'Start', lines: ['Round 1 has no Westeros phase' + (on(g, 'diplomacy') ? ' and no Diplomacy phase' : '') + ': it starts with Planning.', vassals.length ? 'First the houses choose their vassals, in Throne order.' : ''] }
  ];
  const full = (l) => (l || []).filter(Boolean);
  return steps.map((x) => ({ ...x, lines: full(x.lines), list: x.list || [], after: full(x.after) })).filter((x) => x.lines.length + x.list.length + x.after.length);
}
// A fan house has no setup card. Bolton and White Targaryen take the one of the house whose place they hold; the
// Dragons on Targaryen's are not for Red Targaryen.
function startUnits(g, h) {
  if (h === 'red') return 'no setup card of its own; your table decides.';
  const units = h === 'greyjoy' && !raiders(g) ? infoOf(h).units.replace('Raider', 'Knight') : infoOf(h).units;
  return isOfficial(h) ? units : `${units} (setup card of ${houseName(STANDS_FOR[h])})`;
}
function listOf(g, items, say) {
  const l = items.filter(([, need]) => on(g, need)).map(([t]) => t);
  return l.length ? say(l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]) : '';
}
function extra(g, kind, what) {
  const l = withExtra(g, kind);
  return !l.length ? '' : `${l.length === playersOf(g).length ? 'Every house' : names(l)}: ${what}.`;
}
