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
  let boundaryPoints = [];
  let isDrawingBoundary = false;
  let boundaryCompleted = false;
  let activePointerId = null;
  let suppressNextClick = false;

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
    drawBoundary();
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

  function startBoundaryDrawing(mouseX, mouseY) {
    if (boundaryCompleted) {
      return;
    }

    isDrawingBoundary = true;
    boundaryPoints = [{ x: mouseX, y: mouseY }];
  }

  function continueBoundaryDrawing(mouseX, mouseY) {
    if (!isDrawingBoundary) {
      return;
    }

    const lastPoint = boundaryPoints[boundaryPoints.length - 1];
    if (Math.hypot(mouseX - lastPoint.x, mouseY - lastPoint.y) >= 10) {
      boundaryPoints.push({ x: mouseX, y: mouseY });
    }
  }

  function finishBoundaryDrawing() {
    if (!isDrawingBoundary) {
      return;
    }

    isDrawingBoundary = false;
    if (boundaryPoints.length >= 3) {
      boundaryCompleted = true;
    }
  }

  function drawBoundary() {
    if (boundaryPoints.length < 2) {
      return;
    }

    context.save();
    context.beginPath();
    context.moveTo(boundaryPoints[0].x, boundaryPoints[0].y);
    for (let index = 1; index < boundaryPoints.length; index += 1) {
      context.lineTo(boundaryPoints[index].x, boundaryPoints[index].y);
    }
    if (boundaryCompleted) {
      context.closePath();
    }
    context.strokeStyle = "#FFD700";
    context.lineWidth = 4;
    context.lineJoin = "round";
    context.stroke();
    context.restore();
  }

  function getCanvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (GAME_WIDTH / bounds.width),
      y: (event.clientY - bounds.top) * (GAME_HEIGHT / bounds.height)
    };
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
    context.fillText("Click to claim a square; drag to draw a boundary", GAME_WIDTH / 2, GRID_Y - 22);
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
    canvas.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0 || boundaryCompleted) {
        return;
      }

      suppressNextClick = false;
      const point = getCanvasPoint(event);
      startBoundaryDrawing(point.x, point.y);
      activePointerId = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId !== activePointerId) {
        return;
      }

      const point = getCanvasPoint(event);
      continueBoundaryDrawing(point.x, point.y);
    });
    canvas.addEventListener("pointerup", (event) => {
      if (event.pointerId !== activePointerId) {
        return;
      }

      finishBoundaryDrawing();
      suppressNextClick = boundaryPoints.length > 1;
      activePointerId = null;
    });
    canvas.addEventListener("pointercancel", (event) => {
      if (event.pointerId !== activePointerId) {
        return;
      }

      finishBoundaryDrawing();
      suppressNextClick = boundaryPoints.length > 1;
      activePointerId = null;
    });
    canvas.addEventListener("click", (event) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }

      const point = getCanvasPoint(event);
      selectGridCell(point.x, point.y);
    });
    window.requestAnimationFrame(render);
  }

  initializeGame();
})();