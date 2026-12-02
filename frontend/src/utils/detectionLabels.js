const labels = {
  bird: "Ave",
  cow: "Vaca",
  sheep: "Oveja",
  dog: "Perro",
  horse: "Caballo",
};

export function detectionLabel(value) {
  return labels[value] || "No identificado";
}
