// What is printed for each house: setup card, abilities, House Tactic, House Objective, dowry card.
// Sources: EPIC rules v1.75 p. 19–21, the EPIC setup, tactic, objective and dowry cards, Mother of Dragons p. 2–8.
// Rulebook before player screen where they differ (see decisions.md).
//
// abilities: { id, name, text, once: used once per game, always: part of the house, no switch, at: [step ids where
// it matters; 'START' is the first step of a round, 'SETUP' that of round 1, see abilitiesAt() in rules.js] }
import { HOUSES } from './data.js';

export const HOUSE_INFO = {
  arryn: {
    home: 'The Eyrie', tracks: [7, 5, 6],
    units: '1 Footman in The Eyrie, The Vale and Gulltown; 1 Knight and 1 Footman in Bloody Gate; 1 Ship in Bay of Crabs.',
    vassal: '1 Footman in The Eyrie, The Vale, Gulltown and Kingsroad; 1 Knight and 1 Footman in Bloody Gate; 2 Ships in Bay of Crabs.',
    abilities: [
      { id: 'nest', name: 'The Nest of the Eagle', at: ['P2', 'A2'], text: 'Double the bonus of any Defense order you place in The Eyrie.' },
      { id: 'vale', name: 'Knights of the Vale', at: ['W4'], text: 'When Mustering Troops or Rally the Men resolves, The Eyrie and The Vale can each muster 1 Knight for 1 mustering point.' },
      { id: 'forced', name: 'Forced Marriage', once: true, needs: 'marriage', at: ['DL'], text: 'Once per game, a house you are already in a Truce with must accept your marriage proposal.' }
    ],
    tactic: { name: 'Knights of the Vale', at: ['A2'], text: ['Ongoing: armies containing a Knight get +1 to their final combat strength.', 'Ongoing: you may decide to support a battle after the House cards are revealed. Then only your Knights count.'] },
    objective: 'Control The Eyrie and have more available Power than each other house.',
    dowry: { name: 'Knights of the Vale', text: '+1 to your final strength in battles that are not sieges, if you have at least 2 Knights there.' }
  },
  baratheon: {
    home: 'Dragonstone', tracks: [1, 7, 5],
    units: "2 Footmen in Dragonstone; 1 Knight and 1 Footman in Storm's End; 1 Footman in Rainwood; 1 Ship in Shipbreaker Bay.",
    vassal: "1 Knight and 1 Footman in Dragonstone and Storm's End; 1 Footman in Rainwood and Kingswood; 2 Ships in Shipbreaker Bay.",
    abilities: [
      { id: 'claim', name: 'Claim to the Throne', at: ['A2'], text: 'The first time each round you fight against the holder of the Iron Throne, by attacking or supporting: gain 2 Power, and 1 more if you are in no Alliance or Dynasty.' },
      { id: 'priestess', name: 'The Red Priestess', at: ['A2'], text: 'While Melisandre is in your hand, you may cancel any effect that discards or removes House cards from your hand.' },
      { id: 'fury', name: 'Ours is the Fury!', once: true, at: ['A2'], text: 'Once per game, as soon as you attack another player: +2 to your final strength in that battle.' }
    ],
    tactic: { name: "The Will of R'hllor", at: ['P4'], text: ['Immediate: discard Melisandre from your hand, or take her back into your hand from the discard pile.', "Immediate: if you discarded Melisandre this way, either discard any Defense or Support order on the board, or look at any player's House cards and discard one. You may spend 4 Power to remove that card from the game instead."] },
    objective: "Control Storm's End and at least 5 areas with a printed Power icon.",
    dowry: { name: 'Claim to the Throne', text: 'Gain 1 Power the first time each round you fight a battle with the holder of the Iron Throne.' }
  },
  greyjoy: {
    home: 'Pyke', tracks: [5, 1, 8],
    units: "1 Footman in Pyke and Greywater Watch; 1 Raider in Harlaw; 2 Ships in Ironman's Bay; 1 Ship in Pyke's Port.",
    vassal: "1 Footman in Greywater Watch, Flint's Finger and Pyke; 1 Raider in Harlaw; 1 Flagship and 1 Ship in Ironman's Bay; 1 Ship in Pyke's Port.",
    abilities: [
      { id: 'raiders', name: 'We Do Not Sow', at: ['W4', 'A2'], text: 'You muster Raiders instead of Knights (cost 2, strength 1). A Raider has strength 2 if you have Ships in an adjacent area. By Ship transport it may move 2 areas if neither move starts a battle. Everything that names Knights means Raiders for you.' },
      { id: 'sea', name: 'Masters of the Sea', at: ['A2'], text: 'In sea battles you win ties, whatever your place on the Fiefdoms track.' },
      { id: 'oldways', name: 'The Old Ways', at: ['P2', 'A1'], text: "You may Raid players whatever your Diplomatic Level with them. With 0 or 1 star on the King's Court track, you may use the special Raid order in addition to your other special orders." }
    ],
    tactic: { name: 'The Iron Fleet', at: ['A1', 'A2'], text: ['Ongoing: your Raid orders on sea areas, or on land areas next to a sea area you control, can remove any order from the area they target, Defense and March too.', 'Ongoing: +1 combat strength in every sea battle where you are the attacker.'] },
    objective: 'Control Pyke and at least 2 other areas with a printed Port.',
    dowry: { name: 'The Old Ways', text: "With 0 or 1 star on the King's Court track, you may use the special Raid order in addition to your other special orders." }
  },
  lannister: {
    home: 'Casterly Rock', tracks: [2, 8, 1],
    units: '2 Footmen in Casterly Rock and Golden Tooth; 1 Knight in Lannisport; 1 Footman in Stoney Sept; 1 Ship in The Golden Sound.',
    vassal: '1 Knight and 1 Footman in Casterly Rock and Lannisport; 1 Footman in Golden Tooth and Stoney Sept; 2 Ships in The Golden Sound.',
    abilities: [
      { id: 'gold', name: 'The Gold of the Westerlands', needs: 'gold', at: ['SETUP'], text: 'You start the game with 6 Gold.' },
      { id: 'cities', name: 'One House, Two Cities', at: ['W4'], text: 'When Mustering Troops or Rally the Men resolves, you may use mustering points of Casterly Rock in Lannisport and the other way round, even if one of them does not muster for that event.' },
      { id: 'intrigue', name: 'Masters of Intrigue', needs: 'intrigue', at: ['SETUP', 'W5'], text: 'Keep both Intrigue cards you draw during setup. Every time Secret Conspiracies resolves, draw 1 more Intrigue card for free.' },
      { id: 'debt', name: 'A Lannister Always Pays Their Debts', needs: 'gold', at: ['DL'], text: 'You may pay Gold for breaking a Diplomatic Level, your own or another player’s. 1 Gold counts as 2 Power there.' }
    ],
    tactic: { name: "The Lion's Cunning", at: ['P4', 'A1', 'A2'], text: ['Immediate: choose a house. This round it cannot Raid, March or Support against you until you Raid, March or Support against it.', 'Ongoing: once, as soon as you have resolved a Raid or March order, you may immediately resolve another order of the same kind.'] },
    objective: "Control Casterly Rock and King's Landing.",
    dowry: { name: 'Masters of Intrigue', text: 'Every time Secret Conspiracies resolves, draw 1 more Intrigue card for free.' }
  },
  martell: {
    home: 'Sunspear', tracks: [4, 4, 4],
    units: '2 Footmen in Sunspear; 1 Knight in Starfall; 1 Footman in Yronwood; 1 Ship in Sea of Dorne.',
    vassal: '2 Footmen in Sunspear; 1 Knight in Starfall; 1 Footman in Yronwood and Salt Shore; 2 Ships in Sea of Dorne.',
    abilities: [
      { id: 'sand', name: 'Warriors of the Sand', at: ['A2'], text: 'In battles in one of your starting areas you win ties, whatever your place on the Fiefdoms track. When your units retreat from there, they may split into several areas and are not Routed.' },
      { id: 'assassination', name: 'Assassination', once: true, at: ['START'], text: 'Once per game, at the start of a round, write down a Footman or Knight on the board. At the end of that round, destroy that unit.' },
      { id: 'vengeance', name: 'Vengeance', needs: 'diplomacy', at: ['DL'], text: 'You pay nothing for breaking a Diplomatic Level with a player who broke one themselves during this game.' }
    ],
    tactic: { name: 'Hit and Disappear', at: ['A2'], text: ['Ongoing: when an opponent marches into an area you control, you may move your units there into adjacent areas you control, divided as you choose. The order on it may go with them into one of those areas; an order already there is discarded.', 'Ongoing: after winning a battle as the attacker, you may move units from that area into adjacent areas you control.'] },
    objective: 'Control Sunspear and at least 4 other areas with a Castle or Stronghold.',
    dowry: { name: 'Unbowed, Unbent, Unbroken', text: '+1 combat strength in battles in one of your starting areas.' }
  },
  stark: {
    home: 'Winterfell', tracks: [3, 6, 3],
    units: '1 Footman in Deepwood, White Harbor and Dreadfort; 1 Knight in Winterfell; 1 Ship in The Bite.',
    vassal: '2 Knights in Winterfell; 1 Footman in Deepwood, White Harbor, Dreadfort and Stony Shore; 1 Ship in The Bite.',
    abilities: [
      { id: 'north', name: 'The North Remembers', at: ['W4', 'A3'], text: 'In the Consolidate Power step, you may place 1 available Power token in any of your starting areas without opponents’ units. Stark Power tokens alone in your starting areas count as neutral forces with strength 2 for other players. When you muster in Winterfell, you may use 1 of its points in any of your starting areas.' },
      { id: 'direwolves', name: 'Direwolves', once: true, at: ['A2'], text: 'Once per game, as you reveal a House card, raise its combat strength by 1.' },
      { id: 'loyalty', name: 'Loyalty', needs: 'diplomacy', at: ['D2'], text: 'While you are in an Alliance or Dynasty, you and your ally each gain 1 more Power every round.' }
    ],
    tactic: { name: 'Calling the Banners', at: ['A2', 'A3'], text: ['Ongoing: at the end of the Consolidate Power step, you may move 1 unit from each area you control with a Stronghold or Castle into an adjacent area you also control (no Ship transport).', 'Ongoing: your units in an area with a Support order add +1 to their final strength when they support the defender.'] },
    objective: 'Control Winterfell and at least 4 other areas with a Castle or Stronghold.',
    dowry: { name: 'The North Remembers', text: 'When you muster in your starting Stronghold, you may place 1 of the units in any of your starting areas.' }
  },
  targaryen: {
    home: 'Pentos', tracks: [9, 9, 9],
    units: "1 Dragon in Myr and Norvos; 1 Dragon and 1 Footman in Pentos; 1 Knight in Golden Fields; 1 Ship in Pentos' Port.",
    vassal: '',
    abilities: [
      { id: 'dragons', name: 'Dragons', always: true, at: ['START', 'A2'], text: '3 Dragons, each one land unit that counts for Supply. They start with strength 0 and gain 1 in rounds 2, 4, 6, 8 and 10. With a March order a Dragon marches, or flies to any land area. A destroyed Dragon is out of the game.' },
      { id: 'loyaltytokens', name: 'Loyalty tokens', always: true, at: ['A2'], text: 'When you take control of an area with Loyalty tokens, remove them and score 1 Victory Point for each. Holding Pentos counts 1 Victory Point; you lose it when Pentos falls.' },
      { id: 'last', name: 'Last on every track', always: true, at: ['W5'], text: "You stay last on all three influence tracks. What you bid there, you share out among the other players' bids. If you hold King's Landing, you may bid for yourself on the Iron Throne: +3 in total, and you win ties. Win, and you go to the top; otherwise you stay last." },
      { id: 'nodynasty', name: 'Difficult Diplomacy', always: true, needs: 'diplomacy', at: ['DL'], text: "Your King's Court stars do not lower the cost of raising a Diplomatic Level, and you can never enter a Dynasty." },
      { id: 'melt', name: 'Melt the Stones', once: true, at: ['A2'], text: 'Once per game: after a battle in an area with a Castle (not a Stronghold) in which one of your Dragons with strength 4 or more took part, remove that Castle from the game.' },
      { id: 'unsullied', name: 'Unsullied and Dothraki', at: ['A2'], text: 'Your Footmen are not Routed by a retreat. Your Knights may start a battle with their second move.' }
    ],
    tactic: { name: 'Death from Above', at: ['A1', 'A2'], text: ['Ongoing: once, use a Raid order in an area where you control a Dragon in a different way: remove units from an adjacent area with a total strength of half the current Dragon strength, rounded up.', 'Ongoing: after winning a battle as the attacker, add 1 sword icon for every Dragon that took part.'] },
    objective: 'Loyalty tokens instead of Objectives: 1 Victory Point per token on an area you conquer, and 1 while you control Pentos. Braavos, Myr and Volantis never count as Castles for winning.',
    dowry: { name: 'Blood of Kings', text: '+1 to every bid for the Iron Throne, and you win any tie there.' }
  },
  tully: {
    home: 'Riverrun', tracks: [8, 3, 2],
    units: '1 Footman in Riverrun, Fairmarket and Harrenhal; 1 Knight in Seagard; 2 Footmen in Twins; 1 Ship in The Bite.',
    vassal: "1 Knight in Riverrun and Seagard; 1 Footman in Fairmarket and Harrenhal; 2 Footmen in Twins; 1 Ship in The Bite and in Seagard's Port.",
    abilities: [
      { id: 'rivers', name: 'Lords of the Rivers', at: ['A2'], text: 'In battles in areas next to a river you gain 1 tower icon and win ties, whatever your place on the Fiefdoms track.' },
      { id: 'family', name: 'Family, Duty, Honor', needs: 'diplomacy', at: ['A2'], text: 'When you support, or are supported by, a player you have an Alliance or Dynasty with: +1 to your final combat strength, however many armies support.' },
      { id: 'frey', name: 'Enter the Frey', once: true, needs: 'diplomacy', at: ['DL'], text: 'Once per game, break a Truce or an Alliance without paying for it.' }
    ],
    tactic: { name: 'Strength of Unity', at: ['P4', 'A1'], text: ['Immediate: gain 2 Power if you are in an Alliance or Dynasty.', "Ongoing: on the Fiefdoms and King's Court tracks you may play as if you had the position of one player you have an Alliance or Dynasty with. You resolve your orders right after that player."] },
    objective: 'Control Riverrun and 5 other areas next to a river.',
    dowry: { name: 'Lords of the Rivers', text: 'In battles in areas next to a river you gain 1 tower icon and win ties, whatever your place on the Fiefdoms track.' }
  },
  tyrell: {
    home: 'Highgarden', tracks: [6, 2, 7],
    units: '1 Knight and 1 Footman in Highgarden; 1 Footman in Dornish Marches and Oldtown; 1 Ship in Redwyne Straits.',
    vassal: '1 Footman in Dornish Marches and Cider Hall; 1 Knight and 1 Footman in Highgarden; 1 Knight in Oldtown; 2 Ships in Redwyne Straits.',
    abilities: [
      { id: 'growing', name: 'Growing Strong', needs: 'gold', at: ['START'], text: 'While you control Highgarden, gain 1 Gold at the start of every round, the first one too.' },
      { id: 'fruits', name: 'Fruits of the Reach', at: ['W4', 'W6'], text: 'Effects and abilities never move you down the Supply track.' },
      { id: 'queen', name: 'I Want to Be “The” Queen', once: true, needs: 'marriage', at: ['DL'], text: 'Once per game, a house that holds the Iron Throne must accept your marriage proposal. You then move to second place on the Iron Throne track.' }
    ],
    tactic: { name: "Highgarden's Might", at: ['A2', 'A3'], text: ['Ongoing: once, in the Consolidate Power step, you may discard a Tyrell House card from your hand. Steal Power equal to its strength, divided as you choose among players with areas next to yours.', 'Ongoing: this round your Power tokens on the board count as units with strength 1 that cannot move (not for Supply).'] },
    objective: "Control Highgarden and King's Landing.",
    dowry: { name: 'Fruits of the Reach', text: 'Effects and abilities never move you down the Supply track.' }
  }
};

// Fan houses without cards of their own: they take the place, the starting areas and the dowry of a printed house.
// The two never play together, on opposite sides or as player and vassal.
export const STANDS_FOR = { bolton: 'stark', white: 'baratheon', red: 'targaryen' };
export const isOfficial = (h) => Boolean(HOUSE_INFO[h]);
export const infoOf = (h) => HOUSE_INFO[STANDS_FOR[h] || h];
// The house that cannot be in the same game, or null.
export const rivalOf = (h) => STANDS_FOR[h] || Object.keys(STANDS_FOR).find((x) => STANDS_FOR[x] === h) || null;
export const OFFICIAL_IDS = HOUSES.map((h) => h.id).filter(isOfficial);
export const abilitiesOf = (h) => (HOUSE_INFO[h] ? HOUSE_INFO[h].abilities : []);
// Dowry card per house; a fan house uses the card of the house whose place it takes.
export const DOWRY = Object.fromEntries(HOUSES.map((h) => [h.id, infoOf(h.id).dowry.name]));
