
let socket = null;
let audioContext = null;

const VOLUME = 0.7;
const RECONNECT_DELAY_INITIAL = 1000;
const RECONNECT_DELAY_MAX = 30000;

let reconnectDelay = RECONNECT_DELAY_INITIAL;
let reconnectTimer = null;
let reconnecting = false;

function initializeAudio() {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      console.error("[OBS BEEPER] AudioContext no disponible.");
      return;
    }

    if (!audioContext) {
      audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume().catch(error => {
        console.error("[OBS BEEPER] No se pudo activar el audio:", error);
      });
    }
  } catch (error) {
    console.error("[OBS BEEPER] Error inicializando audio:", error);
  }
}

function playBeep() {
  if (!audioContext) {
    initializeAudio();
  }

  if (!audioContext) return;

  const play = () => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 880;

    gain.gain.setValueAtTime(
      Math.max(VOLUME * 0.15, 0.0001),
      audioContext.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      audioContext.currentTime + 0.15
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.15);
  };

  if (audioContext.state === "suspended") {
    audioContext.resume()
      .then(play)
      .catch(error => {
        console.error("[OBS BEEPER] Error reproduciendo sonido:", error);
      });
  } else {
    play();
  }
}

function connect() {
  if (
    socket &&
    (socket.readyState === WebSocket.OPEN ||
     socket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  const protocol =
    location.protocol === "https:" ? "wss:" : "ws:";

  const url = `${protocol}//${location.host}/ws`;

  console.log("[OBS BEEPER] Conectando a Cloudflare...");

  socket = new WebSocket(url);

  socket.onopen = () => {
    console.log("[OBS BEEPER] Conexión establecida.");
    reconnectDelay = RECONNECT_DELAY_INITIAL;
    reconnecting = false;
  };

  socket.onmessage = event => {
    try {
      const data = JSON.parse(event.data);

      if (data.type === "connected") {
        console.log("[OBS BEEPER] Worker conectado.");
      }

      if (data.type === "chat_message") {
        console.log(
          `[OBS BEEPER] Mensaje recibido desde ${data.platform}.`
        );

        playBeep();
      }
    } catch (error) {
      console.error("[OBS BEEPER] Error procesando mensaje:", error);
    }
  };

  socket.onerror = error => {
    console.error("[OBS BEEPER] Error de WebSocket:", error);
  };

  socket.onclose = () => {
    console.warn("[OBS BEEPER] Conexión cerrada.");
    socket = null;
    scheduleReconnect();
  };
}

function scheduleReconnect() {
  if (reconnecting) return;

  reconnecting = true;

  console.log(
    `[OBS BEEPER] Reconectando en ${reconnectDelay / 1000} segundos...`
  );

  reconnectTimer = setTimeout(() => {
    reconnecting = false;
    connect();
  }, reconnectDelay);

  reconnectDelay = Math.min(
    reconnectDelay * 2,
    RECONNECT_DELAY_MAX
  );
}

// Inicialización automática para OBS.
initializeAudio();
connect();

console.log("[OBS BEEPER] Sistema iniciado.");
