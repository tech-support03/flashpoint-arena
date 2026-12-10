# Flashpoint Arena

A fast first-person arena shooter that runs in the browser. There are no accounts and no public lobbies: one player hosts a **private room** and shares a 5-character code or invite link with friends.

**Play:** https://tech-support03.github.io/flashpoint-arena/

## Modes
- **Free-for-All**: first to the kill limit wins.
- **Team Deathmatch**: Team Ember vs Team Tide.
- **Arsenal**: every 2 kills moves you to the next weapon. One kill with the final pistol wins.
- **Offline practice**: play against bots with no network.

Hosts can add bots (0–10) to any match, and pick the map (Quarry, Depot, Courtyard), the time limit and the kill limit.

## Controls
WASD move · Shift sprint · C crouch (slide while sprinting) · Space jump · LMB fire · RMB aim · R reload · 1/2/Q swap weapons · Tab scoreboard · Esc menu/settings

## How it works
- Rendering: [three.js](https://threejs.org/), loaded from a CDN, so there is no build step.
- Multiplayer: peer-to-peer WebRTC through [PeerJS](https://peerjs.com/). The host's browser runs the match (health, kills, respawns, bots), and players connect to it directly. The free public PeerJS server is used only to set up the connection.
- Some strict networks (symmetric NAT, some corporate or school Wi-Fi) block direct peer connections. If joining fails, try another network.
