# Especificación: App personal de rutinas de gimnasio

> **Este documento es la fuente de verdad del proyecto.** Si algo no está aquí, no se construye. Si algo aquí contradice una suposición del modelo, gana este documento.
> **Lee el documento completo antes de escribir la primera línea de código.**

---

## 0. Instrucciones para Claude Code

1. **No construyas todo de una vez.** Sigue el plan por fases de la sección 15. Termina y verifica una fase antes de empezar la siguiente.
2. **Al terminar cada fase**, escribe un resumen corto de qué quedó funcionando y qué falta.
3. **El usuario no programa.** Todo comando que deba ejecutar debe darse copiado y pegado, uno por línea, con una explicación de una frase.
4. **No agregues dependencias** que no estén en la sección 3 sin avisar y justificar.
5. **No inventes funciones.** La sección 16 lista lo que está explícitamente fuera de alcance.
6. Todo el texto visible en la app va **en español**. El código, nombres de variables, funciones y comentarios van **en inglés**.
7. Cuando algo esté ambiguo, revisa la sección 17 (Preguntas abiertas). Si no está ahí, elige la opción más simple y déjalo anotado.

---

## 1. Qué es esto

Una aplicación **personal** para registrar entrenamientos de gimnasio, inspirada en la app **Hevy**, para un solo usuario, sin cuentas, sin nube y sin funciones sociales.

**El usuario:**
- Teléfono **Android**, computadora **Windows**.
- **Presupuesto: 0 USD.** No se puede usar ningún servicio de pago.
- No sabe programar. Copia y pega comandos.
- Va a usar la app **dentro del gimnasio**, con el teléfono en la mano y a veces con las manos sudadas.

**Los tres trabajos que la app tiene que hacer perfecto:**
1. **Crear y guardar plantillas de rutinas** con ejercicios propios y fotos propias.
2. **Ejecutar una rutina en vivo**: marcar series con check, cronómetro de descanso, cronómetro total.
3. **Guardar el historial y mostrar gráficas de progreso.**

Todo lo demás es secundario.

---

## 2. Restricciones duras

| Restricción | Consecuencia |
|---|---|
| Presupuesto 0 | Sin backend, sin base de datos en la nube, sin servicios de pago. Todo corre en el teléfono. |
| Sin Mac | Sin iOS. Solo Android. |
| Debe funcionar sin internet en el gimnasio | La app debe funcionar 100% offline después de la primera carga. |
| Un solo dispositivo | Sin login, sin sincronización, sin cuentas. |
| El usuario no programa | El despliegue debe ser una secuencia de pasos copiables (sección 14). |

---

## 3. Stack técnico obligatorio

Se construye una **PWA (aplicación web progresiva)** instalable en Android desde Chrome. En Android, una PWA instalada se ve y se comporta como una app nativa: icono en la pantalla de inicio, pantalla completa sin barra del navegador, funciona offline.

```
React 18 + TypeScript
Vite            → empaquetador y servidor de desarrollo
Tailwind CSS    → estilos
Dexie.js        → capa sobre IndexedDB (base de datos local del teléfono)
dexie-react-hooks → consultas reactivas
vite-plugin-pwa → service worker, manifest, funcionamiento offline
@dnd-kit/core + @dnd-kit/sortable → arrastrar y soltar para reordenar
recharts        → gráficas
lucide-react    → iconos
jszip           → exportar/importar copia de seguridad
react-router-dom → navegación entre pantallas, SOLO en modo HashRouter
```

Nada más. Sin librería de estado global (React Context + Dexie es suficiente). Sin router pesado: usar `react-router-dom` en modo hash (`HashRouter`) para que funcione en GitHub Pages.

**Persistencia de datos:**
- Todos los datos en **IndexedDB** mediante Dexie.
- Las imágenes se guardan como **Blob** dentro de IndexedDB, nunca como base64 en el JSON (base64 pesa 33% más y ralentiza todo).
- Al abrir la app por primera vez, llamar a `navigator.storage.persist()` para pedirle a Android que **no borre** los datos por falta de espacio. Si el navegador lo niega, mostrar un aviso una sola vez recomendando exportar copia de seguridad seguido.

---

## 4. Modelo de datos

Escribir esto tal cual en `src/db/schema.ts`. Todos los IDs son `string` generados con `crypto.randomUUID()`.

```ts
// ---------- Catálogos editables ----------
interface MuscleGroup {
  id: string;
  name: string;          // "Pecho", "Espalda alta", ...
  isDefault: boolean;    // los precargados no se pueden borrar, solo renombrar
  order: number;
}

interface Equipment {
  id: string;
  name: string;          // "Barra", "Mancuerna", ...
  isDefault: boolean;
  order: number;
}

// ---------- Ejercicios ----------
type ExerciseType =
  | 'weight_reps'          // Peso × repeticiones
  | 'bodyweight_reps'      // Solo repeticiones (peso corporal)
  | 'weighted_bodyweight'  // Peso corporal + peso extra
  | 'assisted_bodyweight'  // Peso corporal con asistencia (peso se resta)
  | 'duration'             // Solo tiempo (plancha)
  | 'distance_duration'    // Distancia + tiempo (cardio)
  | 'weight_duration'      // Peso × tiempo (caminata del granjero)
  | 'tempo_ladder';        // Escalera de tempo (ver sección 8.4)

interface Exercise {
  id: string;
  name: string;
  primaryMuscleGroupId: string;
  otherMuscleGroupIds: string[];      // opcional, puede ir vacío
  equipmentId: string | null;
  type: ExerciseType;
  allowsPartials: boolean;            // habilita el campo de repeticiones parciales
  isUnilateral: boolean;              // se registra por lado (ver 8.5)
  weightUnit: 'kg' | 'lb' | null;     // unidad en la que se ESCRIBE el peso de este
                                      // ejercicio. null = usar la unidad global de
                                      // Ajustes. Ver 8.9.
  notes: string;                      // notas técnicas fijas del ejercicio
  mediaIds: string[];                 // orden = orden de visualización; máximo 5
  coverMediaId: string | null;        // cuál se muestra en el círculo
  ladderConfig: LadderConfig | null;  // solo si type === 'tempo_ladder'
  isArchived: boolean;                // borrado suave
  createdAt: number;
  updatedAt: number;
}

interface LadderConfig {
  startSeconds: number;   // por defecto 1
  peakSeconds: number;    // por defecto 5
  step: number;           // por defecto 1
  repeatPeak: boolean;    // por defecto false
}

interface MediaAsset {
  id: string;
  exerciseId: string;
  blob: Blob;             // imagen comprimida o GIF original
  posterBlob: Blob;       // fotograma estático (para el círculo). Para JPG/PNG = versión pequeña
  mimeType: string;
  isAnimated: boolean;    // true si es GIF
  width: number;
  height: number;
  bytes: number;
  order: number;
  createdAt: number;
}

// ---------- Rutinas (plantillas) ----------
interface RoutineFolder {
  id: string;
  name: string;
  order: number;
  isCollapsed: boolean;
}

interface Routine {
  id: string;
  name: string;
  folderId: string | null;   // null = suelta, fuera de carpeta
  notes: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  lastPerformedAt: number | null;
}

interface RoutineExercise {
  id: string;
  routineId: string;
  exerciseId: string;
  order: number;
  notes: string;                 // nota fija de este ejercicio en esta rutina
  restSeconds: number | null;    // null = sin descanso automático
  supersetGroupId: string | null;
  targetSets: RoutineSet[];
}

type SetType = 'normal' | 'warmup' | 'failure' | 'drop';

interface RoutineSet {
  id: string;
  order: number;
  type: SetType;
  targetWeightKg: number | null;   // SIEMPRE en kg internamente
  targetReps: number | null;
  targetSeconds: number | null;
  targetDistanceM: number | null;
}

interface SupersetGroup {
  id: string;
  routineId: string;
  label: string;      // "A", "B", "C"...
  colorIndex: number; // índice en la paleta de superseries
}

// ---------- Sesiones (historial) ----------
interface Workout {
  id: string;
  routineId: string | null;      // null si fue entrenamiento vacío
  routineNameSnapshot: string;   // se guarda el nombre por si la rutina se borra
  startedAt: number;
  finishedAt: number | null;
  activeSeconds: number;         // duración real sin las pausas
  pausedSeconds: number;
  pausedAt: number | null;       // momento en que empezó la pausa actual (9.1).
                                 // null mientras corre. Al reanudar, el intervalo
                                 // se suma a pausedSeconds y esto vuelve a null.
  restEndsAt: number | null;     // marca de tiempo en que acaba el descanso, y
  restTotalSeconds: number | null; // cuánto duraba, para la barra de progreso.
                                 // Se guardan para que el descanso sobreviva a
                                 // bloquear el teléfono o cerrar la app (9.3.3).
  status: 'active' | 'paused' | 'finished' | 'discarded';
  totalVolumeKg: number;
  totalSets: number;
  notes: string;
}

interface WorkoutExercise {
  id: string;
  workoutId: string;
  exerciseId: string;
  exerciseNameSnapshot: string;
  order: number;
  notes: string;
  restSeconds: number | null;
  supersetLabel: string | null;
  supersetColorIndex: number | null;
}

interface WorkoutSet {
  id: string;
  workoutExerciseId: string;
  order: number;
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  distanceM: number | null;
  partialReps: number | null;    // solo si el ejercicio permite parciales
  side: 'left' | 'right' | null; // solo si el ejercicio es unilateral
  ladderSeconds: number | null;  // solo en escalera de tempo
  weightUnit: 'kg' | 'lb';       // en qué unidad se escribió este peso. El valor sigue
                                 // guardado en kg en weightKg; esto solo recuerda cómo
                                 // se tecleó, para que el historial se lea igual. Ver 8.9.
  isCompleted: boolean;
  completedAt: number | null;
}

// ---------- Récords ----------
interface PersonalRecord {
  id: string;
  exerciseId: string;
  kind: 'max_weight' | 'best_1rm' | 'max_volume_session' | 'max_reps';
  value: number;
  atWeightKg: number | null;  // solo para kind 'max_reps': a qué peso se logró.
                              // null en los demás tipos de récord.
  workoutId: string;
  achievedAt: number;
}

// ---------- Ajustes ----------
interface Settings {
  id: 'singleton';
  unit: 'kg' | 'lb';
  defaultRestSeconds: number;      // por defecto 90
  timerSoundEnabled: boolean;
  timerVibrationEnabled: boolean;
  setCheckSoundEnabled: boolean;
  keepScreenAwake: boolean;        // por defecto true
  countWarmupInVolume: boolean;    // por defecto true (ver 8.6)
  autoBackupOnFinish: boolean;     // copia automática al terminar (ver 11.bis).
                                   // Por defecto false.
  lastBackupAt: number | null;
}
```

