(() => {
  "use strict";

  const GAME_WIDTH = 1280;
  const GAME_HEIGHT = 720;
  const GRID_SIZE = 40;
  const GRID_COLS = 15;
  const GRID_ROWS = 10;
  const GRID_X = (GAME_WIDTH - GRID_COLS * GRID_SIZE) / 2;
  const GRID_Y = (GAME_HEIGHT - GRID_ROWS * GRID_SIZE) / 2;
  const canvas = document.getElementById("game-canvas");
  const context = canvas.getContext("2d");
  let gridCells = [];
  let selectedCells = [];
  let territoryArea = 0;

  if (!context) {
    throw new Error("Unable to initialize the Canvas 2D rendering context.");
  }

  function resizeCanvas() {
    const scale = Math.min(
      window.innerWidth / GAME_WIDTH,
      window.innerHeight / GAME_HEIGHT
    );

    canvas.style.width = `${GAME_WIDTH * scale}px`;
    canvas.style.height = `${GAME_HEIGHT * scale}px`;
  }

  function drawOceanBackground(time) {
    const ocean = context.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    ocean.addColorStop(0, "#07334a");
    ocean.addColorStop(0.48, "#06263a");
    ocean.addColorStop(1, "#031522");
    context.fillStyle = ocean;
    context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const light = context.createRadialGradient(640, 65, 20, 640, 65, 780);
    light.addColorStop(0, "rgba(54, 158, 177, 0.22)");
    light.addColorStop(1, "rgba(20, 91, 120, 0)");
    context.fillStyle = light;
    context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    drawLightShafts(time);
    drawSeafloor();
    drawGrid();
    drawTerritoryArea();
  }

  function drawLightShafts(time) {
    context.save();
    context.globalCompositeOperation = "screen";
    for (let index = 0; index < 5; index += 1) {
      const drift = Math.sin(time * 0.00015 + index) * 24;
      const x = 170 + index * 235 + drift;
      const shaft = context.createLinearGradient(x, 0, x + 110, 560);
      shaft.addColorStop(0, "rgba(111, 209, 211, 0.08)");
      shaft.addColorStop(1, "rgba(111, 209, 211, 0)");
      context.fillStyle = shaft;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + 78, 0);
      context.lineTo(x + 210, 560);
      context.lineTo(x + 105, 560);
      context.closePath();
      context.fill();
    }
    context.restore();
  }

  function drawSeafloor() {
    const floor = context.createLinearGradient(0, 590, 0, GAME_HEIGHT);
    floor.addColorStop(0, "rgba(4, 27, 38, 0)");
    floor.addColorStop(1, "rgba(2, 12, 19, 0.9)");
    context.fillStyle = floor;
    context.fillRect(0, 570, GAME_WIDTH, 150);
  }

  function createGrid() {
    gridCells = [];
    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLS; col += 1) {
        gridCells.push({
          x: GRID_X + col * GRID_SIZE,
          y: GRID_Y + row * GRID_SIZE,
          row,
          col,
          selected: false
        });
      }
    }
  }

  function drawGrid() {
    context.lineWidth = 1;
    gridCells.forEach((cell) => {
      if (cell.selected) {
        context.fillStyle = "rgba(0, 255, 150, 0.45)";
        context.fillRect(cell.x, cell.y, GRID_SIZE, GRID_SIZE);
      }
      context.strokeStyle = "rgba(255, 255, 255, 0.25)";
      context.strokeRect(cell.x, cell.y, GRID_SIZE, GRID_SIZE);
    });
  }

  function selectGridCell(mouseX, mouseY) {
    const col = Math.floor((mouseX - GRID_X) / GRID_SIZE);
    const row = Math.floor((mouseY - GRID_Y) / GRID_SIZE);
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) {
      return;
    }

    const cell = gridCells[row * GRID_COLS + col];
    if (!cell.selected) {
      cell.selected = true;
      selectedCells.push(cell);
      territoryArea = selectedCells.length;
    }
  }

  function drawTerritoryArea() {
    context.save();
    context.fillStyle = "white";
    context.font = "18px system-ui, sans-serif";
    context.textAlign = "left";
    context.fillText(`Territory: ${territoryArea} cells`, 40, 48);
    context.textAlign = "center";
    context.font = "15px system-ui, sans-serif";
    context.fillStyle = "rgba(215, 243, 245, 0.78)";
    context.fillText("Click a square to claim territory", GAME_WIDTH / 2, GRID_Y - 22);
    context.restore();
  }

  function render(time) {
    drawOceanBackground(time);
    window.requestAnimationFrame(render);
  }

  function initializeGame() {
    createGrid();
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    canvas.addEventListener("click", (event) => {
      const bounds = canvas.getBoundingClientRect();
      const mouseX = (event.clientX - bounds.left) * (GAME_WIDTH / bounds.width);
      const mouseY = (event.clientY - bounds.top) * (GAME_HEIGHT / bounds.height);
      selectGridCell(mouseX, mouseY);
    });
    window.requestAnimationFrame(render);
  }

  initializeGame();
})();