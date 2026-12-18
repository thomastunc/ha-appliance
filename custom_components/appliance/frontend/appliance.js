/*
 * Appliance frontend: tile card features and a more-info dialog for appliance.* entities.
 * Served and loaded by the appliance integration itself; no dashboard resource needed.
 * Plain web components, no build step.
 */
(() => {
  if (window.__applianceFrontendLoaded) return;
  window.__applianceFrontendLoaded = true;

  const VERSION = "0.1.0";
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
      allowed: "Allowed", not_allowed: "Off on the appliance", finish: "Ready at", elapsed: "Elapsed",
      remaining: "Remaining", left: "left", entities: "Linked entities", settings: "Settings",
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
      allowed: "Toegestaan", not_allowed: "Uit op het apparaat", finish: "Klaar om", elapsed: "Verstreken",
      remaining: "Resterend", left: "nog", entities: "Gekoppelde entiteiten", settings: "Instellingen",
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
    cog: "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z",
    minus: "M19,13H5V11H19V13Z",
    plus: "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z",
    alert: "M13,14H11V10H13M13,18H11V16H13M1,21H23L12,2L1,21Z",
    chevron: "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z",
    check: "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z",
    dishwasher: "M7,2H17A2,2 0 0,1 19,4V20A2,2 0 0,1 17,22H7A2,2 0 0,1 5,20V4A2,2 0 0,1 7,2M7,4V8H17V4H7M8,5H10V7H8V5M7,10V20H17V10H7M12,11A4,4 0 0,1 16,15A4,4 0 0,1 12,19A4,4 0 0,1 8,15A4,4 0 0,1 12,11Z",
    stove: "M4,3H20A2,2 0 0,1 22,5V20A2,2 0 0,1 20,22H4A2,2 0 0,1 2,20V5A2,2 0 0,1 4,3M4,5V8H20V5H4M6,6H8V7H6V6M10,6H12V7H10V6M4,10V20H20V10H4M6,12H18V18H6V12Z",
    washer: "M14.83,11.17C16.39,12.73 16.39,15.27 14.83,16.83C13.27,18.39 10.73,18.39 9.17,16.83L14.83,11.17M6,2H18A2,2 0 0,1 20,4V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V4A2,2 0 0,1 6,2M7,4A1,1 0 0,0 6,5A1,1 0 0,0 7,6A1,1 0 0,0 8,5A1,1 0 0,0 7,4M10,4A1,1 0 0,0 9,5A1,1 0 0,0 10,6A1,1 0 0,0 11,5A1,1 0 0,0 10,4M12,8A6,6 0 0,0 6,14A6,6 0 0,0 12,20A6,6 0 0,0 18,14A6,6 0 0,0 12,8Z",
    appliance: "M16,7V3H14V7H10V3H8V7H8C7,7 6,8 6,9V14.5L9.5,18V21H14.5V18L18,14.5V9C18,8 17,7 16,7Z",
  };
  const icon = (name, size = 24) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="currentColor" d="${MDI[name] || MDI.appliance}"/></svg>`;
  const classIcon = (dc) =>
    ({ dishwasher: "dishwasher", oven: "stove", cooktop: "stove", washer: "washer", dryer: "washer", washer_dryer: "washer" })[dc] || "appliance";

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

  const accent = (dc) => (["oven", "cooktop", "hood"].includes(dc)
    ? "var(--appliance-oven-color, var(--orange-color, #ff9800))"
    : `var(--appliance-${dc || "other"}-color, var(--state-icon-active-color, var(--primary-color)))`);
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
    get css() { return `.row { display: flex; gap: 8px; padding: 0 12px 12px; } .row > * { flex: 1; }`; }
    render(hass, s) {
      const st = s.state;
      const b = [];
      if (st === "off" && has(s, F.TURN_ON_OFF)) b.push(["turn_on", "power", "primary"]);
      if (!isActive(s) && st !== "off" && has(s, F.START)) b.push(["start", "play", "primary"]);
      if (st === "running" && has(s, F.PAUSE)) b.push(["pause", "pause", ""]);
      if (st === "paused" && has(s, F.RESUME)) b.push(["resume", "play", "primary"]);
      if (isActive(s) && has(s, F.STOP)) b.push(["stop", "stop", ""]);
      if (!b.length) return "";
      const remoteOff = s.attributes.remote_start_allowed === false;
      return `<div class="row">${b.map(([svc, ic, cls]) =>
        `<button class="btn ${cls}" data-svc="${svc}" ${svc === "start" && remoteOff ? "disabled" : ""} title="${esc(svc === "start" && remoteOff ? t(hass, "remote_hint") : t(hass, svc))}">${icon(ic, 20)}<span>${esc(t(hass, svc))}</span></button>`
      ).join("")}</div>`;
    }
    bind(hass, s) {
      this.shadowRoot.querySelectorAll("button[data-svc]").forEach((btn) =>
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          call(hass, "appliance", btn.dataset.svc, { entity_id: s.entity_id });
        }));
    }
  }

  // Program dropdown
  class ApplianceProgramFeature extends ApplianceFeatureBase {
    static featureType = "appliance-program";
    get css() { return `.row { display: flex; padding: 0 12px 12px; } select { flex: 1; width: 100%; }`; }
    render(hass, s) {
      const list = s.attributes.program_list || [];
      const current = s.attributes.program;
      const opt = (p) => `<option value="${esc(p)}" ${p === current ? "selected" : ""}>${esc(programLabel(hass, s, p))}</option>`;
      const groups = list.length > MANY_PROGRAMS ? groupPrograms(list) : [["", list]];
      const opts = groups.map(([g, items]) => g
        ? `<optgroup label="${esc(t(hass, g))}">${items.map(opt).join("")}</optgroup>`
        : items.map(opt).join(""));
      if (current && !list.includes(current)) opts.unshift(opt(current));
      if (!current) opts.unshift(`<option value="" selected disabled>${esc(t(hass, "program"))}</option>`);
      return `<div class="row"><select ${isActive(s) ? "disabled" : ""} aria-label="${esc(t(hass, "program"))}">${opts.join("")}</select></div>`;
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
      return `<div class="wrap"><div class="bar"><div class="fill" style="width:${pct ?? 0}%"></div>
        <div class="label"><span>${esc(left)}${pct != null && s.state !== "finished" ? ` · ${pct}%` : ""}</span><span>${finish && s.state !== "finished" ? esc(`${t(hass, "finish")} ${finish}`) : ""}</span></div></div></div>`;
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
      if (a.target_temperature == null) return "";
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
          const step = a.target_temp_step || 5;
          const base = this._pending ?? a.target_temperature;
          this._pending = Math.min(a.max_temp ?? 300, Math.max(a.min_temp ?? 0, base + Number(btn.dataset.d) * step));
          this._sig = ""; this._update();
          clearTimeout(this._debounce);
          this._debounce = setTimeout(() => {
            const value = this._pending; this._pending = undefined;
            call(hass, "appliance", "set_temperature", { entity_id: s.entity_id, temperature: value });
          }, 700);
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
    :host { position: fixed; inset: 0; z-index: 9; display: flex; align-items: center; justify-content: center;
            font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif)); }
    .scrim { position: absolute; inset: 0; background: var(--mdc-dialog-scrim-color, rgba(0,0,0,.32)); animation: fade .15s; }
    .dlg { position: relative; width: min(460px, calc(100vw - 32px)); max-height: calc(100vh - 48px); overflow: auto;
           background: var(--ha-dialog-surface-background, var(--card-background-color, var(--ha-card-background, #fff)));
           color: var(--primary-text-color); border-radius: var(--ha-dialog-border-radius, 24px);
           box-shadow: 0 8px 32px rgba(0,0,0,.28); animation: pop .18s ease-out; }
    @media (max-width: 600px) { .dlg { width: 100vw; max-height: 100vh; height: 100vh; border-radius: 0; } }
    @keyframes fade { from { opacity: 0 } } @keyframes pop { from { opacity: 0; transform: scale(.96) } }
    header { display: flex; align-items: center; gap: 12px; padding: 16px 12px 8px 20px; }
    header .ic { color: var(--ap-color); display: flex; }
    header .ic ha-state-icon { --mdc-icon-size: 28px; }
    header .tt { flex: 1; min-width: 0; }
    header h2 { margin: 0; font-size: 20px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    header p { margin: 2px 0 0; color: var(--secondary-text-color); font-size: 14px; }
    .hb { background: none; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); }
    .hb:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
    .body { padding: 8px 20px 20px; display: flex; flex-direction: column; gap: 20px; }
    .hero { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 0 4px; }
    .ring { position: relative; width: 200px; height: 200px; }
    .ring svg { position: absolute; inset: 0; transform: rotate(-90deg); }
    .ring .c { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
    .big { font-size: 40px; font-weight: 400; line-height: 1.1; }
    .sub { font-size: 14px; color: var(--secondary-text-color); }
    .alert { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px;
             background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent); font-size: 14px; }
    .alert svg { color: var(--warning-color, #ffa600); flex: none; }
    h3 { margin: 0 0 8px; font-size: 14px; font-weight: 500; color: var(--secondary-text-color); }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { height: 36px; padding: 0 14px; border-radius: 18px; font-size: 14px;
            background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
    .chip.on { background: var(--ap-color); color: var(--text-primary-color, #fff); }
    .chip:not(:disabled):not(.on):hover { background: color-mix(in srgb, var(--ap-color) 22%, transparent); }
    .picker { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
              height: 52px; padding: 0 12px 0 16px; border-radius: 14px; font-size: 16px; text-align: left;
              background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
    .picker:not(:disabled):hover { background: color-mix(in srgb, var(--ap-color) 16%, transparent); }
    .picker svg { color: var(--secondary-text-color); transition: transform .15s; flex: none; }
    .picker.open svg { transform: rotate(180deg); }
    .picker .pl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picker .muted { color: var(--secondary-text-color); }
    .plist { margin-top: 8px; display: flex; flex-direction: column; border-radius: 14px; overflow: hidden;
             background: color-mix(in srgb, var(--primary-text-color) 4%, transparent); padding: 4px 0; }
    .plist .grp { padding: 10px 16px 4px; margin: 0; }
    .opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;
           min-height: 48px; padding: 0 16px; background: none; font-size: 15px; text-align: left; }
    .opt:hover { background: color-mix(in srgb, var(--ap-color) 12%, transparent); }
    .opt.on { color: var(--ap-color); font-weight: 500; }
    .opt svg { flex: none; }
    .picker:disabled { opacity: 1; cursor: default; }
    .grp { font-size: 12px; font-weight: 500; letter-spacing: .04em; text-transform: uppercase;
           color: var(--secondary-text-color); margin: 6px 0 2px; }
    .note { font-size: 13px; color: var(--secondary-text-color); margin-top: 6px; }
    .actions { display: flex; gap: 8px; } .actions .btn { flex: 1; height: 48px; font-size: 15px; }
    .stepper { display: flex; align-items: center; gap: 8px; }
    .stepper .v { flex: 1; text-align: center; font-size: 18px; font-weight: 500; }
    .rows { display: flex; flex-direction: column; }
    .r { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px;
         border-bottom: 1px solid var(--divider-color, rgba(0,0,0,.12)); font-size: 14px; }
    .r:last-child { border-bottom: none; }
    .r .k { color: var(--primary-text-color); } .r .val { color: var(--secondary-text-color); text-align: right; }
    .r select { height: 36px; }
    .sw { position: relative; width: 40px; height: 22px; border-radius: 11px; background: var(--switch-unchecked-track-color, #9e9e9e); flex: none; transition: background .15s; }
    .sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .15s; }
    .sw.on { background: var(--ap-color); } .sw.on::after { left: 21px; }
    details summary { cursor: pointer; font-size: 14px; color: var(--secondary-text-color); list-style: none; display: flex; align-items: center; gap: 4px; }
    details summary svg { transition: transform .15s; } details[open] summary svg { transform: rotate(180deg); }
    .link { background: none; color: var(--primary-color); padding: 0; font-size: 14px; text-align: left; }
  `;

  let bypass = null;
  const openRealMoreInfo = (entityId, view) => {
    bypass = entityId;
    rootEl()?.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId, ...(view ? { view } : {}) }, bubbles: true, composed: true }));
    setTimeout(() => { bypass = null; }, 0);
  };

  class ApplianceDialog extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._sig = "";
      this._delay = 0;
      this._onKey = (e) => { if (e.key === "Escape") this.close(); };
    }
    open(entityId) {
      this.entityId = entityId;
      this._delay = 0;
      document.body.appendChild(this);
      document.addEventListener("keydown", this._onKey);
      this._timer = setInterval(() => this._refresh(), 1000);
      this._refresh(true);
    }
    close() {
      clearInterval(this._timer);
      document.removeEventListener("keydown", this._onKey);
      this.remove();
    }
    _tracked(hass, s) {
      const a = s.attributes;
      const ids = [...Object.values(a.entities || {}), ...(a.program_options || []), ...(a.alerts || [])];
      return ids.map((id) => hass.states[id]?.last_updated).join("|");
    }
    _refresh(force = false) {
      const hass = getHass();
      const s = hass?.states[this.entityId];
      if (!s) { this.close(); return; }
      const sig = JSON.stringify([s.last_updated, s.state, this._tracked(hass, s), this._delay, this._pendingTemp, this._programsOpen, lang(hass)]);
      if (force || sig !== this._sig) {
        this._sig = sig;
        const scroll = this.shadowRoot.querySelector(".dlg")?.scrollTop || 0;
        this.shadowRoot.innerHTML = `<style>${DIALOG_CSS}</style>${this.render(hass, s)}`;
        this.shadowRoot.querySelector(".dlg").scrollTop = scroll;
        const si = this.shadowRoot.querySelector("ha-state-icon");
        if (si) { si.hass = hass; si.stateObj = s; }
        this.bind(hass, s);
      } else {
        this._tick(hass, s);
      }
    }
    _tick(hass, s) {
      const el = this.shadowRoot.querySelector("[data-live=remaining]");
      if (el) el.textContent = fmtDuration(hass, remainingSeconds(s));
    }

    render(hass, s) {
      const a = s.attributes;
      const active = isActive(s);
      const program = a.program ? programLabel(hass, s, a.program) : "";
      const headIcon = customElements.get("ha-state-icon") ? `<ha-state-icon></ha-state-icon>` : icon(classIcon(a.device_class), 28);
      const sub = [stateLabel(hass, s), program].filter(Boolean).join(" · ");

      return `
        <div class="scrim" data-close></div>
        <div class="dlg" style="--ap-color:${accent(a.device_class)}" role="dialog" aria-modal="true" aria-label="${esc(a.friendly_name)}">
          <header>
            <span class="ic">${headIcon}</span>
            <div class="tt"><h2>${esc(a.friendly_name || s.entity_id)}</h2><p>${esc(sub)}</p></div>
            <button class="hb" data-settings title="${esc(t(hass, "settings"))}">${icon("cog", 22)}</button>
            <button class="hb" data-close title="${esc(t(hass, "close"))}">${icon("close", 22)}</button>
          </header>
          <div class="body">
            ${this._hero(hass, s)}
            ${(a.active_alerts || []).map((id) => `<div class="alert">${icon("alert", 20)}<span>${esc(entityName(hass, s, id))}</span></div>`).join("")}
            ${this._actions(hass, s)}
            ${has(s, F.SELECT_PROGRAM) ? this._programs(hass, s, active) : ""}
            ${has(s, F.TARGET_TEMPERATURE) && a.target_temperature != null ? this._temperature(hass, s) : ""}
            ${has(s, F.DELAYED_START) && !active && s.state !== "off" ? this._delayed(hass, s) : ""}
            ${(a.program_options || []).length ? this._options(hass, s) : ""}
            ${this._info(hass, s)}
            ${this._entities(hass, s)}
          </div>
        </div>`;
    }

    _hero(hass, s) {
      const a = s.attributes;
      const active = isActive(s) || s.state === "finished";
      if (active && has(s, F.PROGRESS)) {
        const pct = s.state === "finished" ? 100 : progressPct(s) ?? 0;
        const r = 88, c = 2 * Math.PI * r;
        const rem = remainingSeconds(s);
        const finish = a.finish_time ? fmtTime(hass, new Date(a.finish_time)) : null;
        const temp = a.current_temperature != null;
        const center = s.state === "finished"
          ? `<div class="big">✓</div><div class="sub">${esc(stateLabel(hass, s))}</div>`
          : temp
          ? `<div class="big">${Math.round(a.current_temperature)}${esc(unit(s))}</div>
             <div class="sub">${a.target_temperature != null ? esc(`→ ${Math.round(a.target_temperature)}${unit(s)}`) : ""}</div>
             <div class="sub">${esc(t(hass, "left"))} <span data-live="remaining">${esc(fmtDuration(hass, rem))}</span></div>`
          : `<div class="big" data-live="remaining">${esc(fmtDuration(hass, rem))}</div>
             <div class="sub">${finish ? esc(`${t(hass, "finish")} ${finish}`) : esc(stateLabel(hass, s))}</div>
             <div class="sub">${pct}%</div>`;
        return `<div class="hero"><div class="ring">
          <svg viewBox="0 0 200 200" width="200" height="200">
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="color-mix(in srgb, var(--ap-color) 18%, transparent)" stroke-width="12"/>
            <circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--ap-color)" stroke-width="12" stroke-linecap="round"
              stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" style="transition: stroke-dashoffset .6s"/>
          </svg><div class="c">${center}</div></div></div>`;
      }
      if (a.current_temperature != null) {
        const target = a.target_temperature != null ? `${t(hass, "target")} ${Math.round(a.target_temperature)}${unit(s)}` : stateLabel(hass, s);
        return `<div class="hero"><div class="big">${Math.round(a.current_temperature)}${esc(unit(s))}</div><div class="sub">${esc(target)}</div></div>`;
      }
      return "";
    }

    _actions(hass, s) {
      const st = s.state;
      const b = [];
      if (st === "off" && has(s, F.TURN_ON_OFF)) b.push(["turn_on", "power", "primary", t(hass, "turn_on")]);
      if (!isActive(s) && st !== "off" && has(s, F.START)) {
        const label = this._delay > 0 ? t(hass, "start_at", { time: fmtTime(hass, new Date(Date.now() + this._delay * 1000)) }) : t(hass, "start");
        b.push(["start", "play", "primary", label]);
      }
      if (st === "running" && has(s, F.PAUSE)) b.push(["pause", "pause", "", t(hass, "pause")]);
      if (st === "paused" && has(s, F.RESUME)) b.push(["resume", "play", "primary", t(hass, "resume")]);
      if (isActive(s) && has(s, F.STOP)) b.push(["stop", "stop", "", t(hass, "stop")]);
      if (!isActive(s) && st !== "off" && has(s, F.TURN_ON_OFF)) b.push(["turn_off", "power", "", t(hass, "turn_off")]);
      if (!b.length) return "";
      const remoteOff = s.attributes.remote_start_allowed === false && b.some(([x]) => x === "start");
      // Starting through the program select (Home Connect) needs a program first.
      const needsProgram = !s.attributes.program && !(s.attributes.entities || {}).start;
      const startOff = remoteOff || needsProgram;
      return `<div><div class="actions">${b.map(([svc, ic, cls, label]) =>
        `<button class="btn ${cls}" data-svc="${svc}" ${svc === "start" && startOff ? "disabled" : ""}>${icon(ic, 20)}<span>${esc(label)}</span></button>`).join("")}</div>
        ${remoteOff ? `<div class="note">${esc(t(hass, "remote_hint"))}</div>` : ""}</div>`;
    }

    _programs(hass, s, active) {
      const list = s.attributes.program_list || [];
      if (!list.length) return "";
      const current = s.attributes.program;
      const open = this._programsOpen && !active;
      const label = current ? programLabel(hass, s, current) : t(hass, "choose_program");

      // One row that says what's selected or running; the list only when asked for.
      let listHtml = "";
      if (open) {
        const row = (p) => `<button class="opt ${p === current ? "on" : ""}" data-program="${esc(p)}">
            <span>${esc(programLabel(hass, s, p))}</span>${p === current ? icon("check", 20) : ""}</button>`;
        const recent = list.length > MANY_PROGRAMS
          ? getRecent(s.entity_id).filter((p) => list.includes(p)).slice(0, 3)
          : [];
        const groups = list.length > MANY_PROGRAMS ? groupPrograms(list) : [["", list]];
        listHtml = `<div class="plist">
          ${recent.length ? `<div class="grp">${esc(t(hass, "recent"))}</div>${recent.map(row).join("")}` : ""}
          ${groups.map(([g, items]) => `${g ? `<div class="grp">${esc(t(hass, g))}</div>` : ""}${items.map(row).join("")}`).join("")}
        </div>`;
      }
      return `<section><h3>${esc(t(hass, "program"))}</h3>
        <button class="picker ${open ? "open" : ""}" data-picker ${active ? "disabled" : ""}
          title="${active ? esc(t(hass, "program_locked")) : ""}">
          <span class="pl ${current ? "" : "muted"}">${esc(label)}</span>${active ? "" : icon("chevron", 22)}
        </button>${listHtml}</section>`;
    }

    _temperature(hass, s) {
      const a = s.attributes;
      const v = Math.round(this._pendingTemp ?? a.target_temperature);
      return `<section><h3>${esc(t(hass, "temperature"))}</h3><div class="stepper">
        <button class="btn icon" data-temp="-1">${icon("minus", 20)}</button>
        <div class="v">${v}${esc(unit(s))}</div>
        <button class="btn icon" data-temp="1">${icon("plus", 20)}</button></div></section>`;
    }

    _delayed(hass, s) {
      const label = this._delay > 0 ? fmtDuration(hass, this._delay) : t(hass, "now");
      return `<section><h3>${esc(t(hass, "delayed_start"))}</h3><div class="stepper">
        <button class="btn icon" data-delay="-1" ${this._delay <= 0 ? "disabled" : ""}>${icon("minus", 20)}</button>
        <div class="v">${esc(label)}</div>
        <button class="btn icon" data-delay="1">${icon("plus", 20)}</button></div></section>`;
    }

    _options(hass, s) {
      const rows = (s.attributes.program_options || []).map((id) => {
        const o = hass.states[id];
        if (!o || o.state === "unavailable") return "";
        const name = esc(entityName(hass, s, id));
        const domain = id.split(".")[0];
        if (domain === "switch") {
          return `<div class="r" data-toggle="${esc(id)}" style="cursor:pointer"><span class="k">${name}</span><span class="sw ${o.state === "on" ? "on" : ""}"></span></div>`;
        }
        if (domain === "select") {
          const opts = (o.attributes.options || []).map((x) =>
            `<option value="${esc(x)}" ${x === o.state ? "selected" : ""}>${esc(hass.formatEntityState ? hass.formatEntityState(o, x) : x)}</option>`).join("");
          return `<div class="r"><span class="k">${name}</span><select data-select="${esc(id)}">${opts}</select></div>`;
        }
        if (domain === "number") {
          const u = o.attributes.unit_of_measurement || "";
          return `<div class="r"><span class="k">${name}</span><span class="stepper">
            <button class="btn icon" data-num="${esc(id)}" data-d="-1" style="height:32px;width:32px">${icon("minus", 18)}</button>
            <span class="val" style="min-width:60px;text-align:center">${esc(o.state)} ${esc(u)}</span>
            <button class="btn icon" data-num="${esc(id)}" data-d="1" style="height:32px;width:32px">${icon("plus", 18)}</button></span></div>`;
        }
        return `<div class="r"><span class="k">${name}</span><span class="val">${esc(stateLabel(hass, o))}</span></div>`;
      }).filter(Boolean);
      if (!rows.length) return "";
      return `<section><h3>${esc(t(hass, "options"))}</h3><div class="rows">${rows.join("")}</div></section>`;
    }

    _info(hass, s) {
      const a = s.attributes;
      const rows = [];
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
      const ids = [...new Set([...Object.values(a.entities || {}), ...(a.program_options || []), ...(a.alerts || [])])];
      if (!ids.length) return "";
      return `<details><summary>${esc(t(hass, "entities"))} (${ids.length}) ${icon("chevron", 18)}</summary><div class="rows">${ids.map((id) =>
        `<div class="r"><button class="link" data-more="${esc(id)}">${esc(entityName(hass, s, id))}</button><span class="val">${esc(hass.states[id] ? stateLabel(hass, hass.states[id]) : "—")}</span></div>`).join("")}</div></details>`;
    }

    bind(hass, s) {
      const $ = (sel) => this.shadowRoot.querySelectorAll(sel);
      const id = s.entity_id;
      $("[data-close]").forEach((el) => el.addEventListener("click", () => this.close()));
      $("[data-settings]").forEach((el) => el.addEventListener("click", () => { this.close(); openRealMoreInfo(id, "settings"); }));
      $("[data-more]").forEach((el) => el.addEventListener("click", () => { this.close(); openRealMoreInfo(el.dataset.more); }));
      $("[data-svc]").forEach((el) => el.addEventListener("click", () => {
        const data = { entity_id: id };
        if (el.dataset.svc === "start" && this._delay > 0) data.delay = { seconds: this._delay };
        call(hass, "appliance", el.dataset.svc, data);
        this._delay = 0;
      }));
      $("[data-picker]").forEach((el) => el.addEventListener("click", () => {
        this._programsOpen = !this._programsOpen;
        this._refresh(true);
      }));
      $("[data-program]").forEach((el) => el.addEventListener("click", () => {
        this._programsOpen = false;
        pushRecent(id, el.dataset.program);
        call(hass, "appliance", "select_program", { entity_id: id, program: el.dataset.program });
        this._refresh(true);
      }));
      $("[data-temp]").forEach((el) => el.addEventListener("click", () => {
        const a = s.attributes;
        const base = this._pendingTemp ?? a.target_temperature;
        this._pendingTemp = Math.min(a.max_temp ?? 300, Math.max(a.min_temp ?? 0, base + Number(el.dataset.temp) * (a.target_temp_step || 5)));
        this._refresh(true);
        clearTimeout(this._tempDebounce);
        this._tempDebounce = setTimeout(async () => {
          const value = this._pendingTemp;
          await call(hass, "appliance", "set_temperature", { entity_id: id, temperature: value });
          this._pendingTemp = undefined;
        }, 700);
      }));
      $("[data-delay]").forEach((el) => el.addEventListener("click", () => {
        const max = s.attributes.delayed_start_max || 86400;
        const step = Math.max(1800, s.attributes.delayed_start_step || 0);
        this._delay = Math.min(max, Math.max(0, this._delay + Number(el.dataset.delay) * step));
        this._refresh(true);
      }));
      $("[data-toggle]").forEach((el) => el.addEventListener("click", () =>
        call(hass, "switch", "toggle", { entity_id: el.dataset.toggle })));
      $("[data-select]").forEach((el) => el.addEventListener("change", () =>
        call(hass, "select", "select_option", { entity_id: el.dataset.select, option: el.value })));
      $("[data-num]").forEach((el) => el.addEventListener("click", () => {
        const o = hass.states[el.dataset.num];
        const step = o.attributes.step || 1;
        const v = Math.min(o.attributes.max ?? Infinity, Math.max(o.attributes.min ?? -Infinity, Number(o.state) + Number(el.dataset.d) * step));
        call(hass, "number", "set_value", { entity_id: el.dataset.num, value: v });
      }));
    }
  }
  customElements.define("appliance-more-info-dialog", ApplianceDialog);

  const openDialog = (entityId) => {
    document.querySelector("appliance-more-info-dialog")?.close();
    document.createElement("appliance-more-info-dialog").open(entityId);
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
    openDialog(entityId);
  }, true);

  // tap_action: { action: fire-dom-event, appliance_dialog: appliance.xyz }
  window.addEventListener("ll-custom", (ev) => {
    const entityId = ev.detail?.appliance_dialog;
    if (entityId) openDialog(entityId);
  });

  console.info(`%c APPLIANCE %c ${VERSION} `, "background:#03a9f4;color:#fff;border-radius:3px 0 0 3px", "background:#555;color:#fff;border-radius:0 3px 3px 0");
})();