### Unidades
- **Internamente todo se guarda siempre en kilogramos.** La conversión a libras es solo de presentación.
- `1 lb = 0.45359237 kg`.
- Al cambiar de unidad en ajustes, **no se altera ningún dato guardado**, solo cómo se muestra.
- Al escribir un peso, el valor mostrado se convierte a kg antes de guardar y se redondea a 3 decimales.
- `Settings.unit` es la **unidad global**: la de todos los totales, resúmenes, gráficas y récords.
- Cada ejercicio puede escribirse en **su propia unidad** (`Exercise.weightUnit`). Eso no cambia
  nada de lo anterior: sigue guardándose en kg y los totales siguen en la unidad global. Ver **8.9**.

---

## 5. Catálogos precargados

Al primer arranque, sembrar la base de datos con estos catálogos. **La biblioteca de ejercicios arranca completamente vacía**: el usuario crea todos sus ejercicios.

**Grupos musculares** (`isDefault: true`, todos renombrables, no borrables, y se pueden agregar más):
Pecho · Espalda alta · Dorsales · Hombro frontal · Hombro lateral · Hombro posterior · Bíceps · Tríceps · Antebrazo · Cuádriceps · Isquiotibiales · Glúteo · Aductores · Abductores · Gemelo · Abdomen · Lumbar · Trapecio · Cuello · Cardio · Cuerpo completo · Otro

**Equipamiento** (`isDefault: true`, mismas reglas):
Barra · Mancuerna · Máquina · Polea · Peso corporal · Banda elástica · Kettlebell · Disco · Barra Z · Smith · Banco · Otro

Pantalla de gestión de catálogos en Ajustes: agregar, renombrar, reordenar, borrar los personalizados. Al intentar borrar uno que está en uso, avisar cuántos ejercicios lo usan y no permitirlo hasta reasignarlos.

---

## 6. Sistema de diseño

**Referencia estética: Hevy en modo claro.** Limpio, blanco, denso pero respirado, acento azul, verde para lo completado, tipografía sistema. Sin sombras dramáticas, sin degradados, sin bordes gruesos. La personalidad viene del color de estado, no de la decoración.

### Tokens de color

```css
--bg:              #FFFFFF;   /* fondo de pantalla */
--surface:         #F7F8FA;   /* tarjetas, campos, filas alternas */
--surface-2:       #EEF0F4;   /* separadores suaves, chips inactivos */
--border:          #E2E5EA;
--text:            #0B0D12;
--text-secondary:  #6B7280;
--text-tertiary:   #9CA3AF;

--accent:          #1D7EF2;   /* azul: botones primarios, enlaces, nombres de ejercicio */
--accent-press:    #1667C8;
--accent-soft:     #E8F1FE;   /* fondo de chips activos */

--success:         #22A755;   /* check de serie completada */
--success-soft:    #D8F5C6;   /* fondo de la fila completada */

--warmup:          #F5A524;   /* letra C de calentamiento */
--failure:         #E5484D;   /* letra F de fallo */
--drop:            #8B5CF6;   /* letra D de drop set */

--pr:              #F5A524;   /* insignia de récord personal */
```

**Paleta de superseries** (franja vertical de 4px a la izquierda de los ejercicios agrupados):
```
#1D7EF2  #22A755  #F5A524  #8B5CF6  #E5484D  #06B6D4
```

