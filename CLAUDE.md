# CLAUDE.md — Instrucciones permanentes del proyecto

> **Leer este archivo COMPLETO al inicio de cada sesión nueva, antes de hacer cualquier otra cosa.**
> Después, leer también `ESPECIFICACION_APP_RUTINAS.md` completo.

---

## 1. Fuente de verdad

**`ESPECIFICACION_APP_RUTINAS.md` es la fuente de verdad de este proyecto.**

- Si algo no está en ese documento, **no se construye**.
- Si ese documento contradice una suposición del modelo, **gana el documento**.
- Si algo está ambiguo, revisar la sección 17 (Preguntas abiertas) del documento. Si no está ahí, elegir la opción más simple y **dejarlo anotado por escrito** en la sección "Decisiones tomadas" de este archivo.
- Este archivo (`CLAUDE.md`) no reemplaza a la especificación: solo la resume y guarda el estado del proyecto.

---

## 2. Qué es el proyecto

Una **PWA personal** (aplicación web instalable en Android) para registrar entrenamientos de gimnasio, inspirada en Hevy. Un solo usuario, sin cuentas, sin nube, sin funciones sociales, 100% offline, presupuesto 0 USD.

Los tres trabajos que tiene que hacer perfecto:
1. Crear y guardar plantillas de rutinas con ejercicios propios y fotos propias.
2. Ejecutar una rutina en vivo (checks, cronómetro de descanso, cronómetro total).
3. Guardar el historial y mostrar gráficas de progreso.

---

## 3. Stack técnico obligatorio

No se añade **ninguna** dependencia fuera de esta lista sin avisar al usuario y justificarla.

```
React 18 + TypeScript
Vite                                  → empaquetador y servidor de desarrollo
Tailwind CSS                          → estilos
Dexie.js                              → capa sobre IndexedDB (base de datos local)
dexie-react-hooks                     → consultas reactivas
vite-plugin-pwa                       → service worker, manifest, offline
@dnd-kit/core + @dnd-kit/sortable     → arrastrar y soltar para reordenar
recharts                              → gráficas
lucide-react                          → iconos
jszip                                 → exportar/importar copia de seguridad
react-router-dom                      → solo en modo HashRouter (exigido por la sección 14)
@tailwindcss/vite                     → pieza oficial que conecta Tailwind con Vite (aprobada 2026-08-05)
```

**Prohibido:** librerías de estado global (React Context + Dexie es suficiente), fuentes web,
`BrowserRouter`, backends, bases de datos en la nube, servicios de pago.

### 🔴 EL NOMBRE DEL REPOSITORIO ES OBLIGATORIO: `mis-rutinas`

El repositorio de GitHub tiene que llamarse **EXACTAMENTE `mis-rutinas`**, porque `vite.config.ts`
lleva `base: '/mis-rutinas/'`. **Si el nombre no coincide, la app publicada sale en blanco** — carga
la página pero no encuentra ninguno de sus archivos y no se ve nada. No da error, solo pantalla vacía,
que es la peor forma de fallar porque parece que la app está rota.

Los tres valores tienen que coincidir siempre:

| Dónde | Valor |
|---|---|
| Nombre del repositorio en GitHub | `mis-rutinas` |
| `base` en `vite.config.ts` | `'/mis-rutinas/'` |
| Dirección final de la app | `https://USUARIO.github.io/mis-rutinas/` |

Si algún día se renombra el repositorio, **hay que cambiar `base` en el mismo momento**.
Carpeta local del proyecto: `C:\proyectos\mis-rutinas` (fuera de OneDrive, ver decisión A).

**Reglas técnicas duras:**
- Todos los datos en **IndexedDB** vía Dexie. Nunca `localStorage` para datos de usuario.
- Las imágenes se guardan como **Blob**, nunca como base64.
- Los pesos se guardan **siempre en kilogramos**. Las libras son solo presentación y entrada.
  Cada ejercicio puede escribirse en su propia unidad (`Exercise.weightUnit`), pero **los totales
  —volumen, resúmenes, gráficas y récords— van siempre en la unidad global de Ajustes**. Ver §8.9
  de la especificación.
- Los IDs son `string` con `crypto.randomUUID()`.
- El tiempo transcurrido se calcula **siempre** por marca de tiempo (`ahora − startedAt − pausedSeconds`), nunca con un contador que se incrementa.
- Todo `URL.createObjectURL` debe liberarse con `URL.revokeObjectURL` al desmontar.

---

## 4. Regla de idioma (obligatoria, sin excepciones)

| Qué | Idioma |
|---|---|
| **Todo texto visible en la app** (botones, títulos, mensajes, errores, estados vacíos, etiquetas) | **Español** |
| **Todo el código**: nombres de variables, funciones, componentes, archivos, tipos, comentarios, mensajes de commit | **Inglés** |

Ejemplo correcto:
```tsx
// Renders the rest timer countdown bar
function RestTimerBar({ remainingSeconds }: Props) {
  return <button>Saltar</button>;
}
```

Solo español en la interfaz. Sin selector de idiomas. Sin modo oscuro.

---

## 5. Las 6 fases

Se construyen **en este orden**. No se pasa a la siguiente sin que la anterior funcione y esté verificada.
Al terminar cada fase, escribir un resumen corto de qué quedó funcionando y qué falta.

