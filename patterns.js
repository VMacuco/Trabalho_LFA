"use strict";

// Linhas em ordem visual (de cima para baixo); O representa uma célula viva.
const LIFE_PATTERN_GROUPS = [
  {
    id: "still",
    title: "Natureza morta",
    patterns: [
      { id: "block", name: "Bloco", rows: ["OO", "OO"] },
      { id: "beehive", name: "Colmeia", rows: [".OO.", "O..O", ".OO."] },
      { id: "loaf", name: "Pão", rows: [".OO.", "O..O", ".O.O", "..O."] },
      { id: "boat", name: "Barco", rows: ["OO.", "O.O", ".O."] },
    ],
  },
  {
    id: "oscillator",
    title: "Osciladores",
    patterns: [
      { id: "blinker", name: "Pisca-pisca", rows: ["OOO"] },
      { id: "toad", name: "Sapo", rows: [".OOO", "OOO."] },
      { id: "beacon", name: "Farol", rows: ["OO..", "OO..", "..OO", "..OO"] },
      { id: "pulsar", name: "Pulsar", rows: [
        "..OOO...OOO..", ".............", "O....O.O....O", "O....O.O....O", "O....O.O....O",
        "..OOO...OOO..", ".............", "..OOO...OOO..", "O....O.O....O", "O....O.O....O",
        "O....O.O....O", ".............", "..OOO...OOO..",
      ] },
    ],
  },
  {
    id: "spaceship",
    title: "Nave espacial",
    patterns: [
      { id: "glider", name: "Glider", rows: [".O.", "..O", "OOO"] },
      { id: "lwss", name: "Nave leve (LWSS)", rows: ["O..O.", "....O", "O...O", ".OOOO"] },
    ],
  },
  {
    id: "gun",
    title: "Canhão",
    patterns: [
      { id: "gosper", name: "Canhão de Gosper", width: 36, height: 9,
        rle: "24bo$22bobo$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o$2o8bo3bob2o4bobo$10bo5bo7bo$11bo3bo$12b2o!" },
    ],
  },
  {
    id: "methuselah",
    title: "Matusalém",
    patterns: [
      { id: "r-pentomino", name: "R-pentominó", rows: [".OO", "OO.", ".O."] },
      { id: "acorn", name: "Acorn", rows: [".O.....", "...O...", "OO..OOO"] },
      { id: "diehard", name: "Diehard", rows: ["......O.", "OO......", ".O...OOO"] },
    ],
  },
];

function lifePatternPoints(pattern) {
  const points = [];
  if (pattern.rows) {
    pattern.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === "O") points.push([x, y]);
    });
    return { width: Math.max(...pattern.rows.map(row => row.length)), height: pattern.rows.length, points };
  }

  let x = 0;
  let y = 0;
  let digits = "";
  for (const symbol of pattern.rle) {
    if (/\d/.test(symbol)) { digits += symbol; continue; }
    const count = digits ? Number(digits) : 1;
    digits = "";
    if (symbol === "b") x += count;
    else if (symbol === "o") {
      for (let i = 0; i < count; i++) points.push([x + i, y]);
      x += count;
    } else if (symbol === "$") { y += count; x = 0; }
    else if (symbol === "!") break;
  }
  return { width: pattern.width, height: pattern.height, points };
}

function lifePresetState(patternId, width, height) {
  const pattern = LIFE_PATTERN_GROUPS.flatMap(group => group.patterns).find(item => item.id === patternId);
  if (!pattern) throw new Error(`Padrão desconhecido: ${patternId}`);
  const { width: patternWidth, height: patternHeight, points } = lifePatternPoints(pattern);
  const left = Math.floor((width - patternWidth) / 2);
  const top = Math.floor((height - patternHeight) / 2);
  const cells = new Uint8Array(width * height);
  for (const [x, y] of points) {
    const column = left + x;
    const row = height - 1 - (top + y);
    if (column >= 0 && column < width && row >= 0 && row < height) cells[row * width + column] = 1;
  }
  return cells;
}

globalThis.LIFE_PRESETS = { groups: LIFE_PATTERN_GROUPS, state: lifePresetState, points: lifePatternPoints };
