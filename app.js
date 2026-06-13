/**
 * CanSat Mission Control System
 * Core Application Logic
 * 
 * Includes:
 * - Real-time flight profile simulation
 * - Chart.js real-time sensor plotting (50 point buffer)
 * - Leaflet GPS tracking & path plotting with dark style map
 * - Canvas-based aircraft attitude horizon indicator
 * - HTML5 Camera WebRTC streaming integration
 * - CSV and image export utilities
 * - Alarm bitmask error rendering
 */

// Global State
const state = {
    isRunning: false,
    timerId: null,

    // Flight Profile configuration
    currentTime: 0, // seconds
    packetCount: 0,
    startTime: null,
    metString: "00:00:00",
    missionState: "PRE-LAUNCH", // PRE-LAUNCH, ASCENT, APOGEE, DESCENT, PAYLOAD DEPLOYED, EMERGENCY DEPLOYED, LANDED

    // Telemetry variables
    altitude: 0.0,
    descentRate: 0.0,
    temperature: 24.5,
    pressure: 1013.25,
    humidity: 55.0,
    battery: 8.40,
    latitude: 13.0827, // Starting coordinates: Chennai Launch Site
    longitude: 80.2707,
    gpsSignal: 0,

    // Attitude
    roll: 0.0,
    pitch: 0.0,
    yaw: 90.0,

    // Commands & errors state
    isPayloadSeparated: false,
    isEmergencyChuteDeployed: false,
    isRedundantSystemActive: false,
    errorCode: [0, 0, 1, 0], // Digit 1: Descent, Digit 2: GPS, Digit 3: Separation (1=Fail/NotSep, 0=Sep), Digit 4: Parachute (1=Active)

    // Telemetry log history
    history: [],
    logs: []
};

// Charts configuration
let charts = {
    altitude: null,
    temp: null,
    pressure: null,
    descent: null,
    battery: null
};

// Map configuration
let map = null;
let cansatMarker = null;
let cansatTrail = null;
let trailCoordinates = [];

// Video configuration
let mediaStream = null;

// Modal configuration
let pendingCommand = null;

/**
 * Initialize the Ground Control Station.
 * Attaches event listeners, instantiates map and charts, and runs startup checks.
 */
document.addEventListener("DOMContentLoaded", () => {
    initLogger();
    logEvent("INFO", "Ground Control Station software boot complete.");

    initTime();
    initCharts();
    initMap();
    initAttitudeCanvas();
    setupEventListeners();
    updateUI();

    // Start continuous fast UI updates (e.g. Attitude horizon animations, local clocks)
    requestAnimationFrame(fastAnimateLoop);
});

/**
 * Periodically updates components that require high refresh rates.
 */
function fastAnimateLoop() {
    drawAttitudeIndicator();
    updateFooterClock();
    requestAnimationFrame(fastAnimateLoop);
}

/**
 * Initializes GCS timezone display and system clock.
 */
function initTime() {
    updateFooterClock();
    logEvent("INFO", "System clock sync status: LOCAL PC TIME.");
}

/**
 * Updates the footer status bar UTC/Local clock display.
 */
function updateFooterClock() {
    const footerTimeEl = document.getElementById("footer-time");
    if (footerTimeEl) {
        const now = new Date();
        const isoStr = now.toISOString().replace("T", " ").substring(0, 19);
        footerTimeEl.textContent = `${isoStr} UTC`;
    }
}

/**
 * Appends an operational event message to the telemetry logs display.
 * @param {string} type Log severity level ("INFO", "SUCCESS", "WARNING", "DANGER").
 * @param {string} message Text message to register.
 */
function logEvent(type, message) {
    const logViewer = document.getElementById("log-viewer");
    if (!logViewer) return;

    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];

    const logLine = document.createElement("div");
    logLine.className = "log-line";

    logLine.innerHTML = `
        <span class="log-time">[${timeStr}]</span>
        <span class="log-tag ${type.toLowerCase()}">${type}</span>
        <span class="log-msg">${message}</span>
    `;

    logViewer.appendChild(logLine);
    logViewer.scrollTop = logViewer.scrollHeight;

    // Save to memory logs
    state.logs.push({ time: timeStr, type, message });
}

/**
 * Sets up basic event listeners for GCS control interface.
 */