| Fase | Contenido | Criterio de "terminada" |
|---|---|---|
| **1 — Base** | Proyecto Vite + React + TS + Tailwind. Dexie con todas las tablas. Tokens de diseño. Navegación de 3 pestañas. Semilla de grupos musculares y equipamiento. Ajustes básicos (kg/lb). | La app abre, navega entre pestañas, los catálogos están sembrados y persisten al recargar. |
| **2 — Ejercicios e imágenes** | CRUD de ejercicios. Selector de imágenes de galería, compresión, poster, portada, reordenar, máximo 5. Visor a pantalla completa con deslizamiento; GIF animado solo en el visor. | Se crea un ejercicio con 3 imágenes, se elige portada, se abre el visor, se desliza y se sale con la X. |
| **3 — Rutinas** | Carpetas, rutinas, añadir ejercicios, series con marcador de tipo, descanso por ejercicio, superseries, reordenar arrastrando con colapso. | Se crea una rutina con 5 ejercicios, una superserie de 2, se reordena arrastrando y se guarda. |
| **4 — Entrenamiento en vivo** | Iniciar rutina, precarga de valores anteriores, checks, temporizador de descanso con sonido y vibración, cronómetro resistente al bloqueo, pausar, descartar, autoguardado, resumen final. | Se completa un entrenamiento entero, se bloquea el teléfono a mitad, se vuelve y el cronómetro es correcto. Al día siguiente la rutina aparece precargada con los pesos anteriores. |
| **5 — Progreso y copia de seguridad** | Historial, detalle de sesión, borrar sesión, récords personales, las 8 gráficas, mapa de calor, exportar e importar zip. | Tras 3 sesiones las gráficas muestran datos coherentes; exportar e importar reconstruye todo, imágenes incluidas. |
| **6 — Pulido y publicación** | PWA instalable, offline, iconos, `navigator.storage.persist()`, wake lock, estados vacíos, tamaños táctiles, despliegue en GitHub Pages. | Instalada en el teléfono, abre en modo avión y funciona completa. |

---

## 6. Fase actual

> **FASE 6 — Pulido y publicación. ✅ TERMINADA el 2026-08-07.**
> **LAS 6 FASES ESTÁN COMPLETAS.** Falta que el usuario publique en GitHub Pages e instale la app.

### Fase 6 — qué quedó funcionando (verificado en el navegador, no solo compilado)

| Pieza | Prueba hecha |
|---|---|
| **Funciona sin conexión** | Compilada la app, servida, y **apagado el servidor**. Comprobado que ya no responde, y la app **abre igual** y navega por Inicio, Entrenar, Ejercicios, Progreso, Ajustes y Copia. Las gráficas también, porque su trozo va precargado. |
| **Service worker** | Registrado y activo, 11 archivos en caché, 15 entradas precargadas (978 KiB). |
| **Manifiesto** | `standalone`, `portrait`, `theme_color` blanco, `scope` y `start_url` en `/mis-rutinas/`, iconos de 192 y 512 más uno **enmascarable** para el recorte circular de Android. |
| **Iconos** | Generados con `scripts/generate-icons.mjs`, sin añadir ninguna dependencia: PNG escritos a mano con zlib. Una mancuerna blanca sobre el azul de acento. |
| **`storage.persist()`** | Se pide al arrancar. Denegado en el navegador de pruebas, y salió el aviso de §13 apuntando a la copia de seguridad, **una sola vez**. |
| **Tamaños táctiles** | Medidos todos los botones, enlaces y campos de todas las pantallas: **cero por debajo de 44×44**. Se corrigieron las dos X de los avisos (32px), los botones de Nueva rutina y Nueva carpeta (36px), los chips de filtro y los interruptores de Ajustes (42px). |

### Fase 5 — qué quedó funcionando (verificado en el navegador, no solo compilado)

| Pieza | Prueba hecha |
|---|---|
| **Las 8 gráficas** | Las 5 globales dibujan con 3 sesiones reales: alturas de barra proporcionales a los volúmenes de la base de datos (512 · 576 · 640). El mapa de calor dibuja 182 celdas = 26 semanas × 7. En la ficha del ejercicio, las 3 suyas con 3 puntos de récord. |
| **§8.6.bis** | Un ejercicio de tipo "solo repeticiones" muestra **únicamente** "Repeticiones por sesión": ni peso ni 1RM, y nunca un volumen plano en cero. |
| **Historial (7.12)** | Agrupado por mes, orden inverso. El detalle tiene **cero campos editables**: las series se muestran como texto. Solo la nota se edita. |
| **Borrar sesión** | Doble confirmación, y los **récords se recalculan**: al borrar la mejor sesión, el peso máximo bajó de 80 a 72 kg y el 1RM de 101,3 a 91,2. Sin filas huérfanas. |
| **Copia de seguridad (11)** | Ida y vuelta completa: exportado el zip, **borrada la base de datos entera**, importado, y todas las tablas volvieron con el mismo número de filas. La imagen volvió **byte a byte** (2846 B, cabecera `RIFF…WEBP`) con su póster intacto. |
| **Copia automática (11.bis)** | Con el interruptor activado, guardar un entrenamiento generó el zip solo y avisó en pantalla. |

**Decisión de peso:** recharts pesa 108 kB comprimidos, más que todo el resto de la app junta. Está
**separado en su propio trozo** y solo se descarga al abrir Progreso o la ficha de un ejercicio, así
que la pantalla que se usa en el gimnasio no lo carga nunca. Paquete principal: 176 kB comprimidos.

### Fase 4 — qué quedó funcionando (verificado en el navegador, no solo compilado)

Los ocho puntos que el usuario marcó como intocables, comprobados uno a uno:

