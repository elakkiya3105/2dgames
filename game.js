(() => {
  "use strict";

  const GAME_WIDTH = 1280;
  const GAME_HEIGHT = 720;
  const GAME_SAVE_KEY = "galleonPlanimeterProgress";
  const GAME_SETTINGS_KEY = "galleonGameSettings";
  const GAME_ACHIEVEMENTS_KEY = "galleonAchievements";
  const DIFFICULTY_OPTIONS = ["Easy", "Normal", "Hard"];
  const THEME_OPTIONS = ["Ocean", "Dark", "Classic"];
  const achievementDefinitions = [
    {
      key: "firstLevel",
      title: "First Voyage",
      description: "Complete your first level."
    },
    {
      key: "fiveLevels",
      title: "Explorer",
      description: "Complete five levels."
    },
    {
      key: "tenLevels",
      title: "Master Navigator",
      description: "Complete ten levels."
    },
    {
      key: "perfectRun",
      title: "Perfect Voyage",
      description: "Complete a level without losing lives."
    }
  ];
  const GRID_SIZE = 40;
  const GRID_COLS = 15;
  const GRID_ROWS = 10;
  const GRID_X = (GAME_WIDTH - GRID_COLS * GRID_SIZE) / 2;
  const GRID_Y = (GAME_HEIGHT - GRID_ROWS * GRID_SIZE) / 2;
  const levelDifficulty = {
    1: { difficulty: "Easy", targetArea: 20 },
    2: { difficulty: "Easy", targetArea: 30 },
    3: { difficulty: "Medium", targetArea: 40 },
    4: { difficulty: "Medium", targetArea: 50 },
    5: { difficulty: "Medium", targetArea: 60 },
    6: { difficulty: "Hard", targetArea: 70 },
    7: { difficulty: "Hard", targetArea: 80 },
    8: { difficulty: "Hard", targetArea: 90 },
    9: { difficulty: "Expert", targetArea: 100 },
    10: { difficulty: "Expert", targetArea: 120 }
  };
  const cannonBallasts = [
    { x: 150, y: 150, radius: 18, active: true },
    { x: 350, y: 200, radius: 18, active: true },
    { x: 500, y: 350, radius: 18, active: true }
  ];
  const canvas = document.getElementById("game-canvas");
  const context = canvas.getContext("2d");
  let gridCells = [];
  let selectedCells = [];
  let territoryArea = 0;
  let capturedTerritories = [];
  let playerScore = 0;
  let capturedCount = 0;
  let currentLevel = 1;
  let levelCompleted = false;
  let playerLives = 3;
  let gameOver = false;
  let gamePaused = false;
  let settingsPanelOpen = false;
  let helpPanelOpen = false;
  let achievementsPanelOpen = false;
  let achievementNotificationTimeout = null;
  let collisionPenaltyActive = false;
  let gameTime = 120;
  let timerInterval = null;
  let timerRunning = false;
  let gameSoundEnabled = true;
  let gameAudioContext = null;
  let gameSettings = {
    sound: true,
    difficulty: "Normal",
    theme: "Ocean"
  };
  let gameAchievements = {
    firstLevel: false,
    fiveLevels: false,
    tenLevels: false,
    perfectRun: false
  };
  let totalLevelsCompleted = 0;
  let gameSoundAvailable =
    typeof window.AudioContext === "function" ||
    typeof window.webkitAudioContext === "function";
  let boundaryArea = 0;
  let wheelActivationCount = 0;
  let conveyorDirection = 1;
  let conveyorSpeed = 2;
  let conveyors = [
    { id: 1, direction: 1, active: true, offset: 0 },
    { id: 2, direction: 1, active: true, offset: 0 },
    { id: 3, direction: 1, active: true, offset: 0 },
    { id: 4, direction: 1, active: true, offset: 0 }
  ];
  let boundaryPoints = [];
  let isDrawingBoundary = false;
  let boundaryCompleted = false;
  let boundaryValid = false;
  let boundaryMessage = "Draw a boundary to begin";
  let activePointerId = null;
  let pointerStartPoint = null;
  let pointerHasMoved = false;
  let pointerBlocked = false;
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

  function getGameAudioContext() {
    if (gameAudioContext) {
      return gameAudioContext;
    }

    const AudioContextConstructor =
      window.AudioContext || window.webkitAudioContext;
    if (typeof AudioContextConstructor !== "function") {
      gameSoundAvailable = false;
      gameSoundEnabled = false;
      updateSoundButton();
      console.error("Web Audio API is unavailable; game sounds are disabled.");
      return null;
    }

    try {
      gameAudioContext = new AudioContextConstructor();
    } catch (error) {
      gameSoundAvailable = false;
      gameSoundEnabled = false;
      updateSoundButton();
      console.error("Unable to create the game audio context:", error);
      return null;
    }

    return gameAudioContext;
  }

  function playGameSound(frequency, duration = 0.15, type = "sine") {
    if (!gameSoundEnabled) {
      return;
    }

    const audioContext = getGameAudioContext();
    if (!audioContext) {
      return;
    }

    const play = () => {
      if (!gameSoundEnabled) {
        return;
      }

      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.15, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioContext.currentTime + duration
      );
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    };

    if (audioContext.state === "suspended") {
      audioContext.resume().then(play).catch((error) => {
        console.error("Unable to resume the game audio context:", error);
      });
      return;
    }

    play();
  }

  function playBoundarySound() {
    playGameSound(450, 0.1, "sine");
  }

  function playLevelCompleteSound() {
    playGameSound(650, 0.2);
    window.setTimeout(() => playGameSound(850, 0.3), 200);
  }

  function playCollisionSound() {
    playGameSound(150, 0.25, "square");
  }

  function playGameOverSound() {
    playGameSound(200, 0.4, "triangle");
  }

  function playConveyorSound() {
    playGameSound(350, 0.2, "sawtooth");
  }

  function toggleGameSound() {
    if (!gameSoundAvailable) {
      return;
    }

    gameSoundEnabled = !gameSoundEnabled;
    updateSoundButton();
    gameSettings.sound = gameSoundEnabled;
    saveGameSettings();
    console.log(gameSoundEnabled ? "Sound Enabled" : "Sound Disabled");
  }

  function updateSoundButton() {
    if (!gameSoundAvailable) {
      gameSoundEnabled = false;
    }

    let button = document.getElementById("soundToggle");
    if (!(button instanceof HTMLButtonElement)) {
      button = document.createElement("button");
      button.type = "button";
      button.id = "soundToggle";
      button.style.position = "fixed";
      button.style.left = "20px";
      button.style.bottom = "20px";
      button.style.zIndex = "10";
      button.style.padding = "10px 20px";
      button.style.backgroundColor = "#1b6b72";
      button.style.color = "white";
      button.style.border = "none";
      button.style.borderRadius = "6px";
      button.style.cursor = "pointer";
      button.addEventListener("click", toggleGameSound);
      document.body.appendChild(button);
    }

    button.disabled = !gameSoundAvailable;
    button.setAttribute("aria-pressed", String(gameSoundEnabled));
    button.textContent = gameSoundAvailable
      ? `Sound: ${gameSoundEnabled ? "ON" : "OFF"}`
      : "Sound: Unavailable";
  }

  function loadGameSettings() {
    let savedSettings;
    try {
      savedSettings = window.localStorage.getItem(GAME_SETTINGS_KEY);
    } catch (error) {
      console.error("Unable to read game settings:", error);
      return;
    }

    if (savedSettings === null) {
      gameSoundEnabled = gameSettings.sound;
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(savedSettings);
    } catch (error) {
      console.error("Game settings could not be parsed:", error);
      return;
    }

    if (!parsed || typeof parsed !== "object") {
      console.error("Saved game settings have an invalid format.");
      return;
    }

    const validSound = typeof parsed.sound === "boolean";
    const validDifficulty = DIFFICULTY_OPTIONS.includes(parsed.difficulty);
    const validTheme = THEME_OPTIONS.includes(parsed.theme);
    if (!validSound || !validDifficulty || !validTheme) {
      console.error("Saved game settings contain unsupported values.");
    }

    gameSettings = {
      sound: validSound ? parsed.sound : true,
      difficulty: validDifficulty ? parsed.difficulty : "Normal",
      theme: validTheme ? parsed.theme : "Ocean"
    };
    gameSoundEnabled = gameSettings.sound;
  }

  function saveGameSettings() {
    gameSettings.sound = gameSoundEnabled;

    try {
      window.localStorage.setItem(
        GAME_SETTINGS_KEY,
        JSON.stringify(gameSettings)
      );
    } catch (error) {
      console.error("Unable to save game settings:", error);
      const status = document.getElementById("gameSettingsStatus");
      if (status) {
        status.textContent = "Settings could not be saved.";
      }
      return false;
    }

    console.log("Game settings saved!");
    return true;
  }

  function createSettingsField(labelText, id, options) {
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = labelText;

    const select = document.createElement("select");
    select.id = id;
    options.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.appendChild(option);
    });

    label.appendChild(select);
    return label;
  }

  function createSettingsPanel() {
    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.id = "gameSettingsButton";
    toggleButton.textContent = "Settings";
    toggleButton.setAttribute("aria-expanded", "false");
    toggleButton.setAttribute("aria-controls", "gameSettingsPanel");
    toggleButton.style.position = "fixed";
    toggleButton.style.left = "140px";
    toggleButton.style.bottom = "20px";
    toggleButton.style.zIndex = "10";
    toggleButton.style.padding = "10px 20px";
    toggleButton.style.backgroundColor = "#455a64";
    toggleButton.style.color = "white";
    toggleButton.style.border = "none";
    toggleButton.style.borderRadius = "6px";
    toggleButton.style.cursor = "pointer";
    toggleButton.addEventListener("click", toggleSettingsPanel);

    const panel = document.createElement("section");
    panel.id = "gameSettingsPanel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "gameSettingsTitle");
    panel.style.position = "fixed";
    panel.style.top = "0";
    panel.style.right = "0";
    panel.style.bottom = "0";
    panel.style.left = "0";
    panel.style.zIndex = "25";
    panel.style.display = "none";
    panel.style.alignItems = "center";
    panel.style.justifyContent = "center";
    panel.style.padding = "20px";
    panel.style.background = "rgba(0, 0, 0, 0.72)";
    panel.style.overflowY = "auto";

    const settingsCard = document.createElement("div");
    settingsCard.style.minWidth = "260px";
    settingsCard.style.maxWidth = "100%";
    settingsCard.style.padding = "20px";
    settingsCard.style.borderRadius = "10px";
    settingsCard.style.background = "#263238";
    settingsCard.style.color = "#ffffff";
    settingsCard.style.boxShadow = "0 8px 32px rgba(0, 0, 0, 0.6)";

    const title = document.createElement("h2");
    title.id = "gameSettingsTitle";
    title.textContent = "Game Settings";
    const soundField = createSettingsField(
      "Sound: ",
      "soundSetting",
      ["ON", "OFF"]
    );
    const difficultyField = createSettingsField(
      "Difficulty: ",
      "difficultySetting",
      DIFFICULTY_OPTIONS
    );
    const themeField = createSettingsField(
      "Theme: ",
      "themeSetting",
      THEME_OPTIONS
    );
    [soundField, difficultyField, themeField].forEach((field) => {
      field.style.display = "flex";
      field.style.justifyContent = "space-between";
      field.style.alignItems = "center";
      field.style.gap = "16px";
      field.style.marginBottom = "12px";
    });

    const status = document.createElement("p");
    status.id = "gameSettingsStatus";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Choose settings and save to apply.";

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.justifyContent = "flex-end";
    actions.style.gap = "8px";
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.id = "saveSettingsButton";
    saveButton.textContent = "Save Settings";
    saveButton.addEventListener("click", applyGameSettings);
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "Close";
    closeButton.addEventListener("click", closeSettingsPanel);
    actions.append(saveButton, closeButton);

    settingsCard.append(title, soundField, difficultyField, themeField, status, actions);
    panel.appendChild(settingsCard);
    document.body.append(toggleButton, panel);

    document.getElementById("soundSetting").value =
      gameSoundEnabled ? "ON" : "OFF";
    document.getElementById("difficultySetting").value =
      gameSettings.difficulty;
    document.getElementById("themeSetting").value = gameSettings.theme;
    applyGameTheme(gameSettings.theme);
  }

  function toggleSettingsPanel() {
    const panel = document.getElementById("gameSettingsPanel");
    const toggleButton = document.getElementById("gameSettingsButton");
    if (!panel || !(toggleButton instanceof HTMLButtonElement)) {
      return;
    }

    const isOpen = panel.style.display !== "none";
    if (isOpen) {
      closeSettingsPanel();
      return;
    }

    panel.style.display = "flex";
    settingsPanelOpen = true;
    stopGameTimer();
    toggleButton.setAttribute("aria-expanded", String(!isOpen));
    document.getElementById("soundSetting").value =
      gameSoundEnabled ? "ON" : "OFF";
    document.getElementById("difficultySetting").value =
      gameSettings.difficulty;
    document.getElementById("themeSetting").value = gameSettings.theme;
    document.getElementById("soundSetting").focus();
  }

  function closeSettingsPanel() {
    const panel = document.getElementById("gameSettingsPanel");
    const toggleButton = document.getElementById("gameSettingsButton");
    if (panel) {
      panel.style.display = "none";
    }
    settingsPanelOpen = false;
    if (toggleButton instanceof HTMLButtonElement) {
      toggleButton.setAttribute("aria-expanded", "false");
      toggleButton.focus();
    }
    startGameTimer();
  }

  function applyGameSettings() {
    const soundValue = document.getElementById("soundSetting").value;
    const sound = soundValue === "ON";
    const difficulty = document.getElementById("difficultySetting").value;
    const theme = document.getElementById("themeSetting").value;
    if (
      !["ON", "OFF"].includes(soundValue) ||
      !DIFFICULTY_OPTIONS.includes(difficulty) ||
      !THEME_OPTIONS.includes(theme)
    ) {
      const status = document.getElementById("gameSettingsStatus");
      if (status) {
        status.textContent = "Choose a valid difficulty and theme.";
      }
      return false;
    }

    const previousDifficulty = gameSettings.difficulty;
    gameSettings = { sound, difficulty, theme };
    gameSoundEnabled = sound;
    if (gameSettings.difficulty !== previousDifficulty) {
      refreshLevelCompletionForDifficulty();
    }
    applyGameTheme(theme);
    updateSoundButton();
    gameSettings.sound = gameSoundEnabled;
    const status = document.getElementById("gameSettingsStatus");
    if (status) {
      status.textContent = "Settings applied.";
    }
    if (!saveGameSettings()) {
      return false;
    }

    closeSettingsPanel();
    return true;
  }

  function applyGameTheme(theme) {
    const themes = {
      Ocean: {
        background: "#123c50",
        text: "#ffffff",
        canvasFilter: "none"
      },
      Dark: {
        background: "#151515",
        text: "#ffffff",
        canvasFilter: "brightness(0.72) saturate(0.8)"
      },
      Classic: {
        background: "#e8d8b0",
        text: "#222222",
        canvasFilter: "sepia(0.3) saturate(0.9) brightness(1.05)"
      }
    };

    const selectedTheme = themes[theme] || themes.Ocean;
    document.body.style.background = selectedTheme.background;
    document.body.style.color = selectedTheme.text;
    canvas.style.filter = selectedTheme.canvasFilter;
  }

  function createGameHelp() {
    if (document.getElementById("gameHelpPanel")) {
      return;
    }

    const panel = document.createElement("section");
    panel.id = "gameHelpPanel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "gameHelpTitle");
    panel.style.position = "fixed";
    panel.style.top = "0";
    panel.style.right = "0";
    panel.style.bottom = "0";
    panel.style.left = "0";
    panel.style.zIndex = "25";
    panel.style.display = "none";
    panel.style.alignItems = "center";
    panel.style.justifyContent = "center";
    panel.style.padding = "20px";
    panel.style.background = "rgba(0, 0, 0, 0.72)";
    panel.style.overflowY = "auto";

    const card = document.createElement("div");
    card.style.width = "min(540px, 100%)";
    card.style.maxHeight = "calc(100vh - 40px)";
    card.style.overflowY = "auto";
    card.style.padding = "20px";
    card.style.borderRadius = "12px";
    card.style.background = "#123c50";
    card.style.color = "#ffffff";

    const title = document.createElement("h2");
    title.id = "gameHelpTitle";
    title.textContent = "How to Play";
    card.appendChild(title);

    const sections = [
      {
        heading: "Objective",
        items: [
          "Capture enough territory to meet the level target. Captured area carries over between boundaries in the current level."
        ]
      },
      {
        heading: "Controls",
        items: [
          "Click a grid cell to claim it.",
          "Click and drag on the canvas to trace a boundary. Release within one grid cell of your starting point to close it.",
          "Press Escape to pause or resume. Escape also closes Help or Settings."
        ]
      },
      {
        heading: "Rules",
        items: [
          "Avoid cannon ballasts; each collision costs a life.",
          "Complete the target before the level timer reaches zero.",
          "Every third successful territory capture reverses the conveyors."
        ]
      },
      {
        heading: "Tips",
        items: [
          "Plan your route around the cannon obstacles.",
          "Use Settings to adjust sound, theme, and difficulty. Easy lowers the target; Hard raises it."
        ]
      }
    ];

    sections.forEach((section) => {
      const heading = document.createElement("h3");
      heading.textContent = section.heading;
      const list = document.createElement("ul");
      section.items.forEach((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        list.appendChild(item);
      });
      card.append(heading, list);
    });

    const closeButton = document.createElement("button");
    closeButton.id = "closeGameHelp";
    closeButton.type = "button";
    closeButton.textContent = "Close Help";
    closeButton.addEventListener("click", closeGameHelp);
    card.appendChild(closeButton);
    panel.appendChild(card);
    document.body.appendChild(panel);
  }

  function createHelpButton() {
    const button = document.createElement("button");
    button.id = "gameHelpButton";
    button.type = "button";
    button.textContent = "Help / Instructions";
    button.setAttribute("aria-controls", "gameHelpPanel");
    button.style.position = "fixed";
    button.style.right = "20px";
    button.style.bottom = "70px";
    button.style.zIndex = "10";
    button.style.padding = "10px 20px";
    button.style.backgroundColor = "#1b6b72";
    button.style.color = "white";
    button.style.border = "none";
    button.style.borderRadius = "6px";
    button.style.cursor = "pointer";
    button.addEventListener("click", openGameHelp);
    document.body.appendChild(button);
  }

  function openGameHelp() {
    if (gameOver) {
      return;
    }

    const panel = document.getElementById("gameHelpPanel");
    if (!panel) {
      return;
    }

    helpPanelOpen = true;
    stopGameTimer();
    panel.style.display = "flex";
    document.getElementById("closeGameHelp").focus();
  }

  function closeGameHelp() {
    const panel = document.getElementById("gameHelpPanel");
    if (panel) {
      panel.style.display = "none";
    }

    helpPanelOpen = false;
    startGameTimer();
    document.getElementById("gameHelpButton")?.focus();
  }

  function loadAchievements() {
    let saved;
    try {
      saved = window.localStorage.getItem(GAME_ACHIEVEMENTS_KEY);
    } catch (error) {
      console.error("Unable to read achievements:", error);
      return;
    }

    if (saved === null) {
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(saved);
    } catch (error) {
      console.error("Achievement data could not be parsed:", error);
      return;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      console.error("Saved achievements have an invalid format.");
      return;
    }

    const validCount =
      Number.isSafeInteger(parsed.totalLevelsCompleted) &&
      parsed.totalLevelsCompleted >= 0;
    const invalidFlag = [
      "firstLevel",
      "fiveLevels",
      "tenLevels",
      "perfectRun"
    ].some(
      (key) =>
        parsed[key] !== undefined && typeof parsed[key] !== "boolean"
    );
    if (
      parsed.totalLevelsCompleted !== undefined &&
      !validCount
    ) {
      console.error("Saved level completion count is invalid.");
    }
    if (invalidFlag) {
      console.error("Saved achievement flags have invalid values.");
    }

    const inferredCount = Math.max(
      parsed.tenLevels === true ? 10 : 0,
      parsed.fiveLevels === true ? 5 : 0,
      parsed.firstLevel === true ? 1 : 0
    );
    totalLevelsCompleted = validCount
      ? Math.max(parsed.totalLevelsCompleted, inferredCount)
      : inferredCount;
    gameAchievements = {
      firstLevel: parsed.firstLevel === true || totalLevelsCompleted >= 1,
      fiveLevels: parsed.fiveLevels === true || totalLevelsCompleted >= 5,
      tenLevels: parsed.tenLevels === true || totalLevelsCompleted >= 10,
      perfectRun: parsed.perfectRun === true
    };
  }

  function saveAchievements() {
    try {
      window.localStorage.setItem(
        GAME_ACHIEVEMENTS_KEY,
        JSON.stringify({ ...gameAchievements, totalLevelsCompleted })
      );
    } catch (error) {
      console.error("Unable to save achievements:", error);
      const status = document.getElementById("achievementProgress");
      if (status) {
        status.textContent = "Achievements could not be saved.";
      }
      return false;
    }

    return true;
  }

  function checkAchievements() {
    totalLevelsCompleted += 1;
    const unlocked = [];

    if (!gameAchievements.firstLevel) {
      gameAchievements.firstLevel = true;
      unlocked.push(achievementDefinitions[0].title);
    }
    if (totalLevelsCompleted >= 5 && !gameAchievements.fiveLevels) {
      gameAchievements.fiveLevels = true;
      unlocked.push(achievementDefinitions[1].title);
    }
    if (totalLevelsCompleted >= 10 && !gameAchievements.tenLevels) {
      gameAchievements.tenLevels = true;
      unlocked.push(achievementDefinitions[2].title);
    }
    if (playerLives === 3 && !gameAchievements.perfectRun) {
      gameAchievements.perfectRun = true;
      unlocked.push(achievementDefinitions[3].title);
    }

    const saved = saveAchievements();
    displayAchievements();
    if (!saved) {
      const progress = document.getElementById("achievementProgress");
      if (progress) {
        progress.textContent = "Achievements could not be saved.";
      }
    }

    if (unlocked.length > 0) {
      showAchievement(unlocked);
    }
  }

  function showAchievement(unlockedTitles) {
    let notification = document.getElementById("achievementNotification");
    if (!notification) {
      notification = document.createElement("div");
      notification.id = "achievementNotification";
      notification.setAttribute("role", "status");
      notification.setAttribute("aria-live", "assertive");
      notification.style.position = "fixed";
      notification.style.top = "20px";
      notification.style.right = "20px";
      notification.style.zIndex = "15";
      notification.style.maxWidth = "min(360px, calc(100vw - 40px))";
      notification.style.padding = "15px";
      notification.style.background = "#d4af37";
      notification.style.color = "#222222";
      notification.style.borderRadius = "10px";
      notification.style.boxShadow = "0 6px 24px rgba(0, 0, 0, 0.4)";

      const heading = document.createElement("h3");
      heading.textContent = "Achievement Unlocked!";
      const list = document.createElement("ul");
      list.id = "achievementNotificationList";
      notification.append(heading, list);
      document.body.appendChild(notification);
    }

    const list = document.getElementById("achievementNotificationList");
    if (list) {
      list.replaceChildren();
      unlockedTitles.forEach((title) => {
        const item = document.createElement("li");
        item.textContent = title;
        list.appendChild(item);
      });
    }
    notification.style.display = "block";

    if (achievementNotificationTimeout !== null) {
      window.clearTimeout(achievementNotificationTimeout);
    }
    achievementNotificationTimeout = window.setTimeout(() => {
      notification.style.display = "none";
      achievementNotificationTimeout = null;
    }, 5000);
  }

  function displayAchievements() {
    let button = document.getElementById("gameAchievementsButton");
    if (!(button instanceof HTMLButtonElement)) {
      button = document.createElement("button");
      button.id = "gameAchievementsButton";
      button.type = "button";
      button.textContent = "Achievements";
      button.setAttribute("aria-controls", "achievementPanel");
      button.setAttribute("aria-expanded", "false");
      button.style.position = "fixed";
      button.style.right = "20px";
      button.style.bottom = "120px";
      button.style.zIndex = "10";
      button.style.padding = "10px 20px";
      button.style.backgroundColor = "#8b6d1d";
      button.style.color = "white";
      button.style.border = "none";
      button.style.borderRadius = "6px";
      button.style.cursor = "pointer";
      button.addEventListener("click", toggleAchievementsPanel);
      document.body.appendChild(button);
    }

    let panel = document.getElementById("achievementPanel");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "achievementPanel";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", "achievementPanelTitle");
      panel.style.position = "fixed";
      panel.style.top = "0";
      panel.style.right = "0";
      panel.style.bottom = "0";
      panel.style.left = "0";
      panel.style.zIndex = "25";
      panel.style.display = "none";
      panel.style.alignItems = "center";
      panel.style.justifyContent = "center";
      panel.style.padding = "20px";
      panel.style.background = "rgba(0, 0, 0, 0.72)";
      panel.style.overflowY = "auto";

      const card = document.createElement("div");
      card.style.width = "min(440px, 100%)";
      card.style.maxHeight = "calc(100vh - 40px)";
      card.style.overflowY = "auto";
      card.style.padding = "20px";
      card.style.borderRadius = "10px";
      card.style.background = "#263238";
      card.style.color = "#ffffff";

      const title = document.createElement("h2");
      title.id = "achievementPanelTitle";
      title.textContent = "Game Achievements";
      const progress = document.createElement("p");
      progress.id = "achievementProgress";
      const list = document.createElement("ul");
      list.id = "achievementList";
      const closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.textContent = "Close";
      closeButton.addEventListener("click", closeAchievementsPanel);
      card.append(title, progress, list, closeButton);
      panel.appendChild(card);
      document.body.appendChild(panel);
    }

    const progress = document.getElementById("achievementProgress");
    if (progress) {
      const label = totalLevelsCompleted === 1 ? "level" : "levels";
      progress.textContent = `${totalLevelsCompleted} ${label} completed`;
    }

    const list = document.getElementById("achievementList");
    if (!list) {
      return;
    }
    list.replaceChildren();
    achievementDefinitions.forEach((achievement) => {
      const item = document.createElement("li");
      const unlocked = gameAchievements[achievement.key];
      item.textContent =
        `${achievement.title}: ${unlocked ? "Unlocked" : "Locked"} — ` +
        achievement.description;
      list.appendChild(item);
    });
  }

  function toggleAchievementsPanel() {
    if (gameOver) {
      return;
    }

    const panel = document.getElementById("achievementPanel");
    const button = document.getElementById("gameAchievementsButton");
    if (!panel || !(button instanceof HTMLButtonElement)) {
      return;
    }

    if (achievementsPanelOpen) {
      closeAchievementsPanel();
      return;
    }

    achievementsPanelOpen = true;
    stopGameTimer();
    panel.style.display = "flex";
    button.setAttribute("aria-expanded", "true");
    panel.querySelector("button")?.focus();
  }

  function closeAchievementsPanel() {
    const panel = document.getElementById("achievementPanel");
    const button = document.getElementById("gameAchievementsButton");
    if (panel) {
      panel.style.display = "none";
    }
    achievementsPanelOpen = false;
    if (button instanceof HTMLButtonElement) {
      button.setAttribute("aria-expanded", "false");
      button.focus();
    }
    startGameTimer();
  }

  function activateBoundaryWheel() {
    wheelActivationCount += 1;
    console.log(`Wheel Activation: ${wheelActivationCount}`);

    if (wheelActivationCount % 3 === 0) {
      reverseAdjacentConveyors();
    }

    console.log(
      "Conveyor Direction:",
      conveyorDirection === 1 ? "Forward" : "Reverse"
    );
  }

  function reverseAdjacentConveyors() {
    conveyors.forEach((conveyor) => {
      conveyor.direction *= -1;
    });

    conveyorDirection *= -1;
    playConveyorSound();
    console.log("Conveyor directions reversed!");
  }

  function moveConveyor(conveyor) {
    return conveyorSpeed * conveyor.direction;
  }

  function updateConveyors() {
    conveyors.forEach((conveyor) => {
      if (!conveyor.active) {
        return;
      }

      conveyor.offset = (conveyor.offset + moveConveyor(conveyor)) % 24;
      if (conveyor.offset < 0) {
        conveyor.offset += 24;
      }
    });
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
    drawGalleonDeck(context, canvas);
    drawGrid();
    drawBoundary();
    drawClosingBoundary();
    drawCapturedTerritories(context);
    drawCannonBallasts(context);
    drawTerritoryArea();
    drawBoundaryMessage();
    drawPlayerProgress(context);
    displayCapturedCount(context);
    drawTerritoryInfo(context, GAME_WIDTH);
    drawConveyorStatus(context);
    drawCurrentLevel(context);
    drawLevelCompletion(context);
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

  function drawGalleonDeck(ctx, gameCanvas) {
    const width = gameCanvas.width;
    const height = gameCanvas.height;
    const deckX = width * 0.08;
    const deckY = height * 0.48;
    const deckWidth = width * 0.84;
    const deckHeight = height * 0.43;

    ctx.fillStyle = "#70452c";
    ctx.fillRect(deckX, deckY, deckWidth, deckHeight);

    ctx.strokeStyle = "#39251a";
    ctx.lineWidth = 8;
    ctx.strokeRect(deckX, deckY, deckWidth, deckHeight);

    ctx.strokeStyle = "#422b1e";
    ctx.lineWidth = 2;
    for (let y = deckY + 30; y < deckY + deckHeight; y += 35) {
      ctx.beginPath();
      ctx.moveTo(deckX, y);
      ctx.lineTo(deckX + deckWidth, y);
      ctx.stroke();
    }

    for (let x = deckX + 80; x < deckX + deckWidth; x += 100) {
      ctx.beginPath();
      ctx.moveTo(x, deckY);
      ctx.lineTo(x, deckY + deckHeight);
      ctx.stroke();
    }

    ctx.strokeStyle = "#281b14";
    ctx.lineWidth = 10;
    ctx.strokeRect(deckX + 10, deckY + 10, deckWidth - 20, deckHeight - 20);

    ctx.fillStyle = "#49301f";
    ctx.fillRect(width * 0.47, height * 0.12, 18, height * 0.36);

    ctx.strokeStyle = "#b69a6c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width * 0.48, height * 0.15);
    ctx.lineTo(width * 0.22, height * 0.48);
    ctx.moveTo(width * 0.48, height * 0.15);
    ctx.lineTo(width * 0.78, height * 0.48);
    ctx.stroke();

    drawBarrel(ctx, deckX + 50, deckY + 70);
    drawBarrel(ctx, deckX + deckWidth - 90, deckY + 100);
    drawConveyorBelt(ctx, width, height);

    ctx.fillStyle = "rgba(0, 75, 105, 0.18)";
    ctx.fillRect(0, 0, width, height);
  }

  function drawBarrel(ctx, x, y) {
    ctx.fillStyle = "#80502d";
    ctx.fillRect(x, y, 35, 45);

    ctx.strokeStyle = "#d0a36a";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, 35, 45);

    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x + 35, y + 12);
    ctx.moveTo(x, y + 32);
    ctx.lineTo(x + 35, y + 32);
    ctx.stroke();
  }

  function drawCannonBallasts(ctx) {
    if (!ctx) {
      return;
    }

    cannonBallasts.forEach((cannon) => {
      if (!cannon.active) {
        return;
      }

      ctx.save();
      ctx.fillStyle = "#555555";
      ctx.beginPath();
      ctx.arc(cannon.x, cannon.y, cannon.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#222222";
      ctx.beginPath();
      ctx.arc(cannon.x, cannon.y, cannon.radius / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function checkCannonCollision(playerX, playerY) {
    return cannonBallasts.some((cannon) => {
      if (!cannon.active) {
        return false;
      }

      return Math.hypot(playerX - cannon.x, playerY - cannon.y) < cannon.radius + 10;
    });
  }

  function checkCannonCollisionOnSegment(start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;

    return cannonBallasts.some((cannon) => {
      if (!cannon.active) {
        return false;
      }

      const projection = lengthSquared === 0
        ? 0
        : Math.max(
          0,
          Math.min(1, ((cannon.x - start.x) * dx + (cannon.y - start.y) * dy) / lengthSquared)
        );
      const closestX = start.x + projection * dx;
      const closestY = start.y + projection * dy;
      return Math.hypot(cannon.x - closestX, cannon.y - closestY) < cannon.radius + 10;
    });
  }

  function showCannonWarning() {
    let warning = document.getElementById("cannonWarning");
    if (!warning) {
      warning = document.createElement("div");
      warning.id = "cannonWarning";
      warning.setAttribute("role", "alert");
      warning.setAttribute("aria-live", "assertive");
      warning.style.position = "fixed";
      warning.style.top = "16px";
      warning.style.left = "50%";
      warning.style.transform = "translateX(-50%)";
      warning.style.zIndex = "20";
      warning.style.padding = "10px 16px";
      warning.style.border = "1px solid #ff5555";
      warning.style.borderRadius = "6px";
      warning.style.backgroundColor = "rgba(70, 0, 0, 0.94)";
      warning.style.color = "#ffffff";
      warning.style.fontFamily = "system-ui, sans-serif";
      warning.style.fontWeight = "bold";
      warning.style.pointerEvents = "none";
      document.body.appendChild(warning);
    }

    warning.textContent = "Warning! Cannon ballast ahead!";
    warning.style.display = "block";
  }

  function hideCannonWarning() {
    const warning = document.getElementById("cannonWarning");
    if (warning) {
      warning.textContent = "";
      warning.style.display = "none";
    }
  }

  function blockBoundaryForCannon() {
    pointerBlocked = true;
    isDrawingBoundary = false;
    boundaryPoints = [];
    boundaryArea = 0;
    boundaryValid = false;
    boundaryCompleted = false;
    boundaryMessage = "Cannon ballast blocks your boundary!";
    showCannonWarning();
    playCollisionSound();
    applyCollisionPenalty();
  }

  function applyCollisionPenalty() {
    if (gameOver || collisionPenaltyActive) {
      return;
    }

    playerLives -= 1;
    collisionPenaltyActive = true;
    if (playerLives <= 0) {
      endGame();
    }
    console.log("Player lost one life!");
  }

  function releaseCollisionPenalty() {
    collisionPenaltyActive = false;
  }

  function endGame() {
    gameOver = true;
    stopGameTimer();
    hideCannonWarning();
    playGameOverSound();

    const levelRestartButton = document.getElementById("restartLevelButton");
    if (levelRestartButton instanceof HTMLButtonElement) {
      levelRestartButton.disabled = true;
    }

    showGameEndDialog(
      "gameOverMessage",
      "Game Over!",
      "You have used all your lives.",
      restartLivesSystem
    );
  }

  function showGameEndDialog(id, title, descriptionText, restartHandler) {
    let message = document.getElementById(id);
    if (!message) {
      message = document.createElement("div");
      message.id = id;
      message.setAttribute("role", "alertdialog");
      message.setAttribute("aria-modal", "true");
      message.style.position = "fixed";
      message.style.top = "50%";
      message.style.left = "50%";
      message.style.transform = "translate(-50%, -50%)";
      message.style.zIndex = "30";
      message.style.padding = "24px 32px";
      message.style.border = "1px solid #ff5555";
      message.style.borderRadius = "10px";
      message.style.backgroundColor = "rgba(10, 15, 20, 0.96)";
      message.style.color = "#ffffff";
      message.style.textAlign = "center";

      const heading = document.createElement("h2");
      heading.textContent = title;
      const description = document.createElement("p");
      description.textContent = descriptionText;
      const restartButton = document.createElement("button");
      restartButton.type = "button";
      restartButton.textContent = "Try Again";
      restartButton.addEventListener("click", restartHandler);
      message.append(heading, description, restartButton);
      document.body.appendChild(message);
    }

    message.style.display = "block";
    message.querySelector("button")?.focus();
  }

  function restartLivesSystem() {
    playerLives = 3;
    gameOver = false;
    collisionPenaltyActive = false;
    resetCurrentLevel();

    const message = document.getElementById("gameOverMessage");
    if (message) {
      message.style.display = "none";
    }

    const levelRestartButton = document.getElementById("restartLevelButton");
    if (levelRestartButton instanceof HTMLButtonElement) {
      levelRestartButton.disabled = false;
      levelRestartButton.focus();
    }
  }

  function getLevelTime() {
    return Math.max(30, 120 - (currentLevel - 1) * 5);
  }

  function startGameTimer() {
    if (
      timerRunning ||
      gameOver ||
      gamePaused ||
      settingsPanelOpen ||
      helpPanelOpen ||
      achievementsPanelOpen ||
      levelCompleted
    ) {
      return;
    }

    timerRunning = true;
    timerInterval = window.setInterval(() => {
      if (
        gameOver ||
        gamePaused ||
        settingsPanelOpen ||
        helpPanelOpen ||
        achievementsPanelOpen ||
        levelCompleted
      ) {
        stopGameTimer();
        return;
      }

      gameTime = Math.max(0, gameTime - 1);
      if (gameTime === 0) {
        stopGameTimer();
        handleTimeUp();
      }
    }, 1000);
  }

  function stopGameTimer() {
    if (timerInterval !== null) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }

    timerRunning = false;
  }

  function createPauseMenu() {
    let menu = document.getElementById("pauseMenu");
    if (menu) {
      return menu;
    }

    menu = document.createElement("div");
    menu.id = "pauseMenu";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-modal", "true");
    menu.setAttribute("aria-labelledby", "pauseMenuTitle");
    menu.style.position = "fixed";
    menu.style.top = "0";
    menu.style.right = "0";
    menu.style.bottom = "0";
    menu.style.left = "0";
    menu.style.zIndex = "20";
    menu.style.display = "none";
    menu.style.alignItems = "center";
    menu.style.justifyContent = "center";
    menu.style.padding = "20px";
    menu.style.background = "rgba(0, 0, 0, 0.72)";

    const panel = document.createElement("div");
    panel.style.padding = "24px 32px";
    panel.style.textAlign = "center";
    panel.style.background = "#263238";
    panel.style.color = "white";
    panel.style.borderRadius = "10px";

    const title = document.createElement("h2");
    title.id = "pauseMenuTitle";
    title.textContent = "Game Paused";
    const resumeButton = document.createElement("button");
    resumeButton.id = "resumeGameButton";
    resumeButton.type = "button";
    resumeButton.textContent = "Resume";
    resumeButton.addEventListener("click", resumeGame);
    const restartButton = document.createElement("button");
    restartButton.id = "restartGameButton";
    restartButton.type = "button";
    restartButton.textContent = "Restart Level";
    restartButton.addEventListener("click", restartCurrentLevel);

    panel.append(title, resumeButton, restartButton);
    menu.appendChild(panel);
    document.body.appendChild(menu);
    return menu;
  }

  function pauseGame() {
    if (gameOver || levelCompleted || gamePaused) {
      return;
    }

    gamePaused = true;
    stopGameTimer();

    if (activePointerId !== null) {
      const pointerId = activePointerId;
      activePointerId = null;
      pointerStartPoint = null;
      pointerHasMoved = false;
      pointerBlocked = false;
      suppressNextClick = true;
      isDrawingBoundary = false;
      boundaryPoints = [];
      boundaryArea = 0;
      boundaryValid = false;
      boundaryMessage = "Boundary drawing cancelled while paused.";
      if (canvas.hasPointerCapture(pointerId)) {
        canvas.releasePointerCapture(pointerId);
      }
    }

    const menu = createPauseMenu();
    menu.style.display = "flex";
    menu.querySelector("#resumeGameButton")?.focus();
    console.log("Game Paused");
  }

  function resumeGame() {
    if (gameOver || levelCompleted || !gamePaused) {
      return;
    }

    gamePaused = false;
    const menu = document.getElementById("pauseMenu");
    if (menu) {
      menu.style.display = "none";
    }

    startGameTimer();
    canvas.focus();
    console.log("Game Resumed");
  }

  function restartCurrentLevel() {
    gamePaused = false;
    gameOver = false;
    playerLives = 3;

    const menu = document.getElementById("pauseMenu");
    if (menu) {
      menu.style.display = "none";
    }

    resetCurrentLevel();
    canvas.focus();
  }

  function handlePauseShortcut(event) {
    if (event.key !== "Escape" || event.repeat) {
      return;
    }

    event.preventDefault();
    if (achievementsPanelOpen) {
      closeAchievementsPanel();
      return;
    }

    if (helpPanelOpen) {
      closeGameHelp();
      return;
    }

    const settingsPanel = document.getElementById("gameSettingsPanel");
    if (settingsPanel && settingsPanel.style.display !== "none") {
      closeSettingsPanel();
      return;
    }

    if (gamePaused) {
      resumeGame();
    } else {
      pauseGame();
    }
  }

  function handleTimeUp() {
    if (gameOver) {
      return;
    }

    gameOver = true;
    hideCannonWarning();
    playGameOverSound();

    const levelRestartButton = document.getElementById("restartLevelButton");
    if (levelRestartButton instanceof HTMLButtonElement) {
      levelRestartButton.disabled = true;
    }

    showGameEndDialog(
      "timeUpMessage",
      "Time Up!",
      "Try the level again.",
      restartGameTimer
    );
  }

  function restartGameTimer() {
    gameOver = false;
    resetCurrentLevel();

    const message = document.getElementById("timeUpMessage");
    if (message) {
      message.style.display = "none";
    }

    const levelRestartButton = document.getElementById("restartLevelButton");
    if (levelRestartButton instanceof HTMLButtonElement) {
      levelRestartButton.disabled = false;
      levelRestartButton.focus();
    }
  }

  function drawConveyorBelt(ctx, width, height) {
    const beltX = width * 0.32;
    const beltY = height * 0.82;
    const beltWidth = width * 0.36;
    const beltHeight = 36;

    ctx.save();
    ctx.beginPath();
    ctx.rect(beltX, beltY, beltWidth, beltHeight);
    ctx.clip();
    ctx.fillStyle = "#29201a";
    ctx.fillRect(beltX, beltY, beltWidth, beltHeight);
    conveyors.forEach((conveyor, index) => {
      if (!conveyor.active) {
        return;
      }

      const laneY = beltY + index * 9;
      ctx.strokeStyle = "#b69a6c";
      ctx.lineWidth = 1.5;
      for (let x = beltX - conveyor.offset; x < beltX + beltWidth + 12; x += 24) {
        ctx.beginPath();
        if (conveyor.direction === 1) {
          ctx.moveTo(x, laneY + 1);
          ctx.lineTo(x + 5, laneY + 4);
          ctx.lineTo(x, laneY + 7);
        } else {
          ctx.moveTo(x + 5, laneY + 1);
          ctx.lineTo(x, laneY + 4);
          ctx.lineTo(x + 5, laneY + 7);
        }
        ctx.stroke();
      }
    });
    ctx.strokeStyle = "#b69a6c";
    ctx.lineWidth = 2;
    ctx.strokeRect(beltX, beltY, beltWidth, beltHeight);
    ctx.restore();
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

    playBoundarySound();
    isDrawingBoundary = true;
    boundaryPoints = [{ x: mouseX, y: mouseY }];
    boundaryValid = false;
    boundaryArea = 0;
    boundaryMessage = "Drawing boundary...";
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

  function getBoundaryDistance(firstPoint, secondPoint) {
    return Math.hypot(
      firstPoint.x - secondPoint.x,
      firstPoint.y - secondPoint.y
    );
  }

  function calculateTerritoryArea(points) {
    if (!points || points.length < 3) {
      return 0;
    }

    let area = 0;
    for (let index = 0; index < points.length; index += 1) {
      const nextIndex = (index + 1) % points.length;
      area +=
        points[index].x * points[nextIndex].y -
        points[nextIndex].x * points[index].y;
    }

    return Math.abs(area) / 2;
  }

  function displayTerritoryArea(points) {
    const area = calculateTerritoryArea(points);
    console.log(`Territory Area: ${area} square units`);
    return area;
  }

  function captureTerritory(points) {
    if (!points || points.length < 3) {
      console.log("Invalid territory boundary!");
      return false;
    }

    const area = calculateTerritoryArea(points);
    if (!Number.isFinite(area) || area <= 0) {
      console.log("No territory captured!");
      return false;
    }

    const territory = {
      points: points.map((point) => ({ x: point.x, y: point.y })),
      area,
      captured: true
    };

    capturedTerritories.push(territory);
    updatePlayerScore(area);
    activateBoundaryWheel();
    checkLevelCompletion(getTotalCapturedArea() / (GRID_SIZE * GRID_SIZE));

    console.log("Territory captured!");
    console.log("Captured Area:", area);
    console.log("Total Area:", getTotalCapturedArea());
    return true;
  }

  function updatePlayerScore(area) {
    if (typeof area !== "number" || !Number.isFinite(area) || area <= 0) {
      return;
    }

    playerScore += Math.floor(area);
    capturedCount += 1;

    console.log("Player Score:", playerScore);
    console.log("Captured Territories:", capturedCount);
  }

  function getPlayerScore() {
    return playerScore;
  }

  function getTotalCapturedArea() {
    return capturedTerritories.reduce(
      (total, territory) => total + territory.area,
      0
    );
  }

  function getCurrentDifficulty() {
    const levelSettings = levelDifficulty[currentLevel] || {
      difficulty: "Expert",
      targetArea: 120 + (currentLevel - 10) * 10
    };
    const targetMultipliers = {
      Easy: 0.75,
      Normal: 1,
      Hard: 1.25
    };

    return {
      difficulty: gameSettings.difficulty,
      levelTier: levelSettings.difficulty,
      targetArea: Math.max(
        1,
        Math.ceil(
          levelSettings.targetArea *
            (targetMultipliers[gameSettings.difficulty] || 1)
        )
      )
    };
  }

  function getLevelTarget() {
    return getCurrentDifficulty().targetArea;
  }

  function readSavedGameProgress() {
    let savedData;
    try {
      savedData = window.localStorage.getItem(GAME_SAVE_KEY);
    } catch (error) {
      console.error("Unable to read saved progress:", error);
      return { status: "unavailable" };
    }

    if (savedData === null) {
      return { status: "missing" };
    }

    let progress;
    try {
      progress = JSON.parse(savedData);
    } catch (error) {
      console.error("Unable to parse saved progress:", error);
      return { status: "invalid" };
    }

    if (
      !progress ||
      typeof progress !== "object" ||
      !Number.isInteger(progress.currentLevel) ||
      progress.currentLevel < 1 ||
      progress.currentLevel > 1000
    ) {
      console.error("Saved progress has an invalid level.");
      return { status: "invalid" };
    }

    return { status: "valid", progress };
  }

  function saveGameProgress() {
    const progress = {
      currentLevel,
      playerLives,
      levelCompleted,
      savedAt: new Date().toISOString()
    };

    try {
      window.localStorage.setItem(GAME_SAVE_KEY, JSON.stringify(progress));
    } catch (error) {
      console.error("Unable to save game progress:", error);
      showSavedProgress("Unable to save progress.");
      return false;
    }

    showSavedProgress();
    console.log("Game progress saved!");
    return true;
  }

  function loadGameProgress() {
    const saved = readSavedGameProgress();
    if (saved.status === "missing") {
      console.log("No saved progress found.");
      return false;
    }

    if (saved.status !== "valid") {
      return false;
    }

    currentLevel = saved.progress.currentLevel;
    playerLives = 3;
    levelCompleted = saved.progress.levelCompleted === true;
    console.log("Game progress loaded!");
    return true;
  }

  function clearGameProgress() {
    try {
      window.localStorage.removeItem(GAME_SAVE_KEY);
    } catch (error) {
      console.error("Unable to clear saved progress:", error);
      showSavedProgress("Unable to clear saved progress.");
      return false;
    }

    currentLevel = 1;
    playerLives = 3;
    gameOver = false;
    gamePaused = false;
    levelCompleted = false;
    resetCurrentLevel();

    ["gameOverMessage", "timeUpMessage", "pauseMenu"].forEach((id) => {
      const message = document.getElementById(id);
      if (message) {
        message.style.display = "none";
      }
    });

    const levelRestartButton = document.getElementById("restartLevelButton");
    if (levelRestartButton instanceof HTMLButtonElement) {
      levelRestartButton.disabled = false;
    }

    showSavedProgress();
    canvas.focus();
    console.log("Saved progress cleared!");
    return true;
  }

  function showSavedProgress(message) {
    let display = document.getElementById("savedProgress");
    if (!display) {
      display = document.createElement("div");
      display.id = "savedProgress";
      display.style.position = "fixed";
      display.style.left = "20px";
      display.style.bottom = "70px";
      display.style.zIndex = "10";
      display.style.display = "flex";
      display.style.flexWrap = "wrap";
      display.style.alignItems = "center";
      display.style.gap = "8px";
      display.style.maxWidth = "calc(100vw - 40px)";
      display.style.padding = "10px";
      display.style.borderRadius = "8px";
      display.style.background = "rgba(2, 11, 19, 0.9)";
      display.style.color = "#ffffff";

      const status = document.createElement("span");
      status.id = "savedProgressStatus";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      const saveButton = document.createElement("button");
      saveButton.type = "button";
      saveButton.textContent = "Save Progress";
      saveButton.addEventListener("click", saveGameProgress);
      const clearButton = document.createElement("button");
      clearButton.type = "button";
      clearButton.textContent = "Clear Save";
      clearButton.addEventListener("click", clearGameProgress);
      display.append(status, saveButton, clearButton);
      document.body.appendChild(display);
    }

    const status = document.getElementById("savedProgressStatus");
    if (!(status instanceof HTMLSpanElement)) {
      return;
    }

    if (message) {
      status.textContent = message;
      return;
    }

    const saved = readSavedGameProgress();
    if (saved.status === "valid") {
      status.textContent = saved.progress.levelCompleted
        ? `Saved: Level ${saved.progress.currentLevel} completed`
        : `Saved: Level ${saved.progress.currentLevel}`;
    } else if (saved.status === "missing") {
      status.textContent = "No saved game yet.";
    } else {
      status.textContent = "Saved progress unavailable.";
    }
  }

  function checkDifficultyProgress(calculatedArea) {
    if (calculatedArea >= getCurrentDifficulty().targetArea) {
      console.log("Target achieved!");
      return true;
    }

    return false;
  }

  function checkLevelCompletion(calculatedArea) {
    if (levelCompleted) {
      return false;
    }

    if (checkDifficultyProgress(calculatedArea)) {
      completeCurrentLevel();
      return true;
    }

    levelCompleted = false;
    console.log("Target not reached yet!");
    return false;
  }

  function completeCurrentLevel() {
    levelCompleted = true;
    boundaryCompleted = true;
    stopGameTimer();
    playLevelCompleteSound();
    saveCompletedLevel();
    checkAchievements();
    console.log("LEVEL COMPLETED!");
  }

  function refreshLevelCompletionForDifficulty() {
    if (gameOver) {
      return;
    }

    const capturedArea = getTotalCapturedArea() / (GRID_SIZE * GRID_SIZE);
    if (capturedArea >= getLevelTarget() && !levelCompleted) {
      completeCurrentLevel();
    } else if (capturedArea < getLevelTarget() && levelCompleted) {
      levelCompleted = false;
      boundaryPoints = [];
      boundaryArea = 0;
      boundaryValid = false;
      boundaryCompleted = false;
      isDrawingBoundary = false;
      boundaryMessage = "Difficulty changed; keep capturing territory.";
      saveGameProgress();
      startGameTimer();
    }
  }

  function saveCompletedLevel() {
    return saveGameProgress();
  }

  function moveToNextLevel() {
    if (!levelCompleted) {
      console.log("Complete the current level first!");
      return false;
    }

    currentLevel += 1;
    resetLevelState();
    resetLevelTimer();
    startGameTimer();
    saveGameProgress();
    console.log(`Welcome to Level ${currentLevel}`);
    return true;
  }

  function resetLevelState() {
    capturedTerritories = [];
    gridCells.forEach((cell) => {
      cell.selected = false;
    });
    selectedCells = [];
    territoryArea = 0;
    boundaryPoints = [];
    boundaryArea = 0;
    boundaryValid = false;
    boundaryCompleted = false;
    isDrawingBoundary = false;
    boundaryMessage = "Draw a boundary to begin";
    activePointerId = null;
    pointerStartPoint = null;
    pointerHasMoved = false;
    pointerBlocked = false;
    suppressNextClick = false;
    collisionPenaltyActive = false;
    wheelActivationCount = 0;
    conveyorDirection = 1;
    conveyors.forEach((conveyor) => {
      conveyor.direction = 1;
      conveyor.offset = 0;
    });
    levelCompleted = false;
    hideCannonWarning();
  }

  function resetCurrentLevel() {
    resetLevelState();
    resetLevelTimer();
    startGameTimer();
    console.log(`Level ${currentLevel} restarted!`);
  }

  function resetLevelTimer() {
    stopGameTimer();
    gameTime = getLevelTime();
  }

  function createRestartButton() {
    const existingButton = document.getElementById("restartLevelButton");
    if (existingButton instanceof HTMLButtonElement) {
      return existingButton;
    }

    const restartButton = document.createElement("button");
    restartButton.type = "button";
    restartButton.textContent = "Restart Level";
    restartButton.id = "restartLevelButton";
    restartButton.style.position = "fixed";
    restartButton.style.right = "20px";
    restartButton.style.bottom = "20px";
    restartButton.style.zIndex = "10";
    restartButton.style.padding = "10px 20px";
    restartButton.style.backgroundColor = "#e74c3c";
    restartButton.style.color = "white";
    restartButton.style.border = "none";
    restartButton.style.borderRadius = "6px";
    restartButton.style.cursor = "pointer";
    restartButton.addEventListener("click", resetCurrentLevel);
    document.body.appendChild(restartButton);

    return restartButton;
  }

  function validateBoundary() {
    if (boundaryPoints.length < 3) {
      boundaryValid = false;
      boundaryMessage = "Boundary needs at least 3 points";
      return false;
    }

    const firstPoint = boundaryPoints[0];
    const lastPoint = boundaryPoints[boundaryPoints.length - 1];
    if (getBoundaryDistance(firstPoint, lastPoint) <= GRID_SIZE) {
      const area = displayTerritoryArea(boundaryPoints);
      if (!captureTerritory(boundaryPoints)) {
        boundaryValid = false;
        boundaryCompleted = false;
        boundaryArea = 0;
        boundaryMessage = "No territory captured!";
        return false;
      }

      boundaryValid = true;
      boundaryArea = area;
      if (levelCompleted) {
        boundaryCompleted = true;
        boundaryMessage = "Level target reached! Click to continue.";
        return true;
      }

      boundaryPoints = [];
      boundaryArea = 0;
      boundaryValid = false;
      boundaryCompleted = false;
      boundaryMessage = "Territory captured. Keep drawing to reach the target.";
      return true;
    }

    boundaryValid = false;
    boundaryMessage = "Move closer to the starting point";
    return false;
  }

  function finishBoundaryValidation() {
    if (!isDrawingBoundary) {
      return;
    }

    isDrawingBoundary = false;
    validateBoundary();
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
    context.strokeStyle = "#FFD700";
    context.lineWidth = 4;
    context.lineJoin = "round";
    context.stroke();
    context.restore();
  }

  function drawClosingBoundary() {
    if (!boundaryValid || boundaryPoints.length < 3) {
      return;
    }

    const firstPoint = boundaryPoints[0];
    const lastPoint = boundaryPoints[boundaryPoints.length - 1];
    context.save();
    context.beginPath();
    context.moveTo(lastPoint.x, lastPoint.y);
    context.lineTo(firstPoint.x, firstPoint.y);
    context.strokeStyle = "#00FF88";
    context.lineWidth = 4;
    context.stroke();
    context.restore();
  }

  function drawCapturedTerritories(ctx) {
    if (!ctx) {
      return;
    }

    capturedTerritories.forEach((territory) => {
      const points = territory.points;
      if (!points || points.length < 3) {
        return;
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index].x, points[index].y);
      }
      ctx.closePath();

      ctx.fillStyle = "rgba(0, 180, 120, 0.25)";
      ctx.fill();

      ctx.strokeStyle = "#00cc88";
      ctx.lineWidth = 3;
      ctx.stroke();

      const centerX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
      const centerY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 16px Arial";
      ctx.textAlign = "center";
      ctx.fillText(`Area: ${territory.area.toFixed(2)}`, centerX, centerY);
      ctx.restore();
    });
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
    context.fillText(`Territory: ${territoryArea} cells`, 40, 80);
    if (boundaryValid) {
      context.fillText(
        `Boundary area: ${boundaryArea.toFixed(2)} square pixels`,
        40,
        128
      );
    }
    context.textAlign = "center";
    context.font = "15px system-ui, sans-serif";
    context.fillStyle = "rgba(215, 243, 245, 0.78)";
    context.fillText(
      "Click to claim a square; drag to draw a boundary",
      GAME_WIDTH / 2,
      GRID_Y - 6
    );
    context.restore();
  }

  function drawTerritoryInfo(ctx, canvasWidth) {
    if (!ctx) {
      return;
    }

    const panelX = canvasWidth - 230;
    ctx.save();

    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.fillRect(panelX, 10, 220, 220);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 16px Arial";
    ctx.textAlign = "left";
    ctx.fillText("TERRITORY STATUS", panelX + 10, 32);

    ctx.fillStyle = "#00ff99";
    ctx.font = "14px Arial";
    ctx.fillText(
      `Captured Area: ${getTotalCapturedArea().toFixed(2)}`,
      panelX + 10,
      58
    );
    drawDifficultyDisplay(ctx, panelX);
    drawGameTimer(ctx, panelX);

    ctx.restore();
  }

  function drawDifficultyDisplay(ctx, panelX) {
    const info = getCurrentDifficulty();
    ctx.fillStyle = "#ffffff";
    ctx.font = "14px Arial";
    ctx.fillText(
      `Difficulty: ${info.difficulty} (${info.levelTier})`,
      panelX + 10,
      126
    );
    ctx.fillText(`Target Area: ${info.targetArea} grid cells`, panelX + 10, 148);
    ctx.fillStyle = "#ff6666";
    ctx.font = "bold 14px Arial";
    ctx.fillText(`Player Lives: ${playerLives}`, panelX + 10, 176);
  }

  function drawGameTimer(ctx, panelX) {
    const minutes = Math.floor(gameTime / 60);
    const seconds = gameTime % 60;

    ctx.fillStyle = gameTime <= 15 ? "#ff6666" : "#ffffff";
    ctx.font = "bold 14px Arial";
    ctx.fillText(
      `Time Remaining: ${minutes}:${String(seconds).padStart(2, "0")}`,
      panelX + 10,
      202
    );
  }

  function displayCapturedCount(ctx) {
    if (!ctx) {
      return;
    }

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.font = "14px Arial";
    ctx.textAlign = "left";
    ctx.fillText(`Territories: ${capturedTerritories.length}`, 40, 55);
    ctx.restore();
  }

  function drawConveyorStatus(ctx) {
    if (!ctx) {
      return;
    }

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.font = "14px Arial";
    ctx.textAlign = "left";
    ctx.fillText(`Wheel Activations: ${wheelActivationCount}`, ctx.canvas.width - 220, 82);
    ctx.fillStyle = "#ffcc00";
    ctx.font = "bold 16px Arial";
    ctx.fillText(
      `Conveyors: ${conveyorDirection === 1 ? "Forward" : "Reverse"}`,
      ctx.canvas.width - 220,
      104
    );
    ctx.restore();
  }

  function drawLevelCompletion(ctx) {
    if (!ctx || !levelCompleted) {
      return;
    }

    ctx.save();
    ctx.fillStyle = "#00ff99";
    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText("LEVEL COMPLETED!", ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.font = "16px Arial";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(
      "Click anywhere to continue",
      ctx.canvas.width / 2,
      ctx.canvas.height / 2 + 36
    );
    ctx.restore();
  }

  function drawCurrentLevel(ctx) {
    if (!ctx) {
      return;
    }

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Arial";
    ctx.textAlign = "left";
    ctx.fillText(`Level: ${currentLevel}`, 40, 154);
    ctx.font = "14px Arial";
    ctx.fillText(`Target: ${getLevelTarget()} grid cells`, 140, 154);
    ctx.restore();
  }

  function drawBoundaryMessage() {
    context.save();
    context.fillStyle = "white";
    context.font = "16px system-ui, sans-serif";
    context.textAlign = "left";
    context.fillText(boundaryMessage, 40, 104);
    context.restore();
  }

  function drawPlayerProgress(ctx) {
    if (!ctx) {
      return;
    }

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Arial";
    ctx.textAlign = "left";
    ctx.fillText(`Score: ${getPlayerScore()}`, 40, 30);
    ctx.restore();
  }

  function render(time) {
    if (
      !gamePaused &&
      !settingsPanelOpen &&
      !helpPanelOpen &&
      !achievementsPanelOpen
    ) {
      updateConveyors();
    }

    drawOceanBackground(time);
    window.requestAnimationFrame(render);
  }

  function initializeGame() {
    createGrid();
    resizeCanvas();
    canvas.tabIndex = 0;
    createRestartButton();
    updateSoundButton();
    gameSettings.sound = gameSoundEnabled;
    createPauseMenu();
    createSettingsPanel();
    createGameHelp();
    createHelpButton();
    displayAchievements();
    window.addEventListener("resize", resizeCanvas);
    document.addEventListener("keydown", handlePauseShortcut);
    gameTime = getLevelTime();
    startGameTimer();
    canvas.addEventListener("pointerdown", (event) => {
      if (
        gameOver ||
        gamePaused ||
        settingsPanelOpen ||
        helpPanelOpen ||
        achievementsPanelOpen ||
        !event.isPrimary ||
        event.button !== 0
      ) {
        return;
      }

      suppressNextClick = false;
      const point = getCanvasPoint(event);
      pointerStartPoint = point;
      pointerHasMoved = false;
      pointerBlocked = false;
      activePointerId = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      if (!checkCannonCollision(point.x, point.y)) {
        releaseCollisionPenalty();
      }
      if (!levelCompleted && checkCannonCollision(point.x, point.y)) {
        blockBoundaryForCannon();
        return;
      }

      hideCannonWarning();
      if (!levelCompleted) {
        startBoundaryDrawing(point.x, point.y);
      }
    });
    canvas.addEventListener("pointermove", (event) => {
      if (
        gameOver ||
        gamePaused ||
        settingsPanelOpen ||
        helpPanelOpen ||
        achievementsPanelOpen
      ) {
        return;
      }

      if (event.pointerId !== activePointerId || !pointerStartPoint) {
        return;
      }

      const point = getCanvasPoint(event);
      if (Math.hypot(point.x - pointerStartPoint.x, point.y - pointerStartPoint.y) >= 10) {
        pointerHasMoved = true;
      }

      if (!levelCompleted && isDrawingBoundary && !pointerBlocked) {
        const lastPoint = boundaryPoints[boundaryPoints.length - 1];
        if (
          checkCannonCollision(point.x, point.y) ||
          checkCannonCollisionOnSegment(lastPoint, point)
        ) {
          blockBoundaryForCannon();
        }
      } else if (pointerBlocked && !checkCannonCollision(point.x, point.y)) {
        hideCannonWarning();
        releaseCollisionPenalty();
      }

      if (pointerBlocked) {
        return;
      }

      hideCannonWarning();
      if (!checkCannonCollision(point.x, point.y)) {
        releaseCollisionPenalty();
      }
      continueBoundaryDrawing(point.x, point.y);
    });
    canvas.addEventListener("pointerup", (event) => {
      if (event.pointerId !== activePointerId) {
        return;
      }

      if (
        !gamePaused &&
        !settingsPanelOpen &&
        !helpPanelOpen &&
        !achievementsPanelOpen &&
        !pointerBlocked
      ) {
        finishBoundaryValidation();
      }
      suppressNextClick = pointerBlocked || pointerHasMoved;
      activePointerId = null;
      pointerStartPoint = null;
      pointerBlocked = false;
    });
    canvas.addEventListener("pointercancel", (event) => {
      if (event.pointerId !== activePointerId) {
        return;
      }

      if (
        !gamePaused &&
        !settingsPanelOpen &&
        !helpPanelOpen &&
        !achievementsPanelOpen &&
        !pointerBlocked
      ) {
        finishBoundaryValidation();
      }
      suppressNextClick = pointerBlocked || pointerHasMoved;
      activePointerId = null;
      pointerStartPoint = null;
      pointerBlocked = false;
    });
    canvas.addEventListener("click", (event) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }

      if (
        gameOver ||
        gamePaused ||
        settingsPanelOpen ||
        helpPanelOpen ||
        achievementsPanelOpen
      ) {
        return;
      }

      if (levelCompleted) {
        moveToNextLevel();
        return;
      }

      const point = getCanvasPoint(event);
      selectGridCell(point.x, point.y);
    });
    window.requestAnimationFrame(render);
  }

  loadAchievements();
  loadGameSettings();
  loadGameProgress();
  initializeGame();
  showSavedProgress();
})();