### Tipografía
- Familia: pila del sistema — `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Sin fuentes web: cargan lento y rompen el modo offline.
- Escala: 28/20/17/15/13/11 px.
- Nombres de ejercicio: 17px, peso 600, color `--accent`.
- Números editables de series: 17px, peso 600, tabular (`font-variant-numeric: tabular-nums`) para que no bailen las columnas.

### Reglas de layout táctil
- **Objetivo mínimo de toque: 44×44 px.** El check de serie: 40×40 px reales.
- Radio de esquinas: 12px en tarjetas, 10px en botones, 8px en campos.
- Espaciado base: múltiplos de 4.
- Barra de navegación inferior fija con 3 pestañas: **Inicio · Entrenar · Progreso**.

### 🔴 Regla de área segura inferior (obligatoria para TODO elemento fijo)

**El problema:** en Chrome de Android, la franja inferior de la pantalla es terreno disputado. La
**barra de direcciones** se apoya ahí y se pliega y despliega al hacer scroll, y debajo está la
**barra de gestos** del sistema. Cualquier cosa colocada en el borde de abajo termina tapada o
fuera de alcance. **Ya pasó una vez:** el botón de añadir del selector de ejercicios (7.4) quedaba
invisible en el teléfono y la pantalla parecía rota.

**La regla, una sola para toda la app:**

1. **Ningún elemento fijo se pega al borde inferior.** Todo elemento fijo abajo reserva por debajo
   de su contenido el espacio `--safe-bottom`, definido una sola vez como
   `max(env(safe-area-inset-bottom), 12px)`.
2. **Ninguna capa a pantalla completa usa `100vh` ni `inset-0`.** Se usa **`100dvh`**, que sigue a
   la barra de direcciones cuando se pliega. `100vh` es la altura *con la barra oculta*: con la
   barra visible, el fondo de la capa queda cortado.
3. **El contenido que hace scroll por detrás de un elemento fijo reserva su altura**, para que la
   última fila siempre se pueda tocar.
4. **Se usan las utilidades comunes, nunca `env(safe-area-inset-bottom)` a mano**: así no puede
   quedarse ningún elemento sin la regla. En el código son `pb-safe`, `bottom-safe`, `pb-nav` y
   `layer-full`, definidas en `src/index.css`.

**Esto aplica a todo lo que ya existe y a todo lo que venga**, en particular a las dos piezas de la
**Fase 4** que viven justo en esa franja: la **barra de descanso** (9.2) y la **barra del
entrenamiento minimizado** (7.1). Se construyen con estas utilidades desde el primer momento.
- Los campos numéricos (peso, reps) abren el **teclado numérico** del sistema (`inputMode="decimal"` para peso, `inputMode="numeric"` para reps). **No hay botones de +/−**: el usuario escribe el número.

### Imagen del ejercicio
Siempre en **círculo** con `object-fit: cover`:
- Lista de ejercicios y filas de rutina: 44px de diámetro.
- Cabecera de detalle de ejercicio: 96px.
- Borde: 1px `--border`.

---

## 7. Pantallas

### 7.1 Inicio
- Saludo mínimo, sin adornos.
- Tarjeta con los últimos 7 días: número de entrenamientos y tiempo total.
- Lista de las últimas 5 sesiones (nombre, fecha, duración, volumen). Al tocar → detalle de la sesión.
- Si hay una sesión activa o pausada, una **barra fija arriba**: "Entrenamiento en curso · 32:14 · Continuar".
  **Esa barra se ve en las tres pestañas**, no solo en Inicio: es el entrenamiento minimizado y
  desde cualquier sitio se vuelve a él de un toque. **Fase 4.**

### 7.2 Entrenar
Réplica funcional de la captura de referencia:
- Botón grande **"Iniciar entrenamiento vacío"**.
- Sección **Rutinas** con: **Nueva rutina** y **Nueva carpeta**.
- Carpetas plegables. Dentro, tarjetas de rutina con: nombre, lista de ejercicios truncada a 2 líneas, y botón azul **"Empezar rutina"**.
- Menú de tres puntos por rutina: Editar · Duplicar · Mover a carpeta · Borrar.
- Rutinas y carpetas se reordenan arrastrando.

### 7.3 Crear / editar rutina
Cabecera: **Cancelar** (izquierda) · título · **Guardar** (derecha, azul).
- Campo de título de rutina.
- Campo de notas de la rutina.
- Por cada ejercicio: círculo de imagen + nombre en azul + menú de tres puntos.
  - Menú: Añadir a superserie · Quitar de superserie · Cambiar descanso · Notas · Reemplazar ejercicio · Quitar de la rutina.
- Debajo del nombre: campo de nota específica del ejercicio.
- Debajo: **Descanso: 01:30** (o "DESACTIVADO"). Al tocar, abre selector mm:ss.
- Tabla de series con columnas según el tipo de ejercicio (ver 8.1). La **cabecera de la columna
  de peso** (`KG`/`LB`) se toca para cambiar la unidad de escritura de ese ejercicio (ver 8.9).
- Botones **+ Añadir serie** (gris) y **+ Añadir ejercicio** (azul).

**Reordenar ejercicios:** al mantener presionado un ejercicio, **todos los ejercicios se colapsan a filas compactas** (solo círculo + nombre + asa de arrastre) para ver el orden completo de un vistazo. Se arrastra, se suelta, y al soltar vuelven a expandirse. Los ejercicios de una misma superserie se mueven **como bloque**.

### 7.4 Añadir ejercicio (selector)
Cabecera: **Cancelar** · "Añadir ejercicio" · **Crear**.
- Buscador por nombre.
- Dos chips de filtro: **Todo el equipamiento** y **Todos los músculos**. Al elegir uno, el chip se pinta de `--accent` con una X para limpiar.
- Sección "Recientes" (últimos 8 usados) y luego "Todos los ejercicios" ordenados alfabéticamente.
- Cada fila: círculo + nombre + grupo muscular en gris + icono (i) a la derecha.

**Cómo se toca una fila (igual que Hevy, confirmado por el usuario el 2026-08-06):**

- **Tocar cualquier parte de la fila la SELECCIONA.** La fila se pinta de fondo azul
  (`--accent-soft`) y aparece una **palomita azul encima del círculo de la foto**. Volver a tocarla
  la deselecciona.
- **El icono (i) de la derecha es LO ÚNICO que abre el detalle del ejercicio.** Es un objetivo
  táctil propio de 44 px, separado del área de selección.
- ⚠️ **Excepción a la sección 7.7:** dentro de este selector, **el círculo de la foto NO abre el
  visor de imágenes**. Es parte del área de selección de la fila. El visor se llega desde la ficha
  que abre la (i). En cualquier otro sitio de la app el círculo sí abre el visor.
- **Botón flotante fijo sobre la lista**, con contador vivo: **"Añadir 1 ejercicio"**,
  **"Añadir 2 ejercicios"**... **Si no hay nada seleccionado, el botón no aparece.**
  Respeta la **regla de área segura inferior** de la sección 6.
- Con **2 o más** seleccionados aparece además **"Añadir como superserie"** (ver 8.8).
- La ficha que abre la (i) se muestra **como una capa encima del selector**, no navegando a otra
  pantalla.
- El botón **Crear** de la cabecera abre el formulario de ejercicio (7.5) **también como capa**, y
  al guardar, el ejercicio nuevo vuelve **ya seleccionado**.

### 🔴 Regla del editor de rutina: todo se abre como capa

**Nada de lo que se toque dentro del editor de rutina (7.3) puede navegar a otra pantalla.** La
rutina que se está montando solo existe en memoria hasta que se pulsa Guardar, así que cualquier
navegación la tira a la basura sin avisar.

En la práctica, desde el editor se abren **como capa encima**: el selector de ejercicios (7.4), la
ficha del ejercicio (7.6), el formulario de crear ejercicio (7.5) y el visor de imágenes (7.7).
Cualquier pantalla nueva que se alcance desde el editor sigue esta regla.

### 7.5 Crear / editar ejercicio
- Arriba: círculo de imagen de portada + enlace **"Gestionar imágenes"**.
- Campo: **Nombre**.
- Selector: **Grupo muscular principal**.
- Selector múltiple: **Otros músculos** (opcional).
- Selector: **Equipamiento**.
- Selector: **Tipo de ejercicio** (lista de la sección 8.1).
- Si el tipo es Escalera de tempo → aparecen los campos de configuración (inicio, pico, paso, repetir pico) y una vista previa de la secuencia generada: `1s → 2s → 3s → 4s → 5s → 4s → 3s → 2s → 1s`.
- **Casilla: Permite repeticiones parciales.**
- **Casilla: Ejercicio unilateral (registrar por lado).**
- Campo: **Notas técnicas**.
- Botón **Guardar** azul arriba a la derecha.
- Botón **Borrar ejercicio** al final, en rojo, con confirmación.

**Editar y borrar están siempre permitidos.**
- Editar: los cambios afectan al ejercicio y a las rutinas futuras. **El historial ya registrado no cambia** (por eso existe `exerciseNameSnapshot`).
- Borrar: se hace **borrado suave** (`isArchived: true`). Desaparece del selector y de las rutinas, pero el historial y las gráficas siguen intactas. En Ajustes hay una vista de "Ejercicios archivados" para restaurarlos o eliminarlos definitivamente (esto último sí borra sus imágenes).

### 7.6 Detalle del ejercicio
- Círculo grande de la imagen de portada. Al tocarlo → visor de imágenes (7.7).
- Nombre, grupo muscular, equipamiento, tipo.
- Notas técnicas.
- Mini gráfica de progreso de ese ejercicio y sus récords personales.
- Botón Editar.

### 7.7 Visor de imágenes (pantalla completa)
Se abre al tocar el círculo de un ejercicio, desde **cualquier** sitio donde aparezca (rutina, entrenamiento en vivo, detalle, gestión de imágenes).

> ⚠️ **Única excepción: el selector de ejercicios (7.4).** Ahí la fila entera —círculo incluido—
> sirve para seleccionar, así que el círculo no abre el visor. Se llega al visor desde la ficha
> que abre el icono (i). Confirmado por el usuario el 2026-08-06.
- Fondo negro sólido, imagen centrada al máximo tamaño posible.
- **Deslizar horizontalmente** para pasar entre las imágenes de ese ejercicio.
- Puntos indicadores abajo (1 por imagen, el activo en blanco).
- Botón **X grande arriba a la izquierda** (48×48px) para salir. También se cierra deslizando hacia abajo y con el botón físico de atrás de Android.
- **Los GIF se reproducen aquí, animados.** En el círculo pequeño siempre se muestra el fotograma estático (`posterBlob`).
- Zoom con pellizco, doble toque para ajustar.

### 7.8 Gestión de imágenes de un ejercicio
- Cuadrícula de las imágenes actuales con número de orden.
- Botón **+ Añadir imagen** → abre la galería del teléfono (`<input type="file" accept="image/*" multiple>`).
- **Máximo 5 imágenes por ejercicio.** Al llegar al límite el botón se desactiva con el texto "Máximo 5 imágenes".
- Cada imagen: menú con **Elegir como portada** · **Mover** · **Eliminar**.
- Reordenar arrastrando.
- Debajo, texto pequeño: "3 de 5 imágenes · 1,2 MB".

**Fuente única del orden.** El orden de visualización lo manda **siempre** `Exercise.mediaIds` (el orden del array). El campo `MediaAsset.order` es informativo y **nunca se usa para ordenar**: guardarlo en dos sitios garantiza que tarde o temprano se desincronicen. Al reordenar en esta pantalla se reescribe `mediaIds`; `order` se actualiza por cortesía pero nadie lo lee.

### 7.9 Entrenamiento en vivo
Cabecera fija:
- Flecha para minimizar · "Registrar entrenamiento" · icono de reloj (descanso) · botón **Finalizar** azul.
- Fila de estadísticas en vivo: **Tiempo** (mm:ss, en azul) · **Volumen** (siempre en la **unidad
  global** de Ajustes, ver 8.9) · **Series** completadas.

Por cada ejercicio: mismo bloque que en la rutina, más:
- La columna **ANTERIOR** que muestra en gris lo que se hizo la última vez en esa misma serie (ej. `62kg × 7`), en la unidad en que se escribió entonces (`WorkoutSet.weightUnit`).
- Columnas editables de peso y reps. La cabecera de peso cambia la unidad del ejercicio (8.9).
- Check a la derecha.

**Al marcar el check:** la fila entera se pinta de `--success-soft`, el check se pone verde sólido, suena el sonido de check (si está activado), y **arranca el temporizador de descanso** de ese ejercicio.

Al final: **+ Añadir serie** · **+ Añadir ejercicio** · **Ajustes del entrenamiento** · **Descartar entrenamiento** (rojo).

Menú de tres puntos del entrenamiento: **Pausar entrenamiento** · Añadir nota.

### 7.10 Resumen al finalizar
Al pulsar Finalizar:
- Si hay series sin marcar, preguntar: "Tienes 3 series sin completar. ¿Descartarlas y finalizar?" con opciones **Descartar y finalizar** / **Seguir entrenando**.
- Pantalla de resumen: nombre de la rutina, fecha, **duración total**, **volumen total**, **series totales**, **repeticiones totales**, lista de récords personales conseguidos con insignia dorada, y desglose por ejercicio.
- Campo de nota de la sesión.
- Botón **Guardar**.

### 7.11 Progreso
Selector de rango arriba: **1M · 3M · 6M · 1A · Todo**.

Gráficas (sección 12) y, al final, un **mapa de calor de constancia**: cuadrícula de días de las últimas 26 semanas, más oscuro = más volumen. Es solo de consulta, no se puede programar nada en él.

### 7.12 Historial de sesiones
- Lista cronológica inversa, agrupada por mes.
- Al tocar → detalle de solo lectura de la sesión (todo lo que se hizo, serie por serie).
- **No se puede editar ningún dato numérico de una sesión pasada**: ni pesos, ni repeticiones, ni checks, ni series, ni ejercicios. El historial es inmutable — de ahí dependen los récords, las gráficas y la precarga de valores.
- **Única excepción: la nota de texto de la sesión sí se puede editar siempre.** Es texto libre, no entra en ningún cálculo y sirve para dejar constancia de lo que pasó (ej. "la serie 3 la anoté mal, eran 100 kg"). Se edita desde el detalle de la sesión con un botón **Editar nota**; solo cambia `Workout.notes`.
- Sí se puede **borrar** una sesión completa, con confirmación de doble paso. Al borrarla se recalculan los récords personales de los ejercicios afectados.

### 7.13 Ajustes
Unidades (kg/lb) · Descanso por defecto · Sonido del temporizador · Vibración · Sonido del check · Mantener pantalla encendida · Contar calentamiento en el volumen · Grupos musculares · Equipamiento · Ejercicios archivados · **Copia de seguridad** · Acerca de.

---

## 8. Reglas de negocio

### 8.1 Columnas por tipo de ejercicio

| Tipo | Columnas en la tabla de series |
|---|---|
| `weight_reps` | SERIE · ANTERIOR · KG/LB · REPS · ✓ |
| `bodyweight_reps` | SERIE · ANTERIOR · REPS · ✓ |
| `weighted_bodyweight` | SERIE · ANTERIOR · +KG/LB · REPS · ✓ |
| `assisted_bodyweight` | SERIE · ANTERIOR · −KG/LB · REPS · ✓ |
| `duration` | SERIE · ANTERIOR · TIEMPO · ✓ |
| `distance_duration` | SERIE · ANTERIOR · DISTANCIA · TIEMPO · ✓ |
| `weight_duration` | SERIE · ANTERIOR · KG/LB · TIEMPO · ✓ |
| `tempo_ladder` | RONDA · ANTERIOR · TEMPO · KG/LB · REPS · ✓ |

Si el ejercicio **permite parciales**, se añade una columna estrecha **P** al final, antes del check. Si es **unilateral**, cada serie se desdobla en dos filas etiquetadas **I** (izquierda) y **D** (derecha).

**La cabecera de la columna de peso es un botón.** Muestra `KG` o `LB` según la unidad de ese
ejercicio y al tocarla cambia entre las dos, convirtiendo los números mostrados (ver 8.9).

**Prioridad de columnas cuando no caben en pantalla estrecha.** El orden de sacrificio es fijo:
1. La primera columna que se elimina es **ANTERIOR**. No desaparece la información: pasa a mostrarse como **texto gris de marcador de posición dentro de la casilla de peso** (ej. la casilla vacía muestra `62` en gris claro). Si el tipo de ejercicio no tiene casilla de peso, va dentro de la primera casilla editable que tenga.
2. **Nunca se reduce el tamaño del check** (40×40 px reales) ni el de las casillas donde el usuario escribe números. Son los objetivos táctiles críticos con las manos sudadas y son intocables.
3. Si aun así no cabe, se reduce el ancho de la columna del marcador de serie y el espaciado horizontal, en ese orden.

### 8.2 Marcador de tipo de serie
La primera columna muestra el número de la serie. **Al tocarlo, cicla** entre:

```
número → C (calentamiento, naranja) → F (fallo, rojo) → número
```

- **La D (drop set, morado) NO está en el ciclo de toques.** Solo se asigna desde el menú de mantener presionado. Motivo: en el gimnasio, con las manos sudadas, cada toque de más es una oportunidad de equivocarse; el drop set es poco frecuente y no justifica alargar el ciclo. El tipo `drop` sigue existiendo íntegro en el modelo de datos y en el diseño.
- Una serie que ya es `drop` sigue pudiendo cambiarse tocándola: al tocar una D, pasa a `número` (vuelve a entrar en el ciclo normal).
- Los números se muestran en `--text` con peso 600.
- Las letras se muestran en su color correspondiente, en negrita.
- **Qué consume número:**
  - `normal` → consume número.
  - **`failure` (F) → SÍ consume número.** Es una serie de trabajo real; solo se muestra con la letra F en vez del dígito.
  - `warmup` (C) → **no** consume número.
  - `drop` (D) → **no** consume número.
- Ejemplo obligatorio: calentamiento, calentamiento, normal, normal, fallo, normal muestra `C · C · 1 · 2 · F · 4`. La serie marcada como fallo ocupó el número 3 aunque muestre la letra.
- Al cambiar el tipo de una serie, la numeración de las demás se recalcula automáticamente.
- Mantener presionado el marcador abre un menú con: Cambiar tipo (aquí sí aparece **Drop set**) · Insertar serie arriba · Duplicar serie · Eliminar serie.

### 8.3 Precarga de valores (la función más usada)
Al abrir una rutina para entrenar, cada serie debe traer **precargados en gris** (como sugerencia editable) los valores de **la última vez que se hizo ese ejercicio en esa misma rutina**:

1. Buscar la sesión finalizada más reciente con `routineId` igual y que contenga ese `exerciseId`.
2. Emparejar las series **por orden y por tipo** (la serie 1 con la serie 1, el calentamiento 1 con el calentamiento 1).
3. Poner esos valores en la columna **ANTERIOR** en gris, y **precargar los campos editables con esos mismos valores**.
4. Si no hay historial en esa rutina, buscar la última vez que se hizo ese ejercicio **en cualquier rutina**.
5. Si tampoco, usar los valores objetivo guardados en la plantilla.
6. Si tampoco hay, dejar los campos vacíos.

**Ejemplo obligatorio de comportamiento:** si el lunes en la rutina "PUSH" se registró press de banca 10 reps con 100 lb, el siguiente lunes al abrir "PUSH" el press de banca debe aparecer ya con 100 lb y 10 reps escritos y editables.

**Los valores objetivo de la plantilla no se sobrescriben** al terminar un entrenamiento. La plantilla solo cambia si el usuario la edita a mano.

### 8.4 Escalera de tempo
Tipo de ejercicio en el que cada serie es una ronda con un tempo distinto: concéntrico y excéntrico duran los mismos segundos.

Con la configuración por defecto (`inicio 1, pico 5, paso 1, repetir pico: no`) la app genera automáticamente **9 rondas**:

```
Ronda 1 → 1s / 1s
Ronda 2 → 2s / 2s
Ronda 3 → 3s / 3s
Ronda 4 → 4s / 4s
Ronda 5 → 5s / 5s   ← pico
Ronda 6 → 4s / 4s
Ronda 7 → 3s / 3s
Ronda 8 → 2s / 2s
Ronda 9 → 1s / 1s
```

Si `repeatPeak` está activo, el pico aparece dos veces seguidas (10 rondas). **Confirmado por el usuario: el valor por defecto es `repeatPeak: false` (9 rondas, pico sin repetir).**

En la tabla, la columna **TEMPO** muestra `3s / 3s` y no es editable: viene de la secuencia. Las rondas se pueden añadir o quitar a mano igualmente. El volumen se calcula igual que en `weight_reps`.

### 8.5 Parciales y unilateral
- **Parciales**: repeticiones cortas hechas después de llegar al fallo, con el mismo ejercicio en recorrido reducido. Solo aparece la columna **P** si el ejercicio tiene `allowsPartials`. Las parciales **cuentan en el conteo de repeticiones totales pero se muestran aparte** en el resumen (ej: "8 + 4p"). No cuentan para récords de repeticiones.
- **Unilateral**: cada serie se desdobla en dos filas (I / D) con sus propios pesos, reps y checks. El volumen suma ambas filas. La serie se considera completada cuando ambos lados están marcados.
  - **En la plantilla de la rutina se guarda UNA sola serie objetivo** (un `RoutineSet`), no dos. El desdoble en I / D ocurre al iniciar el entrenamiento: se crean **dos `WorkoutSet`** que comparten el mismo `order` y se distinguen por el campo `side`. Así crear la rutina no cuesta el doble de trabajo y la plantilla no depende del lado.
  - En consecuencia, en `WorkoutSet` el `order` **no es único** dentro de un ejercicio unilateral: la pareja de filas se identifica por `order` + `side`.
  - La precarga de valores (8.3) empareja por `order` **y** por `side`: el lado izquierdo se precarga con el izquierdo anterior.

### 8.6 Volumen y estadísticas

**Todos los totales de esta sección se calculan en kilogramos y se muestran en la unidad global de
Ajustes**, nunca en la unidad particular de un ejercicio (ver 8.9).

- **Volumen de una serie** = `peso en kg × repeticiones`. Para `weighted_bodyweight` se usa solo el peso extra. Para `assisted_bodyweight`, `duration` y `distance_duration` el volumen es 0.

**Tabla completa de volumen por tipo** (cierra los huecos que la regla anterior dejaba abiertos):

| Tipo | Volumen de la serie |
|---|---|
| `weight_reps` | `peso × reps` |
| `bodyweight_reps` | 0 |
| `weighted_bodyweight` | `peso extra × reps` |
| `assisted_bodyweight` | 0 |
| `duration` | 0 |
| `distance_duration` | 0 |
| `weight_duration` | 0 |
| `tempo_ladder` | `peso × reps` (igual que `weight_reps`) |

### 8.6.bis Métrica de progreso por tipo de ejercicio

**Ningún ejercicio puede quedarse sin gráfica de progreso.** Que el volumen sea 0 no significa que no haya nada que medir: significa que ese tipo de ejercicio se mide con otra cosa. Cada tipo tiene una **métrica principal** obligatoria que se usa en su gráfica de progreso y en su tarjeta de resumen:

| Tipo | Métrica principal por sesión | Etiqueta visible |
|---|---|---|
| `weight_reps` | Volumen total (kg o lb) | **Volumen** |
| `bodyweight_reps` | **Repeticiones totales** | **Repeticiones** |
| `weighted_bodyweight` | Volumen del peso extra | **Volumen** |
| `assisted_bodyweight` | **Repeticiones totales** | **Repeticiones** |
| `duration` | **Segundos totales** | **Tiempo total** |
| `distance_duration` | **Distancia total** (m o km) | **Distancia** |
| `weight_duration` | **Segundos totales** | **Tiempo total** |
| `tempo_ladder` | Volumen total | **Volumen** |

Reglas:
- La gráfica del detalle del ejercicio (sección 12, gráfica 8) usa **siempre** la métrica principal de su tipo, con el eje y el título rotulados en consecuencia. Nunca se muestra una gráfica de volumen plana en cero.
- Las gráficas **globales** de la pestaña Progreso siguen siendo de volumen en kg: los ejercicios de volumen 0 simplemente no suman ahí. La gráfica de "Series por grupo muscular" **sí los incluye**, porque cuenta series, no kilos.
- En el resumen final de la sesión y en el desglose por ejercicio se muestra la métrica principal de cada ejercicio, no un `0 kg`.
- **Las series de calentamiento SÍ cuentan en el volumen** (ajuste `countWarmupInVolume`, por defecto activado, tal como pidió el usuario).
  > **Nota de diseño:** contar el calentamiento infla el volumen y hace que la gráfica suba cuando en realidad solo calentaste más. Por eso existe el interruptor en Ajustes: cambiarlo recalcula las gráficas al vuelo sin tocar los datos guardados.
- Solo se cuentan las series **marcadas como completadas**. Las no marcadas se descartan al finalizar.
- **1RM estimado** (fórmula de Epley): `peso × (1 + reps / 30)`. Solo se calcula para series de 1 a 12 repeticiones; fuera de ese rango la estimación no es fiable y se omite.

### 8.7 Récords personales
Al guardar una sesión, comparar contra todo el historial de ese ejercicio y registrar récord si se supera:
- **Peso máximo** en una serie.
- **Mejor 1RM estimado.**
- **Volumen máximo del ejercicio en una sesión.**
- **Repeticiones máximas** a un peso ya usado antes.

Los récords se muestran con insignia dorada 🏆 en el resumen final y en el detalle del ejercicio. Las series de calentamiento **nunca** generan récord.

### 8.8 Superseries
- Se crean seleccionando 2 o más ejercicios en el selector y pulsando **"Añadir como superserie"**, o desde el menú de tres puntos: **Añadir a superserie**.
- Los ejercicios de un mismo grupo se muestran **contiguos**, con una **franja vertical de color** a la izquierda y una etiqueta **A**, **B**, **C**... junto al nombre.
- **Al marcar una serie de un ejercicio de la superserie, la app hace scroll automático al siguiente ejercicio del grupo** y **no arranca el temporizador de descanso**. El descanso solo arranca al completar una serie del **último** ejercicio del grupo.
- Se rompe la superserie desde el menú: **Quitar de superserie**.
- Al reordenar, el grupo se mueve como un bloque.

### 8.9 Unidad de peso por ejercicio

**El problema real:** en el gimnasio las mancuernas están marcadas en **libras** y las máquinas en
**kilos**. Obligar a convertir mentalmente en mitad de una serie es pedir errores.

- Cada ejercicio tiene **su propia unidad de escritura**, `Exercise.weightUnit`.
  - `null` significa **"usa la unidad global de Ajustes"**, y es el valor por defecto de todo
    ejercicio nuevo. Así, mientras el usuario no toque nada, cambiar la unidad global sigue
    cambiando la app entera, como hasta ahora.
  - `'kg'` o `'lb'` significa que **ese** ejercicio se escribe siempre en esa unidad, pase lo que
    pase con el ajuste global.
- **Cómo se cambia:** tocando la **cabecera de la columna de peso** (`KG` ⇄ `LB`), tanto en la
  pantalla de crear/editar rutina (7.3) como durante el entrenamiento en vivo (7.9). La cabecera
  es un botón; muestra la unidad activa de ese ejercicio.
- **El cambio es permanente para el ejercicio**, se haga desde donde se haga. Motivo: la unidad es
  una propiedad física del hierro que se levanta, no de la sesión de hoy. Esto lo diferencia del
  descanso, que sí es solo de la sesión (9.2).
- **Al cambiar la unidad, el número mostrado se convierte.** Si había `100` escrito en libras y se
  pasa a kilos, la casilla pasa a mostrar `45,4`, **nunca `100`**. El peso levantado no cambia
  porque el usuario toque una cabecera.
- **Internamente todo sigue en kilogramos**, sin excepción (sección 4). La unidad del ejercicio es
  solo de **presentación y de entrada**.
- **Cada serie registrada guarda su unidad** en `WorkoutSet.weightUnit`, con la unidad que estaba
  activa al escribirla. Sirve para que el **historial** y la columna **ANTERIOR** se lean en la
  misma unidad en que se teclearon, aunque después se cambie la unidad del ejercicio.
- **Los totales acumulados van SIEMPRE en la unidad global de Ajustes**, sin importar en qué unidad
  se escribió cada ejercicio: volumen de la sesión, fila de estadísticas en vivo (7.9), resumen
  final (7.10), historial agregado, las 8 gráficas (sección 12) y los récords personales (8.7).
  Mezclar unidades en un total sería sumar peras con manzanas.
- Las plantillas de rutina (`RoutineSet.targetWeightKg`) **no guardan unidad**: se muestran en la
  unidad del ejercicio y ya. Guardarla en dos sitios garantiza que se desincronicen.

---

## 9. Temporizadores

### 9.1 Cronómetro de la sesión
- Se guarda `startedAt` como marca de tiempo absoluta. El tiempo transcurrido **se calcula siempre como `ahora − startedAt − pausedSeconds`**, nunca con un contador que se incrementa. Así el tiempo sigue corriendo correctamente aunque se bloquee el teléfono, se cierre la app o se quede sin batería la pantalla.
- **Pausar**: guarda el momento de la pausa; al reanudar, suma el intervalo a `pausedSeconds`.
- **Descartar**: pide confirmación escrita ("Se perderá todo lo registrado en esta sesión"), marca la sesión como `discarded` y no aparece en el historial.
- **Solo puede haber una sesión activa o pausada a la vez.** Si el usuario intenta empezar una rutina o un entrenamiento vacío mientras hay una sesión en curso, la app no la inicia: pregunta **"Ya tienes un entrenamiento en curso"** con las opciones **Continuar el anterior** / **Descartarlo y empezar este**. Nunca se pierde una sesión en curso por accidente.

### 9.2 Temporizador de descanso
- Formato **mm:ss** en todos lados.
- Se configura **por ejercicio**, tanto al crear la rutina como durante el entrenamiento. El valor por defecto de un ejercicio nuevo viene de `defaultRestSeconds` en Ajustes.
- Se puede poner en **DESACTIVADO**.
- Al abrirlo aparece un selector con rueda de minutos y segundos, más accesos rápidos: `00:30 · 01:00 · 01:30 · 02:00 · 03:00`.
- Mientras corre: barra de progreso fija en la parte inferior con el tiempo restante y botones **−15s** / **+15s** / **Saltar**.
- Al llegar a cero: **sonido** (si está activado) + **vibración** (`navigator.vibrate`), **simultáneos**.

**Especificación de los sonidos.** Se generan por software con la Web Audio API (osciladores). No se incluye ningún archivo de audio: así no pesan nada, no hay que descargarlos y funcionan offline con seguridad.

| Evento | Sonido | Vibración |
|---|---|---|
| **Fin del descanso** | **Patrón de 3 pitidos cortos a 880 Hz.** Cada pitido de ~120 ms con ~90 ms de silencio entre ellos. Onda cuadrada o diente de sierra (corta mejor el ruido de fondo que una onda senoidal). Volumen alto, con una envolvente rápida para que no chasquee. **Debe oírse por encima de la música del gimnasio: no puede ser un tono simple.** | `navigator.vibrate([120, 90, 120, 90, 120])`, disparada **a la vez** que el primer pitido para que los pulsos coincidan con los pitidos. |
| **Check de serie completada** | **Un solo tono corto y suave.** ~60 ms alrededor de 660 Hz, onda senoidal, volumen bajo. Es una confirmación discreta, no una alarma: suena decenas de veces por sesión y no debe cansar. | Ninguna por defecto. |

Ambos sonidos respetan sus interruptores de Ajustes (`timerSoundEnabled`, `setCheckSoundEnabled`, `timerVibrationEnabled`) y ambos deben seguir funcionando con el teléfono en silencio si el usuario tiene el volumen de multimedia subido.
- Cambiar el descanso durante el entrenamiento afecta solo a esa sesión; para que quede permanente hay que editar la rutina.

### 9.3 Advertencia técnica honesta (documentarla en la app)
En una PWA de Android, **si la app está en segundo plano o la pantalla bloqueada, el navegador puede suspender el audio** y el aviso de fin de descanso podría no sonar. Mitigaciones obligatorias:
1. Usar la **Screen Wake Lock API** durante todo el entrenamiento activo (ajuste `keepScreenAwake`, por defecto activado) para que la pantalla no se apague.
2. Precargar y "desbloquear" el audio con la primera interacción del usuario (empezar el entrenamiento), reproduciendo un sonido silencioso, para que el navegador permita reproducir después.
3. Calcular el fin del descanso por marca de tiempo, no por contador, para que al volver a la app el número mostrado sea correcto.
4. En Ajustes, una nota: *"Para que suene el aviso, mantén la app abierta durante el entrenamiento."*

### 9.4 Autoguardado
La sesión activa se guarda en IndexedDB **en cada cambio** (cada tecla, cada check, con anti-rebote de 300 ms). Si la app se cierra por cualquier motivo, al volver a abrirla aparece la barra "Entrenamiento en curso · Continuar" con absolutamente todo tal como estaba.

---

## 10. Imágenes: procesamiento

Al elegir imágenes de la galería:

1. **Validar** que sean imagen. Rechazar cualquier otra cosa con mensaje claro.
2. **Si no es GIF**: dibujar en un `<canvas>`, redimensionar hasta que el lado mayor sea **1280 px**, exportar como **WebP con calidad 0.82** (si el navegador no soporta WebP, JPEG 0.85). Guardar el resultado como `blob`.
3. **Generar `posterBlob`**: versión cuadrada de **256×256 px** recortada al centro, para el círculo. Para GIF, se dibuja el **primer fotograma** en el canvas y se exporta como WebP estático — así el círculo nunca se mueve y el GIF solo se anima en el visor a pantalla completa.
4. **Los GIF no se recomprimen** (el canvas destruiría la animación). Si un GIF pesa más de **8 MB**, avisar: *"Este GIF pesa 12 MB y puede hacer la app más lenta. ¿Añadirlo igual?"*
5. Guardar `width`, `height`, `bytes` y `mimeType`.
6. Nunca cargar todas las imágenes a la vez: usar `URL.createObjectURL` bajo demanda y **liberar con `URL.revokeObjectURL`** al desmontar el componente. Esto es obligatorio: no hacerlo satura la memoria del teléfono tras un rato de uso.

Al eliminar definitivamente un ejercicio, borrar también sus `MediaAsset`.

---

## 11. Copia de seguridad

Es la única red de seguridad que existe. Sin nube, si se pierde el teléfono se pierde todo.

- **Exportar**: genera un `.zip` con `datos.json` (todas las tablas menos los blobs) y una carpeta `imagenes/` con los archivos. Nombre: `rutinas-backup-AAAA-MM-DD.zip`. Se descarga a la carpeta de Descargas del teléfono.
- **Importar**: selecciona un `.zip`, muestra un resumen de lo que contiene (X ejercicios, Y rutinas, Z sesiones) y pide confirmación de que **reemplazará todos los datos actuales**.
- En Inicio, si han pasado **más de 14 días** desde la última copia, mostrar un aviso discreto y descartable: "Han pasado 18 días desde tu última copia de seguridad."

### 11.bis Copia automática al terminar un entrenamiento

Pedido por el usuario el **2026-08-07**.

- Interruptor **"Copia automática al terminar"** en la pantalla de copia de seguridad.
- Con el interruptor activado, **cada vez que se guarda un entrenamiento el zip cae solo en la
  carpeta de Descargas**, sin preguntar nada.
- Se hace **después** de guardar la sesión y de calcular los récords: si la copia fallara, el
  entrenamiento ya está a salvo. Si falla, se dice —"El entrenamiento se guardó, pero la copia
  automática falló"— y no se pierde nada.
- **Por defecto está desactivado.** Con él activado se van acumulando archivos en Descargas, y esa
  decisión es del usuario, no de la app. El texto del ajuste lo advierte.
- Añade `Settings.autoBackupOnFinish: boolean`.

---

## 12. Gráficas

Librería: `recharts`. Rango seleccionable: 1M · 3M · 6M · 1A · Todo.

**En la pestaña Progreso (globales):**
1. **Volumen por sesión** — barras. La más útil de todas para ver la carga real.
2. **Duración por sesión** — línea. Cumple lo que pidió el usuario: ver cuánto duran sus entrenamientos a lo largo del tiempo.
3. **Entrenamientos por semana** — barras. Constancia.
4. **Series por grupo muscular** — barras horizontales, del rango seleccionado. Muestra desequilibrios de golpe.
5. **Mapa de calor de constancia** — 26 semanas.

**En el detalle de cada ejercicio:**
6. **Mejor peso por sesión** — línea con puntos. *Solo para tipos con peso; se omite en los que no lo tienen.*
7. **1RM estimado** — línea. *Solo para `weight_reps`, `weighted_bodyweight` y `tempo_ladder`.*
8. **Métrica principal por sesión** — barras. **Es obligatoria y existe para todos los tipos sin excepción**, con el rótulo que corresponda según la tabla de la sección 8.6.bis: Volumen, Repeticiones, Tiempo total o Distancia.

Un ejercicio de tipo `duration` (por ejemplo la plancha) muestra entonces una única gráfica de "Tiempo total por sesión". Un `bodyweight_reps` (dominadas) muestra "Repeticiones por sesión". Nunca se muestra un detalle de ejercicio sin ninguna gráfica.

Reglas: eje X con fechas legibles (`12 mar`), sin cuadrícula pesada, línea de `--accent` de 2px, puntos solo en los récords (en `--pr`). Si hay menos de 2 sesiones, mostrar un estado vacío que diga qué falta: *"Registra al menos 2 entrenamientos para ver tu progreso."*

---

## 13. Estados vacíos y errores

| Situación | Texto |
|---|---|
| Sin ejercicios creados | "Aún no tienes ejercicios. Crea el primero para empezar a armar tus rutinas." + botón **Crear ejercicio** |
| Sin rutinas | "Crea tu primera rutina y tenla lista para el gimnasio." + botón **Nueva rutina** |
| Sin historial | "Aquí aparecerán tus entrenamientos cuando termines el primero." |
| Al borrar un ejercicio en uso | "Este ejercicio está en 3 rutinas. Al borrarlo se quitará de ellas. Tu historial no se pierde." |
| Guardar rutina sin nombre | "Ponle un nombre a la rutina." |
| Rutina sin ejercicios | "Añade al menos un ejercicio antes de guardar." |
| Almacenamiento denegado | "Android podría borrar tus datos si se queda sin espacio. Exporta una copia de seguridad de vez en cuando." |

Los errores dicen qué pasó y cómo arreglarlo. No se disculpan ni son vagos.

---

## 14. Publicación e instalación (pasos para el usuario)

Claude Code debe dejar el proyecto listo y entregar estos pasos, ya adaptados con el nombre real del repositorio:

1. Crear una cuenta gratuita en GitHub.
2. Crear un repositorio **público** llamado `mis-rutinas`.
3. Ejecutar en la carpeta del proyecto los comandos de `git` que Claude Code entregue, uno por uno.
4. Activar GitHub Pages en el repositorio: *Settings → Pages → Source: GitHub Actions*.
5. Esperar 2 minutos. La app queda en `https://USUARIO.github.io/mis-rutinas/`.
6. Abrir esa dirección en **Chrome en el Android** → menú de tres puntos → **Añadir a la pantalla de inicio**.

