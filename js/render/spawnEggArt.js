/**
 * Spawn egg icons in the 1x1 box: a speckled shell in the creature's colours
 * with its face on it. Animals have pale bright shells; mobs have dark ones
 * with a zigzag band, so the two cannot be taken for each other (or for the
 * plain food egg).
 */

// shell, speckle colour
const SHELLS = {
  spawn_sheep: ['#efe6da', '#c9b39c'],
  spawn_chicken: ['#ffffff', '#ffb62e'],
  spawn_cow: ['#fbf6ee', '#4a3631'],
  spawn_donkey: ['#a8978c', '#6f5e55'],
  spawn_redpanda: ['#d9632b', '#8f3616'],
  spawn_rabbit: ['#d9b48c', '#f6efe6'],
  spawn_fish_silver: ['#7fbfe8', '#e8f6ff'],
  spawn_fish_orange: ['#8fd4ee', '#ff9a2e'],
  spawn_fish_blue: ['#bfe6fa', '#3f7fe0'],
  spawn_wolf: ['#4d5468', '#98a1b3'],
  spawn_zombie: ['#355c4c', '#9ccf7a'],
  spawn_skeleton: ['#4a3f5c', '#b9a9d6'],
};

function eggPath(c) {
  c.moveTo(0.5, 0.1);
  c.bezierCurveTo(0.77, 0.1, 0.92, 0.46, 0.91, 0.64);
  c.bezierCurveTo(0.89, 1.04, 0.11, 1.04, 0.09, 0.64);
  c.bezierCurveTo(0.08, 0.46, 0.23, 0.1, 0.5, 0.1);
  c.closePath();
}

function shell(g, k, id) {
  const [base, speck] = SHELLS[id];
  k.shape(g, eggPath, base, 0.001);
  for (const [x, y, r] of [[0.33, 0.24, 0.05], [0.66, 0.23, 0.035], [0.18, 0.55, 0.045], [0.83, 0.52, 0.05],
    [0.24, 0.82, 0.055], [0.74, 0.85, 0.045], [0.52, 0.91, 0.03], [0.5, 0.18, 0.025]]) {
    k.shape(g, (c) => k.oval(c, x, y, r, r * 1.15), speck, 0);
  }
  // A shine on the upper left.
  k.stroke(g, (c) => { c.moveTo(0.2, 0.46); c.quadraticCurveTo(0.24, 0.27, 0.38, 0.18); }, 'rgba(255,255,255,0.6)', 0.045);
}

const rim = (g, k) => k.shape(g, eggPath, null, 0.05);
const dot = (g, k, x, y, rx, ry, color, line = 0, rot = 0) => k.shape(g, (c) => k.oval(c, x, y, rx, ry, rot), color, line);
function eyes(g, k, x, y, r) {
  for (const s of [-1, 1]) {
    dot(g, k, 0.5 + s * x, y, r, r * 1.15, '#2b1d18');
    dot(g, k, 0.5 + s * x - r * 0.3, y - r * 0.4, r * 0.36, r * 0.36, '#ffffff');
  }
}
/** A pointed or rounded ear and its mirror. */
function ears(g, k, x, y, rx, ry, tilt, color, inner) {
  for (const s of [-1, 1]) {
    dot(g, k, 0.5 + s * x, y, rx, ry, color, 0.04, s * tilt);
    if (inner) dot(g, k, 0.5 + s * x, y + ry * 0.08, rx * 0.5, ry * 0.68, inner, 0, s * tilt);
  }
}
/** Mob eggs: a cracked zigzag across the top. */
function zigzag(g, k, color) {
  k.stroke(g, (c) => {
    c.moveTo(0.19, 0.36);
    for (const [x, y] of [[0.29, 0.27], [0.39, 0.36], [0.5, 0.27], [0.61, 0.36], [0.71, 0.27], [0.81, 0.36]]) c.lineTo(x, y);
  }, color, 0.045);
}