| Punto | Prueba hecha |
|---|---|
| **Precarga (§8.3)** | Registrada una sesión con 82,5 kg × 8, la siguiente vez la rutina abre con **82,5 y 8 ya escritos** y la columna ANTERIOR mostrando `82,5 kg × 8`. Las series sin historial caen a los valores de la plantilla (60 × 8). |
| **Cronómetro por marca de tiempo (§9.1)** | Retrasado `startedAt` 20 minutos —equivale a tener el móvil bloqueado ese rato—: el cronómetro marcó **24:16**, exactamente `ahora − startedAt`. Un contador habría marcado 04:16. Tras recargar la página entera, 03:32 clavado. |
| **Autoguardado (§9.4)** | Escrito 82,5 y recargada la app: el valor y las series marcadas siguen ahí, y la barra "Continuar" aparece sola. |
| **Barra de descanso** | `[−15s] [01:18] [+15s] [Saltar]`. Al llegar a cero dispara **vibración `[120,90,120,90,120]` y tres pitidos de 880 Hz onda cuadrada**, en ese orden y a la vez. Sobrevive a cerrar la app: al volver marcaba 01:28, el valor exacto calculado desde `restEndsAt`. |
| **Barra del minimizado** | Visible en **Inicio, Entrenar y Progreso**, con el tiempo corriendo. |
| **Gris → sólido** | El input pasa de `font-normal text-text-tertiary` a `font-bold text-text` al marcar, y la fila se pinta de verde. |
| **Superserie (§8.8)** | Marcada una serie de Dominadas (no es la última del grupo): **el descanso NO arrancó**. Marcada la del Curl (sí lo es): arrancó a 90 s. |
| **Área segura (§6)** | Todo lo fijo usa las utilidades. El botón Guardar del resumen quedaba tapado por la barra de descanso y se corrigió reservando el hueco. |

Además: pausa (congela el cronómetro y suma 13 s a `pausedSeconds`), una sola sesión a la vez con
el diálogo de §9.1, el aviso de series sin completar, el resumen con totales y desglose por
ejercicio, y los récords al guardar (`max_weight` 82,5 · `best_1rm` 104,5 · `max_volume_session`
660). La regla de columnas apretadas de §8.1 comprobada a 320 px: ANTERIOR desaparece y su valor
sobrevive como marcador de posición dentro de la casilla de peso, con el check intacto a 40×40.

**Cuatro fallos encontrados al probar y corregidos:**

| Fallo | Causa | Arreglo |
|---|---|---|
| Dos toques rápidos en **−15s** restaban una sola vez | Leer y escribir en la base de datos sin transacción: ambos toques leían el mismo valor de partida | `adjustRest`, `resumeWorkout` y `addSetToWorkoutExercise` hacen la lectura y la escritura **dentro de una transacción** |
| La pantalla de récords no llegaba a verse al guardar | Al guardar, la sesión deja de estar activa, y la comprobación de "no hay entrenamiento" se hacía antes | Se comprueba el resultado guardado **primero** |
| La columna **ANTERIOR** no salía en un móvil normal | El umbral de pantalla estrecha estaba en 379 px, y en 375 px las columnas caben de sobra | Bajado a 339 px, medido: el diseño más ancho ocupa unos 356 px |
| El botón **Guardar** del resumen quedaba bajo la barra de descanso | Faltaba reservar el hueco de la barra | Reserva inferior en el resumen |
>
> La lista de puntos del usuario quedó cerrada: el **2** (unidad por ejercicio) y el **4**
> (diagrama del cuerpo, fuera de alcance) están aplicados; el **1** (barra del entrenamiento
> minimizado en las tres pestañas) y el **3** (barra de descanso con −15/+15/Saltar, sonido y
> vibración) son **de la Fase 4** y están anotados en §7.1, §15 y §17 de la especificación.

### Fase 3 — qué quedó funcionando (verificado en el navegador, no solo compilado)

- **Carpetas y rutinas** en Entrenar: crear, renombrar, plegar (el plegado se guarda), reordenar
  arrastrando por el asa. Borrar una carpeta **no borra sus rutinas**: quedan sueltas.
- **Menú de rutina**: Editar · Duplicar · Mover a carpeta · Borrar. El duplicado es una copia
  independiente de verdad (ids nuevos en rutina, ejercicios, series y superseries).
- **Editor de rutina** (7.3) con nombre, notas, nota por ejercicio, descanso por ejercicio y el
  menú de seis opciones. Se edita en memoria y se escribe **en una sola transacción** al Guardar.
- **Selector de ejercicios** (7.4) con buscador, los dos chips de filtro, selección múltiple y
  **"Añadir como superserie"** cuando hay 2 o más marcados.
- **Tabla de series** con las columnas de cada tipo (8.1) y el marcador que cicla
  `número → C → F → número`. Verificado el ejemplo obligatorio de 8.2: **`C · C · 1 · 2 · F · 4`**,
  con la F consumiendo el número 3. La D solo desde mantener pulsado.
- **Superseries** (8.8): franja de color, etiqueta A/B/C, miembros siempre contiguos, y al
  reordenar **el grupo se mueve como un bloque**.
- **Reordenar con colapso** (7.3): al mantener pulsado, los ejercicios se colapsan a filas
  compactas; se arrastra y al soltar se vuelven a expandir.
- **Unidad por ejercicio** (8.9): verificado que 100 escritas en `lb` pasan a mostrar **45,36** al
  cambiar la cabecera a `kg`, que solo cambia **ese** ejercicio (los demás siguen en la unidad
  global) y que en la base de datos se guarda **45,359 kg**.
- **Migración a la versión 2** de la base de datos en una sola pasada, sin tocar índices.

**Tres fallos encontrados al probar y corregidos:**