Requisitos técnicos que Claude Code debe dejar resueltos para que esto funcione:
- `vite.config.ts` con `base: '/mis-rutinas/'`.
- `HashRouter` (no `BrowserRouter`).
- Workflow de GitHub Actions en `.github/workflows/deploy.yml` que compile y publique en cada push.
- `manifest.webmanifest` con nombre, iconos de 192 y 512 px, `display: "standalone"`, `theme_color: "#FFFFFF"`, `orientation: "portrait"`.
- Service worker que cachee todo el shell de la app para funcionar offline.

**Todos los datos viven solo en el teléfono.** El repositorio público contiene únicamente el código, nunca los entrenamientos.

---

## 15. Plan por fases

Construir en este orden. No pasar a la siguiente sin que la anterior funcione.

### Fase 1 — Base
Proyecto Vite + React + TS + Tailwind. Dexie con todas las tablas. Tokens de diseño. Navegación de 3 pestañas. Semilla de grupos musculares y equipamiento. Ajustes básicos (unidad kg/lb).
*Criterio: la app abre, navega entre pestañas, los catálogos están sembrados y persisten al recargar.*

### Fase 2 — Ejercicios e imágenes
CRUD de ejercicios con todos los campos. Selector de imágenes desde galería, compresión, poster, portada, reordenar, máximo 5. Visor a pantalla completa con deslizamiento, GIF animado solo en el visor.
*Criterio: se crea un ejercicio con 3 imágenes, se elige portada, se abre el visor, se desliza y se sale con la X.*

