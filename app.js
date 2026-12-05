"use strict";

const WIDTH = 80;
const HEIGHT = 50;
const canvas = document.getElementById("life-canvas");
const viewport = document.getElementById("screen-viewport");
const worldLayer = document.getElementById("world-layer");
const guideCanvas = document.getElementById("guide-canvas");
const hoverCell = document.getElementById("hover-cell");
const errorMessage = document.getElementById("error-message");

function shader(gl, type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(result);
    gl.deleteShader(result);
    throw new Error(`Erro no shader: ${message}`);
  }
  return result;
}

function program(gl, vertexSource, fragmentSource) {
  const result = gl.createProgram();
  const vertex = shader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(result, vertex);
  gl.attachShader(result, fragment);
  gl.linkProgram(result);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(result);
    gl.deleteProgram(result);
    throw new Error(`Erro ao criar programa WebGL: ${message}`);
  }
  return result;
}

const vertexSource = `#version 300 es
precision highp float;
void main() {
  vec2 position = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
}`;

// Cada fragmento calcula a próxima geração de uma célula.
const simulationSource = `#version 300 es
precision highp float;
uniform sampler2D u_state;
uniform ivec2 u_size;
out vec4 out_color;

int alive(ivec2 position) {
  ivec2 wrapped = (position + u_size) % u_size;
  return int(texelFetch(u_state, wrapped, 0).r > 0.5);
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  int neighbors = 0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x != 0 || y != 0) neighbors += alive(cell + ivec2(x, y));
    }
  }
  bool living = alive(cell) == 1;
  bool next = neighbors == 3 || (living && neighbors == 2);
  out_color = vec4(next ? 1.0 : 0.0, 0.0, 0.0, 1.0);
}`;

const displaySource = `#version 300 es
precision highp float;
uniform sampler2D u_state;
out vec4 out_color;

void main() {
  float living = texelFetch(u_state, ivec2(gl_FragCoord.xy), 0).r;
  vec3 lcd = vec3(0.64, 0.73, 0.57);
  vec3 ink = vec3(0.12, 0.23, 0.18);
  out_color = vec4(mix(lcd, ink, living), 1.0);
}`;

