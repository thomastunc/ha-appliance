/*
 * Appliance frontend: tile card features and a more-info dialog for appliance.* entities.
 * Served and loaded by the appliance integration itself; no dashboard resource needed.
 * Plain web components, no build step.
 */
(() => {
  if (window.__applianceFrontendLoaded) return;
  window.__applianceFrontendLoaded = true;

  const VERSION = "0.5.0";
  const F = {
    START: 1, PAUSE: 2, RESUME: 4, STOP: 8, SELECT_PROGRAM: 16, PROGRESS: 32,
    TARGET_TEMPERATURE: 64, CURRENT_TEMPERATURE: 128, DELAYED_START: 256, TURN_ON_OFF: 512,
  };
  const ACTIVE = ["delayed_start", "running", "paused", "action_required", "aborting"];

  // ------------------------------------------------------------------ i18n
  const STRINGS = {
    en: {
      start: "Start", start_at: "Start at {time}", pause: "Pause", resume: "Resume", stop: "Stop",
      turn_on: "Turn on", turn_off: "Turn off", program: "Program", programs: "Programs",
      options: "Options", temperature: "Temperature", target: "Target", current: "Now",
      delayed_start: "Start in", now: "Now", door: "Door", remote_start: "Remote start",
      allowed: "Allowed", not_allowed: "Off on the appliance", finish: "Ready at", finish_short: "Ready {time}", elapsed: "Elapsed",
      remaining: "Remaining", left: "left", entities: "Linked entities", settings: "Settings", history: "History",
      close: "Close", open: "Open", closed: "Closed", locked: "Locked", no_program: "No program",
      remote_hint: "Remote start is off. Press the remote start button on the appliance first.",
      program_locked: "The program can't be changed while it runs.", min: "min", h: "h",
      info: "Details", choose_program: "Choose a program", recent: "Recent",
      g_microwave: "Microwave", g_heating: "Heating", g_grill: "Grill", g_steam: "Steam", g_special: "Special", g_other: "Other",
    },
    nl: {
      start: "Starten", start_at: "Start om {time}", pause: "Pauzeren", resume: "Hervatten", stop: "Stoppen",
      turn_on: "Aanzetten", turn_off: "Uitzetten", program: "Programma", programs: "Programma's",
      options: "Opties", temperature: "Temperatuur", target: "Ingesteld", current: "Nu",
      delayed_start: "Start over", now: "Direct", door: "Deur", remote_start: "Start op afstand",
      allowed: "Toegestaan", not_allowed: "Uit op het apparaat", finish: "Klaar om", finish_short: "Klaar {time}", elapsed: "Verstreken",
      remaining: "Resterend", left: "nog", entities: "Gekoppelde entiteiten", settings: "Instellingen", history: "Geschiedenis",
      close: "Sluiten", open: "Open", closed: "Dicht", locked: "Vergrendeld", no_program: "Geen programma",
      remote_hint: "Start op afstand staat uit. Druk eerst op de knop voor start op afstand op het apparaat.",
      program_locked: "Het programma kan niet gewijzigd worden terwijl het loopt.", min: "min", h: "u",
      info: "Details", choose_program: "Kies een programma", recent: "Recent",
      g_microwave: "Magnetron", g_heating: "Verwarmen", g_grill: "Grill", g_steam: "Stoom", g_special: "Speciaal", g_other: "Overig",
    },
  };
  const lang = (hass) => (hass?.locale?.language || hass?.language || "en").split("-")[0];
  const t = (hass, key, vars = {}) => {
    const s = (STRINGS[lang(hass)] || STRINGS.en)[key] ?? STRINGS.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  };

  // ----------------------------------------------------------------- icons (MDI, Apache-2.0)
  const MDI = {
    play: "M8,5.14V19.14L19,12.14L8,5.14Z",
    pause: "M14,19H18V5H14M6,19H10V5H6V19Z",
    stop: "M18,18H6V6H18V18Z",
    power: "M16.56,5.44L15.11,6.89C16.84,7.94 18,9.83 18,12A6,6 0 0,1 12,18A6,6 0 0,1 6,12C6,9.83 7.16,7.94 8.88,6.88L7.44,5.44C5.36,6.88 4,9.28 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12C20,9.28 18.64,6.88 16.56,5.44M13,3H11V13H13",
    close: "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z",
    cog: "M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10M10,22C9.75,22 9.54,21.82 9.5,21.58L9.13,18.93C8.5,18.68 7.96,18.34 7.44,17.94L4.95,18.95C4.73,19.03 4.46,18.95 4.34,18.73L2.34,15.27C2.21,15.05 2.27,14.78 2.46,14.63L4.57,12.97L4.5,12L4.57,11L2.46,9.37C2.27,9.22 2.21,8.95 2.34,8.73L4.34,5.27C4.46,5.05 4.73,4.96 4.95,5.05L7.44,6.05C7.96,5.66 8.5,5.32 9.13,5.07L9.5,2.42C9.54,2.18 9.75,2 10,2H14C14.25,2 14.46,2.18 14.5,2.42L14.87,5.07C15.5,5.32 16.04,5.66 16.56,6.05L19.05,5.05C19.27,4.96 19.54,5.05 19.66,5.27L21.66,8.73C21.79,8.95 21.73,9.22 21.54,9.37L19.43,11L19.5,12L19.43,13L21.54,14.63C21.73,14.78 21.79,15.05 21.66,15.27L19.66,18.73C19.54,18.95 19.27,19.04 19.05,18.95L16.56,17.95C16.04,18.34 15.5,18.68 14.87,18.93L14.5,21.58C14.46,21.82 14.25,22 14,22H10M11.25,4L10.88,6.61C9.68,6.86 8.62,7.5 7.85,8.39L5.44,7.35L4.69,8.65L6.8,10.2C6.4,11.37 6.4,12.64 6.8,13.8L4.68,15.36L5.43,16.66L7.86,15.62C8.63,16.5 9.68,17.14 10.87,17.38L11.24,20H12.76L13.13,17.39C14.32,17.14 15.37,16.5 16.14,15.62L18.57,16.66L19.32,15.36L17.2,13.81C17.6,12.64 17.6,11.37 17.2,10.2L19.31,8.65L18.56,7.35L16.15,8.39C15.38,7.5 14.32,6.86 13.12,6.62L12.75,4H11.25Z",
    history: "M9 17H7V10H9V17M13 17H11V7H13V17M17 17H15V13H17V17M19 19H5V5H19V19.1M19 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3Z",
    minus: "M19,13H5V11H19V13Z",
    plus: "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z",
    alert: "M13,14H11V10H13M13,18H11V16H13M1,21H23L12,2L1,21Z",
    chevron: "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z",
    check: "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z",
    bell: "M21,19V20H3V19L5,17V11C5,7.9 7.03,5.17 10,4.29C10,4.19 10,4.1 10,4A2,2 0 0,1 12,2A2,2 0 0,1 14,4C14,4.1 14,4.19 14,4.29C16.97,5.17 19,7.9 19,11V17L21,19M14,21A2,2 0 0,1 12,23A2,2 0 0,1 10,21",
    dishwasher: "M7,2H17A2,2 0 0,1 19,4V20A2,2 0 0,1 17,22H7A2,2 0 0,1 5,20V4A2,2 0 0,1 7,2M7,4V8H17V4H7M8,5H10V7H8V5M7,10V20H17V10H7M12,11A4,4 0 0,1 16,15A4,4 0 0,1 12,19A4,4 0 0,1 8,15A4,4 0 0,1 12,11Z",
    stove: "M4,3H20A2,2 0 0,1 22,5V20A2,2 0 0,1 20,22H4A2,2 0 0,1 2,20V5A2,2 0 0,1 4,3M4,5V8H20V5H4M6,6H8V7H6V6M10,6H12V7H10V6M4,10V20H20V10H4M6,12H18V18H6V12Z",
    washer: "M14.83,11.17C16.39,12.73 16.39,15.27 14.83,16.83C13.27,18.39 10.73,18.39 9.17,16.83L14.83,11.17M6,2H18A2,2 0 0,1 20,4V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V4A2,2 0 0,1 6,2M7,4A1,1 0 0,0 6,5A1,1 0 0,0 7,6A1,1 0 0,0 8,5A1,1 0 0,0 7,4M10,4A1,1 0 0,0 9,5A1,1 0 0,0 10,6A1,1 0 0,0 11,5A1,1 0 0,0 10,4M12,8A6,6 0 0,0 6,14A6,6 0 0,0 12,20A6,6 0 0,0 18,14A6,6 0 0,0 12,8Z",
    appliance: "M16,7V3H14V7H10V3H8V7H8C7,7 6,8 6,9V14.5L9.5,18V21H14.5V18L18,14.5V9C18,8 17,7 16,7Z",
  };
  const icon = (name, size = 24) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="currentColor" d="${MDI[name] || MDI.appliance}"/></svg>`;

  // ---------------------------------------------------------------- helpers
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rootEl = () => document.querySelector("home-assistant");
  const getHass = () => rootEl()?.hass;
  const has = (s, f) => ((s?.attributes?.supported_features || 0) & f) !== 0;
  const isActive = (s) => ACTIVE.includes(s?.state);

  const stateLabel = (hass, s) => {
    try { if (hass.formatEntityState) return hass.formatEntityState(s); } catch (_) { /* older HA */ }
    return s.state.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  };

  const prettyKey = (key) => {
    const tail = String(key).split("_program_").pop().replace(/^heating_mode_/, "");
    return tail.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  };

  // Program names come from the underlying select, so Home Connect's own translations are used.
  const programLabel = (hass, s, program) => {
    if (!program) return "";
    const ents = s.attributes.entities || {};
    const source = hass.states[ents.selected_program] || hass.states[ents.active_program];
    if (source && hass.formatEntityState) {
      try {
        const label = hass.formatEntityState(source, program);
        if (label && label !== program) return label;
      } catch (_) { /* fall through */ }
    }
    return prettyKey(program);
  };

  // Group long program lists by what the program key says it does. Works on
  // Home Connect keys and on anything else with recognisable words in it.
  const GROUPS = [
    ["g_microwave", /microwave|magnetron/],
    ["g_steam", /steam|stoom|sous_vide/],
    ["g_grill", /grill|broil/],
    ["g_special", /pre_?heat|keep_warm|warm_hold|defrost|frozen|slow_cook|proof|clean|descal|care|rinse|ovenware|plate/],
  ];
  const groupOf = (program) => {
    const key = String(program).toLowerCase();
    return (GROUPS.find(([, re]) => re.test(key)) || ["g_heating"])[0];
  };
  const groupPrograms = (list) => {
    const groups = new Map();
    for (const p of list) {
      const g = groupOf(p);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(p);
    }
    // Grouping only helps when there is more than one real group.
    if (groups.size < 2) return [["", list]];
    const order = ["g_heating", "g_microwave", "g_grill", "g_steam", "g_special"];
    return [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  };
  const MANY_PROGRAMS = 8;

  // Recently used programs, per browser. Storage can be missing or blocked.
  const recentKey = (entityId) => `appliance-recent:${entityId}`;
  const getRecent = (entityId) => {
    try { return JSON.parse(localStorage.getItem(recentKey(entityId)) || "[]"); } catch (_) { return []; }
  };
  const pushRecent = (entityId, program) => {
    try {
      const list = [program, ...getRecent(entityId).filter((p) => p !== program)].slice(0, 4);
      localStorage.setItem(recentKey(entityId), JSON.stringify(list));
    } catch (_) { /* ignore */ }
  };

  const entityName = (hass, appliance, entityId) => {
    const s = hass.states[entityId];
    let name = s?.attributes?.friendly_name || entityId;
    const prefix = appliance.attributes.friendly_name;
    if (prefix && name.startsWith(prefix + " ")) name = name.slice(prefix.length + 1);
    return name.replace(/^./, (c) => c.toUpperCase());
  };

  const areaName = (hass, entityId) => {
    const entity = hass.entities?.[entityId];
    const area = entity?.area_id || hass.devices?.[entity?.device_id]?.area_id;
    return hass.areas?.[area]?.name || "";
  };

  const RELATIVE_UNITS = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
  const fmtAgo = (hass, iso) => {
    const seconds = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
    const [unitName, size] = RELATIVE_UNITS.find(([, n]) => seconds >= n) || RELATIVE_UNITS[3];
    return new Intl.RelativeTimeFormat(hass?.locale?.language || "en", { numeric: "auto" })
      .format(-Math.floor(seconds / size), unitName);
  };

  const remainingSeconds = (s) => {
    const finish = s.attributes.finish_time;
    if (finish) return Math.max(0, Math.round((new Date(finish) - Date.now()) / 1000));
    return s.attributes.remaining_time ?? null;
  };

  const fmtDuration = (hass, seconds) => {
    if (seconds == null) return "";
    const m = Math.round(seconds / 60);
    if (m < 60) return `${m} ${t(hass, "min")}`;
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} ${t(hass, "h")}`;
  };

  const fmtTime = (hass, date) =>
    date.toLocaleTimeString(hass?.locale?.language || undefined, { hour: "2-digit", minute: "2-digit" });

  const progressPct = (s) => {
    if (s.attributes.progress != null) return s.attributes.progress;
    const rem = remainingSeconds(s);
    const el = s.attributes.elapsed_time;
    if (rem != null && el != null && rem + el > 0) return Math.round((el / (rem + el)) * 100);
    return null;
  };

  const notify = (message) =>
    rootEl()?.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));

  const call = async (hass, domain, service, data) => {
    try {
      await hass.callService(domain, service, data);
    } catch (err) {
      notify(err?.message || String(err));
    }
  };

  // One colour for every appliance: the theme's primary colour, or
  // --appliance-color if a theme sets it. A tile's own `color:` wins.
  const accent = () => "var(--appliance-color, var(--primary-color))";
  const unit = (s) => s.attributes.temperature_unit || "°C";

  // Shared look for buttons, close to Home Assistant's own control buttons.
  const BASE_CSS = `
    :host { --ap-color: var(--feature-color, var(--tile-color, var(--state-icon-active-color, var(--primary-color)))); }
    button { font: inherit; color: inherit; cursor: pointer; border: none; }
    button:disabled { cursor: default; opacity: .45; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      height: var(--feature-height, 42px); min-width: 42px; padding: 0 12px; box-sizing: border-box;
      border-radius: var(--feature-border-radius, 12px);
      background: color-mix(in srgb, var(--ap-color) 18%, transparent);
      color: var(--primary-text-color); font-size: 14px; font-weight: 500;
      transition: background .15s;
    }
    .btn:not(:disabled):hover { background: color-mix(in srgb, var(--ap-color) 28%, transparent); }
    .btn.primary { background: var(--ap-color); color: var(--text-primary-color, #fff); }
    .btn.icon { padding: 0; width: var(--feature-height, 42px); }
    select {
      font: inherit; font-size: 14px; color: var(--primary-text-color); border: none; outline: none;
      height: var(--feature-height, 42px); border-radius: var(--feature-border-radius, 12px);
      padding: 0 32px 0 12px; appearance: none; -webkit-appearance: none; min-width: 0;
      background: color-mix(in srgb, var(--ap-color) 18%, transparent)
        url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill='%23888' d='${MDI.chevron}'/></svg>") no-repeat right 8px center / 18px;
    }
    select option { color: initial; }
  `;

  // ============================================================ tile features
  class ApplianceFeatureBase extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._sig = "";
    }
    static getStubConfig() { return { type: `custom:${this.featureType}` }; }
    setConfig(config) { if (!config) throw new Error("Invalid configuration"); this._config = config; }
    set hass(hass) { this._hass = hass; this._update(); }
    get hass() { return this._hass; }
    set context(ctx) { this._context = ctx; this._update(); }
    set stateObj(s) { this._stateObj = s; this._update(); }
    get stateObjResolved() {
      const id = this._context?.entity_id;
      return (id && this._hass?.states[id]) || this._stateObj;
    }
    _signature(s) { return JSON.stringify([s?.state, s?.attributes, lang(this._hass)]); }
    _update() {
      const s = this.stateObjResolved;
      if (!this._hass || !s) return;
      const sig = this._signature(s);
      if (sig === this._sig) return;
      this._sig = sig;
      this.shadowRoot.innerHTML = `<style>${BASE_CSS}${this.css || ""}</style>${this.render(this._hass, s)}`;
      this.bind?.(this._hass, s);
    }
    connectedCallback() { this._timer = this.tick ? setInterval(() => this.tick(), 15000) : null; }
    disconnectedCallback() { if (this._timer) clearInterval(this._timer); }
  }

  const supportedFn = (test) => (a, b) => {
    // Older HA passes stateObj; newer passes (hass, context).
    const s = b?.entity_id ? a?.states?.[b.entity_id] : a;
    return !!s && s.entity_id?.startsWith("appliance.") && test(s);
  };

  // Start / pause / resume / stop / power
  class ApplianceControlsFeature extends ApplianceFeatureBase {
    static featureType = "appliance-controls";
    get css() { return `.row { display: flex; gap: 8px; padding: 0 12px 12px; } .row > * { flex: 1; } .btn.busy { opacity: .6; pointer-events: none; }`; }
    _signature(s) { return JSON.stringify([s?.state, s?.attributes, lang(this._hass), this._busy]); }
    render(hass, s) {
      if (this._busy && (this._busy.state !== s.state || Date.now() > this._busy.until)) this._busy = null;
      const st = s.state;
      const a = s.attributes;
      const canStart = a.remote_start_allowed !== false && (a.program || (a.entities || {}).start);
      const b = [];
      if (st === "off" && has(s, F.TURN_ON_OFF)) b.push(["turn_on", "power", "primary"]);
      if (!isActive(s) && st !== "off" && has(s, F.START) && canStart) b.push(["start", "play", "primary"]);
      if (st === "running" && has(s, F.PAUSE)) b.push(["pause", "pause", ""]);
      if (st === "paused" && has(s, F.RESUME)) b.push(["resume", "play", "primary"]);
      if (isActive(s) && has(s, F.STOP)) b.push(["stop", "stop", ""]);
      if (!b.length) return "";
      return `<div class="row">${b.map(([svc, ic, cls]) =>
        `<button class="btn ${cls} ${this._busy ? "busy" : ""}" data-svc="${svc}" title="${esc(t(hass, svc))}">${icon(ic, 20)}<span>${esc(t(hass, svc))}</span></button>`
      ).join("")}</div>`;
    }
    bind(hass, s) {
      this.shadowRoot.querySelectorAll("button[data-svc]").forEach((btn) =>
        btn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          // Show at once that the tap landed; the buttons change when the appliance does.
          this._busy = { state: s.state, until: Date.now() + 20000 };
          this._sig = ""; this._update();
          try {
            await hass.callService("appliance", btn.dataset.svc, { entity_id: s.entity_id });
          } catch (err) {
            this._busy = null; this._sig = ""; this._update();
            notify(err?.message || String(err));
          }
        }));
    }
  }

  // Program dropdown
  class ApplianceProgramFeature extends ApplianceFeatureBase {
    static featureType = "appliance-program";
    get css() { return `.row { display: flex; padding: 0 12px 12px; } select { flex: 1; width: 100%; }`; }
    render(hass, s) {
      // Nothing to choose while it's off or running: the progress feature shows the program then.
      if (s.state === "off" || isActive(s)) return "";
      const list = s.attributes.program_list || [];
      const current = s.attributes.program;
      const opt = (p) => `<option value="${esc(p)}" ${p === current ? "selected" : ""}>${esc(programLabel(hass, s, p))}</option>`;
      const groups = list.length > MANY_PROGRAMS ? groupPrograms(list) : [["", list]];
      const opts = groups.map(([g, items]) => g
        ? `<optgroup label="${esc(t(hass, g))}">${items.map(opt).join("")}</optgroup>`
        : items.map(opt).join(""));
      if (current && !list.includes(current)) opts.unshift(opt(current));
      if (!current) opts.unshift(`<option value="" selected disabled>${esc(t(hass, "program"))}</option>`);
      return `<div class="row"><select aria-label="${esc(t(hass, "program"))}">${opts.join("")}</select></div>`;
    }
    bind(hass, s) {
      const sel = this.shadowRoot.querySelector("select");
      sel?.addEventListener("click", (e) => e.stopPropagation());
      sel?.addEventListener("change", () => {
        pushRecent(s.entity_id, sel.value);
        call(hass, "appliance", "select_program", { entity_id: s.entity_id, program: sel.value });
      });
    }
  }

  // Progress bar with remaining time
  class ApplianceProgressFeature extends ApplianceFeatureBase {
    static featureType = "appliance-progress";
    get css() {
      return `.wrap { padding: 0 12px 12px; }
        .bar { position: relative; height: var(--feature-height, 42px); border-radius: var(--feature-border-radius, 12px);
               overflow: hidden; background: color-mix(in srgb, var(--ap-color) 18%, transparent); }
        .fill { position: absolute; inset: 0 auto 0 0; background: color-mix(in srgb, var(--ap-color) 55%, transparent); transition: width .6s; }
        .label { position: relative; display: flex; justify-content: space-between; align-items: center; height: 100%;
                 padding: 0 12px; font-size: 14px; font-weight: 500; color: var(--primary-text-color); }
        .label span:last-child { color: var(--secondary-text-color); font-weight: 400; }`;
    }
    tick() { this._sig = ""; this._update(); }
    render(hass, s) {
      if (!isActive(s) && s.state !== "finished") return "";
      const pct = s.state === "finished" ? 100 : progressPct(s);
      const rem = remainingSeconds(s);
      const finish = s.attributes.finish_time ? fmtTime(hass, new Date(s.attributes.finish_time)) : "";
      const left = s.state === "finished" ? stateLabel(hass, s) : rem != null ? `${t(hass, "left")} ${fmtDuration(hass, rem)}` : stateLabel(hass, s);
      const prog = s.attributes.program && s.state !== "finished" ? programLabel(hass, s, s.attributes.program) : "";
      return `<div class="wrap"><div class="bar"><div class="fill" style="width:${pct ?? 0}%"></div>
        <div class="label"><span>${esc(left)}${pct != null && s.state !== "finished" ? ` · ${pct}%` : ""}</span><span>${finish && s.state !== "finished" ? esc(`${t(hass, "finish")} ${finish}`) : esc(prog)}</span></div></div></div>`;
    }
  }

  // Target temperature stepper
  class ApplianceTemperatureFeature extends ApplianceFeatureBase {
    static featureType = "appliance-temperature";
    get css() {
      return `.row { display: flex; gap: 8px; padding: 0 12px 12px; align-items: center; }
        .val { flex: 1; text-align: center; height: var(--feature-height, 42px); line-height: var(--feature-height, 42px);
               border-radius: var(--feature-border-radius, 12px); background: color-mix(in srgb, var(--ap-color) 10%, transparent);
               font-size: 15px; font-weight: 500; }
        .val small { color: var(--secondary-text-color); font-weight: 400; margin-left: 6px; }`;
    }
    render(hass, s) {
      const a = s.attributes;
      if (a.target_temperature == null || s.state === "off") return "";
      const cur = a.current_temperature != null ? `<small>${esc(t(hass, "current"))} ${Math.round(a.current_temperature)}${esc(unit(s))}</small>` : "";
      return `<div class="row">
        <button class="btn icon" data-d="-1" aria-label="-">${icon("minus", 20)}</button>
        <div class="val">${Math.round(this._pending ?? a.target_temperature)}${esc(unit(s))}${cur}</div>
        <button class="btn icon" data-d="1" aria-label="+">${icon("plus", 20)}</button></div>`;
    }
    bind(hass, s) {
      const a = s.attributes;
      this.shadowRoot.querySelectorAll("button[data-d]").forEach((btn) =>
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const step = Math.max(5, Number(a.target_temp_step) || 0);
          const base = this._pending ?? a.target_temperature;
          const next = Math.round((base + Number(btn.dataset.d) * step) / step) * step;
          this._pending = Math.min(a.max_temp ?? 300, Math.max(a.min_temp ?? 0, next));
          this._sig = ""; this._update();
          clearTimeout(this._debounce);
          this._debounce = setTimeout(async () => {
            const value = this._pending;
            if (value == null) return;
            await call(hass, "appliance", "set_temperature", { entity_id: s.entity_id, temperature: value });
            setTimeout(() => { if (this._pending === value) { this._pending = undefined; this._sig = ""; this._update(); } }, 4000);
          }, 600);
        }));
    }
  }

  const FEATURES = [
    [ApplianceControlsFeature, "Appliance: controls", (s) => (s.attributes.supported_features || 0) & (F.START | F.PAUSE | F.RESUME | F.STOP | F.TURN_ON_OFF)],
    [ApplianceProgramFeature, "Appliance: program", (s) => has(s, F.SELECT_PROGRAM)],
    [ApplianceProgressFeature, "Appliance: progress", (s) => has(s, F.PROGRESS)],
    [ApplianceTemperatureFeature, "Appliance: temperature", (s) => has(s, F.TARGET_TEMPERATURE)],
  ];
  window.customCardFeatures = window.customCardFeatures || [];
  for (const [cls, name, test] of FEATURES) {
    if (!customElements.get(cls.featureType)) customElements.define(cls.featureType, cls);
    window.customCardFeatures.push({ type: cls.featureType, name, supported: supportedFn(test), configurable: false });
  }

  // ================================================================== dialog
  const DIALOG_CSS = `
    ${BASE_CSS}
    :host { position: fixed; inset: 0; z-index: 200; display: flex; align-items: center; justify-content: center;
            font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif));
            -webkit-tap-highlight-color: transparent; }
    .scrim { position: absolute; inset: 0; background: var(--mdc-dialog-scrim-color, rgba(0,0,0,.32));
             animation: fade .2s ease-out; transition: opacity .2s; }
    .dlg { position: relative; display: flex; flex-direction: column; width: min(460px, calc(100vw - 32px));
           max-height: calc(100vh - 48px); overflow: hidden;
           background: var(--ha-dialog-surface-background, var(--card-background-color, var(--ha-card-background, #fff)));
           color: var(--primary-text-color); border-radius: var(--ha-dialog-border-radius, 28px);
           box-shadow: 0 8px 32px rgba(0,0,0,.28); animation: pop .2s ease-out; transition: transform .2s, opacity .2s; }
    .handle { display: none; position: absolute; inset: 0 0 auto; height: 16px; justify-content: center; align-items: center; cursor: grab; touch-action: none; }
    .handle span { width: 40px; height: 4px; border-radius: 2px; background: var(--divider-color, rgba(128,128,128,.4)); }
    .content { overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
    :host(.closing) .scrim { opacity: 0; }
    :host(.closing) .dlg { opacity: 0; transform: scale(.97); }
    /* Phones: a sheet from the bottom, like Home Assistant's own more-info. */
    @media (max-width: 600px), (max-height: 500px) {
      :host { align-items: flex-end; }
      .dlg { width: 100%; max-height: calc(100% - 48px - env(safe-area-inset-top, 0px));
             border-radius: 28px 28px 0 0; padding-bottom: env(safe-area-inset-bottom, 0px);
             animation: up .28s cubic-bezier(.2,.8,.2,1); box-shadow: 0 -4px 24px rgba(0,0,0,.2); }
      .handle { display: flex; }
      header { padding: 0 4px !important; touch-action: none; }
      :host(.closing) .dlg { opacity: 1; transform: translateY(100%); transition: transform .22s ease-in; }
    }
    @keyframes fade { from { opacity: 0 } }
    @keyframes pop { from { opacity: 0; transform: scale(.96) } }
    @keyframes up { from { transform: translateY(100%) } }
    /* The same bar as Home Assistant's own more-info: close, area and name, actions. */
    header { display: flex; align-items: center; min-height: 68px; padding: 0 8px; flex: none; }
    header .tt { flex: 1; min-width: 0; min-height: 48px; padding: 10px 4px; display: flex; flex-direction: column; justify-content: center; }
    header h2, header p { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    header h2 { font-size: 20px; line-height: 24px; font-weight: 500; }
    header p { font-size: 14px; line-height: 20px; color: var(--secondary-text-color); }
    .hb { background: none; width: 48px; height: 48px; padding: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: inherit; flex: none; }
    .hb:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
    .state { text-align: center; }
    .state p { margin: 0; }
    .state .st { font-size: 36px; line-height: 1.2; font-weight: 400; }
    .state .ch { font-size: 16px; line-height: 1.6; font-weight: 500; padding: 4px 0; }
    .body { padding: 24px; display: flex; flex-direction: column; gap: 20px; }
    .hero { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 0 4px; }
    .ring { position: relative; width: 200px; height: 200px; }
    .ring svg { position: absolute; inset: 0; transform: rotate(-90deg); }
    .ring .c { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
    .big { font-size: 40px; font-weight: 400; line-height: 1.1; }
    .sub { font-size: 14px; color: var(--secondary-text-color); }
    .alert { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px;
             background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent); font-size: 14px; }
    .alert svg { color: var(--warning-color, #ffa600); flex: none; }
    .alert.notice { background: color-mix(in srgb, var(--ap-color) 14%, transparent); }
    .alert.notice svg { color: var(--ap-color); }
    h3 { margin: 0 0 8px; font-size: 14px; font-weight: 500; color: var(--secondary-text-color); }
    .picker { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
              height: 52px; padding: 0 12px 0 16px; border-radius: 14px; font-size: 16px; text-align: left;
              background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
    .picker:not(:disabled):hover { background: color-mix(in srgb, var(--ap-color) 16%, transparent); }
    .picker svg { color: var(--secondary-text-color); transition: transform .15s; flex: none; }
    .picker.open svg { transform: rotate(180deg); }
    .picker .pl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picker .muted { color: var(--secondary-text-color); }
    .picker:disabled { opacity: 1; cursor: default; }
    .plist { margin-top: 8px; display: flex; flex-direction: column; border-radius: 14px; overflow: hidden;
             background: color-mix(in srgb, var(--primary-text-color) 4%, transparent); padding: 4px 0; }
    .grp { font-size: 12px; font-weight: 500; letter-spacing: .04em; text-transform: uppercase;
           color: var(--secondary-text-color); padding: 10px 16px 4px; }
    .opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;
           min-height: 48px; padding: 0 16px; background: none; font-size: 15px; text-align: left; }
    .opt:hover { background: color-mix(in srgb, var(--ap-color) 12%, transparent); }
    .opt.on { color: var(--ap-color); font-weight: 500; }
    .opt svg { flex: none; }
    .note { font-size: 13px; color: var(--secondary-text-color); margin-top: 6px; }
    .actions { display: flex; gap: 8px; } .actions .btn { flex: 1; height: 48px; font-size: 15px; }
    .btn.busy { opacity: .6; pointer-events: none; }
    .stepper { display: flex; align-items: center; gap: 8px; }
    .stepper .v { flex: 1; text-align: center; font-size: 18px; font-weight: 500; }
    .val.tap, .v.tap { cursor: text; border-radius: 8px; }
    .val.tap:hover, .v.tap:hover { background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
    .dur-in { width: 84px; font: inherit; font-size: 15px; text-align: center; color: var(--primary-text-color);
              background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); border: 2px solid var(--ap-color);
              border-radius: 8px; padding: 4px 6px; outline: none; }
    .rows { display: flex; flex-direction: column; }
    .r { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px;
         border-bottom: 1px solid var(--divider-color, rgba(0,0,0,.12)); font-size: 15px; }
    .r:last-child { border-bottom: none; }
    .r .k { color: var(--primary-text-color); } .r .val { color: var(--secondary-text-color); text-align: right; }
    .r select { height: 36px; }
    .r .stepper .btn { height: 34px; width: 34px; min-width: 34px; }
    .r .stepper .val { min-width: 72px; text-align: center; padding: 6px 4px; }
    .sw { position: relative; width: 44px; height: 24px; border-radius: 12px; background: var(--switch-unchecked-track-color, #9e9e9e); flex: none; transition: background .15s; }
    .sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: left .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
    .sw.on { background: var(--ap-color); } .sw.on::after { left: 23px; }
    details summary { cursor: pointer; font-size: 14px; color: var(--secondary-text-color); list-style: none; display: flex; align-items: center; gap: 4px; }
    details summary::-webkit-details-marker { display: none; }
    details summary svg { transition: transform .15s; } details[open] summary svg { transform: rotate(180deg); }
    .link { background: none; color: var(--primary-color); padding: 0; font-size: 14px; text-align: left; }
  `;

  let bypass = null;
  const openRealMoreInfo = (entityId, view) => {
    bypass = entityId;
    rootEl()?.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId, ...(view ? { view } : {}) }, bubbles: true, composed: true }));
    setTimeout(() => { bypass = null; }, 0);
  };

  // Durations: numbers in s, min or h are shown as minutes or h:mm and stepped per 5 minutes.
  const TIME_UNITS = { s: 1, min: 60, h: 3600 };
  const isDuration = (o) => o?.attributes?.device_class === "duration" || o?.attributes?.unit_of_measurement in TIME_UNITS;
  const toSeconds = (o, v) => Number(v) * (TIME_UNITS[o.attributes.unit_of_measurement] || 1);
  const fromSeconds = (o, sec) => sec / (TIME_UNITS[o.attributes.unit_of_measurement] || 1);
  const fmtClock = (hass, sec) => {
    const m = Math.round((sec || 0) / 60);
    if (m === 0) return `0 ${t(hass, "min")}`;
    return m < 60 ? `${m} ${t(hass, "min")}` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} ${t(hass, "h")}`;
  };
  const fmtEdit = (sec) => {
    const m = Math.round((sec || 0) / 60);
    return m < 60 ? String(m) : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  };
  // "90" → 90 minutes, "1:30" → 90 minutes, "1u30"/"1h30" too.
  const parseMinutes = (text) => {
    const m = String(text).trim().match(/^(\d+)\s*(?:[:.uh]\s*(\d{1,2}))?\s*(?:min|m)?$/i);
    if (!m) return null;
    return m[2] !== undefined ? Number(m[1]) * 60 + Number(m[2]) : Number(m[1]);
  };

  // What an action is expected to lead to, so the dialog can show it right away.
  const EXPECT = {
    turn_on: (s) => s.state !== "off",
    turn_off: (s) => s.state === "off",
    start: (s) => isActive(s),
    pause: (s) => s.state === "paused",
    resume: (s) => s.state === "running",
    stop: (s) => !isActive(s),
  };
  const OPTIMISTIC_STATE = {
    turn_on: "ready", turn_off: "off", start: "running", pause: "paused", resume: "running", stop: "ready",
  };
  const OPTIMISTIC_MS = 20000;

  class ApplianceDialog extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._sig = "";
      this._delay = 0;
      this._opt = {};       // optimistic values: key → { value, until, done(s) }
      this._onKey = (e) => {
        if (e.key === "Escape" && !this.shadowRoot.activeElement?.matches?.("input")) this.close();
      };
      this._onPop = () => this.close({ fromHistory: true });
    }

    open(entityId, colour) {
      this.entityId = entityId;
      document.body.appendChild(this);
      const hass = getHass();
      const s = hass.states[entityId];
      this.shadowRoot.innerHTML = `<style>${DIALOG_CSS}</style>
        <div class="scrim" data-close></div>
        <div class="dlg" style="--ap-color:${colour || accent()}" role="dialog" aria-modal="true">
          <div class="handle"><span></span></div>
          <header></header>
          <div class="content"></div>
        </div>`;
      this._header = this.shadowRoot.querySelector("header");
      this._content = this.shadowRoot.querySelector(".content");
      this.shadowRoot.querySelector(".scrim").addEventListener("click", () => this.close());
      this._setupSwipe();
      document.addEventListener("keydown", this._onKey);
      // The back button / back gesture closes the dialog, like Home Assistant's own.
      try { history.pushState({ applianceDialog: entityId }, ""); window.addEventListener("popstate", this._onPop); } catch (_) { /* ignore */ }
      this._timer = setInterval(() => this._refresh(), 1000);
      this._refresh(true);
    }

    close({ fromHistory = false, keepHistory = false } = {}) {
      if (this._closing) return;
      this._closing = true;
      clearInterval(this._timer);
      document.removeEventListener("keydown", this._onKey);
      window.removeEventListener("popstate", this._onPop);
      if (!fromHistory) {
        try {
          if (history.state?.applianceDialog) {
            if (keepHistory) history.replaceState(null, ""); else history.back();
          }
        } catch (_) { /* ignore */ }
      }
      this.classList.add("closing");
      setTimeout(() => this.remove(), 220);
    }

    _setupSwipe() {
      const dlg = this.shadowRoot.querySelector(".dlg");
      const zones = [this.shadowRoot.querySelector(".handle"), this._header];
      let startY = null, lastY = 0, lastT = 0, v = 0;
      const down = (e) => {
        if (e.target.closest?.("button")) return;
        if (!matchMedia("(max-width: 600px), (max-height: 500px)").matches) return;
        startY = lastY = e.clientY; lastT = e.timeStamp; v = 0;
        dlg.style.transition = "none";
        e.currentTarget.setPointerCapture?.(e.pointerId);
      };
      const move = (e) => {
        if (startY === null) return;
        const dy = Math.max(0, e.clientY - startY);
        v = (e.clientY - lastY) / Math.max(1, e.timeStamp - lastT);
        lastY = e.clientY; lastT = e.timeStamp;
        dlg.style.transform = `translateY(${dy}px)`;
      };
      const up = (e) => {
        if (startY === null) return;
        const dy = Math.max(0, e.clientY - startY);
        startY = null;
        dlg.style.transition = "";
        if (dy > 120 || (dy > 30 && v > 0.6)) {
          dlg.style.transform = "";
          this.close();
        } else {
          dlg.style.transform = "";
        }
      };
      for (const z of zones) {
        z.addEventListener("pointerdown", down);
        z.addEventListener("pointermove", move);
        z.addEventListener("pointerup", up);
        z.addEventListener("pointercancel", up);
      }
    }

    // ---------------------------------------------------------- optimistic layer
    _setOpt(key, value, done) {
      this._opt[key] = { value, until: Date.now() + OPTIMISTIC_MS, done };
    }
    _clearOpt(...keys) { for (const k of keys) delete this._opt[k]; }
    _settle(hass, s) {
      const now = Date.now();
      for (const [k, o] of Object.entries(this._opt)) {
        if (now > o.until || (o.done && o.done(hass, s))) delete this._opt[k];
      }
    }
    // The appliance as it is expected to look once the pending actions land.
    _view(s) {
      const o = this._opt;
      if (!o.state && !o.program) return s;
      return {
        ...s,
        state: o.state ? o.state.value : s.state,
        attributes: { ...s.attributes, ...(o.program ? { program: o.program.value } : {}) },
      };
    }
    _entityState(hass, id) {
      const o = this._opt[`e:${id}`];
      return o ? o.value : hass.states[id]?.state;
    }
    async _act(keys, fn) {
      try {
        await fn();
      } catch (err) {
        this._clearOpt(...keys);
        notify(err?.message || String(err));
        this._refresh(true);
      }
    }
    _svc(hass, domain, service, data) {
      // Like call(), but lets errors through so the optimistic value can be undone.
      return hass.callService(domain, service, data);
    }

    // ------------------------------------------------------------------ render
    _tracked(hass, s) {
      const a = s.attributes;
      const ids = [...Object.values(a.entities || {}), ...(a.program_options || []), ...(a.alerts || []), ...(a.notices || [])];
      return ids.map((id) => hass.states[id]?.last_updated).join("|");
    }
    _refresh(force = false) {
      if (this._closing) return;
      const hass = getHass();
      const real = hass?.states[this.entityId];
      if (!real) { this.close(); return; }
      this._settle(hass, real);
      const s = this._view(real);
      const sig = JSON.stringify([real.last_updated, s.state, s.attributes.program, this._tracked(hass, real), this._delay,
        this._pendingTemp, this._programsOpen, this._editing, Object.keys(this._opt), lang(hass)]);
      if (!force && sig === this._sig) { this._tick(hass, s); return; }
      // Don't pull an input away from under the user's fingers.
      if (!force && this.shadowRoot.activeElement?.matches?.("input")) { this._tick(hass, s); return; }
      this._sig = sig;
      this._header.innerHTML = this._renderHeader(hass, s);
      const scroll = this._content.scrollTop;
      this._content.innerHTML = this._renderBody(hass, s);
      this._content.scrollTop = scroll;
      this.bind(hass, s);
      const input = this.shadowRoot.querySelector("input.dur-in");
      if (input) { input.focus(); input.select(); }
    }
    _tick(hass, s) {
      const el = this.shadowRoot.querySelector("[data-live=remaining]");
      if (el) el.textContent = fmtDuration(hass, remainingSeconds(s));
      const ago = this.shadowRoot.querySelector("[data-live=changed]");
      if (ago) ago.textContent = fmtAgo(hass, s.last_changed);
    }

    _renderHeader(hass, s) {
      const area = areaName(hass, s.entity_id);
      const button = (action, ic) =>
        `<button class="hb" data-${action} title="${esc(t(hass, action))}" aria-label="${esc(t(hass, action))}">${icon(ic)}</button>`;
      return `${button("close", "close")}
        <div class="tt">${area ? `<p>${esc(area)}</p>` : ""}<h2>${esc(s.attributes.friendly_name || s.entity_id)}</h2></div>
        ${hass.config?.components?.includes("history") ? button("history", "history") : ""}
        ${hass.user?.is_admin === false ? "" : button("settings", "cog")}`;
    }

    _state(hass, s) {
      const program = isActive(s) && s.attributes.program ? programLabel(hass, s, s.attributes.program) : "";
      return `<div class="state"><p class="st">${esc(stateLabel(hass, s))}</p>${program
        ? `<p class="ch">${esc(program)}</p>`
        : `<p class="ch" data-live="changed">${esc(fmtAgo(hass, s.last_changed))}</p>`}</div>`;
    }

    _renderBody(hass, s) {
      const a = s.attributes;
      const active = isActive(s);
      const off = s.state === "off";
      return `<div class="body">
        ${this._state(hass, s)}
        ${this._hero(hass, s)}
        ${(a.active_alerts || []).map((id) => `<div class="alert">${icon("alert", 20)}<span>${esc(entityName(hass, s, id))}</span></div>`).join("")}
        ${(a.active_notices || []).map((id) => `<div class="alert notice">${icon("bell", 20)}<span>${esc(entityName(hass, s, id))}</span></div>`).join("")}
        ${this._actions(hass, s)}
        ${has(s, F.SELECT_PROGRAM) && !off ? this._programs(hass, s, active) : ""}
        ${!has(s, F.SELECT_PROGRAM) && active && a.program ? this._programs(hass, s, true) : ""}
        ${has(s, F.TARGET_TEMPERATURE) && a.target_temperature != null && !off ? this._temperature(hass, s) : ""}
        ${has(s, F.DELAYED_START) && !active && !off ? this._delayed(hass, s) : ""}
        ${(a.program_options || []).length && !active && !off ? this._options(hass, s) : ""}
        ${this._info(hass, s)}
        ${this._entities(hass, s)}
      </div>`;
    }

    _hero(hass, s) {
      const a = s.attributes;
      if (isActive(s) && has(s, F.PROGRESS)) {
        const pct = progressPct(s) ?? 0;
        const r = 88, c = 2 * Math.PI * r;
        const rem = remainingSeconds(s);
        const finish = a.finish_time ? fmtTime(hass, new Date(a.finish_time)) : null;
        const temp = a.current_temperature != null;
        const center = temp
          ? `<div class="big">${Math.round(a.current_temperature)}${esc(unit(s))}</div>
             <div class="sub">${a.target_temperature != null ? esc(`→ ${Math.round(a.target_temperature)}${unit(s)}`) : ""}</div>
             ${rem != null ? `<div class="sub">${esc(t(hass, "left"))} <span data-live="remaining">${esc(fmtDuration(hass, rem))}</span></div>` : ""}`
          : rem != null
          ? `<div class="big" data-live="remaining">${esc(fmtDuration(hass, rem))}</div>
             <div class="sub">${finish ? esc(`${t(hass, "finish")} ${finish}`) : ""}</div>
             <div class="sub">${pct}%</div>`
          : `<div class="big">${pct}%</div>`;
        return `<div class="hero"><div class="ring">
          <svg viewBox="0 0 200 200" width="200" height="200">
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="color-mix(in srgb, var(--ap-color) 18%, transparent)" stroke-width="12"/>
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--ap-color)" stroke-width="12" stroke-linecap="round"
              stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" style="transition: stroke-dashoffset .6s"/>
          </svg><div class="c">${center}</div></div></div>`;
      }
      return "";
    }

    _actions(hass, s) {
      const st = s.state;
      const a = s.attributes;
      const b = [];
      // Only what can be done now. Starting needs remote start and, for Home Connect, a program.
      const remoteOff = a.remote_start_allowed === false;
      const needsProgram = !a.program && !(a.entities || {}).start;
      if (st === "off" && has(s, F.TURN_ON_OFF)) b.push(["turn_on", "power", "primary", t(hass, "turn_on")]);
      if (!isActive(s) && st !== "off" && has(s, F.START) && !remoteOff && !needsProgram) {
        const label = this._delay > 0 ? t(hass, "start_at", { time: fmtTime(hass, new Date(Date.now() + this._delay * 1000)) }) : t(hass, "start");
        b.push(["start", "play", "primary", label]);
      }
      if (st === "running" && has(s, F.PAUSE)) b.push(["pause", "pause", "", t(hass, "pause")]);
      if (st === "paused" && has(s, F.RESUME)) b.push(["resume", "play", "primary", t(hass, "resume")]);
      if (isActive(s) && has(s, F.STOP)) b.push(["stop", "stop", "", t(hass, "stop")]);
      if (!isActive(s) && st !== "off" && has(s, F.TURN_ON_OFF)) b.push(["turn_off", "power", "", t(hass, "turn_off")]);
      const hint = !isActive(s) && st !== "off" && has(s, F.START) && remoteOff
        ? `<div class="note">${esc(t(hass, "remote_hint"))}</div>` : "";
      if (!b.length) return hint;
      const busy = !!this._opt.state;
      return `<div><div class="actions">${b.map(([svc, ic, cls, label]) =>
        `<button class="btn ${cls} ${busy ? "busy" : ""}" data-svc="${svc}">${icon(ic, 20)}<span>${esc(label)}</span></button>`).join("")}</div>${hint}</div>`;
    }

    _programs(hass, s, locked) {
      const list = s.attributes.program_list || [];
      const current = s.attributes.program;
      if (!list.length && !current) return "";
      const open = this._programsOpen && !locked;
      const label = current ? programLabel(hass, s, current) : t(hass, "choose_program");
      let listHtml = "";
      if (open) {
        const row = (p) => `<button class="opt ${p === current ? "on" : ""}" data-program="${esc(p)}">
            <span>${esc(programLabel(hass, s, p))}</span>${p === current ? icon("check", 20) : ""}</button>`;
        const recent = list.length > MANY_PROGRAMS ? getRecent(s.entity_id).filter((p) => list.includes(p)).slice(0, 3) : [];
        const groups = list.length > MANY_PROGRAMS ? groupPrograms(list) : [["", list]];
        listHtml = `<div class="plist">
          ${recent.length ? `<div class="grp">${esc(t(hass, "recent"))}</div>${recent.map(row).join("")}` : ""}
          ${groups.map(([g, items]) => `${g ? `<div class="grp">${esc(t(hass, g))}</div>` : ""}${items.map(row).join("")}`).join("")}
        </div>`;
      }
      return `<section><h3>${esc(t(hass, "program"))}</h3>
        <button class="picker ${open ? "open" : ""}" data-picker ${locked ? "disabled" : ""}>
          <span class="pl ${current ? "" : "muted"}">${esc(label)}</span>${locked ? "" : icon("chevron", 22)}
        </button>${listHtml}</section>`;
    }

    _tempStep(s) { return Math.max(5, Number(s.attributes.target_temp_step) || 0); }

    _temperature(hass, s) {
      const a = s.attributes;
      const v = Math.round(this._pendingTemp ?? a.target_temperature);
      return `<section><h3>${esc(t(hass, "temperature"))}</h3><div class="stepper">
        <button class="btn icon" data-temp="-1" ${v <= (a.min_temp ?? -Infinity) ? "disabled" : ""}>${icon("minus", 20)}</button>
        <div class="v">${v}${esc(unit(s))}</div>
        <button class="btn icon" data-temp="1" ${v >= (a.max_temp ?? Infinity) ? "disabled" : ""}>${icon("plus", 20)}</button></div></section>`;
    }

    _delayed(hass, s) {
      const editing = this._editing === "__delay";
      const label = this._delay > 0 ? fmtClock(hass, this._delay) : t(hass, "now");
      const value = editing
        ? `<input class="dur-in" data-dur-input="__delay" inputmode="numeric" placeholder="u:mm" value="${this._delay ? fmtEdit(this._delay) : ""}">`
        : `<span class="v tap" data-edit="__delay">${esc(label)}</span>`;
      return `<section><h3>${esc(t(hass, "delayed_start"))}</h3><div class="stepper">
        <button class="btn icon" data-delay="-1" ${this._delay <= 0 ? "disabled" : ""}>${icon("minus", 20)}</button>
        <div class="v">${value}</div>
        <button class="btn icon" data-delay="1">${icon("plus", 20)}</button></div></section>`;
    }

    _options(hass, s) {
      const rows = (s.attributes.program_options || []).map((id) => {
        const o = hass.states[id];
        if (!o || o.state === "unavailable" || o.state === "unknown") return "";
        const name = esc(entityName(hass, s, id));
        const domain = id.split(".")[0];
        const value = this._entityState(hass, id);
        if (domain === "switch") {
          return `<div class="r" data-toggle="${esc(id)}" style="cursor:pointer"><span class="k">${name}</span><span class="sw ${value === "on" ? "on" : ""}"></span></div>`;
        }
        if (domain === "select") {
          const opts = (o.attributes.options || []).map((x) =>
            `<option value="${esc(x)}" ${x === value ? "selected" : ""}>${esc(hass.formatEntityState ? hass.formatEntityState(o, x) : x)}</option>`).join("");
          return `<div class="r"><span class="k">${name}</span><select data-select="${esc(id)}">${opts}</select></div>`;
        }
        if (domain === "number") {
          const dur = isDuration(o);
          const shown = dur ? fmtClock(hass, toSeconds(o, value)) : `${value} ${o.attributes.unit_of_measurement || ""}`;
          const inner = this._editing === id
            ? `<input class="dur-in" data-dur-input="${esc(id)}" inputmode="numeric" placeholder="${dur ? "u:mm" : ""}" value="${dur ? fmtEdit(toSeconds(o, value)) : esc(value)}">`
            : `<span class="val tap" data-edit="${esc(id)}">${esc(shown)}</span>`;
          return `<div class="r"><span class="k">${name}</span><span class="stepper">
            <button class="btn icon" data-num="${esc(id)}" data-d="-1">${icon("minus", 18)}</button>${inner}
            <button class="btn icon" data-num="${esc(id)}" data-d="1">${icon("plus", 18)}</button></span></div>`;
        }
        return `<div class="r"><span class="k">${name}</span><span class="val">${esc(stateLabel(hass, o))}</span></div>`;
      }).filter(Boolean);
      if (!rows.length) return "";
      return `<section><h3>${esc(t(hass, "options"))}</h3><div class="rows">${rows.join("")}</div></section>`;
    }

    _info(hass, s) {
      const a = s.attributes;
      const rows = [];
      if (a.current_temperature != null && !(isActive(s) && has(s, F.PROGRESS))) {
        rows.push([t(hass, "temperature"), `${Math.round(a.current_temperature)} ${unit(s)}`]);
      }
      if (a.door) rows.push([t(hass, "door"), t(hass, a.door)]);
      if (a.remote_start_allowed != null) rows.push([t(hass, "remote_start"), t(hass, a.remote_start_allowed ? "allowed" : "not_allowed")]);
      if (a.finish_time && isActive(s)) rows.push([t(hass, "finish"), fmtTime(hass, new Date(a.finish_time))]);
      if (a.elapsed_time != null && isActive(s)) rows.push([t(hass, "elapsed"), fmtDuration(hass, a.elapsed_time)]);
      if (!rows.length) return "";
      return `<section><h3>${esc(t(hass, "info"))}</h3><div class="rows">${rows.map(([k, v]) =>
        `<div class="r"><span class="k">${esc(k)}</span><span class="val">${esc(v)}</span></div>`).join("")}</div></section>`;
    }

    _entities(hass, s) {
      const a = s.attributes;
      const ids = [...new Set([...Object.values(a.entities || {}), ...(a.program_options || []), ...(a.alerts || []), ...(a.notices || [])])];
      if (!ids.length) return "";
      return `<details ${this._entitiesOpen ? "open" : ""}><summary>${esc(t(hass, "entities"))} (${ids.length}) ${icon("chevron", 18)}</summary><div class="rows">${ids.map((id) =>
        `<div class="r"><button class="link" data-more="${esc(id)}">${esc(entityName(hass, s, id))}</button><span class="val">${esc(hass.states[id] ? stateLabel(hass, hass.states[id]) : "—")}</span></div>`).join("")}</div></details>`;
    }

    // -------------------------------------------------------------------- events
    _commitNumber(hass, id, valueInEntityUnits) {
      const o = hass.states[id];
      if (!o) return;
      const min = o.attributes.min ?? -Infinity, max = o.attributes.max ?? Infinity;
      const v = Math.min(max, Math.max(min, valueInEntityUnits));
      this._setOpt(`e:${id}`, String(v), (h) => Number(h.states[id]?.state) === v);
      this._refresh(true);
      this._act([`e:${id}`], () => this._svc(hass, "number", "set_value", { entity_id: id, value: v }));
    }

    bind(hass, s) {
      const $ = (sel) => this.shadowRoot.querySelectorAll(sel);
      const id = s.entity_id;
      const real = () => getHass().states[id];
      $("[data-close]").forEach((el) => el.addEventListener("click", () => this.close()));
      for (const view of ["history", "settings"]) {
        $(`[data-${view}]`).forEach((el) => el.addEventListener("click", () => { this.close({ keepHistory: true }); openRealMoreInfo(id, view); }));
      }
      $("[data-more]").forEach((el) => el.addEventListener("click", () => { this.close({ keepHistory: true }); openRealMoreInfo(el.dataset.more); }));
      $("details").forEach((el) => el.addEventListener("toggle", () => { this._entitiesOpen = el.open; }));

      $("[data-svc]").forEach((el) => el.addEventListener("click", () => {
        const svc = el.dataset.svc;
        const data = { entity_id: id };
        if (svc === "start" && this._delay > 0) data.delay = { seconds: this._delay };
        const expected = svc === "start" && this._delay > 0 ? "delayed_start" : OPTIMISTIC_STATE[svc];
        if (expected) this._setOpt("state", expected, (h) => EXPECT[svc](h.states[id]));
        if (svc === "start" && real().attributes.program) pushRecent(id, real().attributes.program);
        this._delay = 0;
        this._refresh(true);
        this._act(["state"], () => this._svc(hass, "appliance", svc, data));
      }));

      $("[data-picker]").forEach((el) => el.addEventListener("click", () => {
        this._programsOpen = !this._programsOpen;
        this._refresh(true);
      }));
      $("[data-program]").forEach((el) => el.addEventListener("click", () => {
        const program = el.dataset.program;
        this._programsOpen = false;
        pushRecent(id, program);
        this._setOpt("program", program, (h) => h.states[id]?.attributes.program === program);
        this._refresh(true);
        this._act(["program"], () => this._svc(hass, "appliance", "select_program", { entity_id: id, program }));
      }));

      $("[data-temp]").forEach((el) => el.addEventListener("click", () => {
        const a = real().attributes;
        const step = this._tempStep(s);
        const base = this._pendingTemp ?? a.target_temperature;
        // Snap to the step, so 183 + 5 becomes 185.
        const next = Math.round((base + Number(el.dataset.temp) * step) / step) * step;
        this._pendingTemp = Math.min(a.max_temp ?? 300, Math.max(a.min_temp ?? 0, next));
        this._refresh(true);
        clearTimeout(this._tempDebounce);
        this._tempDebounce = setTimeout(async () => {
          const value = this._pendingTemp;
          if (value == null) return;
          try {
            await this._svc(hass, "appliance", "set_temperature", { entity_id: id, temperature: value });
          } catch (err) {
            notify(err?.message || String(err));
          }
          // Keep showing it until the appliance reports it, unless the user changed it again meanwhile.
          const wait = Date.now() + OPTIMISTIC_MS;
          const check = () => {
            if (this._pendingTemp !== value) return;
            if (real()?.attributes.target_temperature === value || Date.now() > wait) {
              this._pendingTemp = undefined; this._refresh(true);
            } else setTimeout(check, 500);
          };
          check();
        }, 600);
      }));

      $("[data-delay]").forEach((el) => el.addEventListener("click", () => {
        const max = s.attributes.delayed_start_max || 86400;
        const step = Math.max(1800, s.attributes.delayed_start_step || 0);
        this._delay = Math.min(max, Math.max(0, Math.round((this._delay + Number(el.dataset.delay) * step) / step) * step));
        this._refresh(true);
      }));

      $("[data-toggle]").forEach((el) => el.addEventListener("click", () => {
        const eid = el.dataset.toggle;
        const next = this._entityState(hass, eid) === "on" ? "off" : "on";
        this._setOpt(`e:${eid}`, next, (h) => h.states[eid]?.state === next);
        this._refresh(true);
        this._act([`e:${eid}`], () => this._svc(hass, "switch", next === "on" ? "turn_on" : "turn_off", { entity_id: eid }));
      }));
      $("[data-select]").forEach((el) => el.addEventListener("change", () => {
        const eid = el.dataset.select, option = el.value;
        this._setOpt(`e:${eid}`, option, (h) => h.states[eid]?.state === option);
        this._act([`e:${eid}`], () => this._svc(hass, "select", "select_option", { entity_id: eid, option }));
      }));
      $("[data-num]").forEach((el) => el.addEventListener("click", () => {
        const eid = el.dataset.num;
        const o = hass.states[eid];
        const cur = Number(this._entityState(hass, eid));
        let step = Number(o.attributes.step) || 1;
        if (isDuration(o)) step = Math.max(step, fromSeconds(o, 300)); // 5 minutes
        const next = Math.round((cur + Number(el.dataset.d) * step) / step) * step;
        this._commitNumber(hass, eid, next);
      }));

      // Tap a duration to type it.
      $("[data-edit]").forEach((el) => el.addEventListener("click", () => {
        this._editing = el.dataset.edit;
        this._refresh(true);
      }));
      $("input.dur-in").forEach((el) => {
        let done = false;
        const commit = (save) => {
          if (done) return; done = true;
          const target = el.dataset.durInput;
          this._editing = undefined;
          if (save) {
            if (target === "__delay") {
              const minutes = parseMinutes(el.value);
              if (minutes != null) this._delay = Math.min(s.attributes.delayed_start_max || 86400, minutes * 60);
            } else {
              const o = hass.states[target];
              if (o && isDuration(o)) {
                const minutes = parseMinutes(el.value);
                if (minutes != null) { this._commitNumber(hass, target, fromSeconds(o, minutes * 60)); return; }
              } else if (o && el.value.trim() !== "" && !Number.isNaN(Number(el.value))) {
                this._commitNumber(hass, target, Number(el.value)); return;
              }
            }
          }
          this._refresh(true);
        };
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter") commit(true);
          if (e.key === "Escape") { e.stopPropagation(); commit(false); }
        });
        el.addEventListener("blur", () => commit(true));
      });
    }
  }
  customElements.define("appliance-more-info-dialog", ApplianceDialog);

  const openDialog = (entityId, colour) => {
    document.querySelector("appliance-more-info-dialog")?.close();
    document.createElement("appliance-more-info-dialog").open(entityId, colour);
  };
  // The colour of the tile that was tapped, so the dialog matches it.
  const tileColour = (ev) => {
    const card = ev.composedPath?.().find((el) => el?.localName === "hui-tile-card");
    const c = card?._config?.color;
    return c ? cssColor(c) : undefined;
  };
  window.applianceOpenDialog = openDialog;

  // Replace Home Assistant's more-info for appliance.* entities. Settings and
  // other views, and the links in our own dialog, still go to the original.
  window.addEventListener("hass-more-info", (ev) => {
    const entityId = ev.detail?.entityId;
    if (!entityId || !entityId.startsWith("appliance.") || ev.detail.view || bypass === entityId) return;
    if (!getHass()?.states[entityId]) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    openDialog(entityId, tileColour(ev));
  }, true);

  // Tile cards: Home Assistant only colours the icon for domains it knows, and
  // treats every state but "off" as active. Colour appliance tiles ourselves:
  // the type's colour (or the card's own `color:`) while a program runs, grey
  // otherwise. A thin line along the bottom shows how far the program is, and the
  // second line of text says when it's ready. If the tile card changes, this
  // quietly does nothing.
  const NAMED = ["primary", "accent", "red", "pink", "purple", "deep-purple", "indigo", "blue", "light-blue", "cyan",
    "teal", "green", "light-green", "lime", "yellow", "amber", "orange", "deep-orange", "brown", "light-grey", "grey",
    "dark-grey", "blue-grey", "black", "white", "disabled"];
  const cssColor = (c) => (NAMED.includes(c) ? `var(--${c}-color)` : c);
  const drawLine = (card, haCard, s) => {
    let line = haCard.querySelector(":scope > .appliance-line");
    const pct = isActive(s) && has(s, F.PROGRESS) ? progressPct(s) : null;
    // The progress feature already shows it, and bigger.
    const feature = (card._config.features || []).some((f) => f?.type === "custom:appliance-progress");
    if (pct == null || feature) { line?.remove(); return; }
    if (!line) {
      line = document.createElement("div");
      line.className = "appliance-line";
      line.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
      line.innerHTML = `<div style="position:absolute;left:0;bottom:0;height:3px;background:var(--tile-color);transition:width 1s linear"></div>`;
      haCard.append(line);
    }
    // Follow the card's rounded corners. `inherit` doesn't: a slotted element inherits from the slot.
    line.style.borderRadius = getComputedStyle(haCard).borderRadius;
    line.firstElementChild.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  };
  // What the second line of a tile says on top of (or instead of) the state.
  const tileStatus = (hass, s) => {
    if (!["running", "paused", "action_required"].includes(s?.state) || !has(s, F.PROGRESS)) return null;
    const pct = progressPct(s);
    const progress = pct != null ? `${pct}%` : "";
    // Paused or waiting for you: the state matters, and the finish time no longer holds.
    const finish = s.state === "running" && s.attributes.finish_time ? new Date(s.attributes.finish_time) : null;
    if (finish && finish > Date.now()) {
      // The lit icon already says it's running, and a tile on a phone has no room for both.
      const text = [t(hass, "finish_short", { time: fmtTime(hass, finish) }), progress].filter(Boolean).join(" · ");
      return { text, replace: true };
    }
    return progress ? { text: ` · ${progress}`, replace: false } : null;
  };
  const drawStatus = (card, s) => {
    const display = card.shadowRoot.querySelector("state-display");
    if (!display) return;
    let el = display.parentNode.querySelector(":scope > .appliance-status");
    // Someone who chose the content of the tile gets just that, and the progress feature already shows this.
    const own = card._config.state_content
      || (card._config.features || []).some((f) => f?.type === "custom:appliance-progress");
    const status = own ? null : tileStatus(card.hass, s);
    display.style.display = status?.replace ? "none" : "";
    if (!status) { el?.remove(); return; }
    if (!el) {
      el = document.createElement("span");
      el.className = "appliance-status";
      display.after(el);
    }
    if (el.textContent !== status.text) el.textContent = status.text;
  };
  const colourTile = (card) => {
    const id = card._config?.entity;
    if (!id || !id.startsWith("appliance.")) return;
    const s = card.hass?.states?.[id];
    const haCard = card.shadowRoot?.querySelector("ha-card");
    if (!haCard) return;
    drawLine(card, haCard, s);
    drawStatus(card, s);
    if (!s || s.state === "unavailable") return;
    const lit = isActive(s) || s.state === "finished" || s.state === "error";
    const colour = s.state === "error"
      ? "var(--error-color)"
      : card._config.color ? cssColor(card._config.color) : accent();
    haCard.style.setProperty("--tile-color", lit ? colour : "var(--state-inactive-color)");
  };
  customElements.whenDefined("hui-tile-card").then(() => {
    const Tile = customElements.get("hui-tile-card");
    if (!Tile || Tile.prototype.__applianceColour) return;
    const original = Tile.prototype.updated;
    Tile.prototype.updated = function (changed) {
      if (original) original.call(this, changed);
      try { colourTile(this); } catch (_) { /* never break the tile */ }
    };
    Tile.prototype.__applianceColour = true;
  });

  // tap_action: { action: fire-dom-event, appliance_dialog: appliance.xyz }
  window.addEventListener("ll-custom", (ev) => {
    const entityId = ev.detail?.appliance_dialog;
    if (entityId) openDialog(entityId);
  });

  console.info(`%c APPLIANCE %c ${VERSION} `, "background:#03a9f4;color:#fff;border-radius:3px 0 0 3px", "background:#555;color:#fff;border-radius:0 3px 3px 0");
})();