### Fase 3 — Rutinas
Carpetas, rutinas, añadir ejercicios, series con marcador de tipo (número/C/F/D), descanso por ejercicio, superseries, reordenar arrastrando con colapso.
*Criterio: se crea una rutina con 5 ejercicios, una superserie de 2, se reordena arrastrando y se guarda.*

### Fase 4 — Entrenamiento en vivo
Iniciar rutina, precarga de valores anteriores, checks, temporizador de descanso con sonido y vibración, cronómetro de sesión resistente al bloqueo, pausar, descartar, autoguardado, añadir/quitar series y ejercicios en caliente, resumen final.

Dos piezas confirmadas por el usuario el 2026-08-05, ambas **de esta fase**:
1. **Barra flotante del entrenamiento minimizado**, visible en **las tres pestañas** (ver 7.1).
2. **Barra de descanso** en la parte inferior con `[−15s] [tiempo restante] [+15s] [Saltar]`, que al
   llegar a cero **suena y vibra** con el patrón de 9.2 (3 pitidos a 880 Hz + vibración simultánea).
*Criterio: se completa un entrenamiento entero, se bloquea el teléfono a mitad, se vuelve y el cronómetro es correcto. Al día siguiente la misma rutina aparece precargada con los pesos anteriores.*

### Fase 5 — Progreso y copia de seguridad
Historial, detalle de sesión, borrar sesión, récords personales, las 8 gráficas, mapa de calor, exportar e importar zip.
*Criterio: tras 3 sesiones las gráficas muestran datos coherentes; exportar e importar reconstruye todo, imágenes incluidas.*

