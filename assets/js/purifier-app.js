(function () {
  "use strict";

  const OFFLINE_THRESHOLD_SEC = 900; // 15 minutes (3 missed 5-min heartbeats)
  const PRE_LIMIT_L = 3500;
  const SEDIMENT_LIMIT_L = 6000;
  const PRECARBON_LIMIT_L = 6000;
  const POSTCARBON_LIMIT_L = 6500;
  const UF_LIMIT_L = 6500;
  const UV_LIMIT_L = 7000;

  const cfg = window.PURELEE_SUPABASE_CONFIG || {};
  function validConfig() {
    if (typeof cfg.url !== "string" || typeof cfg.anonKey !== "string") return false;
    try {
      const url = new URL(cfg.url);
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
          url.pathname !== "/" || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)) return false;
      if (/^sb_publishable_[\w-]{20,}$/.test(cfg.anonKey)) return true;
      const parts = cfg.anonKey.split(".");
      if (parts.length !== 3 || !parts.every(part => /^[\w-]+$/.test(part))) return false;
      const claims = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
      return claims.role === "anon" && claims.ref === url.hostname.split(".")[0];
    } catch {
      return false;
    }
  }

  const els = {
    configWarning: document.getElementById("configWarning"),
    authSection: document.getElementById("authSection"),
    tabSignIn: document.getElementById("tabSignIn"),
    tabSignUp: document.getElementById("tabSignUp"),
    fullNameGroup: document.getElementById("fullNameGroup"),
    authFullName: document.getElementById("authFullName"),
    authEmail: document.getElementById("authEmail"),
    authPassword: document.getElementById("authPassword"),
    authForm: document.getElementById("authForm"),
    authSubmitBtn: document.getElementById("authSubmitBtn"),
    authMsg: document.getElementById("authMsg"),
    dashboardSection: document.getElementById("dashboardSection"),
    userEmailLabel: document.getElementById("userEmailLabel"),
    realtime: document.querySelector("[data-realtime]"),
    deviceStatus: document.querySelector("[data-device-status]"),
    refresh: document.querySelector("[data-refresh]"),
    deviceSelectWrap: document.getElementById("deviceSelectWrap"),
    deviceSelect: document.getElementById("deviceSelect"),
    openClaimBtn: document.getElementById("openClaimBtn"),
    emptyAddBtn: document.getElementById("emptyAddBtn"),
    signOutBtn: document.getElementById("signOutBtn"),
    emptyDeviceState: document.getElementById("emptyDeviceState"),
    deviceContent: document.getElementById("deviceContent"),
    devTitle: document.getElementById("devTitle"),
    devIdLabel: document.getElementById("devIdLabel"),
    devFwLabel: document.getElementById("devFwLabel"),
    devLastSeen: document.getElementById("devLastSeen"),
    connBadge: document.getElementById("connBadge"),
    heroOnlineBadge: document.getElementById("heroOnlineBadge"),
    alertsContainer: document.getElementById("alertsContainer"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiToday: document.getElementById("kpiToday"),
    kpiWeek: document.getElementById("kpiWeek"),
    kpiMonth: document.getElementById("kpiMonth"),
    kpiFlow: document.getElementById("kpiFlow"),
    tdsValue: document.getElementById("tdsValue"),
    tdsStatusText: document.getElementById("tdsStatusText"),
    tdsRecoveryText: document.getElementById("tdsRecoveryText"),
    pumpStatusValue: document.getElementById("pumpStatusValue"),
    pumpStatusDesc: document.getElementById("pumpStatusDesc"),
    filterStatus: document.getElementById("filterStatus"),
    prePct: document.getElementById("prePct"),
    preRem: document.getElementById("preRem"),
    preBar: document.getElementById("preBar"),
    preNote: document.getElementById("preNote"),
    sedPct: document.getElementById("sedPct"),
    sedRem: document.getElementById("sedRem"),
    sedBar: document.getElementById("sedBar"),
    sedNote: document.getElementById("sedNote"),
    preCarbPct: document.getElementById("preCarbPct"),
    preCarbRem: document.getElementById("preCarbRem"),
    preCarbBar: document.getElementById("preCarbBar"),
    preCarbNote: document.getElementById("preCarbNote"),
    postCarbPct: document.getElementById("postCarbPct"),
    postCarbRem: document.getElementById("postCarbRem"),
    postCarbBar: document.getElementById("postCarbBar"),
    postCarbNote: document.getElementById("postCarbNote"),
    ufPct: document.getElementById("ufPct"),
    ufRem: document.getElementById("ufRem"),
    ufBar: document.getElementById("ufBar"),
    ufNote: document.getElementById("ufNote"),
    uvPct: document.getElementById("uvPct"),
    uvRem: document.getElementById("uvRem"),
    uvBar: document.getElementById("uvBar"),
    uvNote: document.getElementById("uvNote"),
    eventsList: document.getElementById("eventsList"),
    claimModal: document.getElementById("claimModal"),
    closeClaimBtn: document.getElementById("closeClaimBtn"),
    claimForm: document.getElementById("claimForm"),
    claimDeviceId: document.getElementById("claimDeviceId"),
    claimCode: document.getElementById("claimCode"),
    claimNickname: document.getElementById("claimNickname"),
    claimSubmitBtn: document.getElementById("claimSubmitBtn"),
    claimMsg: document.getElementById("claimMsg"),
    scanQrBtn: document.getElementById("scanQrBtn"),
    qrScannerBox: document.getElementById("qrScannerBox"),
    qrVideo: document.getElementById("qrVideo"),
    stopScanBtn: document.getElementById("stopScanBtn"),
  };

  let supabaseClient = null;
  let authMode = "signin";
  let currentUser = null;
  let devices = [];
  let activeDeviceId = null;
  let latestTelemetry = null;
  let readingStatus = "";
  let dailyUsageRows = [];
  let historyRows = [];
  let activeView = null;
  let generation = 0;
  let sessionGeneration = 0;
  let pendingClaim = null;
  let scanGeneration = 0;
  let offlineTicker = null;
  let usageChartInstance = null;
  let tdsChartInstance = null;
  let qrStream = null;
  let qrTimer = null;

  function showEl(el, show) {
    if (!el) return;
    el.classList.toggle("sp-hidden", !show);
  }

  function showMessage(el, text, isError) {
    if (!el) return;
    el.textContent = text;
    el.className = "sp-msg " + (isError ? "sp-msg-error" : "sp-msg-success");
  }

  function clearMessage(el) {
    if (!el) return;
    el.textContent = "";
    el.className = "sp-msg sp-hidden";
  }

  function formatISTDate(dateObj, timeZone) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dateObj);
  }

  function formatDisplayTimestamp(isoString, timeZone) {
    if (!isoString) return "Never";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "Unknown";
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: timeZone || "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  }

  function getActiveDevice() {
    return devices.find((d) => d.device_id === activeDeviceId) || null;
  }

  function isDeviceOnline(telemetry) {
    if (!telemetry || !telemetry.last_seen_at) return false;
    const ageSec = (Date.now() - new Date(telemetry.last_seen_at).getTime()) / 1000;
    return ageSec <= OFFLINE_THRESHOLD_SEC;
  }

  function setAuthMode(mode) {
    authMode = mode;
    els.tabSignIn.classList.toggle("active", mode === "signin");
    els.tabSignUp.classList.toggle("active", mode === "signup");
    showEl(els.fullNameGroup, mode === "signup");
    els.authSubmitBtn.textContent = mode === "signup" ? "Create Account" : "Sign In";
    els.authPassword.setAttribute(
      "autocomplete",
      mode === "signup" ? "new-password" : "current-password"
    );
    els.tabSignIn.setAttribute("aria-pressed", String(mode === "signin"));
    els.tabSignUp.setAttribute("aria-pressed", String(mode === "signup"));
    els.authMsg.textContent = "";
  }

  function parseQueryParamsForClaim() {
    const params = new URLSearchParams(window.location.search);
    const dev = params.get("device") || params.get("device_id");
    const code = params.get("code") || params.get("claim_code");
    if (dev) els.claimDeviceId.value = dev.trim().toUpperCase();
    if (code) els.claimCode.value = code.trim().toUpperCase();
  }

  const tdsCard = els.tdsValue.closest("[data-tds-state]");
  const pumpCard = els.pumpStatusValue.closest("[data-pump-state]");
  const ledIndicator = document.getElementById("hwLedIndicator");
  const ledText = document.getElementById("hwLedText");

  function showHardwareState(tds, pump, led, label) {
    if (tdsCard) tdsCard.dataset.tdsState = tds;
    if (pumpCard) pumpCard.dataset.pumpState = pump;
    if (ledIndicator) ledIndicator.dataset.ledState = led;
    if (ledText) ledText.textContent = label;
  }

  function renderConnectionState() {
    const dev = getActiveDevice();
    if (!dev) {
      els.heroOnlineBadge.innerHTML = "";
      return;
    }

    if (!latestTelemetry) {
      els.devLastSeen.textContent = "—";
      els.connBadge.className = "sp-badge sp-badge-neutral";
      els.connBadge.textContent = readingStatus;
      els.heroOnlineBadge.replaceChildren();
      return;
    }

    const tz = dev.timezone || "Asia/Kolkata";
    const online = isDeviceOnline(latestTelemetry);
    if (readingStatus || !activeView?.live || !online) {
      els.devLastSeen.textContent = formatDisplayTimestamp(latestTelemetry.last_seen_at, tz);
      els.connBadge.className = activeView?.live && !readingStatus && !online
        ? "sp-badge sp-badge-offline"
        : "sp-badge sp-badge-neutral";
      els.connBadge.textContent = "Last known";
      els.heroOnlineBadge.replaceChildren();
      return;
    }

    els.devLastSeen.textContent = formatDisplayTimestamp(latestTelemetry.last_seen_at, tz);
    els.connBadge.className = "sp-badge sp-badge-online";
    const dot = document.createElement("span");
    dot.className = "sp-dot";
    els.connBadge.replaceChildren(dot, "Online");
    const heroBadge = document.createElement("span");
    heroBadge.className = "sp-badge sp-badge-online";
    heroBadge.append(dot.cloneNode(), (dev.device_name || dev.device_id) + " • Online");
    els.heroOnlineBadge.replaceChildren(heroBadge);
  }

  function createAlertElement(level, title, body) {
    const box = document.createElement("div");
    box.className =
      "sp-alert " +
      (level === "critical"
        ? "sp-alert-critical"
        : level === "warning"
        ? "sp-alert-warning"
        : "sp-alert-ok");

    const inner = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = title;
    const span = document.createElement("span");
    span.textContent = body;
    inner.appendChild(strong);
    inner.appendChild(span);
    box.appendChild(inner);
    return box;
  }

  function renderAlerts(t) {
    els.alertsContainer.innerHTML = "";
    let count = 0;

    if (t && (t.uv_expired || t.uv_due)) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "critical",
          "UV Filter Limit Reached (7,000 L) \u2014 Pump Stopped",
          "UV filter capacity has reached 7,000 L. Machine is locked (Red LED solid ON) until serviced by PURELEE."
        )
      );
    }

    if (t && (t.tds_fault || Number(t.tds_ppm || 0) > 500)) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "High TDS Warning (> 500 ppm) \u2014 Red LED Blinking \u2014 Pump Running",
          "Measured TDS exceeded 500 ppm. Red service LED is blinking while the purifier continues running; schedule a service check."
        )
      );
    }

    if (t && t.tds_sensor_fault) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "TDS Sensor Probe Warning \u2014 Red LED Blinking \u2014 Pump Running",
          "TDS probe voltage is outside valid bounds (0.015 V \u2013 2.60 V). Red LED is blinking; pump continues running."
        )
      );
    }

    if (t && t.pre_expired) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "Pre-Filter Replacement Due (3,500 L)",
          "Pre-filter has reached 3,500 L (Red LED blinking). Purifier continues running; schedule pre-filter replacement."
        )
      );
    }

    if (t && t.sediment_expired) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "Sediment Filter Replacement Due (6,000 L)",
          "Sediment filter has reached 6,000 L (Red LED blinking). Purifier continues running; schedule replacement."
        )
      );
    }

    if (t && t.pre_carbon_expired) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "Pre-Carbon Filter Replacement Due (6,000 L)",
          "Pre-Carbon filter has reached 6,000 L (Red LED blinking). Purifier continues running; schedule replacement."
        )
      );
    }

    if (t && t.post_carbon_expired) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "Post-Carbon Filter Replacement Due (6,500 L)",
          "Post-Carbon filter has reached 6,500 L (Red LED blinking). Purifier continues running; schedule replacement."
        )
      );
    }

    if (t && t.uf_expired) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "UF Membrane Replacement Due (6,500 L)",
          "UF membrane has reached 6,500 L (Red LED blinking). Purifier continues running; schedule replacement."
        )
      );
    }

    if (t && t.unexpected_flow) {
      count++;
      els.alertsContainer.appendChild(
        createAlertElement(
          "warning",
          "Unexpected Flow Detected",
          "Water flow was detected while the pump was commanded OFF (Red LED blinking). Contact PURELEE service if this persists."
        )
      );
    }

    if (count === 0) {
      els.alertsContainer.appendChild(
        createAlertElement(
          "ok",
          "All Systems Normal",
          "Water quality, all 6 filter stages, and pump operation are within normal operating limits."
        )
      );
    }
  }

  function updateFilterRow(remEl, pctEl, barEl, noteEl, remaining, limit, isExpired, expiredText) {
    const rem = Math.max(0, Number(remaining || 0));
    const pct = Math.max(0, Math.min(100, (rem / limit) * 100));
    const percent = pct > 0 && pct < 1 ? "<1%" : pct.toFixed(0) + "%";

    remEl.textContent = Math.round(rem).toLocaleString("en-IN") + " L";
    barEl.style.width = pct.toFixed(1) + "%";

    barEl.className = "sp-bar-fill";
    if (isExpired || pct <= 0) {
      barEl.classList.add("bar-bad");
      pctEl.textContent = "Due · " + percent;
      noteEl.textContent = expiredText;
    } else if (pct < 20) {
      barEl.classList.add("bar-warn");
      pctEl.textContent = "Low · " + percent;
      noteEl.textContent = "Low remaining life \u2014 plan service soon";
    } else {
      pctEl.textContent = percent + " left";
      noteEl.textContent = "Healthy filter capacity remaining";
    }
  }

  function renderConsumptionSummary() {
    if (!dailyUsageRows.length) {
      els.kpiToday.textContent = els.kpiWeek.textContent = els.kpiMonth.textContent = "—";
      return;
    }
    const dev = getActiveDevice();
    const tz = (dev && dev.timezone) || "Asia/Kolkata";

    const todayStr = formatISTDate(new Date(), tz);
    const d7 = new Date(Date.now() - 6 * 86400000);
    const d30 = new Date(Date.now() - 29 * 86400000);
    const weekStartStr = formatISTDate(d7, tz);
    const monthStartStr = formatISTDate(d30, tz);

    let todayL = 0;
    let weekL = 0;
    let monthL = 0;

    for (const row of dailyUsageRows) {
      const val = Number(row.litres_consumed || 0);
      if (row.usage_date === todayStr) todayL += val;
      if (row.usage_date >= weekStartStr && row.usage_date <= todayStr) weekL += val;
      if (row.usage_date >= monthStartStr && row.usage_date <= todayStr) monthL += val;
    }

    els.kpiToday.textContent = todayL.toFixed(1) + " L";
    els.kpiWeek.textContent = weekL.toFixed(1) + " L";
    els.kpiMonth.textContent = monthL.toFixed(1) + " L";
  }

  function renderTelemetry() {
    const dev = getActiveDevice();
    if (!dev) return;

    els.devTitle.textContent = dev.device_name || "PURELEE Smart Purifier";
    els.devIdLabel.textContent = dev.device_id;
    els.devFwLabel.textContent =
      (latestTelemetry && latestTelemetry.fw_version) || dev.fw_version || "--";

    renderConnectionState();
    if (!latestTelemetry) {
      clearReadings(readingStatus);
      return;
    }
    if (readingStatus || !activeView?.live || !isDeviceOnline(latestTelemetry)) {
      const stale = activeView?.live;
      clearReadings(
        readingStatus || (stale ? "No recent heartbeat. Showing last known readings."
          : "Showing last known readings until live updates resume."),
        readingStatus || (stale ? "No recent heartbeat. Filter readings paused."
          : "Filter readings paused until live updates resume.")
      );
      els.tdsValue.textContent = (latestTelemetry.tds_ppm ?? "—") + " ppm";
      els.kpiTotal.textContent = (latestTelemetry.total_litres ?? "—") + " L";
      return;
    }
    els.filterStatus.textContent = "";
    renderAlerts(latestTelemetry);

    const t = latestTelemetry;

    els.kpiTotal.textContent = Number(t.total_litres || 0).toFixed(1) + " L";
    els.kpiFlow.textContent = Number(t.flow_rate_lpm || 0).toFixed(2) + " L/min";

    // TDS card
    els.tdsValue.textContent = Number(t.tds_ppm || 0).toFixed(0) + " ppm";
    const highTdsWarn = Boolean(t.tds_fault) || (!t.tds_sensor_fault && Number(t.tds_ppm || 0) > 500);

    if (t.tds_sensor_fault) {
      els.tdsValue.className = "sp-status-val sp-status-warn";
      els.tdsStatusText.textContent = "TDS Sensor Warning (Red LED Blinking \u2014 Pump Running)";
      els.tdsRecoveryText.textContent = "Probe voltage outside 0.015 V \u2013 2.60 V bounds";
    } else if (highTdsWarn) {
      els.tdsValue.className = "sp-status-val sp-status-warn";
      els.tdsStatusText.textContent = "High TDS Warning (> 500 ppm) \u2014 Red LED Blinking \u2014 Pump Running";
      els.tdsRecoveryText.textContent = "Purifier remains operational; service check recommended";
    } else {
      els.tdsValue.className = "sp-status-val sp-status-good";
      els.tdsStatusText.textContent = "Within operating limit (<= 500 ppm)";
      els.tdsRecoveryText.textContent = "";
    }

    // Pump card
    const uvLocked = Boolean(t.uv_expired || t.uv_due);
    if (uvLocked) {
      els.pumpStatusValue.className = "sp-status-val sp-status-bad";
      els.pumpStatusValue.textContent = "UV Filter Lock Active";
      els.pumpStatusDesc.textContent = "Pump stopped at 7,000 L UV filter limit (Red LED solid ON)";
    } else if (t.startup_hold) {
      els.pumpStatusValue.className = "sp-status-val sp-status-warn";
      els.pumpStatusValue.textContent = "Boot Stabilizing";
      els.pumpStatusDesc.textContent = "3-second power-on stabilization check";
    } else if (t.pump_running) {
      els.pumpStatusValue.className = "sp-status-val sp-status-good";
      els.pumpStatusValue.textContent = "Pump Running";
      els.pumpStatusDesc.textContent = highTdsWarn
        ? "Running with High TDS Warning (Red LED blinking)"
        : "Normal purification enabled";
    } else {
      els.pumpStatusValue.className = "sp-status-val sp-status-warn";
      els.pumpStatusValue.textContent = "Pump Stopped";
      els.pumpStatusDesc.textContent = "Standby / service lock";
    }

    updateFilterRow(
      els.preRem,
      els.prePct,
      els.preBar,
      els.preNote,
      t.pre_remaining_l,
      PRE_LIMIT_L,
      t.pre_expired,
      "Pre-filter due (Red LED blinking \u2014 pump continues)"
    );

    updateFilterRow(
      els.sedRem,
      els.sedPct,
      els.sedBar,
      els.sedNote,
      t.sediment_rem_l ?? SEDIMENT_LIMIT_L,
      SEDIMENT_LIMIT_L,
      t.sediment_expired,
      "Sediment filter due (Red LED blinking \u2014 pump continues)"
    );

    updateFilterRow(
      els.preCarbRem,
      els.preCarbPct,
      els.preCarbBar,
      els.preCarbNote,
      t.pre_carbon_rem_l ?? PRECARBON_LIMIT_L,
      PRECARBON_LIMIT_L,
      t.pre_carbon_expired,
      "Pre-Carbon due (Red LED blinking \u2014 pump continues)"
    );

    updateFilterRow(
      els.postCarbRem,
      els.postCarbPct,
      els.postCarbBar,
      els.postCarbNote,
      t.post_carbon_rem_l ?? POSTCARBON_LIMIT_L,
      POSTCARBON_LIMIT_L,
      t.post_carbon_expired,
      "Post-Carbon due (Red LED blinking \u2014 pump continues)"
    );

    updateFilterRow(
      els.ufRem,
      els.ufPct,
      els.ufBar,
      els.ufNote,
      t.uf_rem_l ?? UF_LIMIT_L,
      UF_LIMIT_L,
      t.uf_expired,
      "UF Membrane due (Red LED blinking \u2014 pump continues)"
    );

    updateFilterRow(
      els.uvRem,
      els.uvPct,
      els.uvBar,
      els.uvNote,
      t.uv_remaining_l,
      UV_LIMIT_L,
      uvLocked,
      "UV Filter limit reached \u2014 machine locked (Red LED solid ON)"
    );

    const running = !uvLocked && !t.startup_hold && t.pump_running;
    const filterDue = t.pre_expired || (t.pre_remaining_l != null && els.preBar.classList.contains("bar-bad")) ||
      [els.sedBar, els.preCarbBar, els.postCarbBar, els.ufBar].some(bar => bar.classList.contains("bar-bad"));
    const tdsState = highTdsWarn || t.tds_sensor_fault ? "warn" : "good";
    const pumpState = running ? "running" : "stopped";
    if (uvLocked) {
      showHardwareState(tdsState, pumpState, "solid", "Red LED Solid ON (7,000 L UV Lock • Pump Stopped)");
    } else if (running && (highTdsWarn || filterDue)) {
      showHardwareState(tdsState, pumpState, "blink", "Red LED Blinking (Warning Active • Pump Running)");
    } else {
      const label = t.tds_sensor_fault || t.unexpected_flow ? "Service LED: Check purifier" :
        running ? "Service LED: Off (Normal Operation)" : "Service LED: Off";
      showHardwareState(tdsState, pumpState, "off", label);
    }
  }

  function chartGradient(topColor, bottomColor) {
    return ({ chart }) => {
      const area = chart.chartArea;
      if (!area) return bottomColor;
      const gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
      gradient.addColorStop(0, topColor);
      gradient.addColorStop(1, bottomColor);
      return gradient;
    };
  }

  function renderCharts() {
    for (const [name, rows] of [["usage", dailyUsageRows], ["tds", historyRows]]) {
      if (!rows.length) continue;
      const canvas = document.getElementById(name + "Chart");
      try {
        if (typeof window.Chart !== "function") throw new Error();
        showEl(canvas.parentElement, true);
        drawChart(name);
        chartStatus(name, "");
      } catch {
        window.Chart?.getChart?.(canvas)?.destroy();
        chartStatus(name, "Chart unavailable. Reload the portal to try again.");
      }
    }
  }

  function chartStatus(name, message) {
    const canvas = document.getElementById(name + "Chart");
    document.querySelector('[data-chart-status="' + name + '"]').textContent = message;
    showEl(canvas.parentElement, !message);
  }

  function drawChart(name) {

    const dev = getActiveDevice();
    const tz = (dev && dev.timezone) || "Asia/Kolkata";

    const tickFont = { family: "Inter, sans-serif", size: 11 };
    const ticks = { font: tickFont, color: "#475569", autoSkip: true, maxTicksLimit: 7, maxRotation: 0 };
    const grid = { color: "rgba(15, 23, 42, 0.07)" };
    const tooltip = {
      backgroundColor: "#061529",
      cornerRadius: 10,
      padding: 10,
      titleFont: { family: "'Plus Jakarta Sans', sans-serif" },
      bodyFont: tickFont
    };

    if (name === "usage") {
      // Build continuous last 14 IST dates
      const usageMap = new Map();
      for (const r of dailyUsageRows) {
        usageMap.set(r.usage_date, Number(r.litres_consumed || 0));
      }

      const dayLabels = [];
      const dayValues = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = formatISTDate(d, tz);
        dayLabels.push(key.slice(5)); // MM-DD
        dayValues.push(Number((usageMap.get(key) || 0).toFixed(2)));
      }

      const usageCtx = document.getElementById("usageChart").getContext("2d");
      if (usageChartInstance) usageChartInstance.destroy();
      usageChartInstance = new window.Chart(usageCtx, {
        type: "bar",
        data: {
          labels: dayLabels,
          datasets: [
            {
              label: "Litres Used",
              data: dayValues,
              backgroundColor: chartGradient("#00A8E8", "#0F3D8A"),
              borderRadius: 6,
              borderSkipped: false,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { ...tooltip, callbacks: { label: item => item.parsed.y.toFixed(1) + " L" } }
          },
          scales: {
            x: { ticks, grid: { display: false } },
            y: { ticks, grid, beginAtZero: true, title: { display: true, text: "Litres", font: tickFont } },
          },
        },
      });
      return;
    }

    // TDS & Flow Trend
    const sortedHist = [...historyRows].sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    );
    const histLabels = sortedHist.map((r) =>
      new Intl.DateTimeFormat("en-IN", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(r.recorded_at))
    );
    const tdsSeries = sortedHist.map((r) => Number(r.tds_ppm || 0));
    const flowSeries = sortedHist.map((r) => Number(r.flow_rate_lpm || 0));

    const tdsCtx = document.getElementById("tdsChart").getContext("2d");
    if (tdsChartInstance) tdsChartInstance.destroy();
    tdsChartInstance = new window.Chart(tdsCtx, {
      type: "line",
      data: {
        labels: histLabels,
        datasets: [
          {
            label: "TDS (ppm)",
            data: tdsSeries,
            borderColor: "#00A8E8",
            backgroundColor: chartGradient("rgba(0,168,232,.25)", "rgba(0,168,232,.02)"),
            fill: true,
            tension: 0.35,
            yAxisID: "y",
          },
          {
            label: "Flow (L/min)",
            data: flowSeries,
            borderColor: "#22C55E",
            backgroundColor: "rgba(34,197,94,.12)",
            tension: 0.35,
            yAxisID: "y1",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          tooltip,
          legend: { labels: { font: tickFont, usePointStyle: true, boxWidth: 8 } }
        },
        elements: { point: { radius: 2, hoverRadius: 5 }, line: { borderWidth: 2 } },
        scales: {
          x: { ticks: { ...ticks, autoSkipPadding: 16 }, grid: { display: false } },
          y: { ticks, grid, beginAtZero: true, position: "left", title: { display: true, text: "ppm", font: tickFont } },
          y1: {
            beginAtZero: true,
            position: "right",
            ticks,
            grid: { drawOnChartArea: false },
            title: { display: true, text: "L/min", font: tickFont },
          },
        },
      },
    });
  }

  function renderEvents(events) {
    els.eventsList.innerHTML = "";
    if (!events || events.length === 0) {
      const li = document.createElement("li");
      li.textContent = "No service events recorded yet.";
      els.eventsList.appendChild(li);
      return;
    }

    const dev = getActiveDevice();
    const tz = (dev && dev.timezone) || "Asia/Kolkata";

    for (const ev of events) {
      const li = document.createElement("li");
      li.className = "sp-event";
      const typeParts = ev.event_type.toLowerCase().split(/[^a-z]+/);
      if (typeParts.includes("lock") || typeParts.includes("locked")) li.classList.add("sp-event-lock");
      else if (typeParts.includes("alert") || typeParts.includes("warning")) li.classList.add("sp-event-warning");
      const left = document.createElement("div");
      const typeSpan = document.createElement("span");
      typeSpan.className = "sp-event-type";
      typeSpan.textContent = ev.event_type.replace(/_/g, " ");
      left.appendChild(typeSpan);
      if (ev.notes) {
        const note = document.createElement("div");
        note.className = "sp-kpi-sub";
        note.textContent = ev.notes;
        left.appendChild(note);
      }

      const right = document.createElement("span");
      right.className = "sp-event-time";
      right.textContent = formatDisplayTimestamp(ev.created_at, tz);

      li.appendChild(left);
      li.appendChild(right);
      els.eventsList.appendChild(li);
    }
  }

  // Invalidate callbacks before leaving. Even the same device can be selected again.
  function teardownRealtime() {
    generation++;
    const channel = activeView?.channel;
    activeView = null;
    els.realtime.textContent = "";
    if (channel) {
      supabaseClient.removeChannel(channel)?.catch?.(() => {
        // The detached channel can no longer update the view.
      });
    }
  }

  function applyUsage(row) {
    const idx = dailyUsageRows.findIndex(r => r.usage_date === row.usage_date);
    if (idx >= 0) dailyUsageRows[idx] = row;
    else dailyUsageRows.push(row);
  }

  function subscribeRealtime(view) {
    const { deviceId } = view;
    const filter = "device_id=eq." + deviceId;

    function onStatus(status) {
      if (activeView !== view) return;
      view.live = false;
      view.subscribed = status === "SUBSCRIBED";
      if (view.subscribed) {
        // Close the gap between a snapshot and the first join or a reconnect.
        els.realtime.textContent = "Refreshing live readings…";
        refreshSnapshot(view);
      } else {
        els.realtime.textContent = "Live updates disconnected. Try Refresh.";
      }
      renderTelemetry();
    }

    function onChange(table, { new: row }) {
      if (activeView !== view || !view.subscribed) return;
      if (!row || !Object.keys(row).length) {
        refreshSnapshot(view);
        return;
      }
      if (row.device_id !== deviceId) return;
      if (table === "daily_usage") {
        if (!row.usage_date) return;
        if (view.snapshot) view.snapshot.usage.set(row.usage_date, row);
        else if (!view.failures.has("daily usage")) {
          applyUsage(row);
          renderConsumptionSummary();
          renderCharts();
        }
      } else if (Number.isFinite(Date.parse(row.last_seen_at))) {
        const prior = view.snapshot?.latest || latestTelemetry;
        if (prior && Date.parse(row.last_seen_at) < Date.parse(prior.last_seen_at)) return;
        if (view.snapshot) view.snapshot.latest = row;
        else {
          latestTelemetry = row;
          if (view.failures.delete("readings")) showFailures(view);
          readingStatus = "";
          renderTelemetry();
        }
      }
    }

    els.realtime.textContent = "Connecting live updates…";
    try {
      view.channel = supabaseClient.channel("purifier-" + deviceId + "-" + generation);
      for (const table of ["telemetry_latest", "daily_usage"]) {
        view.channel.on("postgres_changes", { event: "*", schema: "public", table, filter },
          payload => onChange(table, payload));
      }
      view.channel.subscribe(onStatus)?.catch?.(() => onStatus("CHANNEL_ERROR"));
    } catch {
      onStatus("CHANNEL_ERROR");
    }
  }

  function clearReadings(message, filterMessage = message) {
    els.alertsContainer.replaceChildren();
    els.tdsValue.className = els.pumpStatusValue.className = "sp-status-val";
    els.kpiTotal.textContent = els.kpiFlow.textContent = els.tdsValue.textContent = "—";
    els.tdsStatusText.textContent = message;
    els.tdsRecoveryText.textContent = "";
    els.pumpStatusValue.textContent = "—";
    els.pumpStatusDesc.textContent = message;
    showHardwareState("neutral", "neutral", "off", "Service LED: Unknown");
    els.filterStatus.textContent = filterMessage;
    for (const key of ["pre", "sed", "preCarb", "postCarb", "uf", "uv"]) {
      els[key + "Rem"].textContent = "—";
      els[key + "Pct"].textContent = els[key + "Note"].textContent = "";
      const bar = els[key + "Bar"];
      bar.style.width = "0%";
      bar.className = "sp-bar-fill";
    }
  }

  function resetDevice() {
    teardownRealtime();
    activeDeviceId = null;
    latestTelemetry = null;
    dailyUsageRows = [];
    historyRows = [];
    usageChartInstance?.destroy();
    tdsChartInstance?.destroy();
    usageChartInstance = tdsChartInstance = null;
    chartStatus("usage", "Loading usage…");
    chartStatus("tds", "Loading trend…");
    els.eventsList.replaceChildren();
    els.heroOnlineBadge.replaceChildren();
    for (const label of [els.devTitle, els.devIdLabel, els.devFwLabel, els.devLastSeen, els.connBadge]) {
      label.textContent = "";
    }
    clearReadings("");
    renderConsumptionSummary();
  }

  function deviceStatus(message, failed = false) {
    els.deviceStatus.dataset.state = failed ? "error" : "info";
    els.deviceStatus.textContent = message;
  }

  async function readQuery(query) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      return await query.abortSignal(controller.signal);
    } catch {
      return { error: true };
    } finally {
      clearTimeout(timer);
    }
  }

  function eventStatus(message) {
    const item = document.createElement("li");
    item.textContent = message;
    els.eventsList.replaceChildren(item);
  }

  async function loadDeviceData(deviceId) {
    if (!supabaseClient || !currentUser || els.signOutBtn.disabled || !devices.some(d => d.device_id === deviceId)) return;
    const previous = deviceId === activeDeviceId ? latestTelemetry : null;
    resetDevice();
    activeDeviceId = deviceId;
    const view = { deviceId, subscribed: false, live: false, failures: new Set() };
    activeView = view;
    latestTelemetry = previous;
    readingStatus = "Loading readings…";
    deviceStatus("Loading purifier data…");
    eventStatus("Loading service history…");
    renderTelemetry();

    subscribeRealtime(view);
    if (!view.snapshot) await refreshSnapshot(view);
  }

  async function refreshSnapshot(view) {
    const { deviceId } = view;
    const snapshot = { usage: new Map() };
    view.snapshot = snapshot;
    const dev = getActiveDevice();
    const tz = (dev && dev.timezone) || "Asia/Kolkata";
    const start30Str = formatISTDate(new Date(Date.now() - 29 * 86400000), tz);

    const [latest, usage, history, events] = await Promise.all([
      supabaseClient
        .from("telemetry_latest")
        .select("*")
        .eq("device_id", deviceId)
        .maybeSingle(),
      supabaseClient
        .from("daily_usage")
        .select("usage_date, litres_consumed, avg_tds_ppm, max_tds_ppm")
        .eq("device_id", deviceId)
        .gte("usage_date", start30Str)
        .order("usage_date", { ascending: true }),
      supabaseClient
        .from("telemetry_history")
        .select("recorded_at, tds_ppm, flow_rate_lpm")
        .eq("device_id", deviceId)
        .order("recorded_at", { ascending: false })
        .limit(36),
      supabaseClient
        .from("service_events")
        .select("event_type, notes, created_at")
        .eq("device_id", deviceId)
        .order("created_at", { ascending: false })
        .limit(10),
    ].map(readQuery));
    if (activeView !== view || view.snapshot !== snapshot) return;
    view.snapshot = null;
    view.live = view.subscribed;
    if (view.live) els.realtime.textContent = "Live updates connected";

    let latestFailed = latest.error || latest.data === undefined ||
      (latest.data !== null && latest.data.device_id !== deviceId);
    const usageFailed = usage.error || !Array.isArray(usage.data);
    const historyFailed = history.error || !Array.isArray(history.data);
    const eventsFailed = events.error || !Array.isArray(events.data);

    if (!latestFailed) {
      let next = latest.data;
      if (snapshot.latest && (!next ||
          Date.parse(snapshot.latest.last_seen_at) >= Date.parse(next.last_seen_at))) {
        next = snapshot.latest;
      }
      if (next && latestTelemetry &&
          Date.parse(next.last_seen_at) < Date.parse(latestTelemetry.last_seen_at)) {
        latestFailed = true;
      } else {
        latestTelemetry = next;
      }
    } else if ([401, 403].includes(latest.status) || latest.error?.code === "42501") {
      latestTelemetry = null;
    }
    readingStatus = latestFailed ? "Readings unavailable. Try refreshing." :
      latestTelemetry ? "" : "No readings received yet.";
    dailyUsageRows = usageFailed ? [] : usage.data;
    if (!usageFailed) snapshot.usage.forEach(applyUsage);
    historyRows = historyFailed ? [] : history.data;
    renderTelemetry();
    renderConsumptionSummary();
    chartStatus("usage", usageFailed ? "Usage unavailable." : "No daily usage recorded yet.");
    chartStatus("tds", historyFailed ? "Trend unavailable." : "No trend readings recorded yet.");
    renderCharts();
    if (eventsFailed) eventStatus("Service history unavailable.");
    else renderEvents(events.data);

    view.failures.clear();
    if (latestFailed) view.failures.add("readings");
    if (usageFailed) view.failures.add("daily usage");
    if (historyFailed) view.failures.add("trend");
    if (eventsFailed) view.failures.add("service history");
    showFailures(view);
  }

  function showFailures(view) {
    const failures = Array.from(view.failures);
    if (failures.length) deviceStatus("Unavailable: " + failures.join(", ") + ". Try refreshing.", true);
    else deviceStatus("Purifier data checked.");
  }

  async function loadCustomerDevices(preferredId = activeDeviceId) {
    if (!supabaseClient || !currentUser || els.signOutBtn.disabled) return;
    teardownRealtime();
    const request = generation;
    els.heroOnlineBadge.replaceChildren();
    deviceStatus("Loading your purifiers…");
    els.refresh.disabled = true;
    showEl(els.openClaimBtn, false);
    showEl(els.emptyDeviceState, false);
    showEl(els.deviceSelectWrap, false);
    showEl(els.deviceContent, false);
    const { data, error } = await readQuery(supabaseClient
      .from("customer_devices")
      .select("device_id, product_model, device_name, timezone, fw_version, claimed_at")
      .order("claimed_at", { ascending: false }));
    if (request !== generation) return;
    els.refresh.disabled = false;
    els.deviceSelect.replaceChildren();
    if (error || !Array.isArray(data)) {
      resetDevice();
      devices = [];
      deviceStatus("Your purifier list is unavailable. Check your connection or account access and refresh.", true);
      return;
    }
    devices = data;
    showEl(els.openClaimBtn, true);
    if (!devices.length) {
      resetDevice();
      deviceStatus("No purifiers connected.");
      showEl(els.emptyDeviceState, true);
      return;
    }

    showEl(els.emptyDeviceState, false);
    showEl(els.deviceContent, true);
    showEl(els.deviceSelectWrap, devices.length > 1);

    els.deviceSelect.innerHTML = "";
    for (const d of devices) {
      const opt = document.createElement("option");
      opt.value = d.device_id;
      opt.textContent = (d.device_name || "Purifier") + " (" + d.device_id + ")";
      els.deviceSelect.appendChild(opt);
    }

    const chosen =
      preferredId && devices.some((d) => d.device_id === preferredId)
        ? preferredId
        : devices[0].device_id;
    els.deviceSelect.value = chosen;

    await loadDeviceData(chosen);
  }

  function applySession(session) {
    const nextUser = session?.user;
    if (currentUser && currentUser.id === nextUser?.id) {
      currentUser = nextUser;
      els.userEmailLabel.textContent = currentUser.email || "Customer";
      return;
    }
    sessionGeneration++;
    els.signOutBtn.disabled = false;
    if (currentUser) {
      pendingClaim?.abort();
      pendingClaim = null;
      setClaimBusy(false);
      resetDevice();
      devices = [];
      els.deviceSelect.replaceChildren();
      els.userEmailLabel.textContent = "";
      els.authForm.reset();
      closeClaimModal();
      els.claimForm.reset();
      clearMessage(els.claimMsg);
      deviceStatus("");
    }
    currentUser = nextUser;

    if (!currentUser) {
      if (offlineTicker) {
        clearInterval(offlineTicker);
        offlineTicker = null;
      }
      showEl(els.authSection, true);
      showEl(els.dashboardSection, false);
      els.heroOnlineBadge.innerHTML = "";
      return;
    }

    els.userEmailLabel.textContent = currentUser.email || "Customer";
    showEl(els.authSection, false);
    showEl(els.dashboardSection, true);

    if (!offlineTicker) {
      offlineTicker = setInterval(() => {
        if (latestTelemetry && !isDeviceOnline(latestTelemetry)) renderTelemetry();
      }, 15000);
    }

    if (!document.hidden) loadCustomerDevices();
  }

  function pauseUpdates() {
    if (!currentUser) return;
    teardownRealtime();
    stopQrScanner();
    els.refresh.disabled = false;
    els.realtime.textContent = "Live updates paused. Try Refresh.";
    deviceStatus("Updates paused. Refresh when connected.");
    renderTelemetry();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseUpdates();
    else loadCustomerDevices();
  });
  window.addEventListener("offline", pauseUpdates);
  window.addEventListener("online", () => {
    if (!document.hidden) loadCustomerDevices();
  });
  window.addEventListener("pagehide", pauseUpdates);
  window.addEventListener("pageshow", event => {
    if (event.persisted && !document.hidden) loadCustomerDevices();
  });

  // Modal & QR Scanner
  function stopQrScanner() {
    scanGeneration++;
    if (qrTimer) {
      clearInterval(qrTimer);
      qrTimer = null;
    }
    if (qrStream) {
      qrStream.getTracks().forEach((t) => t.stop());
      qrStream = null;
    }
    els.qrVideo.srcObject = null;
    showEl(els.qrScannerBox, false);
  }

  async function startQrScanner() {
    if (pendingClaim || !("BarcodeDetector" in window)) return;
    stopQrScanner();
    clearMessage(els.claimMsg);
    const scan = scanGeneration;
    try {
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      if (scan !== scanGeneration) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      qrStream = stream;
      els.qrVideo.srcObject = stream;
      await els.qrVideo.play();
      if (scan !== scanGeneration) return;
      showEl(els.qrScannerBox, true);

      qrTimer = setInterval(async () => {
        if (!qrStream) return;
        try {
          const codes = await detector.detect(els.qrVideo);
          if (scan === scanGeneration && codes && codes.length > 0) {
            const raw = codes[0].rawValue || "";
            if (raw.includes("device=") || raw.includes("code=")) {
              const u = new URL(raw.startsWith("http") ? raw : "https://purelee.in/?" + raw);
              const d = u.searchParams.get("device") || u.searchParams.get("device_id");
              const c = u.searchParams.get("code") || u.searchParams.get("claim_code");
              if (d) els.claimDeviceId.value = d.trim().toUpperCase();
              if (c) els.claimCode.value = c.trim().toUpperCase();
            } else if (raw.includes(":")) {
              const parts = raw.split(":");
              els.claimDeviceId.value = parts[0].trim().toUpperCase();
              els.claimCode.value = (parts[1] || "").trim().toUpperCase();
            }
            stopQrScanner();
          }
        } catch {
          // Ignore frame detection miss
        }
      }, 450);
    } catch {
      if (scan !== scanGeneration) return;
      stopQrScanner();
      claimError("Camera access unavailable. Enter Device ID and Claim Code manually.");
    }
  }

  function claimError(message) {
    if (els.claimModal.classList.contains("sp-hidden")) return;
    showMessage(els.claimMsg, message, true);
    els.claimMsg.focus();
    els.claimMsg.scrollIntoView({ block: "nearest" });
  }

  function setClaimBusy(busy) {
    els.claimForm.setAttribute("aria-busy", String(busy));
    els.claimSubmitBtn.disabled = els.scanQrBtn.disabled = busy;
    els.claimDeviceId.readOnly = els.claimCode.readOnly = els.claimNickname.readOnly = busy;
    els.claimSubmitBtn.textContent = busy ? "Connecting…" : "Connect Purifier";
  }

  function openClaimModal() {
    if (!pendingClaim) clearMessage(els.claimMsg);
    showEl(els.claimModal, true);
  }

  function closeClaimModal() {
    stopQrScanner();
    showEl(els.claimModal, false);
  }

  // Event Listeners
  els.tabSignIn.addEventListener("click", () => setAuthMode("signin"));
  els.tabSignUp.addEventListener("click", () => setAuthMode("signup"));

  function authDiagnostic(route, status) {
    console.info({
      origin: window.location.origin,
      route,
      status,
      timestamp: new Date().toISOString(),
    });
  }

  // Bound only interactive requests. Session refresh and data reads use the SDK defaults.
  function portalFetch(input, options = {}) {
    const url = new URL(input instanceof Request ? input.url : input, location.origin);
    const passwordGrant = url.pathname === "/auth/v1/token" &&
      url.searchParams.get("grant_type") === "password";
    if (url.origin !== new URL(cfg.url).origin ||
        (!passwordGrant && url.pathname !== "/auth/v1/signup")) {
      return fetch(input, options);
    }
    const controller = new AbortController();
    const upstream = options.signal || (input instanceof Request && input.signal);
    const abort = () => controller.abort();
    if (upstream) {
      if (upstream.aborted) abort();
      else upstream.addEventListener("abort", abort, { once: true });
    }
    const timer = setTimeout(abort, 20000);
    return fetch(input, { ...options, signal: controller.signal }).finally(() => {
      clearTimeout(timer);
      if (upstream) upstream.removeEventListener("abort", abort);
    });
  }

  function authFailure(error) {
    const status = error?.status;
    if (error?.code === "invalid_credentials") {
      return "The email or password is incorrect. Check both and try again.";
    }
    if (error?.code === "email_not_confirmed") {
      return "Confirm your email using the link in your inbox, then sign in. Check your spam folder too.";
    }
    if (status === 429 || error?.code === "over_request_rate_limit") {
      return "Too many attempts. Wait a few minutes before trying again.";
    }
    if (status >= 500) {
      return "The account service is temporarily unavailable. Try again in a few minutes.";
    }
    if (status === 0 || status === 408 || error?.name === "AuthRetryableFetchError" ||
        error?.name === "TimeoutError" || error?.name === "AbortError" ||
        error instanceof TypeError || navigator.onLine === false) {
      return "The connection failed or timed out. Check your internet connection or switch networks, then try again.";
    }
    if (error?.code === "weak_password") {
      return "Choose a stronger password and try again.";
    }
    return "We couldn’t complete your account request. Try again later or contact PureLee support.";
  }

  function setAuthBusy(busy) {
    els.authForm.setAttribute("aria-busy", String(busy));
    els.authSubmitBtn.disabled = busy;
    els.tabSignIn.disabled = busy;
    els.tabSignUp.disabled = busy;
    els.authEmail.readOnly = busy;
    els.authPassword.readOnly = busy;
    els.authFullName.readOnly = busy;
  }

  els.authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!supabaseClient || els.authSubmitBtn.disabled) return;
    const attempt = sessionGeneration;
    const signup = authMode === "signup";
    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;
    setAuthBusy(true);
    els.authMsg.className = "sp-msg";
    els.authMsg.textContent = signup ? "Creating your account…" : "Signing in…";

    try {
      const { data, error } = signup
        ? await supabaseClient.auth.signUp({
            email,
            password,
            options: { data: { full_name: els.authFullName.value.trim() } },
          })
        : await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data?.session?.user) {
        els.authPassword.value = "";
        els.authMsg.textContent = "";
        if (!currentUser && attempt === sessionGeneration) applySession(data.session);
      } else if (signup && data?.user) {
        showMessage(els.authMsg, "Check your inbox for a confirmation link, then sign in.", false);
      } else {
        throw new Error();
      }
    } catch (error) {
      authDiagnostic(signup ? "signup" : "password", Number.isInteger(error?.status) ? error.status : "unavailable");
      showMessage(els.authMsg, authFailure(error), true);
    } finally {
      setAuthBusy(false);
      if (els.authMsg.textContent && !currentUser &&
          (document.activeElement === document.body || els.authForm.contains(document.activeElement))) {
        els.authMsg.focus();
      }
    }
  });

  els.signOutBtn.addEventListener("click", async () => {
    if (!supabaseClient || !currentUser || els.signOutBtn.disabled) return;
    const attempt = sessionGeneration;
    els.signOutBtn.disabled = true;
    pendingClaim?.abort();
    pendingClaim = null;
    setClaimBusy(false);
    pauseUpdates();
    deviceStatus("Signing out…");
    try {
      const result = await supabaseClient.auth.signOut();
      if (result?.error) throw result.error;
      if (attempt === sessionGeneration) applySession(null);
    } catch {
      if (attempt === sessionGeneration) {
        els.signOutBtn.disabled = false;
        deviceStatus("Could not sign out. Check your connection and try signing out again.", true);
      }
    }
  });

  els.refresh.addEventListener("click", () => loadCustomerDevices());
  els.deviceSelect.addEventListener("change", () => {
    loadDeviceData(els.deviceSelect.value);
  });

  els.openClaimBtn.addEventListener("click", openClaimModal);
  els.emptyAddBtn.addEventListener("click", openClaimModal);
  els.closeClaimBtn.addEventListener("click", closeClaimModal);
  els.claimModal.addEventListener("click", (e) => { if (e.target === els.claimModal) closeClaimModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.claimModal.classList.contains("sp-hidden")) closeClaimModal();
  });
  els.stopScanBtn.addEventListener("click", stopQrScanner);
  els.scanQrBtn.addEventListener("click", startQrScanner);

  els.claimForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!supabaseClient || !currentUser || els.signOutBtn.disabled ||
        pendingClaim || els.claimModal.classList.contains("sp-hidden")) return;
    stopQrScanner();
    const controller = new AbortController();
    pendingClaim = controller;
    const request = generation;
    setClaimBusy(true);
    els.claimMsg.className = "sp-msg";
    els.claimMsg.textContent = "Checking your purifier…";
    const timeout = setTimeout(() => {
      if (pendingClaim !== controller) return;
      controller.abort();
      pendingClaim = null;
      setClaimBusy(false);
      claimError("Pairing timed out. Refresh your purifier list before trying again.");
    }, 20000);

    try {
      const { data, error } = await supabaseClient.auth.getSession();
      if (pendingClaim !== controller || els.claimModal.classList.contains("sp-hidden")) return;
      const session = data?.session;
      if (error || !session?.access_token || session.user?.id !== currentUser.id) {
        claimError("Please sign in again before pairing a purifier.");
        return;
      }

      const resp = await fetch(cfg.url.replace(/\/$/, "") + "/functions/v1/claim-device", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
          apikey: cfg.anonKey,
        },
        body: JSON.stringify({
          device_id: els.claimDeviceId.value.trim().toUpperCase(),
          claim_code: els.claimCode.value.trim().toUpperCase(),
          device_name: els.claimNickname.value.trim(),
        }),
      });

      const result = await resp.json().catch(() => null);
      if (pendingClaim !== controller) return;
      if (!resp.ok || !result || result.error || result.success === false) {
        const messages = {
          401: "Please sign in again before pairing a purifier.",
          403: "Pairing denied. Check your claim code and account access or contact PureLee support.",
          409: "This purifier may already be paired. Refresh your list or contact PureLee support.",
          429: "Too many attempts. Wait a few minutes before trying again.",
        };
        claimError(messages[resp.status] || (resp.status >= 500 || !result
          ? "Could not confirm pairing. Refresh your purifier list before trying again."
          : "Could not pair purifier. Check the Device ID and Claim Code and try again."));
        return;
      }

      const claimedId = result.device_id || els.claimDeviceId.value.trim().toUpperCase();
      const selectClaimed = request === generation && !els.claimModal.classList.contains("sp-hidden");
      closeClaimModal();
      els.claimForm.reset();
      if (!document.hidden) loadCustomerDevices(selectClaimed ? claimedId : activeDeviceId);
    } catch {
      if (pendingClaim === controller) {
        claimError("Connection failed. Refresh your purifier list before trying again.");
      }
    } finally {
      clearTimeout(timeout);
      if (pendingClaim === controller) {
        pendingClaim = null;
        setClaimBusy(false);
      }
    }
  });

  // Boot
  parseQueryParamsForClaim();
  if ("BarcodeDetector" in window && navigator.mediaDevices) {
    showEl(els.scanQrBtn, true);
  }

  const bootStatus = els.configWarning.querySelector("span");
  const reloadButton = els.configWarning.querySelector("button");
  reloadButton.addEventListener("click", () => window.location.reload());

  function bootFailure(message) {
    bootStatus.textContent = message;
    reloadButton.hidden = false;
    showEl(els.configWarning, true);
  }

  function loadSdk() {
    if (typeof window.supabase?.createClient === "function") return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0";
      script.crossOrigin = "anonymous";
      script.integrity = "sha384-WNkkpSDVun++lc5olg6hk3UJoG6WIndnfdfLtjOTYBJYWqroRMUETn46wGgXAmM5";
      const timer = setTimeout(() => {
        script.remove();
        reject();
      }, 15000);
      script.onload = () => {
        clearTimeout(timer);
        if (typeof window.supabase?.createClient === "function") resolve();
        else reject();
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject();
      };
      document.head.append(script);
    });
  }

  async function boot() {
    if (!validConfig()) {
      bootFailure("Portal configuration is unavailable. Reload the portal or contact PureLee support.");
      return;
    }
    try {
      await loadSdk();
    } catch {
      bootFailure("The sign-in software could not load. Check your connection and reload the portal.");
      return;
    }

    bootStatus.textContent = "Checking your session…";
    const timer = setTimeout(() => {
      bootFailure("The session check is taking longer than usual. You can wait or reload the portal.");
    }, 12000);
    try {
      const client = window.supabase.createClient(cfg.url, cfg.anonKey, { global: { fetch: portalFetch } });
      const { data, error } = await client.auth.getSession();
      if (error || !data || data.session === undefined) throw error;
      supabaseClient = client;
      client.auth.onAuthStateChange((event, session) => {
        if (event !== "INITIAL_SESSION") applySession(session);
      });
      applySession(data.session);
      showEl(els.configWarning, false);
    } catch (error) {
      authDiagnostic("session", Number.isInteger(error?.status) ? error.status : "unavailable");
      bootFailure("We couldn’t check your session. Check your connection and reload the portal.");
    } finally {
      clearTimeout(timer);
    }
  }

  boot();
})();
