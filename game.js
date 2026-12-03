const SAVE_KEY = "shipyard-tycoon-save-v1";
const CONFIG_KEY = "shipyard-tycoon-admin-config-v1";
const OWNER_KEY = "shipyard-tycoon-owner-v1";
const PASSWORD_ITERATIONS = 120_000;
const BUILD_SHIP_COST = 300;
const MAX_SHIPS = 20;
const INITIAL_STATE = {
  cash: 250,
  voyages: 0,
  ships: [{ id: 1, name: "The Sea Finch", hull: 1, engine: 1, cargo: 1, voyages: 0 }],
  selectedShipId: 1,
  nextShipId: 2,
  history: [],
  calendarYear: new Date().getFullYear(),
  openedDays: [],
};
const UPGRADE_BASE_COSTS = { hull: 120, engine: 100, cargo: 90 };
const UPGRADE_GROWTH = { hull: 1.65, engine: 1.6, cargo: 1.55 };
const EVENTS = [
  { name: "Calm seas", detail: "A smooth crossing and a profitable trade.", bonus: 0 },
  { name: "Favorable winds", detail: "A strong wind carried you to market ahead of schedule.", bonus: 30 },
  { name: "Floating cargo", detail: "You salvaged a crate drifting at sea.", bonus: 45 },
  { name: "Harbor festival", detail: "The port was busy, and merchants paid a premium.", bonus: 25 },
  { name: "Rough weather", detail: "A storm slowed the trip, but the cargo arrived safely.", bonus: 5 },
];
const CHRISTMAS_EVENT = {
  name: "Christmas festival",
  detail: "The harbor is decorated, and festive merchants paid a premium.",
  bonus: 60,
};

const elements = {
  cash: document.querySelector("#cash-total"),
  voyages: document.querySelector("#voyage-count"),
  fleetSize: document.querySelector("#fleet-size"),
  hull: document.querySelector("#hull-level"),
  engine: document.querySelector("#engine-level"),
  cargo: document.querySelector("#cargo-level"),
  shipName: document.querySelector("#ship-name"),
  shipStatus: document.querySelector("#ship-status"),
  fleetCount: document.querySelector("#fleet-count"),
  fleetList: document.querySelector("#fleet-list"),
  buildShip: document.querySelector("#build-ship"),
  logMessage: document.querySelector("#log-message"),
  logHistory: document.querySelector("#log-history"),
  saveStatus: document.querySelector("#save-status"),
  adminDialog: document.querySelector("#admin-dialog"),
  adminNotice: document.querySelector("#admin-notice"),
  currentDate: document.querySelector("#current-date-label"),
  christmasCountdown: document.querySelector("#xmas-countdown-timer"),
  adventGrid: document.querySelector("#advent-grid"),
  calendarMessage: document.querySelector("#calendar-message"),
};

function isValidHistory(history) {
  return Array.isArray(history)
    && history.length <= 5
    && history.every(
      (entry) => typeof entry.event === "string"
        && typeof entry.detail === "string"
        && Number.isSafeInteger(entry.reward),
    );
}

function isValidSave(value) {
  return value !== null
    && typeof value === "object"
    && Number.isSafeInteger(value.cash)
    && value.cash >= 0
    && Number.isSafeInteger(value.voyages)
    && value.voyages >= 0
    && Array.isArray(value.ships)
    && value.ships.length >= 1
    && value.ships.length <= MAX_SHIPS
    && value.ships.every(
      (ship) => Number.isSafeInteger(ship.id)
        && ship.id >= 1
        && typeof ship.name === "string"
        && ship.name.length >= 1
        && ship.name.length <= 40
        && ["hull", "engine", "cargo", "voyages"].every(
          (field) => Number.isSafeInteger(ship[field]) && ship[field] >= (field === "voyages" ? 0 : 1),
        ),
    )
    && new Set(value.ships.map((ship) => ship.id)).size === value.ships.length
    && Number.isSafeInteger(value.selectedShipId)
    && value.ships.some((ship) => ship.id === value.selectedShipId)
    && Number.isSafeInteger(value.nextShipId)
    && value.nextShipId > Math.max(...value.ships.map((ship) => ship.id))
    && isValidHistory(value.history)
    && Number.isSafeInteger(value.calendarYear)
    && Array.isArray(value.openedDays)
    && value.openedDays.length <= 25
    && value.openedDays.every((day) => Number.isInteger(day) && day >= 1 && day <= 25)
    && new Set(value.openedDays).size === value.openedDays.length;
}