### Fase 6 — Pulido y publicación
PWA instalable, offline, iconos, `navigator.storage.persist()`, wake lock, estados vacíos, repaso de tamaños táctiles, despliegue en GitHub Pages.
*Criterio: instalada en el teléfono, abre en modo avión y funciona completa.*

---

## 16. Fuera de alcance (no construir)

Red social, seguir amigos, compartir, comentarios, likes · Cuentas, login, sincronización en la nube · Suscripciones o pagos · Biblioteca de ejercicios precargada · Rutinas prediseñadas de terceros · Importar rutinas de otras apps · Calendario de planificación · Medidas corporales y peso corporal · Conteo de calorías o nutrición · Temporizador de intervalos / HIIT · Google Fit, Apple Health, smartwatches · Calculadora de discos · Editar sesiones ya guardadas · Modo oscuro (solo modo claro) · Varios idiomas (solo español) · **Diagrama del cuerpo con los músculos trabajados** (confirmado fuera de alcance el 2026-08-05).

---

## 17. Decisiones resueltas

Las cinco preguntas abiertas originales fueron resueltas con el usuario el **5 de agosto de 2026**, junto con seis puntos adicionales detectados al auditar el documento. Ninguna vuelve a preguntarse.

| # | Tema | Decisión final |
|---|---|---|
| 1 | **Segunda casilla del ejercicio** | Se queda **"Ejercicio unilateral (registrar por lado)"**. ⚠️ **POR CONFIRMAR:** el usuario pidió en su día "otro check" y no recuerda cuál era. Si lo recuerda más adelante, se añade entonces. La casilla unilateral se mantiene en cualquier caso. |
| 2 | **Escalera de tempo** | El pico **no se repite** por defecto: `repeatPeak: false`, **9 rondas** (`1,2,3,4,5,4,3,2,1`). El interruptor para repetirlo sigue existiendo. |
| 3 | **Drop sets** | La **D sale del ciclo de toques**. El ciclo queda `número → C → F → número`. El drop set se asigna desde el menú de mantener presionado. Ver 8.2. |
| 4 | **Calentamiento en el volumen** | **Cuenta**, con el interruptor `countWarmupInVolume` activado por defecto. Revisable en cualquier momento sin tocar datos. |
| 5 | **Editar sesiones pasadas** | Se puede **borrar** una sesión completa y **editar únicamente su nota de texto**. Ningún dato numérico del historial es editable. Ver 7.12. |
| A | **Ubicación del proyecto** | El proyecto vive en `C:\proyectos\mis-rutinas`, **fuera de OneDrive**, para que la sincronización no interfiera con `node_modules`. |
| C | **¿La serie al fallo consume número?** | **Sí.** Es una serie de trabajo. Muestra la letra F pero ocupa su número. Ver 8.2. |
| D | **Ejercicios sin volumen** | **Ningún ejercicio se queda sin gráfica de progreso.** Cada tipo tiene una métrica principal obligatoria (volumen, repeticiones, tiempo total o distancia). Ver 8.6.bis y sección 12. |
| E | **Modelo de datos** | Se autoriza ampliarlo cuando sea necesario, **actualizando este documento** en el mismo momento. Ya aplicado: `PersonalRecord.atWeightKg`. |
| J | **Sonidos** | Fin de descanso: **3 pitidos cortos a 880 Hz + vibración simultánea**, pensados para oírse sobre la música del gimnasio. Check: un tono corto y suave. Ver 9.2. |
| L | **Columnas apretadas** | La primera columna que se sacrifica es **ANTERIOR**, que pasa a ser texto gris dentro de la casilla de peso. **Nunca** se reduce el check ni las casillas numéricas. Ver 8.1. |
| Ñ | **Unidad de peso por ejercicio** | Cada ejercicio se escribe en **su propia unidad** (`Exercise.weightUnit`, `null` = la global), porque las mancuernas están en libras y las máquinas en kilos. Se cambia tocando la cabecera de la columna de peso, en la rutina y en el entrenamiento, y **el número mostrado se convierte**. Cada serie registrada guarda su unidad. Todo se sigue guardando en kg y **los totales van siempre en la unidad global**. Ver 8.9. |
| O2 | **Diagrama del cuerpo** | **Fuera de alcance**, confirmado por el usuario. Añadido a la sección 16. |
| P2 | **Barra del entrenamiento minimizado** | Se ve en **las tres pestañas**, no solo en Inicio. Es **Fase 4**. Ver 7.1 y 15. |
| Q2 | **Barra de descanso** | `[−15s] [tiempo] [+15s] [Saltar]` abajo, con sonido y vibración al llegar a cero. Es **Fase 4**. Ver 9.2 y 15. |
| S3 | **Área segura inferior** | **Una sola regla para toda la app**, en la sección 6: ningún elemento fijo se pega al borde inferior, ninguna capa usa `100vh` ni `inset-0` (se usa `100dvh`), y se usan las utilidades comunes en vez de escribir `env(safe-area-inset-bottom)` a mano. Aplica también a la barra de descanso y a la del entrenamiento minimizado de la Fase 4. |
| T3 | **Todo se abre como capa en el editor de rutina** | Nada de lo que se toque en el editor (7.3) navega: selector, ficha, crear ejercicio y visor son capas. Navegar desmontaría la rutina en curso. Ver 7.4. |
| R3 | **Fila del selector de ejercicios** | **Tocar cualquier parte de la fila selecciona** (fondo azul + palomita azul sobre la foto); volver a tocarla deselecciona. El **(i) es lo único que abre el detalle**. **Excepción a 7.7:** ahí el círculo no abre el visor. Botón flotante con contador vivo, oculto si no hay nada seleccionado. Ver 7.4. |

