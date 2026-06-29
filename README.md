# Possiible — Discord-like Chat App

A real-time chat application with a Discord-style interface: server list, text channels, live messaging, and user list.

---

## How to run this (step by step)

This guide assumes you’ve never used Node.js or the terminal before.

### Step 1: Install Node.js

The app is built with **Node.js**. You need it installed before anything else.

1. Open your browser and go to: **https://nodejs.org**
2. You’ll see two big buttons. Click the green one that says **LTS** (recommended).
3. Run the downloaded installer. Click **Next** through the steps (defaults are fine).
4. When it says “Finish,” click it and **close any open terminals or Cursor**. This makes sure your computer picks up Node.

**Check it worked:** Open a **new** terminal (in Cursor: **Terminal → New Terminal** or **Ctrl+`**). Type:

```text
node -v
```

Press Enter. You should see a version number (e.g. `v20.10.0`). If you see “not recognized” or an error, Node isn’t installed or the terminal was opened before installation—try closing everything and opening Cursor again.

---

### Step 2: Open the project folder in the terminal

The terminal runs commands in a “current folder.” We need that folder to be your project.

1. In Cursor, open the **Terminal** (Terminal → New Terminal, or **Ctrl+`**).
2. Type this **exactly** (including the quotes) and press Enter:

```text
cd "c:\Users\Antho\OneDrive\Desktop\Possiible discord"
```

3. Press Enter. The next line might show that path—that’s good. You’re now “in” the project folder.

---

### Step 3: Install the app’s dependencies

The app uses extra code (“packages”) that aren’t in the folder yet. We install them with **npm** (it comes with Node).

1. Make sure you’re in the project folder (you ran the `cd` command in Step 2).
2. Type this and press Enter:

```text
npm install
```

3. Wait. You’ll see a lot of text; that’s normal. When it finishes, the line where you type will come back (no error in red).
4. Now install the frontend’s packages. Type each line and press Enter:

```text
cd client
```

then:

```text
npm install
```

5. Go back to the main project folder:

```text
cd ..
```

If any step says **“npm is not recognized”**, Node isn’t in your PATH—go back to Step 1 and restart Cursor after installing Node.

---

### Step 4: Start the app

You’ll run **one command** that starts both the server (backend) and the website (frontend).

1. Make sure you’re in the **main** project folder (the one that has `server` and `client` folders). If you’re not sure, run:

```text
cd "c:\Users\Antho\OneDrive\Desktop\Possiible discord"
```

2. Type and press Enter:

```text
npm run dev
```

3. You should see two things start: one for the server (port 3001) and one for the client (port 5173). **Leave this terminal open.** If you close it, the app stops.

---

### Step 5: Open the app in your browser

1. Open your web browser (Chrome, Edge, Firefox, etc.).
2. In the address bar, type:

```text
http://localhost:5173
```

3. Press Enter.

You should see the Discord-like interface: servers on the left, channels, a chat area, and a place to type messages.

**Try it with two “users”:** Open a **second tab** (or another browser), go to **http://localhost:5173** again. Type a message in one tab—it should appear in the other tab right away.

---

### Stopping the app

In the terminal where `npm run dev` is running, press **Ctrl+C**. That stops both the server and the frontend. You can run `npm run dev` again anytime to start them again.

---

## Features

- **Server & channel sidebar** — Switch between servers and text channels
- **Real-time messaging** — Messages appear instantly for everyone in the channel (WebSockets)
- **User list** — See who’s online; edit your display name
- **Dark theme** — Discord-inspired colors (blurple accent, dark grays)

## Quick Start

### 1. Install dependencies

From the project root:

```bash
npm run install:all
```

### 2. Run the app

Start both the backend and frontend:

```bash
npm run dev
```

- **Backend** runs at http://localhost:3001  
- **Frontend** runs at http://localhost:5173  

Open http://localhost:5173 in your browser. Open multiple tabs or windows to see real-time messages between users.

## Scripts

| Command | Description |
|--------|-------------|
| `npm run install:all` | Install root + client dependencies |
| `npm run dev` | Run server + client together |
| `npm run server` | Run only the backend (port 3001) |
| `npm run client` | Run only the frontend (port 5173) |

## Tech Stack

- **Frontend:** React 18, Vite, Socket.io client
- **Backend:** Node.js, Express, Socket.io
- **Styling:** Plain CSS (Discord-like variables)

## Project Structure

```
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # ServerList, ChannelList, Chat, UserPanel
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── index.html
├── server/
│   └── index.js            # Express + Socket.io server
├── package.json
└── README.md
```

Messages and channel state are kept in memory; restarting the server clears them. For production you’d add a database and authentication.
