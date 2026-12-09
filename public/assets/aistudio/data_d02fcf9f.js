// Lista oficial de 35 alumnos precargada desde TAREAS.pdf
const INITIAL_STUDENTS = [
  { id: 1, listNumber: 1, name: "JOANNA" },
  { id: 2, listNumber: 2, name: "EMILY" },
  { id: 3, listNumber: 3, name: "LUCAS" },
  { id: 4, listNumber: 4, name: "ALEXIS" },
  { id: 5, listNumber: 5, name: "GRECIA" },
  { id: 6, listNumber: 6, name: "ZOE VICTORIA" },
  { id: 7, listNumber: 7, name: "JOEL" },
  { id: 8, listNumber: 8, name: "DAFNE" },
  { id: 9, listNumber: 9, name: "FRANCISO" },
  { id: 10, listNumber: 10, name: "ALESSANDRO" },
  { id: 11, listNumber: 11, name: "LIAN" },
  { id: 12, listNumber: 12, name: "ROMINA" },
  { id: 13, listNumber: 13, name: "AURORA" },
  { id: 14, listNumber: 14, name: "GARCIA DAVID" },
  { id: 15, listNumber: 15, name: "AXEL" },
  { id: 16, listNumber: 16, name: "YEIRI" },
  { id: 17, listNumber: 17, name: "DAVID ELIAS" },
  { id: 18, listNumber: 18, name: "KEYLEEN" },
  { id: 19, listNumber: 19, name: "ANGEL" },
  { id: 20, listNumber: 20, name: "ZOE MARISELA" },
  { id: 21, listNumber: 21, name: "SAHORI" },
  { id: 22, listNumber: 22, name: "YOVANI" },
  { id: 23, listNumber: 23, name: "SOFIA DANIELA" },
  { id: 24, listNumber: 24, name: "SOFIA DAYANA" },
  { id: 25, listNumber: 25, name: "NAOMI" },
  { id: 26, listNumber: 26, name: "ALEXA" },
  { id: 27, listNumber: 27, name: "EDUARDO" },
  { id: 28, listNumber: 28, name: "ARTURO" },
  { id: 29, listNumber: 29, name: "AZULA" },
  { id: 30, listNumber: 30, name: "ALAN" },
  { id: 31, listNumber: 31, name: "LUZ" },
  { id: 32, listNumber: 32, name: "ROMMEL" },
  { id: 33, listNumber: 33, name: "ERWIN" },
  { id: 34, listNumber: 34, name: "HANSEL" },
  { id: 35, listNumber: 35, name: "KEYNER" }
];

const SUBJECTS = [
  "Lenguajes",
  "Saberes y Pensamiento Científico",
  "Ética, Naturaleza y Sociedades",
  "De lo Humano y lo Comunitario",
  "General"
];

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const DEFAULT_SETTINGS = {
  schoolName: "Escuela Primaria Justo Sierra Méndez",
  groupName: "4°B · Turno Matutino",
  cycleName: "Ciclo Escolar 2026–2027",
  activeTrimester: "Trimestre 2",
  maxPoints: 70,
  // "completion" = Contabiliza entregas (calificación > 0) / Total de tareas * 70
  gradingMode: "completion",
  adminPin: "0912",
  firebaseConfig: null
};

