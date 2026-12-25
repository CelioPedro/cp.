// The privacy page: shows the current cookie choice and lets the visitor change it.
import "./fonts.css";
import "./privacy.css";
import { consent, setConsent, startConsent, trackWhatsApp } from "./consent.js";

const status = document.querySelector(".pv-status");
const say = () => {
  const c = consent();
  status.textContent =
    c === "granted" ? "Escolha atual: você aceitou os cookies de medição."
    : c === "denied" ? "Escolha atual: você recusou os cookies de medição."
    : "Você ainda não escolheu. Nenhum cookie de medição está ativo.";
};
document.querySelectorAll(".pv-choice button").forEach((b) => b.addEventListener("click", () => (setConsent(b.value), say())));
say();
trackWhatsApp();
startConsent({ notice: false });