function migrateLegacySave(value) {
  if (value === null || typeof value !== "object"
    || !Number.isSafeInteger(value.cash) || value.cash < 0
    || !Number.isSafeInteger(value.voyages) || value.voyages < 0
    || value.ship === null || typeof value.ship !== "object"
    || !["hull", "engine", "cargo"].every(
      (part) => Number.isSafeInteger(value.ship[part]) && value.ship[part] >= 1,
    )
    || !isValidHistory(value.history)) {
    return null;
  }

  return {
    cash: value.cash,
    voyages: value.voyages,
    ships: [{
      id: 1,
      name: "The Sea Finch",
      hull: value.ship.hull,
      engine: value.ship.engine,
      cargo: value.ship.cargo,
      voyages: value.voyages,
    }],
    selectedShipId: 1,
    nextShipId: 2,
    history: value.history,
    calendarYear: new Date().getFullYear(),
    openedDays: [],
  };
}

function loadGame() {
  let saved;
  try {
    saved = window.localStorage.getItem(SAVE_KEY);
  } catch (error) {
    console.error("Could not access saved game data.", error);
    elements.saveStatus.textContent = "SAVES UNAVAILABLE — SESSION ONLY";
    return structuredClone(INITIAL_STATE);
  }

  if (saved === null) return structuredClone(INITIAL_STATE);

  try {
    const parsed = JSON.parse(saved);
    if (isValidSave(parsed)) {
      if (parsed.calendarYear !== new Date().getFullYear()) {
        return { ...parsed, calendarYear: new Date().getFullYear(), openedDays: [] };
      }
      return parsed;
    }
    const migrated = migrateLegacySave(parsed);
    if (migrated !== null) return migrated;
    console.warn("The saved game data was invalid. Starting a new game.");
  } catch (error) {
    console.error("Could not read the saved game data.", error);
  }

  elements.saveStatus.textContent = "SAVE UNREADABLE — NEW GAME STARTED";
  return structuredClone(INITIAL_STATE);
}

function dateToString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function nextChristmasDate() {
  const now = new Date();
  const year = now.getMonth() === 11 && now.getDate() > 25
    ? now.getFullYear() + 1
    : now.getFullYear();
  return `${year}-12-25`;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function isValidAdminConfig(value) {
  return value !== null
    && typeof value === "object"
    && isValidDate(value.christmasDate)
    && Array.isArray(value.customEvents)
    && value.customEvents.length <= 10
    && value.customEvents.every(
      (event) => typeof event.name === "string"
        && event.name.trim().length > 0
        && event.name.length <= 40
        && typeof event.detail === "string"
        && event.detail.trim().length > 0
        && event.detail.length <= 120
        && Number.isSafeInteger(event.bonus)
        && event.bonus >= 0
        && event.bonus <= 5000,
    );
}

function loadAdminConfig() {
  const fallback = { christmasDate: nextChristmasDate(), customEvents: [] };
  let saved;
  try {
    saved = window.localStorage.getItem(CONFIG_KEY);
  } catch (error) {
    console.error("Could not access owner settings.", error);
    elements.adminNotice.textContent = "Owner settings are unavailable in this browser.";
    return fallback;
  }

  if (saved === null) return fallback;
  try {
    const parsed = JSON.parse(saved);
    if (isValidAdminConfig(parsed)) return parsed;
    console.warn("Owner settings were invalid. Using the default settings.");
  } catch (error) {
    console.error("Could not read owner settings.", error);
  }
  elements.adminNotice.textContent = "Owner settings could not be read; defaults are in use.";
  return fallback;
}

function saveAdminConfig() {
  try {
    window.localStorage.setItem(CONFIG_KEY, JSON.stringify(adminConfig));
    return true;
  } catch (error) {
    console.error("Could not save owner settings.", error);
    elements.adminNotice.textContent = "Could not save owner settings in this browser.";
    return false;
  }
}

function isValidOwnerAccount(value) {
  return value !== null
    && typeof value === "object"
    && typeof value.name === "string"
    && value.name.length >= 3
    && value.name.length <= 24
    && typeof value.nameKey === "string"
    && value.nameKey === value.name.toLocaleLowerCase("en-US")
    && typeof value.salt === "string"
    && /^[0-9a-f]{32}$/i.test(value.salt)
    && typeof value.hash === "string"
    && /^[0-9a-f]{64}$/i.test(value.hash);
}

let ownerLoadNotice = "";

function loadOwnerAccount() {
  let saved;
  try {
    saved = window.localStorage.getItem(OWNER_KEY);
  } catch (error) {
    console.error("Could not access the owner account.", error);
    ownerLoadNotice = "Owner account storage is unavailable in this browser.";
    return null;
  }
  if (saved === null) return null;

  try {
    const parsed = JSON.parse(saved);
    if (isValidOwnerAccount(parsed)) return parsed;
    console.warn("The saved owner account was invalid.");
  } catch (error) {
    console.error("Could not read the owner account.", error);
  }
  ownerLoadNotice = "The saved owner account could not be read.";
  return null;
}

let state = loadGame();
let adminConfig = loadAdminConfig();
let ownerAccount = loadOwnerAccount();
let ownerAuthenticated = false;
let calendarMessage = "Claim a daily gift during December.";
let logMessage = state.history[0]?.detail ?? "Your ship is ready. Set sail to begin your first voyage.";

function formatCoins(amount) {
  return new Intl.NumberFormat("en-US").format(amount);
}

function upgradeCost(part) {
  const ship = getSelectedShip();
  return Math.round(UPGRADE_BASE_COSTS[part] * UPGRADE_GROWTH[part] ** (ship[part] - 1));
}

function getSelectedShip() {
  return state.ships.find((ship) => ship.id === state.selectedShipId);
}

function saveGame() {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    elements.saveStatus.textContent = "PROGRESS SAVES AUTOMATICALLY";
    return true;
  } catch (error) {
    console.error("Could not save game progress.", error);
    elements.saveStatus.textContent = "SAVE FAILED — PROGRESS MAY BE LOST";
    return false;
  }
}