Puntos F, G, H, I, K, M y N de la auditoría: aceptados e incorporados a las secciones 8.5, 8.1, 7.8, 9.1, 9.3, 8.3 y 10 respectivamente.

---

## 18. Registro de cambios de este documento

Este documento es la fuente de verdad; cada vez que se modifica, se anota aquí.

### 2026-08-06 — Cómo se toca una fila en el selector de ejercicios

- **§7.4** — Escrito el comportamiento completo de la fila: tocar cualquier parte selecciona
  (fondo azul + palomita azul sobre la foto), volver a tocar deselecciona, el **(i)** es lo único
  que abre el detalle, y el botón de añadir **flota sobre la lista** con contador vivo y solo
  aparece si hay algo seleccionado. La ficha del (i) se abre como capa, sin navegar.
- **§7.7** — Anotada la **excepción**: dentro del selector el círculo de la foto no abre el visor,
  porque es parte del área de selección.
- **§17** — Añadida la decisión R3.

### 2026-08-07 (3) — Fase 6: pulido y publicación

- **§14** — PWA completa: `manifest.webmanifest` generado, service worker que precarga las 15 piezas
  del armazón, iconos de 192 y 512 px más uno enmascarable, y workflow de GitHub Actions.
- **§3** — `navigator.storage.persist()` al arrancar. Si Android lo niega, sale **una sola vez** el
  aviso de §13 apuntando a la copia de seguridad.