const FACES = {
  spawn_sheep(g, k) {
    ears(g, k, 0.33, 0.54, 0.13, 0.06, 0.45, '#5a4a46', '#c08f8c');
    dot(g, k, 0.5, 0.63, 0.23, 0.25, '#5a4a46', 0.04);
    for (const [x, y, r] of [[0.33, 0.39, 0.11], [0.67, 0.39, 0.11], [0.5, 0.34, 0.14]]) dot(g, k, x, y, r, r, '#ffffff', 0.035);
    eyes(g, k, 0.1, 0.58, 0.052);
    dot(g, k, 0.5, 0.74, 0.07, 0.045, '#f4a9b4');
  },
  spawn_chicken(g, k) {
    for (const [x, y, r] of [[0.4, 0.14, 0.085], [0.52, 0.09, 0.09], [0.63, 0.15, 0.075]]) dot(g, k, x, y, r, r, '#ee3f48', 0.035);
    eyes(g, k, 0.18, 0.48, 0.065);
    dot(g, k, 0.5, 0.79, 0.075, 0.11, '#ee3f48', 0.035);
    k.shape(g, (c) => { c.moveTo(0.33, 0.62); c.quadraticCurveTo(0.5, 0.5, 0.67, 0.62); c.lineTo(0.5, 0.77); c.closePath(); }, '#ffb62e', 0.04);
  },
  spawn_cow(g, k) {
    for (const s of [-1, 1]) {
      k.shape(g, (c) => {
        c.moveTo(0.5 + s * 0.14, 0.24);
        c.quadraticCurveTo(0.5 + s * 0.36, 0.2, 0.5 + s * 0.33, 0.03);
        c.quadraticCurveTo(0.5 + s * 0.22, 0.14, 0.5 + s * 0.09, 0.17);
        c.closePath();
      }, '#f2d58a', 0.035);
    }
    ears(g, k, 0.39, 0.4, 0.11, 0.07, 0.4, '#4a3631', '#f4a9b4');
    dot(g, k, 0.3, 0.45, 0.15, 0.17, '#4a3631', 0, 0.3);
    eyes(g, k, 0.17, 0.49, 0.06);
    dot(g, k, 0.5, 0.74, 0.27, 0.16, '#f9b9c4', 0.04);
    for (const x of [0.4, 0.6]) dot(g, k, x, 0.73, 0.038, 0.05, '#a8546a');
  },
  spawn_donkey(g, k) {
    ears(g, k, 0.24, 0.2, 0.09, 0.22, 0.3, '#8a796f', '#f0c4bc');
    k.stroke(g, (c) => { c.moveTo(0.5, 0.14); c.lineTo(0.5, 0.36); }, '#3f322c', 0.11);
    eyes(g, k, 0.19, 0.49, 0.062);
    dot(g, k, 0.5, 0.74, 0.26, 0.19, '#f3e8da', 0.04);
    for (const x of [0.41, 0.59]) dot(g, k, x, 0.71, 0.035, 0.048, '#5a4038');
    k.stroke(g, (c) => { c.moveTo(0.4, 0.83); c.quadraticCurveTo(0.5, 0.88, 0.6, 0.83); }, k.line, 0.033);
  },
  spawn_redpanda(g, k) {
    for (const s of [-1, 1]) {
      k.shape(g, (c) => {
        c.moveTo(0.5 + s * 0.14, 0.27);
        c.quadraticCurveTo(0.5 + s * 0.29, 0.01, 0.5 + s * 0.43, 0.05);
        c.quadraticCurveTo(0.5 + s * 0.46, 0.28, 0.5 + s * 0.38, 0.42);
        c.closePath();
      }, '#ffffff', 0.04);
      dot(g, k, 0.5 + s * 0.31, 0.23, 0.055, 0.1, '#8f3616', 0, s * 0.55);
    }
    // White cheeks, brows and muzzle are what make it a red panda.
    for (const s of [-1, 1]) {
      dot(g, k, 0.5 + s * 0.27, 0.67, 0.13, 0.14, '#ffffff', 0, s * -0.4);
      dot(g, k, 0.5 + s * 0.17, 0.39, 0.075, 0.05, '#ffffff', 0, s * 0.3);
    }
    dot(g, k, 0.5, 0.74, 0.17, 0.13, '#ffffff');
    for (const s of [-1, 1]) k.stroke(g, (c) => { c.moveTo(0.5 + s * 0.19, 0.55); c.lineTo(0.5 + s * 0.3, 0.78); }, '#8f3616', 0.07);
    eyes(g, k, 0.17, 0.54, 0.065);
    dot(g, k, 0.5, 0.68, 0.065, 0.048, '#2b1d18');
    k.stroke(g, (c) => { c.moveTo(0.43, 0.79); c.quadraticCurveTo(0.5, 0.83, 0.57, 0.79); }, k.line, 0.028);
  },
  spawn_rabbit(g, k) {
    ears(g, k, 0.16, 0.19, 0.085, 0.21, 0.16, '#d9b48c', '#f5a9bb');
    eyes(g, k, 0.18, 0.55, 0.065);
    dot(g, k, 0.5, 0.73, 0.19, 0.13, '#fff8ef');
    dot(g, k, 0.5, 0.67, 0.06, 0.042, '#f08aa0', 0.025);
    k.shape(g, (c) => c.rect(0.445, 0.75, 0.11, 0.1), '#ffffff', 0.028);
    k.stroke(g, (c) => { c.moveTo(0.5, 0.75); c.lineTo(0.5, 0.85); }, k.line, 0.02);
    for (const s of [-1, 1]) {
      k.stroke(g, (c) => { c.moveTo(0.5 + s * 0.2, 0.7); c.lineTo(0.5 + s * 0.36, 0.66); c.moveTo(0.5 + s * 0.2, 0.76); c.lineTo(0.5 + s * 0.36, 0.78); }, k.line, 0.02);
    }
  },
  spawn_fish_silver: (g, k) => fish(g, k, '#d5e3ee', '#9fb6c9', 1),
  spawn_fish_orange: (g, k) => fish(g, k, '#ff9a2e', '#e8661c', 1),
  spawn_fish_blue: (g, k) => fish(g, k, '#3f7fe0', '#2a55b0', 1.22),
  spawn_wolf(g, k) {
    for (const s of [-1, 1]) {
      k.shape(g, (c) => { c.moveTo(0.5 + s * 0.11, 0.29); c.lineTo(0.5 + s * 0.37, 0.02); c.lineTo(0.5 + s * 0.4, 0.42); c.closePath(); }, '#98a1b3', 0.04);
      k.shape(g, (c) => { c.moveTo(0.5 + s * 0.21, 0.29); c.lineTo(0.5 + s * 0.33, 0.14); c.lineTo(0.5 + s * 0.34, 0.33); c.closePath(); }, '#e7a9ae', 0);
    }
    k.shape(g, (c) => {
      c.moveTo(0.5, 0.3);
      c.bezierCurveTo(0.74, 0.3, 0.8, 0.46, 0.82, 0.62);
      c.lineTo(0.72, 0.64);
      c.quadraticCurveTo(0.66, 0.88, 0.5, 0.88);
      c.quadraticCurveTo(0.34, 0.88, 0.28, 0.64);
      c.lineTo(0.18, 0.62);
      c.bezierCurveTo(0.2, 0.46, 0.26, 0.3, 0.5, 0.3);
      c.closePath();
    }, '#98a1b3', 0.035);
    dot(g, k, 0.5, 0.73, 0.18, 0.14, '#e9e4dc');
    for (const s of [-1, 1]) {
      dot(g, k, 0.5 + s * 0.15, 0.52, 0.075, 0.07, '#ffc83a', 0.028);
      dot(g, k, 0.5 + s * 0.14, 0.525, 0.032, 0.048, '#2b1d18');
    }
    dot(g, k, 0.5, 0.67, 0.08, 0.055, '#2a2530');
    k.stroke(g, (c) => { c.moveTo(0.4, 0.78); c.quadraticCurveTo(0.5, 0.84, 0.6, 0.78); }, k.line, 0.028);
    k.shape(g, (c) => { c.moveTo(0.55, 0.805); c.lineTo(0.61, 0.79); c.lineTo(0.575, 0.865); c.closePath(); }, '#ffffff', 0);
  },
  spawn_zombie(g, k) {
    zigzag(g, k, '#9ccf7a');
    k.shape(g, (c) => { c.moveTo(0.23, 0.52); c.bezierCurveTo(0.23, 0.36, 0.77, 0.36, 0.77, 0.52); c.lineTo(0.77, 0.7); c.bezierCurveTo(0.74, 0.94, 0.26, 0.94, 0.23, 0.7); c.closePath(); }, '#9ccf7a', 0.04);
    k.shape(g, (c) => {
      c.moveTo(0.23, 0.54); c.bezierCurveTo(0.2, 0.34, 0.8, 0.34, 0.77, 0.54);
      c.lineTo(0.68, 0.49); c.lineTo(0.58, 0.55); c.lineTo(0.47, 0.49); c.lineTo(0.36, 0.55); c.closePath();
    }, '#5b4a35', 0.03);
    dot(g, k, 0.37, 0.66, 0.095, 0.095, '#fffbe0', 0.028);
    dot(g, k, 0.65, 0.66, 0.072, 0.072, '#fffbe0', 0.028);
    dot(g, k, 0.39, 0.665, 0.042, 0.042, '#2b1d18');
    dot(g, k, 0.64, 0.67, 0.032, 0.032, '#2b1d18');
    k.shape(g, (c) => { c.moveTo(0.37, 0.79); c.quadraticCurveTo(0.52, 0.81, 0.65, 0.77); c.quadraticCurveTo(0.53, 0.93, 0.37, 0.79); c.closePath(); }, '#5a2e38', 0.025);
    k.shape(g, (c) => c.rect(0.47, 0.8, 0.07, 0.05), '#ffffff', 0);
  },
  spawn_skeleton(g, k) {
    zigzag(g, k, '#f4efdf');
    k.shape(g, (c) => {
      c.moveTo(0.21, 0.6); c.bezierCurveTo(0.21, 0.32, 0.79, 0.32, 0.79, 0.6);
      c.quadraticCurveTo(0.79, 0.74, 0.67, 0.77); c.lineTo(0.66, 0.89); c.lineTo(0.34, 0.89); c.lineTo(0.33, 0.77);
      c.quadraticCurveTo(0.21, 0.74, 0.21, 0.6); c.closePath();
    }, '#f4efdf', 0.04);
    for (const x of [0.37, 0.63]) {
      dot(g, k, x, 0.59, 0.09, 0.1, '#3b2c3c');
      dot(g, k, x, 0.59, 0.04, 0.046, '#8ff0ff');
      dot(g, k, x - 0.012, 0.572, 0.015, 0.015, '#ffffff');
    }
    k.shape(g, (c) => { c.moveTo(0.5, 0.69); c.lineTo(0.465, 0.745); c.lineTo(0.535, 0.745); c.closePath(); }, '#3b2c3c', 0);
    k.stroke(g, (c) => {
      c.moveTo(0.38, 0.8); c.quadraticCurveTo(0.5, 0.84, 0.62, 0.8);
      for (const x of [0.43, 0.5, 0.57]) { c.moveTo(x, 0.79); c.lineTo(x, 0.86); }
    }, '#6e5f66', 0.024);
  },
};