| Fallo | Por qué pasaba | Arreglo |
|---|---|---|
| Cinco toques rápidos en «+ Añadir serie» añadían **una** serie | Cada toque leía la misma copia del estado de antes de renderizar | Todas las ediciones de la rutina pasan por una *receta* sobre el estado actual, no sobre una copia. Un doble toque en el gimnasio ya no pierde series. |
| Un doble toque en el marcador avanzaba **un** paso del ciclo | El tipo siguiente se calculaba sobre la serie ya renderizada | El tipo siguiente se calcula dentro de la actualización |
| Ir de editar una rutina a «Nueva rutina» **arrastraba los ejercicios** de la anterior | React reutilizaba el mismo componente al cambiar de ruta | La pantalla se monta con `key` por rutina |

### Fase 2 — qué quedó funcionando (verificado en el navegador, no solo compilado)

- **Biblioteca de ejercicios** en `#/ejercicios`, a la que se entra desde una fila nueva
  en Entrenar. Buscador, los dos chips de filtro (equipamiento y músculo) con su X para
  limpiar, sección "Recientes" (vacía hasta la fase 4, entonces se llena sola) y
  "Todos los ejercicios" en orden alfabético español.
- **CRUD completo**: crear, editar, borrado suave (`isArchived`) con el aviso que cuenta
  en cuántas rutinas está, y "Ejercicios archivados" en Ajustes para restaurar o eliminar
  definitivamente. Eliminar para siempre borra también sus `MediaAsset` (comprobado: 4
  filas de imagen desaparecieron con el ejercicio).
- **Todos los campos de la sección 7.5**, incluida la configuración de escalera de tempo
  con vista previa en vivo: `1s → 2s → 3s → 4s → 5s → 4s → 3s → 2s → 1s` (9 rondas).
- **Imágenes**: máximo 5, compresión a 1280 px del lado mayor en WebP 0.82 (verificado:
  una foto de 2000×1200 se guardó como 1280×768), portada, reordenar arrastrando o desde
  el menú, eliminar (la portada se promociona sola), pie con "3 de 5 imágenes · 1,2 MB".
- **Visor a pantalla completa**: deslizar horizontal, puntos indicadores, X de 48px,
  cerrar deslizando hacia abajo, zoom con pellizco y doble toque, botón atrás de Android.

**Los dos puntos que el usuario señaló, comprobados uno por uno:**

| Punto | Cómo se garantiza | Prueba hecha |
|---|---|---|
| §10.3 — el círculo **nunca** se anima | `posterBlob` se dibuja **siempre** en un canvas y se exporta a WebP: es imposible que salga animado. `MediaCircle` y las miniaturas leen **solo** `posterBlob`; el `blob` original solo lo lee el visor. | Con un GIF de 2 fotogramas real: el póster guardado es WebP de un solo fotograma (chunks `VP8X·ICCP·VP8 `, sin `ANIM`/`ANMF`, bandera de animación a 0) mientras el `blob` conserva los 2 fotogramas. El `<img>` del círculo sirve 2108 B de WebP; el del visor, los 93 B del GIF. |
| §10.6 — liberar la memoria al salir | Ningún componente llama a `URL.createObjectURL` por su cuenta: todo pasa por `useObjectUrl` en `src/lib/media.ts`, que revoca en la limpieza del efecto (al desmontar = al salir de la pantalla). | Tras salir del visor y del detalle, `fetch` de esas URL falla con `TypeError` (revocadas). Recorriendo dos veces todas las pantallas: **0 imágenes rotas**. Con 5 imágenes, el visor mantiene 2 cargadas en los extremos y 3 en el centro, nunca las 5. |

Estado a 2026-08-05 (Fase 1):
- Especificación leída y auditada.
- Las 5 preguntas abiertas y los 6 puntos de auditoría están **resueltos y anotados** (sección 8).
- La especificación fue actualizada con todas las decisiones (ver su sección 18, registro de cambios).
- ✅ Proyecto trasladado a `C:\proyectos\mis-rutinas`, fuera de OneDrive.
- ✅ El usuario aprobó `@tailwindcss/vite` e instalar todas las librerías de la sección 3 de una vez.
- ✅ **Fase 1 implementada.** Todas las dependencias de la sección 3 instaladas.

**Qué quedó funcionando (verificado en el navegador, no solo compilado):**
- La app abre en `http://localhost:5173/mis-rutinas/` sin errores de consola.
- Navegación de 3 pestañas con `HashRouter`: Inicio · Entrenar · Progreso, más Ajustes
  (rueda dentada en Inicio). Una dirección inexistente vuelve a Inicio.
- 13 tablas creadas en IndexedDB con todos los tipos de la sección 4.
- Semilla verificada: 22 grupos musculares + 12 equipamientos + 1 fila de ajustes.
  La biblioteca de ejercicios arranca vacía, como manda la sección 5.
- La semilla **no se duplica**: se ejecuta dentro de una única transacción Dexie, así que
  el doble montaje de React StrictMode en desarrollo no la dispara dos veces.
- Cambio de unidad kg/lb funcional y persistente (100 kg → 220,46 lb).
- Todo persiste al recargar. `npm run build` pasa limpio.

**Qué NO está hecho todavía (todo es fase 6):**
- Sin PWA ni service worker: la app **no funciona sin conexión** todavía.
- Sin `navigator.storage.persist()`, sin iconos ni manifiesto, sin workflow de GitHub Actions.
- Sin el repaso final de tamaños táctiles y estados vacíos.
- **Ya no queda ninguna nota gris de "llega en la fase X" en la interfaz.**
- En el detalle del ejercicio, la mini gráfica y los récords son una nota que dice
  "llegan en la fase 5". **Borrar esa nota al implementar la fase 5.**

