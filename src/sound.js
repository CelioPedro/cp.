// Sound layer. The reference synthesises UI ticks and a chord bed with Web Audio; this study build keeps the same
// controls and states (aria-pressed, labels, the bars) and leaves the audio itself for later.
export const sound = {
  on: false,
  ui() {},
  run() {},
  chapter() {},
  duck() {},
  scroll() {},
  enable() {
    this.on = true;
    sync();
  },
  disable() {
    this.on = false;
    sync();
  },
};

function sync() {
  const root = document.documentElement;
  root.classList.toggle("sound-on", sound.on);
  document.querySelectorAll(".sound-toggle").forEach((b) => {
    b.setAttribute("aria-pressed", String(sound.on));
    b.setAttribute("aria-label", sound.on ? "Som ligado. Desligar o som" : "Som desligado. Ligar o som");
    const l = b.querySelector(".hs-label");
    if (l) l.textContent = sound.on ? "Com som" : "Sem som";
  });
}

export function initSound() {
  document.querySelectorAll(".sound-toggle").forEach((b) =>
    b.addEventListener("click", () => (sound.on ? sound.disable() : sound.enable())),
  );
  sync();
}