function renderAdminConfig() {
  document.querySelector("#christmas-date").value = adminConfig.christmasDate;
  const list = document.querySelector("#admin-event-list");
  if (adminConfig.customEvents.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "admin-copy";
    emptyMessage.textContent = "No custom events yet.";
    list.replaceChildren(emptyMessage);
  } else {
    list.replaceChildren(
      ...adminConfig.customEvents.map((event, index) => {
        const row = document.createElement("div");
        row.className = "admin-event-row";
        const description = document.createElement("span");
        description.className = "admin-event-description";
        description.textContent = `${event.name} — ${event.detail} (+${formatCoins(event.bonus)} coins)`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "admin-secondary";
        remove.dataset.removeEvent = String(index);
        remove.textContent = "Remove";
        row.append(description, remove);
        return row;
      }),
    );
  }
  const addButton = document.querySelector("#event-form button[type='submit']");
  addButton.disabled = adminConfig.customEvents.length >= 10;
  addButton.textContent = adminConfig.customEvents.length >= 10 ? "Event limit reached" : "Add event";
}

function fillEconomyForm() {
  const ship = getSelectedShip();
  document.querySelector("#admin-cash").value = state.cash;
  document.querySelector("#admin-hull").value = ship.hull;
  document.querySelector("#admin-engine").value = ship.engine;
  document.querySelector("#admin-cargo").value = ship.cargo;
}

function render() {
  const ship = getSelectedShip();
  elements.cash.textContent = formatCoins(state.cash);
  elements.voyages.textContent = formatCoins(state.voyages);
  elements.fleetSize.textContent = formatCoins(state.ships.length);
  elements.shipName.textContent = ship.name;
  elements.shipStatus.textContent = `SELECTED · ${ship.voyages} VOYAGES`;
  elements.hull.textContent = `Lv. ${ship.hull}`;
  elements.engine.textContent = `Lv. ${ship.engine}`;
  elements.cargo.textContent = `Lv. ${ship.cargo}`;
  elements.logMessage.textContent = logMessage;
  renderFleet();
  renderCalendar();

  for (const part of ["hull", "engine", "cargo"]) {
    const button = document.querySelector(`[data-upgrade="${part}"]`);
    const price = upgradeCost(part);
    button.disabled = state.cash < price;
    document.querySelector(`#${part}-price`).textContent = `◉ ${formatCoins(price)}`;
    button.setAttribute(
      "aria-label",
      `${button.querySelector(".upgrade-info strong").textContent}, ${formatCoins(price)} coins`,
    );
  }

  elements.logHistory.replaceChildren(
    ...state.history.map((entry) => {
      const row = document.createElement("div");
      row.className = "log-entry";
      const event = document.createElement("span");
      event.textContent = entry.event;
      const reward = document.createElement("strong");
      reward.textContent = `+${formatCoins(entry.reward)} ◉`;
      row.append(event, reward);
      return row;
    }),
  );

  if (!document.querySelector("#owner-controls").hidden) fillEconomyForm();
}

