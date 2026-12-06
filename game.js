(() => {
  "use strict";

  const GAME_WIDTH = 1280;
  const GAME_HEIGHT = 720;
  const canvas = document.getElementById("game-canvas");
  const context = canvas.getContext("2d");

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
    drawLoadingMessage();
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

  function drawLoadingMessage() {
    context.save();
    context.font = "16px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillStyle = "rgba(215, 243, 245, 0.78)";
    context.fillText("Galleon Planimeter – Loading...", GAME_WIDTH / 2, 46);
    context.restore();
  }

  function render(time) {
    drawOceanBackground(time);
    window.requestAnimationFrame(render);
  }

  function initializeGame() {
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    window.requestAnimationFrame(render);
  }

  initializeGame();
})();
