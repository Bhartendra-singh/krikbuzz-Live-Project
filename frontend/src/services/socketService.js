import {
  DEFAULT_MATCH_ID,
  CONNECTION_STATUS,
  WS_RECONNECT_DELAY,
  WS_MAX_RECONNECT_DELAY,
  buildWebSocketUrl,
} from "@/constants/config";

// Connect to the live match server
export function connectMatchSocket({
  matchId = DEFAULT_MATCH_ID,
  since,
  onEvent,
  onStatus = () => {},
}) {
  // Validate starting sequence
  if (
    !Number.isSafeInteger(since) ||
    since < 0 ||
    since > 2147483647
  ) {
    throw new Error("Invalid starting sequence");
  }

  let lastSeq = since;
  let socket = null;
  let timer = null;

  let delay = WS_RECONNECT_DELAY;
  let stopped = false;

  // Close the current connection
  function closeSocket() {
    const oldSocket = socket;

    socket = null;

    oldSocket?.close();
  }

  // Reconnect with increasing delay
  function reconnect() {
    if (stopped || timer !== null) return;

    if (!navigator.onLine) {
      handleOffline();
      return;
    }

    onStatus(CONNECTION_STATUS.RECONNECTING);

    timer = setTimeout(connect, delay);

    delay = Math.min(
      delay * 2,
      WS_MAX_RECONNECT_DELAY
    );
  }

  // Establish WebSocket connection
  function connect() {
    timer = null;

    if (stopped || socket) return;

    if (!navigator.onLine) {
      handleOffline();
      return;
    }

    onStatus(CONNECTION_STATUS.CONNECTING);

    const url = buildWebSocketUrl(matchId, lastSeq);

    const client = new WebSocket(url);

    socket = client;

    // Connection established
    client.onopen = () => {
      if (socket !== client) return;

      onStatus(CONNECTION_STATUS.CONNECTED);
    };

    // Receive events from backend
    client.onmessage = (message) => {
      if (socket !== client) return;

      let event;

      try {
        event = JSON.parse(message.data);
      } catch {
        console.warn("Invalid WebSocket message");
        return;
      }

      // Ignore events from another match
      if (event?.matchId !== matchId) return;

      // Handle ball delivery sequence
      if (event.type === "ball") {
        if (!Number.isSafeInteger(event.seq)) {
          return;
        }

        // Ignore duplicate or old deliveries
        if (event.seq <= lastSeq) {
          return;
        }

        // Recover missing deliveries
        if (event.seq !== lastSeq + 1) {
          closeSocket();
          reconnect();
          return;
        }

        lastSeq = event.seq;

        delay = WS_RECONNECT_DELAY;
      }

      // Pass event to React
      onEvent(event);
    };

    // Handle connection errors
    client.onerror = () => {
      if (socket !== client) return;

      console.warn("WebSocket connection error");
    };

    // Reconnect after unexpected disconnection
    client.onclose = () => {
      if (socket !== client) return;

      socket = null;

      reconnect();
    };
  }

  // Handle internet disconnection
  function handleOffline() {
    clearTimeout(timer);

    timer = null;

    closeSocket();

    onStatus(CONNECTION_STATUS.OFFLINE);
  }

  // Reconnect when internet returns
  function handleOnline() {
    clearTimeout(timer);

    delay = WS_RECONNECT_DELAY;

    connect();
  }

  // Listen for network changes
  window.addEventListener("offline", handleOffline);
  window.addEventListener("online", handleOnline);

  // Start connection
  connect();

  // Cleanup when component unmounts
  return function disconnect() {
    stopped = true;

    clearTimeout(timer);

    window.removeEventListener("offline", handleOffline);
    window.removeEventListener("online", handleOnline);

    closeSocket();
  };
}