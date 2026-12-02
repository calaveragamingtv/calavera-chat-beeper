
let socket = null;
let audioContext = null;
let audioReadyPromise = null;
let audioWarmed = false;

const VOLUME = 0.7;
const BEEP_GAIN = 0.5;
const BEEP_FREQUENCY = 880;
const BEEP_DURATION = 0.15;

const RECONNECT_DELAY_INITIAL = 1000;
const RECONNECT_DELAY_MAX = 30000;

let reconnectDelay = RECONNECT_DELAY_INITIAL;
let reconnectTimer = null;
let reconnecting = false;

function initializeAudio() {
  if (
    audioReadyPromise &&
    audioContext &&
    audioContext.state === "running"
  ) {
    return audioReadyPromise;
  }

  audioReadyPromise = (async () => {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("AudioContext no disponible.");
    }

    if (!audioContext) {
      audioContext = new AudioContextClass();
    }

    if (audioContext.state !== "running") {
      await audioContext.resume();
    }

    if (audioContext.state !== "running") {
      throw new Error("El contexto de audio no está activo.");
    }

    if (!audioWarmed) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const startAt = audioContext.currentTime;

      gain.gain.setValueAtTime(0, startAt);

      oscillator.connect(gain);
      gain.connect(audioContext.destination);

      oscillator.start(startAt);
      oscillator.stop(startAt + 0.05);

      audioWarmed = true;
      console.log("[OBS BEEPER] Audio preparado.");
    }

    return audioContext;
  })().catch(error => {
    audioReadyPromise = null;
    throw error;
  });

  return audioReadyPromise;
}

async function playBeep() {
  try {
    await initializeAudio();

    if (!audioContext || audioContext.state !== "running") {
      console.warn("[OBS BEEPER] Audio todavía no está disponible.");
      return;
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    const startAt = audioContext.currentTime + 0.03;
    const peakVolume = Math.max(VOLUME * BEEP_GAIN, 0.0001);

    oscillator.type = "sine";
    oscillator.frequency.value = BEEP_FREQUENCY;

    gain.gain.setValueAtTime(peakVolume, startAt);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      startAt + BEEP_DURATION
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start(startAt);
    oscillator.stop(startAt + BEEP_DURATION);
  } catch (error) {
    console.error("[OBS BEEPER] Error reproduciendo sonido:", error);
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

  const url = \`\${protocol}//\${location.host}/ws\`;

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
          \`[OBS BEEPER] Mensaje recibido desde \${data.platform}.\`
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
    \`[OBS BEEPER] Reconectando en \${reconnectDelay / 1000} segundos...\`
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

initializeAudio().catch(error => {
  console.error("[OBS BEEPER] No se pudo preparar el audio:", error);
});

connect();

console.log("[OBS BEEPER] Sistema iniciado.");
