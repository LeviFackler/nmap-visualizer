# NetMap // Nmap XML Topology Visualizer

A browser-based, client-side interactive network topology visualizer that parses Nmap XML scan files (`-oX`) and renders discovered hosts as an interactive graph. All XML parsing happens locally in the browser using the native `DOMParser` API—no backend or external uploads are required.

## What It Does

- **Interactive Topology Map:** Renders all discovered `up` hosts as custom node cards with OS/device icons (Router, Linux, Windows, IoT, Unknown), IP address, resolved hostname, latency, and open port counts.
- **Automatic Grouping & Routing:** Connects hosts via `<trace>` (traceroute) hops when available, or automatically groups hosts by `/24` subnet onto virtual subnet hub nodes.
- **Layout Modes & Controls:** Switch between **Hierarchical** (Dagre) and **Radial** layouts, with pan, zoom, fit-to-view, and a color-coded MiniMap.
- **Live Filtering:** Filter nodes in real time by IP, hostname, port number (e.g., `443`), service name (e.g., `ssh`), product, OS, or NSE script ID.
- **Slide-Over Host Details:** Click any host node to inspect Host Overview (IPv4/IPv6, MAC, Vendor, Latency, Uptime), OS Detection accuracy matches, a searchable/sortable Ports & Services table, and collapsible monospace NSE Script outputs.
- **Audit-Ready Exports:** Export the full fitted topology map (regardless of zoom/pan) as a **High-Res PNG** or a multi-page **Landscape Audit PDF** (Page 1: executive header, topology map, and legend; Page 2+: sortable Host Inventory Appendix table) in either **Audit / Print Mode (White Background)** or **Dark Mode**.
- **Built-In Sample Scan:** Click **Load Sample Scan** to explore the interface immediately without needing an XML file on hand.

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or later) and `npm`

### 1. Install Dependencies

```bash
npm install
```

### 2. Start the App

```bash
npm run dev
```

Vite will start the local development server and print the URL in your terminal.

### 3. Access the App

Once running, open your browser and go to:

```text
http://localhost:5173/
```

*(If started with `--host 127.0.0.1`, open `http://127.0.0.1:5173/`.)*

From the web interface, you can either:
- Drag and drop an Nmap `.xml` file anywhere onto the window,
- Click **Upload XML** in the top toolbar, or
- Click **Load Sample Scan** to test with realistic mock data.

### 4. Stop the App

In the terminal where `npm run dev` is running, press:

```text
Ctrl + C
```

*(You can also press `q` followed by `Enter` in the Vite CLI prompt to quit cleanly.)*

---

## Generating Compatible Nmap XML Scans

This app consumes standard Nmap XML files generated with the `-oX <filename>.xml` flag.

### Recommended Full Scan (Best Detail)

Run with `sudo` to include service/version detection (`-sV`), OS fingerprinting (`-O`), default NSE scripts (`-sC`), MAC/vendor discovery, and traceroute hops (`--traceroute`):

```bash
sudo nmap -sS -sV -O -sC --traceroute -oX network-scan.xml 192.168.1.0/24
```

### Unprivileged Scan (No `sudo` Required)

If you don't have root privileges, you can run a TCP connect scan with service detection and scripts (MAC addresses and OS fingerprints will be omitted and handled gracefully by the UI):

```bash
nmap -sT -sV -sC -oX network-scan.xml 192.168.1.0/24
```

### Faster Host & Top-Ports Scan

For quicker discovery across larger subnets:

```bash
sudo nmap -F -sV -O --traceroute -oX quick-scan.xml 192.168.1.0/24
```

> **Note:** Only scan networks and hosts you own or have explicit authorization to test.

---

## Additional Scripts

```bash
# Run unit tests (parser, layout engine, and search filters)
npm test

# Type-check and build for production
npm run build

# Preview the production build locally
npm run preview
```