**Nota técnica de Tailwind (verificada en la documentación oficial el 2026-08-05):** en la versión
actual **no existen** `tailwind.config.js` ni `postcss.config.js`. Se instala `tailwindcss` +
`@tailwindcss/vite`, se añade el plugin a `vite.config.ts` y se pone `@import "tailwindcss";` en el
CSS. Los tokens de color de la sección 6 de la especificación van dentro del CSS.

Entorno verificado: Node v24.14.1 · npm 11.11.0 · git 2.54.0 · Windows 11.

**Regla de arranque de sesión:** si la carpeta de trabajo sigue siendo la de OneDrive
(`...\OneDrive\Documentos\app heavy`), el traslado no se ha hecho todavía. Recordárselo al usuario
antes de instalar dependencias.

---

## 7. Cómo tratar al usuario

- **El usuario no sabe programar.** Solo copia y pega comandos.
- Todo comando va en su **propio bloque de código**, **uno por línea**, con **una frase** en español que explique qué hace.
- No usar jerga técnica sin explicarla en lenguaje llano.
- No dar por hecho que entiende términos como "build", "deploy", "dependencia", "commit".
- Al terminar cada fase: resumen corto y claro de qué funciona ya y qué falta.
- Ser directo. Si algo es mala idea, decirlo — no darle la razón por cortesía.

---

## 8. Decisiones tomadas

Toda decisión resuelta se anota aquí para que ninguna sesión futura la vuelva a preguntar.
La versión larga de cada una está en la **sección 17 de la especificación**.

**Resueltas el 2026-08-05 (las 5 preguntas abiertas):**

| # | Tema | Decisión |
|---|---|---|
| 1 | Segunda casilla del ejercicio | **Unilateral** (registrar por lado). ⚠️ **POR CONFIRMAR** — ver aviso abajo. |
| 2 | Escalera de tempo | Pico **sin repetir**: `repeatPeak: false`, **9 rondas** (`1,2,3,4,5,4,3,2,1`). |
| 3 | Drop sets | **Fuera del ciclo de toques.** Ciclo = `número → C → F → número`. La D solo desde el menú de mantener presionado. |
| 4 | Calentamiento en el volumen | **Cuenta**, interruptor `countWarmupInVolume` activado por defecto. |
| 5 | Editar sesiones pasadas | **Borrar sesión completa + editar solo la nota de texto.** Ningún dato numérico es editable. |

**Resueltas el 2026-08-05 (auditoría del documento):**

| # | Tema | Decisión |
|---|---|---|
| A | Ubicación del proyecto | `C:\proyectos\mis-rutinas`, **fuera de OneDrive**. |
| C | ¿La F consume número? | **Sí**, es una serie de trabajo. Muestra F pero ocupa su número: `C · C · 1 · 2 · F · 4`. |
| D | Ejercicios sin volumen | **Ningún ejercicio se queda sin gráfica.** Cada tipo tiene métrica principal: volumen / repeticiones / tiempo total / distancia. Ver §8.6.bis. |
| E | Modelo de datos | Autorizado ampliarlo cuando haga falta, **actualizando la especificación en el mismo momento** y anotándolo aquí. |
| J | Sonidos | Fin de descanso: **3 pitidos a 880 Hz + vibración simultánea** (tiene que oírse sobre la música del gimnasio). Check: tono corto y suave. |
| L | Columnas apretadas | Se sacrifica **ANTERIOR** primero (pasa a texto gris dentro de la casilla de peso). **Nunca** se encoge el check ni las casillas numéricas. |
| F,G,H,I,K,M,N | Resto de la auditoría | Aceptadas e incorporadas a la especificación. |

### ⚠️ Pendiente vivo: la segunda casilla del ejercicio

El usuario pidió en su día **"otro check"** además del de parciales y **no recuerda cuál era**.
Está implementado provisionalmente como **"Ejercicio unilateral (registrar por lado)"**.
Si el usuario lo recuerda en cualquier momento, se añade entonces — la casilla unilateral se
queda igualmente. **No borrar este aviso hasta que el usuario lo confirme o lo descarte.**

**Resueltas el 2026-08-05 (durante la implementación de la Fase 1):**

| # | Tema | Decisión |
|---|---|---|
| O | **La lista de "21 archivos"** | El plan aprobado se citaba en este archivo pero **la lista nunca se escribió**. Se reconstruyó desde la especificación y quedó anotada abajo. Son **26 archivos** contando la configuración. Ninguna sesión futura debe volver a buscar una lista de 21. |
| P | **Versión de `react-router-dom`** | Se queda en la **última** (`^7.18.2`). `npm audit` marca 1 aviso "high" (GHSA-qwww-vcr4-c8h2): es un fallo CSRF del **modo RSC**, que necesita servidor. Esta app es estática y usa `HashRouter`, así que **no le aplica**. No ejecutar `npm audit fix --force`: baja a la 7.11.0, que arrastra **14** avisos en vez de 1. No existe versión 8 publicada. |
| Q | **Índices booleanos en Dexie** | `isArchived`, `isCompleted` e `isDefault` **no se indexan**. IndexedDB no acepta booleanos como clave y indexarlos descartaría filas del índice en silencio. Se filtran en memoria, que a esta escala es gratis. |
| R | **Declaración de la base de datos** | Se usa `new Dexie(...) as Dexie & {...}` en vez de subclase. Con `useDefineForClassFields: true` una subclase borraría las tablas justo después de `super()`. |
| S | **Notas de fase en la interfaz** | Los botones de fases futuras se muestran deshabilitados con una nota gris ("Crear rutinas llega en la fase 3"). Es andamiaje temporal: **borrar cada nota al implementar su fase.** |
| T | **Probar en el Android por WiFi** | `vite.config.ts` lleva `server.host: true` para exponer el servidor a la red local. **Verificado el 2026-08-05:** en `http://IP:5173` el navegador NO es contexto seguro y **`crypto.randomUUID()` no existe**. Por eso `src/lib/id.ts` tiene un respaldo con `crypto.getRandomValues` — genera UUID v4 válidos y **es obligatorio conservarlo**. Sin él la app falla al primer guardado en el teléfono. Nota relacionada: el service worker (fase 6) tampoco funcionará por IP sin HTTPS; eso solo se prueba de verdad en GitHub Pages. |