function renderFleet() {
  elements.fleetCount.textContent = `${state.ships.length} / ${MAX_SHIPS} ships`;
  elements.buildShip.disabled = state.cash < BUILD_SHIP_COST || state.ships.length >= MAX_SHIPS;
  elements.buildShip.textContent = state.ships.length >= MAX_SHIPS
    ? "Fleet limit reached"
    : `Build a ship · ◉ ${formatCoins(BUILD_SHIP_COST)}`;
  elements.fleetList.replaceChildren(
    ...state.ships.map((ship) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "fleet-ship";
      button.dataset.shipId = String(ship.id);
      button.setAttribute("aria-pressed", String(ship.id === state.selectedShipId));
      const name = document.createElement("strong");
      name.textContent = ship.name;
      const details = document.createElement("span");
      details.textContent = `H${ship.hull} · E${ship.engine} · C${ship.cargo}`;
      button.append(name, details);
      return button;
    }),
  );
}

function renderCalendar() {
  const now = new Date();
  if (state.calendarYear !== now.getFullYear()) {
    state.calendarYear = now.getFullYear();
    state.openedDays = [];
    calendarMessage = "A new calendar year has begun.";
    saveGame();
  }
  const isDecember = now.getMonth() === 11;
  elements.currentDate.textContent = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const isChristmas = isDecember && now.getDate() === 25;
  const christmasYear = now.getMonth() > 11 || (isDecember && now.getDate() > 25)
    ? now.getFullYear() + 1
    : now.getFullYear();
  const christmas = new Date(christmasYear, 11, 25);
  const remaining = Math.max(0, christmas.getTime() - now.getTime());
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  elements.christmasCountdown.textContent = isChristmas
    ? "Merry Christmas!"
    : `${days}d ${hours}h ${minutes}m until Christmas`;

  elements.adventGrid.replaceChildren(
    ...Array.from({ length: 25 }, (_, index) => {
      const day = index + 1;
      const claimed = state.openedDays.includes(day);
      const available = isDecember && day <= now.getDate() && !claimed;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `advent-day${available ? " available" : ""}${claimed ? " claimed" : ""}${day === 25 ? " christmas-day" : ""}`;
      button.disabled = !available;
      button.dataset.adventDay = String(day);
      button.setAttribute("aria-label", `December ${day}: ${claimed ? "claimed" : available ? "open gift" : "locked"}`);
      const date = document.createElement("span");
      date.textContent = `DEC ${day}`;
      const label = document.createElement("strong");
      label.textContent = claimed ? "CLAIMED" : available ? "OPEN GIFT" : "LOCKED";
      button.append(date, label);
      return button;
    }),
  );
  elements.calendarMessage.textContent = `${state.openedDays.length} of 25 gifts claimed. ${calendarMessage}`;
}

function claimAdventGift(day) {
  const now = new Date();
  if (!Number.isInteger(day) || day < 1 || day > 25
    || now.getMonth() !== 11 || day > now.getDate()
    || state.openedDays.includes(day)) {
    return;
  }
  const reward = day === 25 ? 5000 : day * 100;
  state.openedDays.push(day);
  state.cash += reward;
  calendarMessage = `Day ${day} gift opened: +${formatCoins(reward)} coins!`;
  logMessage = `Advent Day ${day} brought ${formatCoins(reward)} coins to the treasury.`;
  saveGame();
  render();
}

function buyUpgrade(part) {
  const ship = getSelectedShip();
  const price = upgradeCost(part);
  if (!Object.hasOwn(UPGRADE_BASE_COSTS, part) || state.cash < price) return;

  state.cash -= price;
  ship[part] += 1;
  logMessage = `${ship.name}'s ${part} upgraded to level ${ship[part]}.`;
  saveGame();
  render();
}