// 21 columnas completas vaciadas de tus 4 fotos (2° Trimestre)
const INITIAL_TASKS = [
  { id: "t_1", number: 1, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 1", description: "" },
  { id: "t_2", number: 2, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 2", description: "" },
  { id: "t_3", number: 3, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 3", description: "" },
  { id: "t_4", number: 4, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 4", description: "" },
  { id: "t_5", number: 5, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 5", description: "" },
  { id: "t_6", number: 6, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 6", description: "" },
  { id: "t_7", number: 7, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 7", description: "" },
  { id: "t_8", number: 8, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 8", description: "" },
  { id: "t_9", number: 9, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 9", description: "" },
  { id: "t_10", number: 10, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 10", description: "" },
  { id: "t_11", number: 11, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 11", description: "" },
  { id: "t_12", number: 12, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 12", description: "" },
  { id: "t_13", number: 13, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 13", description: "" },
  { id: "t_14", number: 14, trimester: "Trimestre 2", date: "", subject: "General", title: "Guión", description: "" },
  { id: "t_15", number: 15, trimester: "Trimestre 2", date: "", subject: "General", title: "Revista", description: "" },
  { id: "t_16", number: 16, trimester: "Trimestre 2", date: "", subject: "General", title: "Teatro", description: "" },
  { id: "t_17", number: 17, trimester: "Trimestre 2", date: "", subject: "General", title: "Duolingo 1", description: "" },
  { id: "t_18", number: 18, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 1", description: "" },
  { id: "t_19", number: 19, trimester: "Trimestre 2", date: "", subject: "General", title: "Pág. 146", description: "" },
  { id: "t_20", number: 20, trimester: "Trimestre 2", date: "", subject: "General", title: "Pág. 35 Aula", description: "" },
  { id: "t_21", number: 21, trimester: "Trimestre 2", date: "", subject: "General", title: "Anexo 2", description: "" }
];

// Calificaciones completas de los 35 alumnos en las 21 columnas
const INITIAL_RECORDS = {
  t_1: {
    1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 10, 9: 10, 10: 10,
    11: 10, 13: 10, 14: 10, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 10, 22: 10, 23: 8, 24: 10, 25: 10, 26: 10, 27: 10, 28: 10, 29: 10, 30: 10, 31: 10, 32: 10, 33: 10, 34: 9, 35: 10
  },
  t_2: {
    1: 9, 2: 9, 3: 10, 4: 10, 5: 10, 6: 9, 7: 9, 8: 10, 9: 10, 10: 9,
    11: 10, 13: 9, 14: 10, 15: 10, 16: 9, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 10, 22: 10, 23: 10, 24: 10, 25: 10, 26: 10, 27: 10, 28: 10, 29: 10, 30: 10, 31: 10, 32: 10, 33: 10, 34: 10, 35: 9
  },
  t_3: {
    1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 9, 7: 9, 8: 10, 9: 9, 10: 9,
    11: 9, 13: 10, 14: 9, 15: 10, 16: 10, 17: 10, 18: 10, 19: 9, 20: 10,
    21: 10, 22: 10, 23: 8, 24: 9, 25: 10, 26: 10, 27: 10, 28: 10, 29: 9, 30: 10, 31: 10, 32: 10, 33: 10, 34: 10, 35: 8
  },
  t_4: {
    1: 10, 2: 9, 3: 9, 4: 10, 5: 9, 6: 9, 7: 10, 8: 10, 9: 10, 10: 10,
    11: 9, 13: 9, 14: 9, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 10, 22: 9, 23: 8, 24: 9, 25: 10, 26: 10, 27: 10, 28: 10, 29: 8, 30: 10, 31: 10, 32: 10, 33: 10, 34: 9, 35: 8
  },
  t_5: {
    1: 8, 2: 9, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 8, 9: 10, 10: 9,
    11: 8, 13: 8, 14: 9, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 10, 22: 10, 23: 9, 24: 9, 25: 10, 26: 9, 27: 10, 28: 10, 29: 8, 30: 10, 31: 10, 32: 10, 33: 10, 34: 9, 35: 7
  },
  t_6: {
    1: 10, 2: 10, 3: 8, 4: 10, 5: 10, 6: 10, 7: 10, 8: 8, 9: 10, 10: 9,
    11: 8, 13: 10, 14: 8, 15: 9, 16: 10, 17: 10, 18: 10, 19: 10, 20: 9,
    21: 10, 22: 10, 23: 8, 24: 10, 25: 10, 26: 9, 27: 10, 28: 10, 29: 8, 30: 10, 31: 10, 32: 10, 33: 10, 34: 10, 35: 7
  },
  t_7: {
    1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 10, 9: 10, 10: 9,
    11: 8, 13: 9, 14: 10, 15: 9, 16: 10, 17: 10, 18: 10, 19: 8, 20: 9,
    21: 10, 22: 10, 23: 9, 24: 10, 25: 10, 26: 10, 27: 10, 28: 10, 29: 8, 30: 10, 31: 9, 32: 10, 33: 10, 34: 10, 35: 7
  },
  t_8: {
    1: 9, 2: 10, 3: 10, 4: 8, 5: 10, 6: 10, 7: 10, 8: 8, 9: 10, 10: 10,
    11: 8, 13: 9, 14: 10, 15: 8, 16: 10, 17: 10, 18: 10, 19: 10, 20: 8,
    21: 8, 22: 10, 23: 9, 24: 9, 25: 10, 26: 9, 27: 10, 28: 10, 29: 10, 30: 10, 31: 10, 32: 10, 33: 10, 34: 8, 35: 8
  },
  t_9: {
    1: 10, 2: 10, 3: 10, 4: 8, 5: 10, 6: 10, 7: 10, 8: 9, 9: 10, 10: 10,
    11: 10, 13: 10, 14: 10, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 8,
    21: 10, 22: 10, 23: 8, 24: 9, 25: 10, 26: 9, 27: 9, 28: 9, 29: 9, 30: 10, 31: 10, 32: 10, 33: 9, 34: 9, 35: 7
  },
  t_10: {
    1: 10, 2: 10, 3: 10, 4: 8, 5: 10, 6: 10, 7: 10, 8: 10, 9: 10, 10: 10,
    11: 10, 13: 10, 14: 10, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 8,
    21: 10, 22: 10, 23: 8, 24: 10, 25: 10, 26: 10, 27: 9, 28: 9, 29: 9, 30: 10, 31: 10, 32: 10, 33: 9, 34: 10, 35: 8
  },
  t_11: {
    1: 10, 2: 10, 3: 10, 4: 10, 5: 9, 6: 10, 7: 10, 8: 8, 9: 10, 10: 10,
    11: 8, 13: 10, 14: 10, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 9, 22: 10, 23: 9, 24: 10, 25: 10, 26: 10, 27: 10, 28: 10, 29: 9, 30: 10, 31: 10, 32: 10, 33: 9, 34: 9, 35: 7
  },
  t_12: {
    1: 10, 2: 10, 3: 10, 4: 10, 5: 9, 6: 10, 7: 10, 8: 9, 9: 10, 10: 10,
    11: 8, 13: 9, 14: 9, 15: 10, 16: 9, 17: 10, 18: 10, 19: 10, 20: 8,
    21: 9, 22: 10, 23: 9, 24: 9, 25: 10, 26: 10, 27: 10, 28: 10, 29: 9, 30: 10, 31: 10, 32: 10, 33: 10, 34: 9, 35: 9
  },
  t_13: {
    1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 10, 9: 9, 10: 10,
    11: 9, 13: 9, 14: 10, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 8,
    21: 10, 22: 10, 23: 9, 24: 10, 25: 10, 26: 10, 27: 10, 28: 10, 29: 9, 30: 10, 31: 10, 32: 10, 33: 10, 34: 10, 35: 9
  },
  t_14: {
    1: 10, 2: 10, 5: 10, 7: 10, 12: 10, 17: 10, 18: 10, 20: 10,
    23: 10, 24: 10, 25: 10, 26: 10, 28: 10, 31: 10, 32: 9, 35: 10
  },
  t_15: {
    1: 10, 2: 10, 3: 9, 4: 10, 5: 9, 7: 10, 8: 10, 9: 8, 10: 8,
    11: 9, 12: 9, 13: 9, 14: 9, 15: 8, 16: 9, 17: 10, 18: 10, 19: 9, 20: 10,
    21: 8, 22: 9, 23: 8, 24: 10, 25: 9, 26: 10, 27: 10, 28: 10, 30: 10, 31: 10, 32: 10, 33: 10, 35: 9
  },
  t_16: {
    1: 10, 2: 10, 3: 9, 4: 9, 5: 10, 6: 9, 7: 10, 8: 9, 9: 10,
    11: 9, 12: 9, 13: 9, 14: 10, 16: 9, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 9, 23: 10, 24: 10, 25: 9, 26: 10, 27: 10, 28: 10, 29: 10, 30: 10, 31: 10, 32: 10, 33: 9, 34: 10, 35: 9
  },
  t_17: {
    2: 7, 3: 8, 4: 9, 5: 7, 17: 10, 18: 10,
    23: 10, 25: 10, 26: 10, 28: 10, 29: 7, 31: 10, 32: 10
  },
  t_18: {
    1: 10, 2: 9, 3: 10, 4: 10, 5: 9, 6: 9, 7: 10, 8: 10, 9: 9, 10: 10,
    11: 9, 12: 9, 13: 9, 14: 9, 15: 9, 16: 10, 17: 9, 18: 9, 19: 9, 20: 10,
    21: 10, 22: 9, 23: 10, 24: 9, 25: 9, 26: 9, 27: 9, 28: 10, 29: 9, 30: 10, 31: 10, 32: 10, 33: 9, 34: 10, 35: 9
  },
  t_19: {
    2: 10, 7: 10, 9: 10, 15: 10, 16: 10, 17: 10, 18: 10, 19: 10, 20: 10,
    21: 10, 23: 9, 24: 10, 25: 10, 27: 10, 29: 10, 30: 10, 31: 10, 32: 9, 34: 10, 35: 10
  },
  t_20: {
    7: 10, 16: 10, 18: 10, 20: 10,
    21: 10, 27: 10, 30: 10, 32: 10, 34: 10
  },
  t_21: {
    7: 10,
    27: 10, 30: 10, 33: 10, 34: 10
  }
};