/** A fish swimming across the egg, with bubbles. */
function fish(g, k, body, fin, size) {
  for (const [x, y, r] of [[0.62, 0.3, 0.055], [0.73, 0.4, 0.033]]) dot(g, k, x, y, r, r, '#ffffff', 0.022);
  g.save();
  g.translate(0.5, 0.64);
  g.scale(size, size);
  k.shape(g, (c) => { c.moveTo(-0.2, 0); c.lineTo(-0.36, -0.17); c.lineTo(-0.31, 0); c.lineTo(-0.36, 0.17); c.closePath(); }, fin, 0.038);
  k.shape(g, (c) => { c.moveTo(-0.08, -0.13); c.quadraticCurveTo(0.02, -0.3, 0.14, -0.13); c.closePath(); }, fin, 0.038);
  dot(g, k, 0.04, 0, 0.27, 0.17, body, 0.04);
  dot(g, k, 0.03, 0.07, 0.15, 0.05, 'rgba(255,255,255,0.55)');
  dot(g, k, 0.18, -0.035, 0.062, 0.062, '#ffffff', 0.022);
  dot(g, k, 0.193, -0.035, 0.034, 0.034, '#2b1d18');
  g.restore();
}

export function paintSpawnEgg(g, id, k) {
  g.save();
  // Room above for ears and combs.
  g.translate(0.025, 0.035);
  g.scale(0.95, 0.95);
  shell(g, k, id);
  rim(g, k);
  FACES[id](g, k);
  g.restore();
}