- **§6** — Repaso de tamaños táctiles: **ningún objetivo queda por debajo de 44×44**, verificado
  midiendo todos los botones, enlaces y campos de todas las pantallas.

### 2026-08-07 (2) — Fase 5: progreso y copia de seguridad

- **§11.bis** — Sección nueva: **copia automática al terminar un entrenamiento**, con interruptor
  y desactivada por defecto. La pidió el usuario y **no estaba escrita en ninguna parte** antes de
  hoy: la sección 11 solo contemplaba la copia manual y el aviso a los 14 días.
- **§4** — `Settings.autoBackupOnFinish`. Migración a la versión 4 de la base de datos.
- **§7.1** — La lista de las últimas 5 sesiones y el aviso de copia de seguridad ya funcionan.

### 2026-08-07 — Fase 4: entrenamiento en vivo

- **§4** — `Workout`: añadidos `pausedAt`, `restEndsAt` y `restTotalSeconds`. Sin el primero no se
  puede cumplir "guarda el momento de la pausa" de 9.1; sin los otros dos, el descanso no
  sobrevive a cerrar la app como pide 9.3.3. Migración a la versión 3 de la base de datos.
- **§7.10** — Los **récords personales se calculan al guardar la sesión** y se muestran en el
  resumen con insignia dorada, tal como pedía esta sección. La fase 5 solo tendrá que mostrarlos
  en el detalle del ejercicio y recalcularlos al borrar una sesión.
- **§7.13** — Construidos los interruptores de sonido, vibración, pantalla encendida, descanso por
  defecto y contar calentamiento, cada uno con un botón **Probar** que dispara el aviso real sin
  tener que empezar un entrenamiento.
- **§6** — La regla de área segura inferior gana su gemela por arriba (`--safe-top`), que necesita
  la barra del entrenamiento minimizado.

### 2026-08-06 (2) — Área segura inferior y capas

- **§6** — Sección nueva: **regla de área segura inferior**, obligatoria para todo elemento fijo.
  Es la causa de fondo del botón invisible del selector, y cubre por adelantado la barra de
  descanso y la del entrenamiento minimizado de la Fase 4.
- **§7.4** — El botón **Crear** abre el formulario de ejercicio como capa y devuelve el ejercicio
  nuevo ya seleccionado. Añadida la **regla del editor de rutina**: todo se abre como capa, nada
  navega. Añadida la sección **"Recientes"** con **"Todos los ejercicios"** debajo.
- **§17** — Añadidas las decisiones S3 y T3.

### 2026-08-05 (2) — Unidad de peso por ejercicio y cierre de alcance

- **§4** — `Exercise.weightUnit: 'kg' | 'lb' | null` (null = usar la unidad global) y
  `WorkoutSet.weightUnit: 'kg' | 'lb'` (la unidad con la que se tecleó esa serie).
- **§4 "Unidades"** — Distinguido lo global (`Settings.unit`, para todos los totales) de lo local
  del ejercicio (solo entrada y presentación).
- **§7.3 y §7.9** — La cabecera de la columna de peso es un botón que cambia la unidad.
- **§8.1** — Añadida la regla de la cabecera `KG`/`LB` como botón.
- **§8.6** — Aclarado que todos los totales se muestran en la unidad global.
- **§8.9** — Sección nueva: unidad de peso por ejercicio, con la regla de conversión al cambiar
  (100 lb → 45,4 kg, nunca 100 kg) y el reparto entre unidad de entrada y unidad de los totales.
- **§16** — El **diagrama del cuerpo con músculos trabajados** queda fuera de alcance.
- **§17** — Añadidas las decisiones Ñ y O2.
- **§7.1 y §15** — Confirmadas dos piezas de la **Fase 4**: la barra del entrenamiento minimizado
  visible en las tres pestañas, y la barra de descanso `[−15s][tiempo][+15s][Saltar]` con sonido y
  vibración al llegar a cero. Añadidas también a §17 como P2 y Q2.

### 2026-08-05 — Resolución de las preguntas abiertas y auditoría previa a la Fase 1
- **§3** — Añadido `react-router-dom` a la lista de dependencias (el documento lo exigía en el texto pero faltaba en la lista).
- **§4** — `PersonalRecord`: añadido el campo `atWeightKg: number | null`, sin el cual el récord de "repeticiones máximas a un peso" era imposible de representar.
- **§7.8** — Fijado que `Exercise.mediaIds` es la única fuente del orden de las imágenes.
- **§7.12** — La nota de texto de una sesión pasada sí es editable; el resto del historial es inmutable. Al borrar una sesión se recalculan los récords.
- **§8.1** — `tempo_ladder` recupera la columna ANTERIOR. Añadida la regla de prioridad de columnas en pantallas estrechas.
- **§8.2** — La D sale del ciclo de toques. Definido que la F consume número.
- **§8.4** — Confirmado `repeatPeak: false` como valor por defecto.
- **§8.5** — Definido que la plantilla guarda una sola serie objetivo para ejercicios unilaterales y que el desdoble I/D ocurre al entrenar.
- **§8.6** — Añadida la tabla completa de volumen por tipo (cerraba los huecos de `bodyweight_reps` y `weight_duration`).
- **§8.6.bis** — Sección nueva: métrica principal de progreso por tipo de ejercicio.
- **§9.1** — Solo puede existir una sesión activa o pausada a la vez.
- **§9.2** — Especificación completa de los dos sonidos y de la vibración.
- **§12** — Las gráficas del detalle de ejercicio se adaptan al tipo; la gráfica de métrica principal es obligatoria para todos.
- **§17** — Reescrita: de "Preguntas abiertas" a "Decisiones resueltas".