function setupEventListeners() {
    // Header controls
    document.getElementById("btn-start").addEventListener("click", startTelemetry);
    document.getElementById("btn-stop").addEventListener("click", stopTelemetry);
    document.getElementById("btn-sync").addEventListener("click", syncPCTime);
    document.getElementById("btn-export-csv").addEventListener("click", exportCSV);
    document.getElementById("btn-export-img").addEventListener("click", exportCharts);
    document.getElementById("btn-reset").addEventListener("click", resetMission);

    // Command buttons
    document.getElementById("btn-cmd-separation").addEventListener("click", () => {
        confirmCommand("SEPARATION", "MANUAL PAYLOAD SEPARATION: Release CanSat module from launcher booster frame?");
    });
    document.getElementById("btn-cmd-parachute").addEventListener("click", () => {
        confirmCommand("PARACHUTE", "EMERGENCY CHUTE DEPLOY: Manually force secondary parachute separation?");
    });
    document.getElementById("btn-cmd-redundant").addEventListener("click", () => {
        confirmCommand("REDUNDANT", "ACTIVATE REDUNDANT CPU: Shift flight execution loops onto Auxiliary Subprocessor B?");
    });

    // Modal controls
    document.getElementById("modal-btn-cancel").addEventListener("click", closeConfirmModal);
    document.getElementById("modal-btn-confirm").addEventListener("click", executeConfirmedCommand);

    // Camera controls
    document.getElementById("btn-cam-start").addEventListener("click", startWebcam);
    document.getElementById("btn-cam-stop").addEventListener("click", stopWebcam);
}

/**
 * Initializes Chart.js instances with the default styling matching the dark GCS theme.
 */
function initCharts() {
    const chartDefaults = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: true,
                labels: {
                    color: '#94a3b8',
                    font: { family: 'Orbitron', size: 9 },
                    boxWidth: 10
                }
            }
        },
        scales: {
            x: {
                grid: { color: 'rgba(30, 144, 255, 0.08)' },
                ticks: { color: '#94a3b8', font: { family: 'Orbitron', size: 8 } }
            },
            y: {
                grid: { color: 'rgba(30, 144, 255, 0.08)' },
                ticks: { color: '#94a3b8', font: { family: 'Orbitron', size: 8 } }
            }
        }
    };

    // Helper to create chart configs
    const createConfig = (label, color, fill = false) => {
        return {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: label,
                    data: [],
                    borderColor: color,
                    borderWidth: 1.5,
                    backgroundColor: fill ? `${color}15` : 'transparent',
                    fill: fill,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 3
                }]
            },
            options: chartDefaults
        };
    };

    charts.altitude = new Chart(document.getElementById("chart-altitude").getContext("2d"), createConfig("Altitude (m)", "#1e90ff", true));
    charts.temp = new Chart(document.getElementById("chart-temp").getContext("2d"), createConfig("Temperature (°C)", "#ef4444"));
    charts.pressure = new Chart(document.getElementById("chart-pressure").getContext("2d"), createConfig("Pressure (hPa)", "#f59e0b"));
    charts.descent = new Chart(document.getElementById("chart-descent").getContext("2d"), createConfig("Descent Rate (m/s)", "#22c55e"));
    charts.battery = new Chart(document.getElementById("chart-battery").getContext("2d"), createConfig("Battery (V)", "#e2e8f0"));
}

/**
 * Initializes Leaflet Map with dark mode tiles and the default starting position.
 */