### Los 26 archivos de la Fase 1 (implementados)

```
Configuración (7)
  package.json · vite.config.ts · tsconfig.json · tsconfig.app.json
  tsconfig.node.json · index.html · .gitignore

Base de datos (4)
  src/db/schema.ts   → los tipos de la sección 4, tal cual
  src/db/db.ts       → las 13 tablas y sus índices
  src/db/seed.ts     → semilla de catálogos + ajustes por defecto
  src/db/hooks.ts    → useSettings / useMuscleGroups / useEquipment / updateSettings

Utilidades (3)
  src/lib/id.ts      → newId(), con respaldo si no hay crypto.randomUUID
  src/lib/units.ts   → conversión kg/lb (la base de datos siempre en kg)
  src/lib/format.ts  → mm:ss, duraciones y fechas en español

Interfaz (12)
  src/index.css      → tokens de la sección 6 dentro de @theme
  src/main.tsx · src/App.tsx · src/vite-env.d.ts
  src/components/AppLayout.tsx · BottomNav.tsx · ScreenHeader.tsx · EmptyState.tsx
  src/screens/HomeScreen.tsx · TrainScreen.tsx · ProgressScreen.tsx · SettingsScreen.tsx
```

**Resueltas el 2026-08-05 (durante la implementación de la Fase 2):**

| # | Tema | Decisión |
|---|---|---|
| U | **Dónde vive la biblioteca de ejercicios** | La especificación fija **3 pestañas** y describe el selector de ejercicios (§7.4) solo como parte de crear una rutina, pero la fase 2 necesita una puerta de entrada. Se añadió una **fila "Ejercicios" en la pantalla Entrenar**, encima de Rutinas. No se toca la barra de pestañas. |
| V | **Qué se dejó fuera del §7.4** | La **selección múltiple** y el botón **"Añadir como superserie"** existen para alimentar una rutina: son **fase 3**. Por el mismo motivo no hay icono (i) en la lista: la fila entera ya lleva al detalle. |
| W | **Imágenes de un ejercicio sin guardar** | Un `MediaAsset` necesita un `exerciseId`, así que al **crear** un ejercicio el enlace "Gestionar imágenes" se sustituye por la frase "Guarda el ejercicio y podrás añadirle hasta 5 imágenes". Al guardar se cae en el detalle, desde donde ya se gestionan. |
| X | **El visor es una ruta propia** | `#/ejercicios/:id/visor` va **fuera** de `AppLayout`. Así no hay barra inferior sobre la imagen y el **botón físico de atrás de Android lo cierra gratis**, que es lo que pide §7.7. Si se abre por enlace directo (sin historial), la X vuelve al detalle en vez de salir de la app. |
| Y | **Miniaturas de la cuadrícula de imágenes** | También muestran `posterBlob`, no el `blob`. Un GIF se queda quieto ahí y lleva una insignia "GIF"; se anima al abrirlo en el visor. Coherente con §10.3. |
| Z | **`@dnd-kit/utilities` no se importa** | Se usa `@dnd-kit/sortable` pero la cadena `transform` del elemento arrastrado se escribe a mano. `utilities` no está en la lista de la sección 3 y no hace falta para tres líneas de CSS. |

### Los 15 archivos de la Fase 2

```
Nuevos (12)
  src/lib/images.ts          → validar, redimensionar, WebP y póster estático (§10)
  src/lib/media.ts           → useObjectUrl / useMediaPosterUrl / useMediaFullUrl (§10.6)
  src/lib/exerciseTypes.ts   → etiquetas de los 8 tipos y secuencia de la escalera (§8.4)
  src/db/exercises.ts        → CRUD de ejercicios y de sus imágenes
  src/components/MediaCircle.tsx · Sheet.tsx · ConfirmDialog.tsx · FormHeader.tsx
  src/screens/ExerciseLibraryScreen.tsx · ExerciseFormScreen.tsx
  src/screens/ExerciseDetailScreen.tsx · ExerciseMediaScreen.tsx
  src/screens/ImageViewerScreen.tsx · ArchivedExercisesScreen.tsx

Modificados (5)
  src/App.tsx                → rutas nuevas; el visor fuera de AppLayout
  src/db/hooks.ts            → useExercises / useArchivedExercises / useExercise / useExerciseMedia
  src/lib/format.ts          → formatBytes
  src/components/ScreenHeader.tsx → flecha de volver opcional
  src/screens/TrainScreen.tsx · SettingsScreen.tsx → entradas a Ejercicios y a Archivados
```

**Resueltas el 2026-08-05 (antes de la Fase 3):**

