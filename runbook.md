# Windows 11 Installation & Operations Runbook — NetMap // XML

This runbook provides step-by-step instructions to install, run, verify, and maintain **NetMap // XML** (Nmap XML Network Topology Visualizer) on a Windows 11 PC after cloning the repository from GitHub.

> **Architecture Note:** NetMap // XML runs 100% client-side in the browser using Vite + React. No database, backend service, or external cloud connectivity is required to parse scans or generate PNG/PDF audit reports.

---

## 1. Prerequisites

Open **Windows Terminal** (or **PowerShell**) and install **Git** and **Node.js (LTS)** if they are not already installed on the Windows 11 PC.

### Option A — Install via Windows Package Manager (`winget`) *(Recommended)*

```powershell
winget install --id Git.Git -e --source winget
winget install --id OpenJS.NodeJS.LTS -e --source winget
```

### Option B — Manual Installers

- **Git for Windows:** Download and run the installer from [git-scm.com/download/win](https://git-scm.com/download/win) (default options are fine).
- **Node.js (v18+ / LTS):** Download the Windows `.msi` installer from [nodejs.org](https://nodejs.org/) (leave **"Add to PATH"** checked).

### Verify Installations

**Close and reopen** Windows Terminal / PowerShell so your updated `PATH` takes effect, then verify:

```powershell
git --version
node -v
npm -v
```

You should see version numbers for all three commands (Node.js `v18.x` or newer; `v20+` LTS recommended).

> **PowerShell Execution Policy Note:** If `npm -v` fails with `cannot be loaded because running scripts is disabled on this system`, run the following once in PowerShell and retry:
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
> ```

---

## 2. Clone the Repository from GitHub

Choose a local folder for your projects (for example, `C:\Users\<YourUsername>\Projects`), clone the repository, and navigate into the project directory:

```powershell
mkdir $HOME\Projects -Force
cd $HOME\Projects
git clone https://github.com/<your-org-or-username>/nmap-visualizer.git
cd nmap-visualizer
```

*(Replace `<your-org-or-username>` with your actual GitHub repository URL. If using SSH, use `git@github.com:<your-org-or-username>/nmap-visualizer.git`.)*

---

## 3. Install Application Dependencies

From inside the `nmap-visualizer` folder, install all Node packages defined in `package.json`:

```powershell
npm install
```

> **Note:** `html-to-image` is intentionally pinned to `1.11.11` in `package.json` for reliable React Flow PNG/PDF exports—do not upgrade it without re-testing exports.

---

## 4. Verify the Setup (Optional but Recommended)

Run the automated unit test suite and production TypeScript build to confirm everything installed cleanly on Windows:

```powershell
npm test
npm run build
```

Expected result:
- `npm test` passes all unit tests (XML parser, subnet/traceroute layout, search filtering, and export helpers).
- `npm run build` compiles with zero TypeScript errors and outputs a static bundle to `dist\`.

---

## 5. Start, Access, and Stop the Application

### Start the App (Development Server)

```powershell
npm run dev
```

Vite will start and display output similar to:

```text
  VITE v6.x.x  ready in 180 ms

  ➜  Local:   http://localhost:5173/
  ➜  press h + enter to show help
```

### Access the App

Open **Microsoft Edge**, **Google Chrome**, or **Firefox** and navigate to:

```text
http://localhost:5173/
```

From the app interface you can:
1. Click **Load Sample Scan** to verify the interactive graph, details drawer, search bar, and Export menu immediately.
2. Drag and drop any Nmap `-oX` `.xml` file onto the browser window, or click **Upload XML**.
3. Click **Export** in the top bar to download a High-Res PNG or a multi-page Landscape Audit PDF (in **Audit / Print Mode (White)** or **Dark Mode**).

### Stop the App

In the PowerShell window running `npm run dev`, press:

```text
Ctrl + C
```

If prompted `Terminate batch job (Y/N)?`, press `Y` and `Enter` (or press `q` then `Enter` at the Vite prompt).

---

## 6. Running the Production Preview (Optional)

If you want to run the optimized static production build locally instead of the dev server:

```powershell
npm run build
npm run preview
```

Then open:

```text
http://localhost:4173/
```

*(Because the output in `dist\` is purely static HTML/JS/CSS, you can also host the contents of `dist\` on any internal IIS, Nginx, or SharePoint/static web server with no Node.js runtime needed in production.)*

---

## 7. Generating Compatible Nmap XML Files on Windows 11 (Optional)

If you also want to run Nmap scans from the same Windows 11 PC:

### Install Nmap + Npcap

```powershell
winget install --id Insecure.Nmap -e --source winget
```

Or download the official Windows installer (which bundles **Npcap**) from [nmap.org/download.html](https://nmap.org/download.html). Reopen PowerShell after installing.

### Run a Full Scan (Administrator PowerShell)

Open Windows Terminal as **Administrator** for SYN scanning (`-sS`), OS detection (`-O`), MAC/Vendor discovery, default NSE scripts (`-sC`), and traceroute hops (`--traceroute`):

```powershell
mkdir C:\Scans -Force
nmap -sS -sV -O -sC --traceroute -oX C:\Scans\network-scan.xml 192.168.1.0/24
```

### Run an Unprivileged Scan (Standard PowerShell)

If you do not have Administrator privileges:

```powershell
mkdir $HOME\Scans -Force
nmap -sT -sV -sC -oX $HOME\Scans\network-scan.xml 192.168.1.0/24
```

Then upload `network-scan.xml` into **NetMap // XML** at `http://localhost:5173/`.

> **Authorization Reminder:** Only run Nmap scans against networks and systems you own or have explicit written authorization to assess.

---

## 8. Updating from GitHub Later

Whenever new changes are pushed to GitHub, pull the latest code and refresh dependencies:

```powershell
cd $HOME\Projects\nmap-visualizer
git pull
npm install
npm run dev
```

---

## 9. Windows 11 Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `npm : File ...\npm.ps1 cannot be loaded because running scripts is disabled` | Default Windows PowerShell execution policy blocks `.ps1` shims | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` in PowerShell, or run commands via Command Prompt (`cmd.exe`). |
| `node` or `git` is not recognized after installing | Terminal opened before `PATH` was updated | Close all terminal windows and open a fresh Windows Terminal / PowerShell session. |
| Port `5173` is already in use | Another Vite or local dev server is using port `5173` | Start on a different port: `npm run dev -- --port 5174` and open `http://localhost:5174/`. |
| Windows Defender Firewall prompt appears | Node.js opened a local listening socket | Only allow **Private networks** if prompted, or cancel—`localhost` access still works without inbound firewall rules. |
| Corporate proxy blocks `npm install` | Enterprise TLS inspection or HTTP proxy | Configure npm proxy settings (`npm config set proxy ...` / `https-proxy ...`) or point `NODE_EXTRA_CA_CERTS` to your corporate root CA `.pem` file. |
