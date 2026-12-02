const unavailable = "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.";

export function requestMessage(error, fallback = "No se pudo completar la acción. Inténtalo de nuevo.") {
  const status = error.response?.status;
  if (status >= 500) return unavailable;
  if (!status || status === 408) return "No pudimos conectar con el servicio. Comprueba tu conexión y vuelve a intentarlo.";
  if (status === 429) return "Has hecho varios intentos seguidos. Espera un momento antes de volver a intentarlo.";

  // Conserva indicaciones reconocibles de la API, nunca HTML, trazas o códigos HTTP.
  const data = error.response.data;
  const values = data && typeof data === "object" ? Object.values(data).flat() : [];
  const guidance = values.filter((value) => typeof value === "string"
    && /^(?:no (?:puedes|se pudo|está|existe)|la (?:cuenta|contraseña|latitud|longitud)|el (?:correo|código|nombre|área)|este (?:correo|campo)|esta cuenta|las contraseñas|debes |ingresa |introduce |usa |espera |código |cuenta |usuario o contraseña|tu cuenta|google no )/i.test(value)
    && !/[<>]|\b[45]\d\d\b|https?:|traceback|exception/i.test(value));
  if (guidance.length) return [...new Set(guidance)].join(" ");
  if (status === 403) return "Tu cuenta no tiene permiso para realizar esta acción.";
  if (status === 400 || status === 422) return "Revisa los datos introducidos y los campos obligatorios antes de continuar.";
  return fallback;
}