function setSail() {
  const ship = getSelectedShip();
  const availableEvents = [...EVENTS, ...adminConfig.customEvents];
  if (dateToString(new Date()) === adminConfig.christmasDate) {
    availableEvents.push(CHRISTMAS_EVENT);
  }
  const event = availableEvents[Math.floor(Math.random() * availableEvents.length)];
  const baseReward = 45
    + Math.floor(Math.random() * 36)
    + ship.hull * 8
    + ship.engine * 12
    + ship.cargo * 10;
  const reward = baseReward + event.bonus;

  state.cash += reward;
  state.voyages += 1;
  ship.voyages += 1;
  state.history.unshift({ event: `${event.name} · ${ship.name}`, detail: event.detail, reward });
  state.history = state.history.slice(0, 5);
  logMessage = `${event.detail} Your crew earned ${formatCoins(reward)} coins.`;
  saveGame();
  render();
}

function buildShip() {
  if (state.ships.length >= MAX_SHIPS || state.cash < BUILD_SHIP_COST) return;
  state.cash -= BUILD_SHIP_COST;
  const id = state.nextShipId;
  state.nextShipId += 1;
  const ship = { id, name: `Harbor Ship ${id}`, hull: 1, engine: 1, cargo: 1, voyages: 0 };
  state.ships.push(ship);
  state.selectedShipId = id;
  logMessage = `${ship.name} is ready for its first voyage.`;
  saveGame();
  render();
}

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  return Uint8Array.from(hex.match(/.{2}/g), (byte) => Number.parseInt(byte, 16));
}

async function hashPassword(password, salt) {
  if (!window.crypto?.subtle) {
    throw new Error("Secure password hashing is unavailable in this browser context.");
  }
  const key = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const result = await window.crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(result));
}

function showAdminNotice(message) {
  elements.adminNotice.textContent = message;
}

function showOwnerPanel() {
  document.querySelector("#owner-setup").hidden = ownerAccount !== null;
  document.querySelector("#owner-login").hidden = ownerAccount === null;
  document.querySelector("#owner-controls").hidden = true;
  document.querySelector("#owner-setup-form").reset();
  document.querySelector("#owner-login-form").reset();
  showAdminNotice(ownerLoadNotice);
  elements.adminDialog.showModal();
}

function unlockOwnerPanel() {
  ownerAuthenticated = true;
  document.querySelector("#owner-setup").hidden = true;
  document.querySelector("#owner-login").hidden = true;
  document.querySelector("#owner-controls").hidden = false;
  fillEconomyForm();
  renderAdminConfig();
  showAdminNotice("Signed in. Changes are saved in this browser.");
}

function lockOwnerPanel() {
  ownerAuthenticated = false;
  document.querySelector("#owner-controls").hidden = true;
  if (ownerAccount !== null) document.querySelector("#owner-login").hidden = false;
  document.querySelector("#login-password").value = "";
}

document.querySelector("#owner-open").addEventListener("click", showOwnerPanel);
document.querySelector("#admin-close").addEventListener("click", () => elements.adminDialog.close());
elements.adminDialog.addEventListener("close", lockOwnerPanel);
document.querySelector("#owner-logout").addEventListener("click", lockOwnerPanel);

document.querySelector("#owner-setup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = document.querySelector("#setup-name").value.trim();
  const password = document.querySelector("#setup-password").value;
  const confirmation = document.querySelector("#setup-confirm").value;
  if (password !== confirmation) {
    showAdminNotice("The passphrases do not match.");
    return;
  }

  try {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const account = {
      name,
      nameKey: name.toLocaleLowerCase("en-US"),
      salt: bytesToHex(salt),
      hash: await hashPassword(password, salt),
    };
    window.localStorage.setItem(OWNER_KEY, JSON.stringify(account));
    ownerAccount = account;
    ownerLoadNotice = "";
    unlockOwnerPanel();
  } catch (error) {
    console.error("Could not create the owner account.", error);
    showAdminNotice("Could not create the account. Open the game through localhost and try again.");
  }
});

document.querySelector("#owner-login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (ownerAccount === null) return;
  const name = document.querySelector("#login-name").value.trim();
  const password = document.querySelector("#login-password").value;
  try {
    const hash = await hashPassword(password, hexToBytes(ownerAccount.salt));
    if (name.toLocaleLowerCase("en-US") !== ownerAccount.nameKey || hash !== ownerAccount.hash) {
      showAdminNotice("Owner name or passphrase is incorrect.");
      return;
    }
    unlockOwnerPanel();
  } catch (error) {
    console.error("Could not verify the owner account.", error);
    showAdminNotice("Could not verify the account in this browser.");
  }
});

