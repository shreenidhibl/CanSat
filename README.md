# 🚀 CanSat Mission Control System (Ground Control Software)

A professional aerospace-inspired **Ground Control Software (GCS)** designed for monitoring and controlling a CanSat mission in real time.

This project simulates a complete mission control environment similar to systems used by modern space agencies, providing live telemetry visualization, mission commands, GPS tracking, flight attitude monitoring, data logging, and emergency control features.

---

## 🌌 Project Overview

The **CanSat Mission Control System** acts as the communication interface between a simulated CanSat payload and the ground operator.

The dashboard provides:

* 📡 Live telemetry monitoring
* 📊 Real-time sensor graph visualization
* 🌍 GPS tracking and mission trajectory
* 🧭 Flight attitude and orientation display
* 🎥 Video telemetry system
* ⚠️ Mission fault monitoring
* 🎮 Command and control interface
* 📝 Telemetry logging and event recording
* 💾 Data export capabilities

---

## ✨ Features

### 📡 Real-Time Telemetry Dashboard

Monitor critical mission parameters:

* 📦 Packet count
* ⏱️ Mission elapsed time
* 🛰️ Mission status
* ⛰️ Altitude
* 🌡️ Temperature
* 🌬️ Pressure
* 💧 Humidity
* 🔋 Battery voltage
* 📍 GPS coordinates
* 📶 Satellite signal strength

---

### 🎮 Mission Command Center

Control critical CanSat operations:

* 🚀 Payload separation command
* 🪂 Emergency parachute deployment
* 🔁 Redundant system activation
* 🟢 Live command execution status

---

### ⚠️ Flight Error Monitoring System

A 4-digit intelligent fault detection system:

| Error Code | Description                      |
| ---------- | -------------------------------- |
| 🟢 0000    | All systems operating normally   |
| 🔴 1000    | Unsafe descent rate detected     |
| 🔴 0100    | GPS communication failure        |
| 🔴 0010    | Payload separation failure       |
| 🔴 0001    | Emergency parachute activated    |
| 🔴 1111    | Multiple critical mission faults |

---

## 📊 Real-Time Data Visualization

The system continuously generates and displays:

* 📈 Altitude graph
* 🌡️ Temperature graph
* 🌬️ Pressure graph
* 🔋 Battery voltage graph
* 📉 Descent rate graph

Dynamic graphs help operators analyze the health and performance of the mission.

---

## 🌍 GPS Mission Tracking

Features include:

* 📍 Live CanSat position tracking
* 🗺️ Interactive mission map
* 🛰️ Simulated trajectory path
* 🔄 Continuous location updates

---

## 🧭 Flight Attitude System

Monitor the orientation of the CanSat using:

* ↔️ Roll angle
* ⬆️ Pitch angle
* 🔄 Yaw angle

The visualization helps determine the payload's stability during flight.

---

## 🎥 Video Telemetry

The dashboard includes a live video monitoring system:

* ▶️ Start camera feed
* ⏹️ Stop camera feed
* 🟢 Camera status monitoring

---

## 💾 Data Management

Mission data can be managed using:

* 📄 CSV telemetry export
* 📸 Graph image export
* 🔄 Mission reset
* 📝 Event logging
* 🗃️ Telemetry history storage

---

## 🛠️ Technology Stack

| Technology        | Purpose                                |
| ----------------- | -------------------------------------- |
| 🌐 HTML5          | Application structure                  |
| 🎨 CSS3           | UI styling and responsive design       |
| ⚡ JavaScript      | Real-time simulation and interactivity |
| 📊 Chart.js       | Live telemetry graphs                  |
| 🗺️ Leaflet.js    | GPS mapping and tracking               |
| 🎥 Web Camera API | Video telemetry system                 |

---

## 📂 Project Structure

```
CanSat-Mission-Control/
│
├── index.html       # Main dashboard layout
├── style.css        # Aerospace UI styling
├── script.js        # Telemetry simulation & controls
│
└── README.md
```

---

## ▶️ How to Run

1. Clone or download the repository.
2. Open the project folder.
3. Launch `index.html` in any modern browser.
4. Click **Start Telemetry** to begin the mission simulation.
5. Explore the mission controls, graphs, GPS tracking, and camera systems.

---

## 🧪 Mission Simulation Workflow

```
CanSat Payload
       ↓
Telemetry Transmission
       ↓
Ground Control Software
       ↓
Data Processing & Visualization
       ↓
Mission Monitoring & Commands
```

---

## 🎯 Future Enhancements

Potential improvements:

* ☁️ Cloud telemetry storage
* 🤖 AI-based anomaly detection
* 📡 Real microcontroller integration
* 🛰️ Satellite communication simulation
* 🥽 3D CanSat model visualization
* 🔐 Secure mission authentication

---

## 📸 Project Demonstration

Add screenshots of:

* 🖥️ Main Mission Dashboard
* 📊 Live telemetry graphs
* 🌍 GPS tracking system
* ⚠️ Error monitoring panel
* 🎮 Mission command controls

---

## 👨‍🚀 Conclusion

The **CanSat Mission Control System** demonstrates the fundamental concepts of aerospace telemetry, mission operations, and real-time data visualization.

By combining modern web technologies with aerospace-inspired design principles, the project provides a realistic simulation of how engineers monitor and control space missions from a ground station.

---

### 🌠 "Exploring Space Through Code and Innovation"