class LifeGPU {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.gl = canvasElement.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!this.gl) throw new Error("Este navegador não oferece WebGL 2. Ative a aceleração gráfica ou use um navegador compatível.");
    const gl = this.gl;
    this.simulation = program(gl, vertexSource, simulationSource);
    this.display = program(gl, vertexSource, displaySource);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.textures = [this.createTexture(), this.createTexture()];
    this.framebuffers = this.textures.map(texture => {
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("Não foi possível criar o buffer de simulação WebGL.");
      }
      return framebuffer;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.current = 0;
    this.readback = new Uint8Array(WIDTH * HEIGHT * 4);
    gl.useProgram(this.simulation);
    gl.uniform1i(gl.getUniformLocation(this.simulation, "u_state"), 0);
    gl.uniform2i(gl.getUniformLocation(this.simulation, "u_size"), WIDTH, HEIGHT);
    gl.useProgram(this.display);
    gl.uniform1i(gl.getUniformLocation(this.display, "u_state"), 0);
  }

  createTexture() {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, WIDTH, HEIGHT, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return texture;
  }

  setState(cells) {
    const gl = this.gl;
    const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    for (let i = 0; i < cells.length; i++) {
      pixels[i * 4] = cells[i] ? 255 : 0;
      pixels[i * 4 + 3] = 255;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.textures[this.current]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    this.render();
  }

  setCells(cells, living) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.textures[this.current]);
    const pixel = new Uint8Array([living ? 255 : 0, 0, 0, 255]);
    for (const { x, y } of cells) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    }
    this.render();
  }

  step() {
    const gl = this.gl;
    const next = 1 - this.current;
    gl.viewport(0, 0, WIDTH, HEIGHT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[next]);
    gl.useProgram(this.simulation);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[this.current]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.current = next;
    this.render();
  }

  population() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[this.current]);
    gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, this.readback);
    let count = 0;
    for (let i = 0; i < this.readback.length; i += 4) count += this.readback[i] > 127 ? 1 : 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return count;
  }

  render() {
    const gl = this.gl;
    if (this.canvas.width !== WIDTH || this.canvas.height !== HEIGHT) {
      this.canvas.width = WIDTH;
      this.canvas.height = HEIGHT;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, WIDTH, HEIGHT);
    gl.useProgram(this.display);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[this.current]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

try {
  const life = new LifeGPU(canvas);
  let generation = 0;
  let running = false;
  let speed = 10;
  let lastTime = 0;
  let accumulated = 0;
  let drawing = false;
  let panning = false;
  let moveMode = false;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let hoveredCell = null;
  let drawValue = true;
  let lastCell = null;
  const playButton = document.getElementById("play-button");
  const stepButton = document.getElementById("step-button");
  const generationValue = document.getElementById("generation-value");
  const populationValue = document.getElementById("population-value");
  const stateLabel = document.getElementById("state-label");
  const speedRange = document.getElementById("speed-range");
  const presetGrid = document.getElementById("preset-grid");
  const modeButton = document.getElementById("mode-button");
  const zoomOutButton = document.getElementById("zoom-out-button");
  const zoomInButton = document.getElementById("zoom-in-button");
  const zoomValue = document.getElementById("zoom-value");

  function updateStats() {
    generationValue.textContent = generation.toLocaleString("pt-BR");
    populationValue.textContent = life.population().toLocaleString("pt-BR");
  }

  function setRunning(value) {
    running = value;
    lastTime = 0;
    accumulated = 0;
    document.querySelector(".canvas-frame").classList.toggle("running", running);
    document.getElementById("play-label").textContent = running ? "Pausar" : "Iniciar";
    document.getElementById("play-icon").textContent = running ? "Ⅱ" : "▶";
    playButton.setAttribute("aria-label", running ? "Pausar simulação" : "Iniciar simulação");
    stateLabel.textContent = running ? "EXECUTANDO" : "PAUSADO";
    stepButton.disabled = running;
  }

  function reset(cells) {
    setRunning(false);
    generation = 0;
    life.setState(cells);
    updateStats();
    presetGrid.querySelectorAll(".preset-card").forEach(card => card.classList.remove("active"));
  }

  for (const group of LIFE_PRESETS.groups) {
    const card = document.createElement("article");
    card.className = "preset-card";
    const heading = document.createElement("h3");
    heading.textContent = group.title;
    const select = document.createElement("select");
    select.setAttribute("aria-label", `Padrão: ${group.title}`);
    for (const pattern of group.patterns) {
      const option = document.createElement("option");
      option.value = pattern.id;
      option.textContent = pattern.name;
      select.append(option);
    }
    const loadButton = document.createElement("button");
    loadButton.type = "button";
    loadButton.className = "button preset-load";
    loadButton.textContent = "Carregar";
    loadButton.setAttribute("aria-label", `Carregar ${group.title}`);
    loadButton.addEventListener("click", () => {
      reset(LIFE_PRESETS.state(select.value, WIDTH, HEIGHT));
      setZoom(1);
      card.classList.add("active");
      document.querySelector(".simulation").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    card.append(heading, select, loadButton);
    presetGrid.append(card);
  }

  function step() {
    life.step();
    generation++;
    updateStats();
  }

  function tick(time) {
    if (running) {
      if (lastTime) accumulated += Math.min(time - lastTime, 250);
      lastTime = time;
      const interval = 1000 / speed;
      let iterations = 0;
      while (accumulated >= interval && iterations < 5) {
        step();
        accumulated -= interval;
        iterations++;
      }
      if (iterations === 5) accumulated = 0;
    }
    requestAnimationFrame(tick);
  }

  function clampPan() {
    const rect = viewport.getBoundingClientRect();
    panX = Math.max(rect.width * (1 - zoom), Math.min(0, panX));
    panY = Math.max(rect.height * (1 - zoom), Math.min(0, panY));
  }

  function updateView() {
    clampPan();
    worldLayer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    zoomValue.textContent = `${zoom}×`;
    zoomOutButton.disabled = zoom === 1;
    zoomInButton.disabled = zoom === 4;
    drawGuides();
    showHoveredCell(hoveredCell);
  }

  function setZoom(nextZoom, clientX, clientY) {
    nextZoom = Math.max(1, Math.min(4, nextZoom));
    if (nextZoom === zoom) return;
    const rect = viewport.getBoundingClientRect();
    const anchorX = clientX === undefined ? rect.width / 2 : clientX - rect.left;
    const anchorY = clientY === undefined ? rect.height / 2 : clientY - rect.top;
    panX = anchorX - (anchorX - panX) * nextZoom / zoom;
    panY = anchorY - (anchorY - panY) * nextZoom / zoom;
    zoom = nextZoom;
    updateView();
  }

  function cellAt(event) {
    const view = viewport.getBoundingClientRect();
    if (event.clientX < view.left || event.clientX >= view.right || event.clientY < view.top || event.clientY >= view.bottom) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * WIDTH);
    const y = HEIGHT - 1 - Math.floor((event.clientY - rect.top) / rect.height * HEIGHT);
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return null;
    return { x, y };
  }

  function drawGuides() {
    const rect = viewport.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (guideCanvas.width !== width || guideCanvas.height !== height) {
      guideCanvas.width = width;
      guideCanvas.height = height;
    }
    const context = guideCanvas.getContext("2d");
    context.clearRect(0, 0, width, height);
    context.fillStyle = "rgba(31, 58, 39, 0.19)";
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    for (let x = 1; x < WIDTH; x++) {
      const line = panX + x * rect.width * zoom / WIDTH;
      if (line > 0 && line < rect.width) context.fillRect(Math.round(line * scaleX), 0, 1, height);
    }
    for (let y = 1; y < HEIGHT; y++) {
      const line = panY + y * rect.height * zoom / HEIGHT;
      if (line > 0 && line < rect.height) context.fillRect(0, Math.round(line * scaleY), width, 1);
    }
  }

  function showHoveredCell(cell) {
    if (!cell || moveMode) { hoverCell.style.display = "none"; return; }
    const rect = viewport.getBoundingClientRect();
    hoverCell.style.display = "block";
    hoverCell.style.left = `${panX + cell.x * rect.width * zoom / WIDTH}px`;
    hoverCell.style.top = `${panY + (HEIGHT - 1 - cell.y) * rect.height * zoom / HEIGHT}px`;
    hoverCell.style.width = `${rect.width * zoom / WIDTH}px`;
    hoverCell.style.height = `${rect.height * zoom / HEIGHT}px`;
  }

  function paint(event) {
    const cell = cellAt(event);
    if (!cell) return;
    if (lastCell && cell.x === lastCell.x && cell.y === lastCell.y) return;
    const cells = [];
    let x = lastCell ? lastCell.x : cell.x;
    let y = lastCell ? lastCell.y : cell.y;
    const dx = Math.abs(cell.x - x);
    const dy = Math.abs(cell.y - y);
    const sx = x < cell.x ? 1 : -1;
    const sy = y < cell.y ? 1 : -1;
    let error = dx - dy;
    while (true) {
      cells.push({ x, y });
      if (x === cell.x && y === cell.y) break;
      const doubled = 2 * error;
      if (doubled > -dy) { error -= dy; x += sx; }
      if (doubled < dx) { error += dx; y += sy; }
    }
    lastCell = cell;
    life.setCells(cells, drawValue);
    updateStats();
  }

  canvas.addEventListener("pointerdown", event => {
    if (drawing || panning) return;
    const shouldPan = moveMode || (event.pointerType === "mouse" && (event.button === 1 || event.button === 2));
    if (!shouldPan && event.pointerType === "mouse" && event.button !== 0) return;
    const cell = cellAt(event);
    if (!cell) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    if (shouldPan) {
      panning = true;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      viewport.classList.add("panning");
      hoveredCell = null;
      showHoveredCell(null);
      return;
    }
    hoveredCell = cell;
    showHoveredCell(hoveredCell);
    setRunning(false);
    life.population();
    const index = (cell.y * WIDTH + cell.x) * 4;
    drawValue = life.readback[index] <= 127;
    drawing = true;
    lastCell = null;
    paint(event);
  });
  canvas.addEventListener("pointermove", event => {
    if (panning) {
      panX += event.clientX - lastPointerX;
      panY += event.clientY - lastPointerY;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      updateView();
      return;
    }
    hoveredCell = cellAt(event);
    showHoveredCell(hoveredCell);
    if (drawing) paint(event);
  });
  canvas.addEventListener("pointerleave", () => { if (!drawing && !panning) { hoveredCell = null; showHoveredCell(null); } });
  canvas.addEventListener("pointerup", event => {
    drawing = false;
    panning = false;
    viewport.classList.remove("panning");
    lastCell = null;
    if (event.pointerType !== "mouse") { hoveredCell = null; showHoveredCell(null); }
  });
  canvas.addEventListener("pointercancel", () => {
    drawing = false;
    panning = false;
    lastCell = null;
    hoveredCell = null;
    viewport.classList.remove("panning");
    showHoveredCell(null);
  });
  viewport.addEventListener("contextmenu", event => event.preventDefault());
  viewport.addEventListener("wheel", event => {
    event.preventDefault();
    setZoom(zoom + (event.deltaY < 0 ? 1 : -1), event.clientX, event.clientY);
  }, { passive: false });
  modeButton.addEventListener("click", () => {
    moveMode = !moveMode;
    modeButton.textContent = moveMode ? "Desenhar" : "Mover";
    modeButton.setAttribute("aria-pressed", String(moveMode));
    viewport.classList.toggle("move-mode", moveMode);
    hoveredCell = null;
    showHoveredCell(null);
  });
  zoomOutButton.addEventListener("click", () => setZoom(zoom - 1));
  zoomInButton.addEventListener("click", () => setZoom(zoom + 1));

  playButton.addEventListener("click", () => setRunning(!running));
  stepButton.addEventListener("click", step);
  document.getElementById("random-button").addEventListener("click", () => {
    const cells = new Uint8Array(WIDTH * HEIGHT);
    for (let i = 0; i < cells.length; i++) cells[i] = Math.random() < 0.26 ? 1 : 0;
    reset(cells);
  });
  document.getElementById("clear-button").addEventListener("click", () => reset(new Uint8Array(WIDTH * HEIGHT)));
  speedRange.addEventListener("input", () => {
    speed = Number(speedRange.value);
    document.getElementById("speed-output").textContent = `${speed} ger./s`;
    accumulated = 0;
  });
  document.addEventListener("keydown", event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) return;
    if (event.code === "Space") { event.preventDefault(); setRunning(!running); }
    if (event.code === "KeyN" && !running) step();
  });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    setRunning(false);
    errorMessage.hidden = false;
    errorMessage.textContent = "O contexto WebGL foi interrompido. Recarregue a página para continuar.";
  });

  new ResizeObserver(updateView).observe(viewport);
  reset(new Uint8Array(WIDTH * HEIGHT));
  updateView();
  requestAnimationFrame(tick);
} catch (error) {
  errorMessage.hidden = false;
  errorMessage.textContent = error.message;
  console.error(error);
}
