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
    // Practice rooms, to try going in and out. The real ones come with the staff.
    rooms: [
      {
        id: 'practice1',
        name: 'Practice',
        art: [
          '####################',
          '#..................#',
          '#..................#',
          '#..................#',
          '#..................#',
          '#.................E#',
          '#S.......##.......E#',
          '####################',
        ],
        parts: [],
      },
      {
        id: 'practice2',
        name: 'Practice Pit',
        art: [
          '##################',
          '#................#',
          '#................#',
          '#................#',
          '#...............E#',
          '#S..............E#',
          '######....########',
          '######....########',
          '######~~~~########',
          '##################',
        ],
        parts: [],
      },
    ],
  },
};