function initMap() {
    // Starting coordinates centered near launching region
    const startPos = [state.latitude, state.longitude];
    map = L.map('map', {
        zoomControl: true,
        attributionControl: false
    }).setView(startPos, 15);

    // CartoDB Dark Matter map tile service matches our dark futuristic theme perfectly
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 20
    }).addTo(map);

    // Custom Glowing Green Leaflet Marker representing the CanSat probe
    const pulseIcon = L.divIcon({
        className: 'cansat-gps-marker',
        html: '<div class="marker-glowing-dot"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });

    cansatMarker = L.marker(startPos, { icon: pulseIcon }).addTo(map);
    cansatTrail = L.polyline([], { color: '#22c55e', weight: 3, opacity: 0.8 }).addTo(map);

    // Inject marker CSS dynamically
    const markerStyles = document.createElement('style');
    markerStyles.innerHTML = `
        .cansat-gps-marker {
            display: flex;
            justify-content: center;
            align-items: center;
        }
        .marker-glowing-dot {
            width: 10px;
            height: 10px;
            background: #22c55e;
            border: 2px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 0 10px #22c55e, 0 0 18px #22c55e;
        }
    `;
    document.head.appendChild(markerStyles);
}

/**
 * Formats clean, empty logs UI on GCS start.
 */
function initLogger() {
    const logViewer = document.getElementById("log-viewer");
    if (logViewer) logViewer.innerHTML = "";
}

/**
 * Attaches initial layout values for the flight attitude indicator.
 */
function initAttitudeCanvas() {
    const canvas = document.getElementById("attitude-canvas");
    if (canvas) {
        drawAttitudeIndicator();
    }
}

/**
 * Starts the telemetry data acquisition simulation loop.
 */
function startTelemetry() {
    if (state.isRunning) return;

    state.isRunning = true;
    state.startTime = new Date();

    // Adjust header states
    document.getElementById("btn-start").disabled = true;
    document.getElementById("btn-stop").disabled = false;
    document.getElementById("btn-reset").disabled = true;

    // Enable Command center actions
    document.getElementById("btn-cmd-separation").disabled = false;
    document.getElementById("btn-cmd-parachute").disabled = false;
    document.getElementById("btn-cmd-redundant").disabled = false;

    // Set GCS Status Indicators
    setSystemStateIndicator("active", "ACTIVE");

    logEvent("SUCCESS", "Radio Frequency Telemetry Link established. Port 8080 open.");
    logEvent("INFO", "Starting sensor packet polling (1 Hz frequency).");

    state.timerId = setInterval(processTelemetryTick, 1000);
}

/**
 * Suspends the simulated telemetry acquisition.
 */
function stopTelemetry() {
    if (!state.isRunning) return;

    state.isRunning = false;
    clearInterval(state.timerId);
    state.timerId = null;

    document.getElementById("btn-start").disabled = false;
    document.getElementById("btn-stop").disabled = true;
    document.getElementById("btn-reset").disabled = false;

    // Lock Command center actions
    document.getElementById("btn-cmd-separation").disabled = true;
    document.getElementById("btn-cmd-parachute").disabled = true;
    document.getElementById("btn-cmd-redundant").disabled = true;

    setSystemStateIndicator("idle", "IDLE");

    logEvent("WARNING", "Telemetry streaming paused. Telecomm link suspended.");
}

/**
 * Synchronizes GCS elapsed system times.
 */
function syncPCTime() {
    logEvent("SUCCESS", "Time synchronization successful with local station master clock.");
}

/**
 * Wipes out flight telemetry logs and reverts all variables to default launcher configuration.
 */
function resetMission() {
    if (state.isRunning) return;

    // Reset status flags
    state.currentTime = 0;
    state.packetCount = 0;
    state.startTime = null;
    state.metString = "00:00:00";
    state.missionState = "PRE-LAUNCH";
    state.altitude = 0.0;
    state.descentRate = 0.0;
    state.temperature = 24.5;
    state.pressure = 1013.25;
    state.humidity = 55.0;
    state.battery = 8.40;
    state.latitude = 13.0827;
    state.longitude = 80.2707;
    state.gpsSignal = 0;
    state.roll = 0.0;
    state.pitch = 0.0;
    state.yaw = 90.0;
    state.isPayloadSeparated = false;
    state.isEmergencyChuteDeployed = false;
    state.isRedundantSystemActive = false;
    state.errorCode = [0, 0, 1, 0];
    state.history = [];
    state.logs = [];

    // Clear graphs
    for (let key in charts) {
        if (charts[key]) {
            charts[key].data.labels = [];
            charts[key].data.datasets[0].data = [];
            charts[key].update();
        }
    }

    // Reset Map
    trailCoordinates = [];
    cansatTrail.setLatLngs([]);
    const startPos = [state.latitude, state.longitude];
    cansatMarker.setLatLng(startPos);
    map.setView(startPos, 15);

    // UI resets
    initLogger();
    updateUI();
    setSystemStateIndicator("idle", "IDLE");

    logEvent("SUCCESS", "Mission Control Database cleared. Pre-launch systems ready.");
}

/**
 * Handles the confirmation prompts for emergency telecommands.
 * @param {string} cmd Identifier of command.
 * @param {string} message Alert warning message text.
 */
function confirmCommand(cmd, message) {
    pendingCommand = cmd;
    document.getElementById("modal-message").textContent = message;
    document.getElementById("alert-modal").style.display = "flex";
    logEvent("WARNING", `User requested critical telecommand [${cmd}]. Awaiting confirm...`);
}

/**
 * Dismisses the critical command popup.
 */
function closeConfirmModal() {
    pendingCommand = null;
    document.getElementById("alert-modal").style.display = "none";
    logEvent("INFO", "Critical command execution cancelled by Operator.");
}

/**
 * Triggers the logic for the accepted emergency command.
 */
function executeConfirmedCommand() {
    if (!pendingCommand) return;

    const cmd = pendingCommand;
    closeConfirmModal();

    if (cmd === "SEPARATION") {
        if (state.missionState === "ASCENT" || state.missionState === "APOGEE" || state.missionState === "DESCENT") {
            state.isPayloadSeparated = true;
            state.missionState = "PAYLOAD DEPLOYED";
            state.errorCode[2] = 0; // Separation successful
            logEvent("SUCCESS", "CRITICAL CMD DEPLOYED: Payload pyrotechnic separation triggered successfully.");
        } else {
            logEvent("DANGER", "COMMAND FAILURE: Pyrotechnic separation rejected. CanSat is not in valid flight phase.");
        }
    } else if (cmd === "PARACHUTE") {
        if (state.missionState === "DESCENT" || state.missionState === "PAYLOAD DEPLOYED") {
            state.isEmergencyChuteDeployed = true;
            state.missionState = "EMERGENCY CHUTE ACTIVE";
            state.errorCode[3] = 1; // Emergency chute active

            // Descent drops to a safer speed
            logEvent("SUCCESS", "CRITICAL CMD DEPLOYED: Backup emergency parachute ejected.");
        } else {
            logEvent("DANGER", "COMMAND FAILURE: Parachute ejection rejected. CanSat must be in descent mode.");
        }
    } else if (cmd === "REDUNDANT") {
        state.isRedundantSystemActive = true;
        logEvent("SUCCESS", "CRITICAL CMD DEPLOYED: Auxiliary Transponder loop switched to B-Transceiver.");
        logEvent("INFO", "Hot-swap CPU handoff succeeded. Telemetry signals synchronized.");
    }

    updateUI();
}

/**
 * Modifies the styling of the GCS system status badge in the header.
 * @param {string} statusClass CSS class selector.
 * @param {string} statusText Visual text tag.
 */
function setSystemStateIndicator(statusClass, statusText) {
    const ind = document.getElementById("system-status-indicator");
    if (!ind) return;

    ind.className = "status-indicator " + statusClass;
    ind.textContent = statusText;
}

/**
 * Computes realistic flight sensor values over time based on structured flight profiles.
 */
function processTelemetryTick() {
    state.currentTime++;
    state.packetCount++;

    // Compute mission elapsed time
    const elapsed = Math.floor((new Date() - state.startTime) / 1000);
    const hrs = String(Math.floor(elapsed / 3600)).padStart(2, '0');
    const mins = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
    const secs = String(elapsed % 60).padStart(2, '0');
    state.metString = `${hrs}:${mins}:${secs}`;

    // FLIGHT DYNAMICS PROFILE SIMULATION
    const t = state.currentTime;

    if (t <= 5) {
        // PRE-LAUNCH Count-down
        state.missionState = "PRE-LAUNCH";
        state.altitude = 0.0;
        state.descentRate = 0.0;
        state.pitch = 0.0;
        state.roll = 0.0;
        state.yaw = 90.0;
        state.gpsSignal = 85 + Math.floor(Math.random() * 5); // Decent signal on launch pad
        state.errorCode = [0, 0, 1, 0]; // Payload not yet separated
    }
    else if (t > 5 && t <= 20) {
        // ASCENT PHASE
        state.missionState = "ASCENT";

        // Rapid acceleration up to ~1100m
        const ascentTime = t - 5;
        state.altitude = parseFloat((1100 * Math.sin((ascentTime / 15) * (Math.PI / 2))).toFixed(1));

        // Calculate ascent rate from delta
        state.descentRate = parseFloat((ascentTime < 15 ? -(50 * Math.cos((ascentTime / 15) * (Math.PI / 2))) : 0.0).toFixed(1));

        state.pitch = parseFloat((85 - (ascentTime * 3.5)).toFixed(1)); // launcher tilt
        state.roll = parseFloat((ascentTime * 20 % 360).toFixed(1)); // spinning rocket
        state.yaw = parseFloat((90 + Math.sin(ascentTime) * 2).toFixed(1));
        state.gpsSignal = 90 + Math.floor(Math.random() * 8);
        state.errorCode = [0, 0, 1, 0];
    }
    else if (t > 20 && t <= 23) {
        // APOGEE REACHED
        state.missionState = "APOGEE";
        state.altitude = 1100.0 + parseFloat((Math.sin(t) * 3).toFixed(1));
        state.descentRate = 0.0;
        state.pitch = parseFloat((Math.sin(t) * 5).toFixed(1));
        state.roll = parseFloat((state.roll + 1) % 360);
        state.gpsSignal = 95;
    }
    else {
        // DESCENT PHASE (After 23s)
        if (!state.isPayloadSeparated && t > 25 && !state.isEmergencyChuteDeployed) {
            // Auto-separation triggers at 25s if user hasn't pressed manual separation
            state.isPayloadSeparated = true;
            state.missionState = "DESCENT (PAYLOAD DEPLOYED)";
            state.errorCode[2] = 0; // Separation Success
            logEvent("SUCCESS", "AUTO-TELEMETRY: Deployment altitude reached. Payload separation verified.");
        }

        // Descending calculations
        if (state.altitude > 0) {
            if (state.isEmergencyChuteDeployed) {
                // Descent under emergency parachute
                state.missionState = "EMERGENCY CHUTE ACTIVE";
                state.descentRate = parseFloat((3.8 + Math.random() * 0.4).toFixed(1)); // Slower descent
            } else {
                // Normal descent
                state.missionState = "DESCENT";
                state.descentRate = parseFloat((8.8 + Math.random() * 0.5).toFixed(1)); // Nominal speed
            }

            state.altitude = parseFloat((state.altitude - state.descentRate).toFixed(1));

            // Reached ground bounds
            if (state.altitude <= 0) {
                state.altitude = 0.0;
                state.descentRate = 0.0;
                state.missionState = "LANDED";
                logEvent("SUCCESS", "TOUCHDOWN CONFIRMED: CanSat probe telemetry indicates static orientation. Purging telemetry loops.");
                stopTelemetry();
            }
        }

        // Attitude in descent is relatively stable but floats/drifts
        if (state.missionState !== "LANDED") {
            state.pitch = parseFloat((Math.sin(t * 0.5) * 8).toFixed(1));
            state.roll = parseFloat((Math.cos(t * 0.3) * 15).toFixed(1));
            state.yaw = parseFloat((state.yaw + 1.2) % 360); // drifting orientation
            state.gpsSignal = 92 + Math.floor(Math.random() * 6);
        } else {
            state.pitch = 0.0;
            state.roll = 0.0;
            state.gpsSignal = 98;
        }
    }

    // Environmental sensors math (decrease with altitude)
    if (state.missionState !== "LANDED") {
        state.temperature = parseFloat((25.0 - (state.altitude * 0.0065) + (Math.random() * 0.2 - 0.1)).toFixed(1));
        state.pressure = parseFloat((1013.25 * Math.pow(1 - (0.0000225577 * state.altitude), 5.25588)).toFixed(1));
        state.humidity = parseFloat((50.0 + (Math.sin(t * 0.1) * 5) + Math.random()).toFixed(1));
        state.battery = parseFloat((8.40 - (t * 0.001) + (Math.random() * 0.01 - 0.005)).toFixed(2));

        // GPS Coordinates Drift (Wind simulation)
        if (t > 5) {
            state.latitude += 0.00002 + (Math.random() * 0.000005 - 0.0000025);
            state.longitude += 0.00003 + (Math.random() * 0.000005 - 0.0000025);
        }
    } else {
        state.temperature = parseFloat((25.0 + (Math.random() * 0.2 - 0.1)).toFixed(1));
        state.pressure = parseFloat((1013.2 - Math.random() * 0.3).toFixed(1));
        state.humidity = parseFloat((55.0 + Math.random()).toFixed(1));
        state.battery = parseFloat((state.battery - 0.0005).toFixed(2));
    }

    // ERROR BITMASK MONITORS
    // Digit 1: Descent Rate Fault (Descent active and not in nominal range 8-10m/s)
    if ((state.missionState === "DESCENT" || state.missionState === "EMERGENCY CHUTE ACTIVE") && (state.descentRate < 8.0 || state.descentRate > 10.0)) {
        state.errorCode[0] = 1;
    } else {
        state.errorCode[0] = 0;
    }

    // Digit 2: GPS Fault (Simulate a random loss or link jitter)
    if (Math.random() > 0.98) {
        state.errorCode[1] = 1;
        state.gpsSignal = 0;
        logEvent("DANGER", "CRITICAL WARNING: GPS Satellite Link loss detected!");
    } else if (state.errorCode[1] === 1 && Math.random() > 0.8) {
        state.errorCode[1] = 0;
        logEvent("SUCCESS", "INFO RESTORED: GPS satellite handshake re-established.");
    }

    // Record data history
    const record = {
        packet: state.packetCount,
        met: state.metString,
        state: state.missionState,
        altitude: state.altitude,
        descentRate: state.descentRate,
        temp: state.temperature,
        pressure: state.pressure,
        humidity: state.humidity,
        battery: state.battery,
        lat: state.latitude,
        lng: state.longitude,
        errCode: state.errorCode.join("")
    };
    state.history.push(record);

    // Update frontend charts and widgets
    updateUI();
    appendTelemetryToCharts();
    updateMap();
}

/**
 * Forces updates to standard visual DOM readings.
 */
function updateUI() {
    // Numeric readouts
    document.getElementById("val-packet-count").textContent = String(state.packetCount).padStart(5, '0');
    document.getElementById("val-met").textContent = state.metString;
    document.getElementById("val-mission-state").textContent = state.missionState;

    document.getElementById("val-altitude").innerHTML = `${state.altitude.toFixed(1)} <span class="unit">m</span>`;
    document.getElementById("val-descent-rate").innerHTML = `${state.descentRate.toFixed(1)} <span class="unit">m/s</span>`;
    document.getElementById("val-temp").innerHTML = `${state.temperature.toFixed(1)} <span class="unit">°C</span>`;
    document.getElementById("val-pressure").innerHTML = `${state.pressure.toFixed(1)} <span class="unit">hPa</span>`;
    document.getElementById("val-humidity").innerHTML = `${state.humidity.toFixed(1)} <span class="unit">%</span>`;
    document.getElementById("val-battery").innerHTML = `${state.battery.toFixed(2)} <span class="unit">V</span>`;

    document.getElementById("val-lat").textContent = `${state.latitude.toFixed(6)}°`;
    document.getElementById("val-lng").textContent = `${state.longitude.toFixed(6)}°`;

    // GPS Subtitle coords
    document.getElementById("gps-coords-subtitle").textContent = `COORD: ${state.latitude.toFixed(5)} , ${state.longitude.toFixed(5)}`;

    // Signal level display
    const sigValEl = document.getElementById("val-signal");
    const sigContainer = document.querySelector(".signal-strength-container");
    sigValEl.textContent = `${state.gpsSignal}%`;

    // Level class assignment
    let level = 0;
    if (state.gpsSignal > 0 && state.gpsSignal <= 20) level = 1;
    else if (state.gpsSignal > 20 && state.gpsSignal <= 50) level = 2;
    else if (state.gpsSignal > 50 && state.gpsSignal <= 75) level = 3;
    else if (state.gpsSignal > 75 && state.gpsSignal <= 90) level = 4;
    else if (state.gpsSignal > 90) level = 5;

    sigContainer.className = `signal-strength-container level-${level}`;

    // Attitude text values
    document.getElementById("val-roll").textContent = `${state.roll.toFixed(1)}°`;
    document.getElementById("val-pitch").textContent = `${state.pitch.toFixed(1)}°`;
    document.getElementById("val-yaw").textContent = `${state.yaw.toFixed(1)}°`;

    // Process Error monitors styling
    updateErrorBitnessUI();
}

/**
 * Modifies the CSS flashing alerts depending on the 4-digit code bitmask.
 */
function updateErrorBitnessUI() {
    const errorDisplay = document.getElementById("error-code-display");
    const codeStr = state.errorCode.join("");
    errorDisplay.textContent = codeStr;

    // Check if any fault is active (digit is 1)
    const hasFault = state.errorCode.includes(1);

    if (hasFault) {
        errorDisplay.classList.add("fault-active");
    } else {
        errorDisplay.classList.remove("fault-active");
    }

    // Toggle individual text indicators
    const ind1 = document.getElementById("err-indicator-1");
    const ind2 = document.getElementById("err-indicator-2");
    const ind3 = document.getElementById("err-indicator-3");
    const ind4 = document.getElementById("err-indicator-4");

    const setIndicatorDot = (element, isFault) => {
        const dot = element.querySelector(".ind-dot");
        if (isFault) {
            dot.className = "ind-dot red-flash";
            element.style.color = "var(--danger-color)";
        } else {
            dot.className = "ind-dot green";
            element.style.color = "var(--muted-color)";
        }
    };

    setIndicatorDot(ind1, state.errorCode[0] === 1);
    setIndicatorDot(ind2, state.errorCode[1] === 1);

    // For payload separation: Digit 3 is 1 when failure/not separated yet, 0 when successful.
    // If separated successfully, green. If descent started but separation failed, show fault.
    const separationFault = state.errorCode[2] === 1 && state.currentTime > 25;
    setIndicatorDot(ind3, separationFault);
    if (state.errorCode[2] === 0) {
        ind3.style.color = "var(--success-color)";
    }

    // Parachute active indicator: 0 = inactive, 1 = active (not technically a 'fault' but warning state)
    const chuteDot = ind4.querySelector(".ind-dot");
    if (state.errorCode[3] === 1) {
        chuteDot.className = "ind-dot green";
        chuteDot.style.background = "var(--accent-color)";
        chuteDot.style.boxShadow = "0 0 8px var(--accent-color)";
        ind4.style.color = "var(--accent-color)";
    } else {
        chuteDot.className = "ind-dot green";
        ind4.style.color = "var(--muted-color)";
    }
}

/**
 * Appends the newest sensor records to the Chart.js lines, cropping arrays to max 50 values.
 */
function appendTelemetryToCharts() {
    const timeLabel = state.metString.substring(3); // Show MM:SS on charts for width constraint

    const appendData = (chart, value) => {
        if (!chart) return;
        chart.data.labels.push(timeLabel);
        chart.data.datasets[0].data.push(value);

        if (chart.data.labels.length > 50) {
            chart.data.labels.shift();
            chart.data.datasets[0].data.shift();
        }
        chart.update('none'); // Update without full recalculation transition for high performance
    };

    appendData(charts.altitude, state.altitude);
    appendData(charts.temp, state.temperature);
    appendData(charts.pressure, state.pressure);
    appendData(charts.descent, state.descentRate);
    appendData(charts.battery, state.battery);
}

/**
 * Shifts the Leaflet GPS marker and polyline paths.
 */
function updateMap() {
    if (!map || !cansatMarker) return;

    const newPos = [state.latitude, state.longitude];
    cansatMarker.setLatLng(newPos);

    trailCoordinates.push(newPos);
    cansatTrail.setLatLngs(trailCoordinates);

    // Dynamic centering map tracking
    if (state.isRunning && state.currentTime % 3 === 0) {
        map.panTo(newPos);
    }
}

/**
 * Render an aerospace artificial horizon.
 * Sky/Ground shifts on pitch, rolls on roll, and yaw details drawn on a custom HTML5 canvas.
 */
function drawAttitudeIndicator() {
    const canvas = document.getElementById("attitude-canvas");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const r = width / 2;

    ctx.clearRect(0, 0, width, height);

    // Save initial drawing context
    ctx.save();

    // Translate coordinates to center of gyro circle
    ctx.translate(r, r);

    // Rotate canvas context for Roll
    const rollRad = (state.roll * Math.PI) / 180;
    ctx.rotate(-rollRad);

    // Pitch translation offset (scale: 1.5 pixels per degree of pitch)
    const pitchOffset = state.pitch * 1.5;

    // Draw horizon clipping boundary circle
    ctx.beginPath();
    ctx.arc(0, 0, r - 10, 0, Math.PI * 2);
    ctx.clip();

    // Draw Sky (Neon Dark Blue half)
    ctx.fillStyle = "#1e3a5f";
    ctx.fillRect(-width, -height - pitchOffset, width * 2, height + pitchOffset);

    // Draw Ground (Card Dark Deep Blue half)
    ctx.fillStyle = "#0d1b2a";
    ctx.fillRect(-width, -pitchOffset, width * 2, height + pitchOffset);

    // Draw separating horizon lines
    ctx.strokeStyle = "rgba(30, 144, 255, 0.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r, -pitchOffset);
    ctx.lineTo(r, -pitchOffset);
    ctx.stroke();

    // Draw Pitch lines scale ladder
    ctx.strokeStyle = "rgba(226, 232, 240, 0.4)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "rgba(226, 232, 240, 0.6)";
    ctx.font = "8px Orbitron";
    ctx.textAlign = "center";

    const pitchTicks = [-30, -20, -10, 10, 20, 30];
    pitchTicks.forEach(tick => {
        const tickY = -tick * 1.5 - pitchOffset;
        ctx.beginPath();
        ctx.moveTo(-15, tickY);
        ctx.lineTo(15, tickY);
        ctx.stroke();
        ctx.fillText(String(tick), -25, tickY + 3);
        ctx.fillText(String(tick), 25, tickY + 3);
    });

    // Restore rotation transformations
    ctx.restore();

    // DRAW FIXED WIDGET OVERLAYS (Aircraft and roll indicators)
    // Draw outer casing bezel border
    ctx.strokeStyle = "#1e3a5f";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(r, r, r - 5, 0, Math.PI * 2);
    ctx.stroke();

    // Draw central aircraft miniature silhouette (yellow static shape)
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;

    // Left Wing
    ctx.beginPath();
    ctx.moveTo(r - 45, r);
    ctx.lineTo(r - 15, r);
    ctx.lineTo(r - 15, r + 8);
    ctx.stroke();

    // Right Wing
    ctx.beginPath();
    ctx.moveTo(r + 45, r);
    ctx.lineTo(r + 15, r);
    ctx.lineTo(r + 15, r + 8);
    ctx.stroke();

    // Center pivot point
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(r, r, 4, 0, Math.PI * 2);
    ctx.fill();

    // Draw roll indicator triangle at the top apex
    ctx.fillStyle = "rgba(30, 144, 255, 0.8)";
    ctx.beginPath();
    ctx.moveTo(r, 8);
    ctx.lineTo(r - 6, 18);
    ctx.lineTo(r + 6, 18);
    ctx.closePath();
    ctx.fill();
}

/**
 * Access WebRTC APIs to bind user webcam video stream to the console display.
 */
async function startWebcam() {
    const video = document.getElementById("cam-video");
    const staticOverlay = document.getElementById("video-static");
    const btnStart = document.getElementById("btn-cam-start");
    const btnStop = document.getElementById("btn-cam-stop");
    const statusText = document.getElementById("video-status-text");
    const recDot = document.getElementById("rec-dot");
    const recStatus = document.getElementById("overlay-rec-status");

    logEvent("INFO", "Initializing local camera transponder link...");

    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240 },
            audio: false
        });

        video.srcObject = mediaStream;
        video.classList.remove("hidden");
        staticOverlay.classList.add("hidden");

        btnStart.disabled = true;
        btnStop.disabled = false;

        statusText.textContent = "ONLINE (STREAMING)";
        statusText.style.color = "var(--success-color)";

        recDot.classList.add("active");
        recStatus.textContent = "REC";
        recStatus.style.color = "var(--danger-color)";

        logEvent("SUCCESS", "Video camera feed operational. Bandwidth sync OK.");

        // Start camera clock overlay
        setInterval(() => {
            const now = new Date();
            document.getElementById("overlay-time").textContent = now.toTimeString().split(' ')[0];
        }, 1000);

    } catch (err) {
        logEvent("DANGER", "CAMERA ERROR: Media handshake failed. Check webcam permissions.");
        console.error("Camera acquisition failure:", err);
    }
}

