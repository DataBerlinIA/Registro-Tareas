# Guía de Uso y Publicación — Portal de Tareas Escolares

## 1. Cómo abrirlo ahora mismo en tu Mac
1. Abre la carpeta `pagina tareas` en tu Escritorio.
2. Haz doble clic en **`index.html`** para abrir la página en tu navegador.
3. En la **Vista de Padres** ya están cargados los **35 alumnos** de `TAREAS.pdf` y 3 tareas de ejemplo.
4. Para entrar como maestro, haz clic en **Acceso Maestro** (arriba a la derecha) e ingresa el PIN inicial: **`1234`** (puedes cambiarlo en **4. Alumnos y Ajustes**).
5. Cuando vayas a iniciar tu registro real, haz clic en **Limpiar ejemplos** en el aviso azul superior; tus 35 alumnos permanecerán guardados.

## 2. Cómo funciona el cálculo de 70 puntos
- El sistema soporta **100 o más tareas por trimestre** y ajusta el puntaje automáticamente conforme agregas tareas.
- **Modo Por cumplimiento (predeterminado):**
  `Puntos = (Tareas entregadas + 0.5 × Incompletas) ÷ Total de tareas del trimestre × 70`
- **Modo Por calificación numérica (opcional en Ajustes):**
  `Puntos = (Suma de calificaciones 0–10) ÷ (Total de tareas × 10) × 70`
- Desde la pestaña **3. Reporte Final (70 pts)** puedes exportar el resumen o la sábana completa en `.csv` listo para abrir en Excel o Google Sheets.

## 3. Cómo publicarlo gratis para que los padres accedan desde su celular
Actualmente el portal funciona de inmediato en modo local (`localStorage`). Para que los padres consulten las entregas en tiempo real desde su celular:

1. **Base de datos gratuita (Firebase Firestore):**
   - Crea un proyecto gratuito en Firebase Console (`console.firebase.google.com`) y activa **Firestore Database** junto con reglas de acceso adecuadas (lectura para el portal y escritura restringida al maestro mediante Firebase Authentication o reglas por documento).
   - Copia el objeto `firebaseConfig` de tu aplicación web en Firebase.
   - Pégalo en `data.js` dentro de `firebaseConfig: { ... }` (o desde la pestaña **4. Alumnos y Ajustes**).
2. **Alojamiento gratuito (Netlify Drop o GitHub Pages):**
   - Arrastra la carpeta `pagina tareas` en `app.netlify.com/drop` o súbela a un repositorio de GitHub Pages.
   - Comparte el enlace generado en el grupo de WhatsApp de los padres de familia.
