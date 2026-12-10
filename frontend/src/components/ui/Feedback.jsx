import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { requestMessage } from "../../utils/requestMessage";

const Feedback = createContext(null);
export const useFeedback = () => useContext(Feedback);
const headings = { success: "Listo", error: "No se pudo completar", warning: "Atención", info: "Información" };

export function FeedbackMessage({ text, kind = "error" }) {
  const { notify } = useFeedback();
  useEffect(() => {
    if (text) return notify(text, kind);
  }, [notify, text, kind]);
  return null;
}

export function FeedbackProvider({ children }) {
  const [message, setMessage] = useState(null);
  const [closing, setClosing] = useState(false);
  const [question, setQuestion] = useState("");
  const dialog = useRef(null);
  const answer = useRef(null);
  const notify = useCallback((text, kind = "success") => {
    const next = { text, kind };
    setClosing(false);
    setMessage(next);
    return () => setMessage((current) => current === next ? null : current);
  }, []);
  useEffect(() => {
    if (!message) return undefined;
    const fadeTimer = setTimeout(() => setClosing(true), 4500);
    const removeTimer = setTimeout(() => setMessage(null), 5000);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, [message]);
  useEffect(() => () => answer.current?.(false), []);

  const confirm = (text) => new Promise((resolve) => {
    if (answer.current) { resolve(false); return; }
    answer.current = resolve;
    setQuestion(text);
    dialog.current.returnValue = "";
    dialog.current.showModal();
  });
  const run = async (operation, success) => {
    try {
      const result = await operation();
      if (success) notify(success);
      return result;
    } catch (error) {
      notify(requestMessage(error), "error");
      return null;
    }
  };
  return (
    <Feedback.Provider value={{ notify, confirm, run }}>
      {children}
      <dialog ref={dialog} className="owl-dialog" data-kind="warning" aria-labelledby="owl-question" aria-describedby="owl-detail" onClose={() => {
        answer.current?.(dialog.current.returnValue === "yes");
        answer.current = null;
      }}>
        <span className="owl-face attentive" aria-hidden="true" />
        <h2 id="owl-question">Confirma la acción</h2>
        <p id="owl-detail">{question}</p>
        <form method="dialog"><button className="btn btn-ghost" value="no" autoFocus>Cancelar</button><button className="btn btn-primary" value="yes">Confirmar</button></form>
      </dialog>
      {message && <div className={`owl-notice${closing ? " is-closing" : ""}`} data-kind={message.kind}>
        <span className={`owl-face ${["error","warning"].includes(message.kind) ? "attentive" : ""}`} aria-hidden="true" />
        <div role={message.kind === "error" ? "alert" : "status"}><strong>{headings[message.kind]}</strong><p>{message.text}</p></div>
        <button aria-label="Cerrar mensaje" onClick={() => setMessage(null)}>×</button>
      </div>}
    </Feedback.Provider>
  );
}