/**
 * Dismantles camera streaming objects.
 */
function stopWebcam() {
    const video = document.getElementById("cam-video");
    const staticOverlay = document.getElementById("video-static");
    const btnStart = document.getElementById("btn-cam-start");
    const btnStop = document.getElementById("btn-cam-stop");
    const statusText = document.getElementById("video-status-text");
    const recDot = document.getElementById("rec-dot");
    const recStatus = document.getElementById("overlay-rec-status");

    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }

    video.srcObject = null;
    video.classList.add("hidden");
    staticOverlay.classList.remove("hidden");

    btnStart.disabled = false;
    btnStop.disabled = true;

    statusText.textContent = "OFFLINE";
    statusText.style.color = "var(--muted-color)";

    recDot.classList.remove("active");
    recStatus.textContent = "STBY";
    recStatus.style.color = "var(--text-color)";

    logEvent("WARNING", "Camera streaming terminated by command center.");
}

/**
 * Downloads active mission telemetry records as a CSV spreadsheet.
 */
function exportCSV() {
    if (state.history.length === 0) {
        logEvent("WARNING", "Export rejected: No telemetry records collected yet.");
        alert("No telemetry data to export. Please start telemetry streaming first.");
        return;
    }

    logEvent("INFO", "Compiling telemetry data into CSV format...");

    const headers = [
        "Packet Count",
        "Mission Elapsed Time (MET)",
        "Mission State",
        "Altitude (m)",
        "Descent Rate (m/s)",
        "Temperature (C)",
        "Pressure (hPa)",
        "Humidity (%)",
        "Battery Voltage (V)",
        "Latitude (N)",
        "Longitude (E)",
        "Error Bitmask"
    ];

    const csvRows = [headers.join(",")];

    state.history.forEach(row => {
        const values = [
            row.packet,
            `"${row.met}"`,
            `"${row.state}"`,
            row.altitude,
            row.descentRate,
            row.temp,
            row.pressure,
            row.humidity,
            row.battery,
            row.lat,
            row.lng,
            `"${row.errCode}"`
        ];
        csvRows.push(values.join(","));
    });

    const csvContent = "data:text/csv;charset=utf-8," + csvRows.join("\n");
    const encodedUri = encodeURI(csvContent);

    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `CanSat_Telemetry_Log_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    logEvent("SUCCESS", `Telemetry exported successfully. Saved ${state.history.length} frames.`);
}

/**
 * Triggers serial downloads of current Chart.js graphs as PNG snapshots.
 */
function exportCharts() {
    logEvent("INFO", "Exporting telemetric charts as PNG captures...");

    const exportSingleChart = (chartInstance, fileName) => {
        if (!chartInstance) return;
        const imageURI = chartInstance.toBase64Image();
        const link = document.createElement("a");
        link.download = `${fileName}.png`;
        link.href = imageURI;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    exportSingleChart(charts.altitude, "CanSat_Chart_Altitude");
    exportSingleChart(charts.temp, "CanSat_Chart_Temperature");
    exportSingleChart(charts.pressure, "CanSat_Chart_Pressure");
    exportSingleChart(charts.descent, "CanSat_Chart_DescentRate");
    exportSingleChart(charts.battery, "CanSat_Chart_BatteryVoltage");

    logEvent("SUCCESS", "Graph images exported successfully.");
}
