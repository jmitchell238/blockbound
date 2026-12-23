/**
 * The shrines, as data. In a room's art: `#` wall, `.` open, `S` start, `E`
 * the exit door (two high), `%` leaves, `~` pit floor (sends you back). A
 * letter in `key` is an open cell with that part on it.
 */
import { WALL } from '../content/walls.js';

export const SHRINES = {
  forest: {
    name: 'Forest Shrine',
    tool: 'sun',
    physics: {},
    light: 15,
    wall: WALL.STONE,
    // `solved` names the lights left on at the end, for the debug menu.
    rooms: [
      {
        id: 'first-light',
        name: 'First Light',
        art: [
          '##################',
          '#................#',
          '#................#',
          '#...............E#',
          '#...............E#',
          '#..........#######',
          '#..........#######',
          '#..........#######',
          '#..........#######',
          '#..........#######',
          '#.S..a....v#######',
          '##################',
          '##################',
        ],
        key: {
          a: { type: 'staff', id: 'staff' },
          v: { type: 'sprout', id: 'vine', grows: 'vine', dir: 'up', len: 8 },
        },
        solved: ['vine'],
      },
      {
        id: 'the-gap',
        name: 'The Gap',
        art: [
          '####################',
          '#.............######',
          '#.............######',
          '#.............######',
          '#.............######',
          '#.............######',
          '#.................E#',
          '#S.............g..E#',
          '#####b........######',
          '#####.........######',
          '#####~~~~~~~~~######',
          '####################',
        ],
        key: {
          b: { type: 'sprout', id: 'bridge', grows: 'root', dir: 'right', len: 9 },
          g: { type: 'sprout', id: 'gate', grows: 'root', dir: 'up', len: 2, lit: true },
        },
        solved: ['bridge'],
      },
      {
        id: 'only-two',
        name: 'Only Two',
        art: [
          '###################',
          '#.................#',
          '#.................#',
          '#E................#',
          '#E................#',
          '####c...........###',
          '####............###',
          '#...............###',
          '#...............###',
          '#..%%%%%%%%%%%..###',
          '#...............###',
          '#S.............b###',
          '#####a........#####',
          '#####.........#####',
          '#####~~~~~~~~~#####',
          '###################',
        ],
        key: {
          a: { type: 'sprout', id: 'low', grows: 'root', dir: 'right', len: 9 },
          b: { type: 'sprout', id: 'vine', grows: 'vine', dir: 'up', len: 9 },
          c: { type: 'sprout', id: 'high', grows: 'root', dir: 'right', len: 12 },
        },
        solved: ['vine', 'high'],
      },
    ],
  },
};
