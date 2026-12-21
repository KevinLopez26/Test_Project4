/** Netcode numbers. The relay (`net/relay.js`) and the game (`scripts/net.js`) both read this one file. */
export const net = {
  /** Ticks per second the relay counts at; draum runs its own tick at the same rate. */
  tickRate: 60,

  /** Ticks a client waits before applying another seat's input. Hides latency, keeps the delay fair. */
  inputDelay: 6,

  /** Seats in the one game. draum v1 has no lobbies: a fifth client is turned away. */
  maxPlayers: 4,

  /** The relay serves the built page and the socket from one port, so friends get one URL. */
  port: 8080,
  socketPath: '/ws',

  /** How often each seat sends its pose, and how hard a remote body chases it. */
  snapshotEvery: 10,
  chaseLerp: 0.35,
  teleportPast: 2,
};