| # | Tema | Decisión |
|---|---|---|
| Ñ | **Unidad de peso por ejercicio** | Cada ejercicio se escribe en **su propia unidad** porque las mancuernas están en libras y las máquinas en kilos. `Exercise.weightUnit` con `null` = usar la global. Se cambia tocando la cabecera de la columna de peso, en la rutina y en el entrenamiento. **Al cambiar, el número mostrado se convierte** (100 lb → 45,4 kg). Cada `WorkoutSet` guarda su unidad. Todo se sigue guardando en kg y **los totales van siempre en la unidad global**. Ver §8.9. |
| Ñ.1 | **¿El cambio es permanente?** | **Sí**, se haga desde la rutina o desde el entrenamiento: la unidad es una propiedad del hierro que se levanta, no de la sesión. Se diferencia así del descanso, que sí es solo de la sesión (§9.2). Elegido por ser lo más simple y lo que encaja con el motivo del usuario. |
| Ñ.2 | **¿Las plantillas guardan unidad?** | **No.** `RoutineSet` no lleva unidad: se muestra en la del ejercicio. Guardarla en dos sitios garantiza que se desincronicen (mismo criterio que §7.8 con `mediaIds`). |
| O2 | **Diagrama del cuerpo** | **Fuera de alcance**, confirmado por el usuario. Añadido a la §16 de la especificación y a la sección 9 de este archivo. |

**Resueltas el 2026-08-05 (durante la implementación de la Fase 3):**

| # | Tema | Decisión |
|---|---|---|
| R2 | **Migración de Dexie** | `db.version(2)` declara **solo** las tablas que cambian (`exercises`, `workoutSets`) más `.upgrade()`. Confirmado en la documentación oficial: no hay que repetir el esquema de las tablas que no cambian. Los índices no se tocan: los dos campos nuevos nunca se consultan por clave. |
| S2 | **Editor en memoria** | La rutina se edita en estado de React y se escribe **entera en una transacción** al Guardar, que es lo que promete la cabecera Cancelar/Guardar. Al guardar se **reemplazan** los hijos en vez de compararlos uno a uno: son pocas filas y así no puede quedar ninguna huérfana. |
| T2 | **Un solo estado para ejercicios y superseries** | Van en el mismo `useState` porque toda edición toca los dos (quitar un ejercicio puede disolver un grupo). Separados, un render podría ver media modificación. |
| U2 | **Ediciones como receta, no como copia** | Todo cambio de la rutina y de las series se aplica sobre el estado **actual**, nunca sobre el renderizado. Es lo que evita que dos toques seguidos —normales con las manos sudadas— pierdan uno. |
| V2 | **El selector es una capa, no una ruta** | La rutina en edición solo existe en memoria, así que navegar a otra ruta la tiraría. Por el mismo motivo el visor de imágenes se extrajo a `components/ImageViewer.tsx`, que el editor monta encima sin navegar (lo pide §7.7: el visor se abre desde la rutina). |
| W2 | **Rueda de minutos y segundos** | Se usan `<select>` nativos: en Android abren la rueda del sistema, que es el gesto que pide §9.2 y es mucho más fácil de acertar con las manos mojadas que cualquier rueda dibujada en HTML. |
| H3 | **El historial es intocable** | El detalle de una sesión pasada no tiene **ni un solo campo editable**, salvo la nota. De él dependen los récords, las gráficas y la precarga; un historial reescribible es un historial que no sirve. Al borrar una sesión se **recalculan los récords** de sus ejercicios desde cero: no hay forma de "deshacer" un récord mirando solo su fila. |
| I3 | **Recharts va en su propio trozo** | Pesa más que toda la app junta. Se carga solo al abrir Progreso o la ficha de un ejercicio, con `lazy` + `Suspense`. La pantalla del gimnasio no lo descarga nunca. **No importar recharts fuera de esas dos ramas.** |
| J3 | **La copia se hace la última** | En la copia automática, primero se guarda la sesión y se calculan los récords, y **luego** se genera el zip. Si el zip falla, el entrenamiento ya está a salvo y solo se avisa. |
| D3 | **🔴 Nunca un contador, siempre una resta** | El tiempo transcurrido y el descanso se calculan **siempre** desde marcas de tiempo guardadas (`src/lib/clock.ts`). El latido de un segundo solo repinta; si se pierde cien latidos con la pantalla apagada, el siguiente repintado sigue siendo correcto. **Ninguna fase futura puede introducir un contador que se incremente.** |
| E3 | **Lectura y escritura, siempre en transacción** | Todo lo que lee la base de datos, calcula y vuelve a escribir va dentro de una transacción Dexie. Dos toques rápidos son lo normal con las manos sudadas, y fuera de transacción el segundo pisa al primero. Es el mismo fallo que la Fase 3 tuvo en el estado de React (decisión U2), aquí a nivel de base de datos. |
| F3 | **El aviso de descanso vive por encima del router** | `ActiveWorkoutLayer` se monta fuera de las rutas: la alarma tiene que sonar esté el usuario donde esté, y la barra del minimizado tiene que verse en las tres pestañas. Montado dentro de una pantalla, ambos morirían al navegar. |
| G3 | **Récords: una fila por ejercicio y tipo** | Se guarda solo el mejor de cada tipo, no un histórico por sesión. Es lo que necesitan el resumen y la ficha, y evita que la tabla crezca sin fin. Para `max_reps` se exige que el peso **ya se hubiera usado antes**, o cada peso nuevo sería un récord la primera vez que se toca. |
| A3 | **🔴 Regla de área segura inferior** | **Una sola regla para toda la app**, escrita en la **§6** de la especificación. Ningún elemento fijo se pega al borde inferior; ninguna capa usa `100vh` ni `inset-0`, se usa `100dvh`. En el código son cuatro utilidades en `src/index.css`: **`pb-safe`**, **`bottom-safe`**, **`pb-nav`** y **`layer-full`**. **Prohibido escribir `env(safe-area-inset-bottom)` a mano**: si se escribe suelto, tarde o temprano un elemento se queda sin la regla, que es exactamente lo que pasó con el botón del selector. La barra de descanso y la del entrenamiento minimizado de la **Fase 4** se construyen con estas utilidades desde el primer momento. |
| B3 | **Nada navega desde el editor de rutina** | El selector, la ficha del ejercicio, el formulario de crear ejercicio y el visor se abren **como capa**. La rutina en curso solo existe en memoria: cualquier navegación la tira. Al crear un ejercicio desde el selector, vuelve **ya seleccionado**. |
| C3 | **`ExerciseForm` y `ExerciseDetail` son componentes, no pantallas** | Igual que `ImageViewer`. Las pantallas de `screens/` son envoltorios de ruta de tres líneas. Es lo que permite montar lo mismo como página o como capa sin duplicar nada. |
| Y2 | **Fila del selector de ejercicios** | Probado en el Android: la fila **no se sentía seleccionable**. La palomita era diminuta, el nombre en azul pasaba desapercibido y el botón de añadir iba pegado al borde inferior, donde **la barra de direcciones de Chrome lo tapa**. Ahora la fila entera se pinta de azul con palomita sobre la foto, y el botón **flota** sobre la lista con contador vivo. Todos los overlays usan `h-dvh` en vez de `inset-0` por el mismo motivo. Ver §7.4. |
| Z2 | **Capas en vez de navegar** | Desde el selector, tanto la ficha del **(i)** como el visor se abren **como capa**. Navegar a `/ejercicios/:id` desmontaría el editor y **se perdería la rutina a medio montar**. Es la misma razón por la que el selector es una capa (V2). El único sitio que todavía navega es **«Crear»** del selector, y ahora **avisa antes** de salir. |
| X2 | **La plantilla no lleva ANTERIOR, ni check, ni columna P** | Son columnas del entrenamiento en vivo: no hay nada anterior ni nada que completar en una plantilla, y las parciales se registran por serie hecha, no por objetivo. Un ejercicio unilateral guarda **una** serie objetivo; el desdoble I/D es al entrenar (§8.5). |

