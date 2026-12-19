/** @typedef {'blue' | 'yellow' | 'red' | 'black' | 'white'} Colour */

/** @type {Colour[]} */
export const COLOURS = ['blue', 'yellow', 'red', 'black', 'white'];

/** @type {Record<Colour, string>} */
export const GLYPHS = {
  blue: '●',
  yellow: '▲',
  red: '◆',
  black: '■',
  white: '○',
};

/** @type {Colour[][]} */
export const WALL = [
  ['blue', 'yellow', 'red', 'black', 'white'],
  ['white', 'blue', 'yellow', 'red', 'black'],
  ['black', 'white', 'blue', 'yellow', 'red'],
  ['red', 'black', 'white', 'blue', 'yellow'],
  ['yellow', 'red', 'black', 'white', 'blue'],
];

/** @type {number[]} */
export const FLOOR_PENALTIES = [1, 1, 2, 2, 2, 3, 3];

export const FLOOR_CAP = 14;

export const BONUS_ROW = 2;
export const BONUS_COL = 7;
export const BONUS_COLOUR = 10;

export const SETUP = {
  factories: 5,
  tilesPerFactory: 4,
  bagSize: 100,
  perColour: 20,
};
