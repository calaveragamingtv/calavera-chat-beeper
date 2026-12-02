
let socket = null;
let audioContext = null;
let audioEnabled = false;

const VOLUME = 0.7;
const BEEP_FREQUENCY = 880;
const BEEP_DURATION = 0.15;

const RECONNECT_DELAY_INITIAL = 1000;
const RECONNECT_DELAY_MAX = 30000;

let reconnectDelay = RECONNECT_DELAY_INITIAL;
let reconnectTimer = null;
let reconnecting = false;

const activationButton = document.getElementById("audioActivation");

async function initializeAudio() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) {
    throw new Error("AudioContext no disponible.");
  }

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }

  if (audioContext.state !== "running") {
    throw new Error("El contexto de audio no está activo.");
  }

  return audioContext;
}

activationButton.addEventListener("click", async () => {
  activationButton.disabled = true;
  activationButton.textContent = "ACTIVANDO...";

  try {
    await initializeAudio();

    audioEnabled = true;
    activationButton.classList.add("hidden");

    console.log("[OBS BEEPER] Audio activado manualmente.");

    // Beep de confirmación
    playBeep();

  } catch (error) {
    activationButton.disabled = false;
    activationButton.textContent = "REINTENTAR ACTIVACIÓN";

    console.error(
      "[OBS BEEPER] No se pudo activar el audio:",
      error
    );
  }
});

function playBeep() {
  if (!audioEnabled || !audioContext) {
    return;
  }

  if (audioContext.state !== "running") {
    console.warn("[OBS BEEPER] Audio suspendido. Intentando reanudar.");

    audioContext.resume()
      .then(() => {
        if (audioContext.state === "running") {
          playBeep();
        }
      })
      .catch(error => {
        console.error("[OBS BEEPER] Error reanudando audio:", error);
      });

    return;
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();

  const startAt = audioContext.currentTime;
  const stopAt = startAt + BEEP_DURATION;

  oscillator.type = "sine";
  oscillator.frequency.value = BEEP_FREQUENCY;

  gain.gain.setValueAtTime(
    Math.max(0.0001, VOLUME * 0.15),
    startAt
  );

  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    stopAt
  );

  oscillator.connect(gain);
  gain.connect(audioContext.destination);

  oscillator.start(startAt);
  oscillator.stop(stopAt);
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
      console.error(
        "[OBS BEEPER] Error procesando mensaje:",
        error
      );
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

connect();

console.log("[OBS BEEPER] Sistema iniciado.");