### Cambios ya aplicados al modelo de datos

| Fecha | Cambio | Motivo |
|---|---|---|
| 2026-08-05 | `PersonalRecord.atWeightKg: number | null` | Sin él, el récord "repeticiones máximas a un peso ya usado" no se puede representar. |
| 2026-08-05 | `Exercise.weightUnit: 'kg' \| 'lb' \| null` | Unidad de escritura por ejercicio (decisión Ñ). `null` = usar la unidad global. |
| 2026-08-05 | `WorkoutSet.weightUnit: 'kg' \| 'lb'` | Para que el historial conserve en qué unidad se tecleó cada serie (decisión Ñ). |
| 2026-08-07 | `Workout.pausedAt: number \| null` | §9.1 dice "guarda el momento de la pausa" y no había dónde. Versión 3. |
| 2026-08-07 | `Workout.restEndsAt` y `restTotalSeconds` | Para que el descanso sobreviva a cerrar la app (§9.3.3). Versión 3. |
| 2026-08-07 | `Settings.autoBackupOnFinish: boolean` | Copia automática al terminar (§11.bis). Versión 4. |

Ningún cambio en el modelo durante la Fase 2: los tipos de la sección 4 valieron tal cual.
Los dos campos de unidad **ya están escritos** en `src/db/schema.ts` y migrados con `db.version(2)`.

### Los 13 archivos de la Fase 3

```
Nuevos (8)
  src/db/routines.ts             → carpetas, rutinas, duplicar, guardar en una transacción
  src/lib/sets.ts                → numeración 8.2, columnas por tipo 8.1, unidad efectiva 8.9
  src/lib/supersets.ts           → bloques, contigüidad, paleta y etiquetas A/B/C
  src/components/SetTable.tsx    → tabla de series con cabecera de unidad
  src/components/ExercisePicker.tsx → selector 7.4 con selección múltiple
  src/components/RestPicker.tsx · PromptDialog.tsx
  src/components/ImageViewer.tsx → extraído para poder abrirlo desde la rutina (7.7)
  src/screens/RoutineFormScreen.tsx → editor de rutina 7.3

Modificados (5)
  src/db/schema.ts · src/db/db.ts       → los dos campos de unidad + migración a la versión 2
  src/db/exercises.ts                   → setExerciseWeightUnit, weightUnit null al crear
  src/db/hooks.ts                       → useRoutineFolders / useRoutineSummaries / useExerciseMap
  src/screens/TrainScreen.tsx           → carpetas y rutinas de verdad
  src/screens/ImageViewerScreen.tsx     → ahora es solo el envoltorio de ruta
  src/App.tsx                           → rutas /rutinas/nueva y /rutinas/:routineId
```

---

## 9. Fuera de alcance (no construir nunca)

Red social · seguir amigos · compartir · comentarios · likes · cuentas · login · sincronización
en la nube · suscripciones o pagos · biblioteca de ejercicios precargada · rutinas prediseñadas
de terceros · importar de otras apps · calendario de planificación · medidas y peso corporal ·
calorías o nutrición · temporizador de intervalos/HIIT · Google Fit, Apple Health, smartwatches ·
calculadora de discos · editar sesiones ya guardadas · modo oscuro · varios idiomas ·
**diagrama del cuerpo con los músculos trabajados** (confirmado fuera de alcance el 2026-08-05).
