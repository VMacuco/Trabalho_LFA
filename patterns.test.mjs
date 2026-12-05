import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const scope = {};
runInNewContext(readFileSync(new URL("./patterns.js", import.meta.url), "utf8"), scope);
const { state, groups } = scope.LIFE_PRESETS;
const width = 80;
const height = 50;
const population = cells => cells.reduce((sum, cell) => sum + cell, 0);

function next(cells) {
  const result = new Uint8Array(cells.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx || dy) neighbors += cells[((y + dy + height) % height) * width + (x + dx + width) % width];
        }
      }
      const alive = cells[y * width + x];
      result[y * width + x] = neighbors === 3 || (alive && neighbors === 2) ? 1 : 0;
    }
  }
  return result;
}

function advance(cells, generations) {
  for (let i = 0; i < generations; i++) cells = next(cells);
  return cells;
}

function same(a, b) {
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
}

function shifted(cells, dx, dy) {
  const result = new Uint8Array(cells.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      result[((y + dy + height) % height) * width + (x + dx + width) % width] = cells[y * width + x];
    }
  }
  return result;
}

assert.equal(groups.length, 5);
for (const id of ["block", "beehive", "loaf", "boat"]) {
  const initial = state(id, width, height);
  assert.ok(same(initial, next(initial)), `${id} deve ser estável`);
}
for (const [id, period] of [["blinker", 2], ["toad", 2], ["beacon", 2], ["pulsar", 3]]) {
  const initial = state(id, width, height);
  assert.ok(!same(initial, next(initial)), `${id} deve mudar após um passo`);
  assert.ok(same(initial, advance(initial, period)), `${id} deve ter período ${period}`);
}
for (const [id, delta] of [["glider", 1], ["lwss", 2]]) {
  const initial = state(id, width, height);
  const afterFour = advance(initial, 4);
  const directions = id === "glider" ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[2, 0], [-2, 0]];
  assert.ok(directions.some(([dx, dy]) => same(afterFour, shifted(initial, dx, dy))), `${id} deve se deslocar em quatro passos`);
}
const gun = state("gosper", width, height);
assert.equal(population(gun), 36);
assert.equal(population(advance(gun, 30)), 41);
assert.equal(population(state("r-pentomino", width, height)), 5);
assert.equal(population(state("acorn", width, height)), 7);
const diehard = state("diehard", width, height);
assert.equal(population(diehard), 7);
assert.equal(population(advance(diehard, 130)), 0);

console.log("Padrões validados: 5 categorias, estabilidade, períodos, deslocamento, canhão e matusaléns.");