document.querySelector("#economy-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ownerAuthenticated) return;
  const cash = Number(document.querySelector("#admin-cash").value);
  const hull = Number(document.querySelector("#admin-hull").value);
  const engine = Number(document.querySelector("#admin-engine").value);
  const cargo = Number(document.querySelector("#admin-cargo").value);
  if (!Number.isSafeInteger(cash) || cash < 0 || cash > 999999999
    || ![hull, engine, cargo].every((level) => Number.isInteger(level) && level >= 1 && level <= 99)) {
    showAdminNotice("Enter valid coins and ship levels.");
    return;
  }

  state.cash = cash;
  const ship = getSelectedShip();
  ship.hull = hull;
  ship.engine = engine;
  ship.cargo = cargo;
  const saved = saveGame();
  render();
  showAdminNotice(saved
    ? "Game values saved."
    : "Values updated for this session, but could not be saved in this browser.");
});

document.querySelector("#christmas-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ownerAuthenticated) return;
  const date = document.querySelector("#christmas-date").value;
  if (!isValidDate(date)) {
    showAdminNotice("Choose a valid calendar date.");
    return;
  }
  const previousDate = adminConfig.christmasDate;
  adminConfig.christmasDate = date;
  if (saveAdminConfig()) {
    showAdminNotice(`Christmas festival date saved: ${date}.`);
  } else {
    adminConfig.christmasDate = previousDate;
    document.querySelector("#christmas-date").value = previousDate;
  }
});

document.querySelector("#event-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ownerAuthenticated) return;
  if (adminConfig.customEvents.length >= 10) {
    showAdminNotice("You can add up to 10 custom events.");
    return;
  }
  const name = document.querySelector("#event-name").value.trim();
  const detail = document.querySelector("#event-detail").value.trim();
  const bonus = Number(document.querySelector("#event-bonus").value);
  if (name.length === 0 || name.length > 40 || detail.length === 0 || detail.length > 120
    || !Number.isSafeInteger(bonus) || bonus < 0 || bonus > 5000) {
    showAdminNotice("Enter an event name, story, and bonus from 0 to 5,000.");
    return;
  }

  adminConfig.customEvents.push({ name, detail, bonus });
  if (saveAdminConfig()) {
    document.querySelector("#event-form").reset();
    document.querySelector("#event-bonus").value = "0";
    renderAdminConfig();
    showAdminNotice("Custom voyage event added.");
  } else {
    adminConfig.customEvents.pop();
    renderAdminConfig();
  }
});

document.querySelector("#admin-event-list").addEventListener("click", (event) => {
  if (!ownerAuthenticated) return;
  const button = event.target.closest("[data-remove-event]");
  if (!button) return;
  const index = Number(button.dataset.removeEvent);
  if (!Number.isInteger(index) || index < 0 || index >= adminConfig.customEvents.length) return;
  const [removedEvent] = adminConfig.customEvents.splice(index, 1);
  if (saveAdminConfig()) {
    renderAdminConfig();
    showAdminNotice(`${removedEvent.name} removed.`);
  } else {
    adminConfig.customEvents.splice(index, 0, removedEvent);
  }
});

document.querySelector("#reset-game").addEventListener("click", () => {
  if (!ownerAuthenticated) return;
  const confirmed = window.confirm("Reset coins, fleet, upgrades, voyages, and claimed gifts? This cannot be undone.");
  if (!confirmed) return;
  state = structuredClone(INITIAL_STATE);
  logMessage = "Your ship is ready. Set sail to begin your first voyage.";
  const saved = saveGame();
  render();
  showAdminNotice(saved
    ? "Game progress reset."
    : "Progress reset for this session, but could not be saved in this browser.");
});

document.querySelector("#sail-button").addEventListener("click", setSail);
elements.buildShip.addEventListener("click", buildShip);
elements.fleetList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-ship-id]");
  if (!button) return;
  const shipId = Number(button.dataset.shipId);
  if (!state.ships.some((ship) => ship.id === shipId) || state.selectedShipId === shipId) return;
  state.selectedShipId = shipId;
  logMessage = `${getSelectedShip().name} selected and ready to sail.`;
  saveGame();
  render();
});
elements.adventGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-advent-day]");
  if (button && !button.disabled) claimAdventGift(Number(button.dataset.adventDay));
});
document.querySelector("#upgrade-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-upgrade]");
  if (button && !button.disabled) buyUpgrade(button.dataset.upgrade);
});

render();
window.setInterval(renderCalendar, 60_000);
