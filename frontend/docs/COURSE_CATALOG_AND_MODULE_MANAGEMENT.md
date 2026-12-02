# Catálogo de cursos y administración de módulos — frontend

Implementación del **2026-10-21**. Reutiliza el layout, los tokens y los
componentes del `frontendGuide`; no se modificó el prototipo de referencia.

## 1. Alcance

Se implementaron las siguientes experiencias:

- Panel posterior al inicio de sesión.
- Catálogo de cursos publicados con búsqueda local.
- Detalle de curso con sus módulos publicados.
- Gestión administrativa de cursos: listar, crear, editar, publicar y
  archivar.
- Gestión administrativa de módulos: listar, crear, editar, publicar,
  archivar y reordenar.
- Confirmaciones para acciones de archivado.
- Navegación protegida para estudiantes y administradores.

No se agregaron lecciones, evaluaciones, laboratorios, certificados,
gamificación, imágenes, calificaciones ni datos de demostración. Toda la
información mostrada proviene de la API real.

## 2. Rutas

La navegación sigue el patrón del prototipo: estado de React sincronizado con
`window.history`, sin agregar React Router.

| Ruta | Pantalla | Acceso |
|---|---|---|
| `/login` | Inicio de sesión | Público |
| `/register` | Registro | Público |
| `/dashboard` | Panel | Autenticado |
| `/courses` | Catálogo | Autenticado |
| `/courses/:courseId` | Detalle del curso | Autenticado |
| `/admin/courses` | Gestión de cursos | Administrador |
| `/admin/courses/new` | Crear curso | Administrador |
| `/admin/courses/:courseId/edit` | Editar curso | Administrador |
| `/admin/courses/:courseId/modules` | Módulos del curso | Administrador |
| `/admin/courses/:courseId/modules/new` | Crear módulo | Administrador |
| `/admin/courses/:courseId/modules/:moduleId/edit` | Editar módulo | Administrador |

Las rutas profundas sobreviven a una recarga porque Express sirve
`frontend/dist/index.html` para cualquier ruta que no empiece por `/api`. La
navegación interna usa `pushState`, atrás/adelante escucha `popstate` y las
redirecciones de guardia usan `replaceState`.

Si un usuario autenticado sin permisos abre una ruta `/admin/...`, la interfaz
muestra un estado de acceso restringido y lo redirige al catálogo. La API
también rechaza la operación con `403`, por lo que la protección no depende de
la interfaz.

## 3. Pantallas

### Panel

Muestra el nombre del usuario, su correo, el rol efectivo (“Estudiante” o
“Administrador”) y accesos directos al catálogo y, solo para administradores, a
la gestión de cursos.

### Catálogo

- Consume `GET /api/courses`.
- Presenta tarjetas con título, descripción y cantidad de módulos publicados.
- Muestra avance personal: Completado, En progreso o No iniciado; véase
  `COURSE_PROGRESS_STATUS.md` para fuentes y reglas.
- Permite buscar por título o descripción en el cliente.
- Distingue carga, error, catálogo vacío y búsqueda sin coincidencias.
- No muestra cursos en borrador o archivados; el backend ya los excluye.

### Detalle del curso

- Consume `GET /api/courses/:courseId`.
- Muestra el curso y sus módulos publicados en orden.
- Si el backend responde `404`, muestra el error y permite reintentar o volver
  al catálogo.
- No inventa duración, instructor, valoración ni contenido de lecciones.

### Accesos directos de navegación (30 de noviembre de 2026)

Se añadieron únicamente dos acciones, reutilizando `Button` y `navigate`:

- **Iniciar curso**, en `CourseDetailPage.tsx`, al inicio del contenedor de
  **Progreso del curso**, antes de la barra de progreso y de la subsección
  **Evaluación final del curso**, fuera de esta última. Se reutiliza el mismo
  botón, con idénticos props, estilos, handler, destino y comportamiento
  deshabilitado. Se muestra una sola vez, independientemente de la evaluación,
  sin alterar **Presentar examen final** ni **Ver resultados**.
- **Realizar evaluación final**, al final de `LessonPage.tsx`, únicamente cuando
  la lección actual es la última activa del curso y su evaluación está activa
  y completa. Se deshabilita mientras falte completar la lección o requisitos
  de lecciones del curso; no se muestra si falta la evaluación o no está publicada
  y completa. La página y el backend del examen mantienen su validación definitiva.

`src/lib/course-navigation.ts` contiene la función pura `getCourseLessonBounds`.
Conserva el orden de la API: módulos por `order` ascendente y lecciones por
`order` ascendente dentro del módulo. No ordena por ID/fecha, no muta los datos
ni persiste posiciones. Excluye módulos/lecciones distintos de ACTIVE.
La primera es la primera lección no bloqueada según `lesson.locked`, como los
enlaces existentes; la última es la última activa de toda la secuencia, no la
última desbloqueada. Así no se adelanta el acceso final en lecciones intermedias.

Los destinos siguen siendo `/courses/:courseId/lessons/:lessonId` y
`/courses/:courseId/assessment`. Se comprueba que los datos cargados correspondan
al curso/lección actuales antes de habilitar los nuevos accesos. Archivar,
retirar, insertar o reordenar contenido actualiza los destinos cuando se vuelve
a consultar la estructura mediante la carga/recarga existente, sin peticiones
adicionales ni actualización automática en segundo plano.

Sin lecciones elegibles, Iniciar curso queda deshabilitado con la indicación
«Este curso todavía no tiene lecciones disponibles.». La fila de acciones usa
`flex-wrap` y separación existentes; el acceso final respeta el layout adaptable
de la lección. No cambian contenidos, rutas, progreso, notas, intentos, permisos
ni comportamiento de completado. Los handlers nuevos solo navegan; la
autocompletación de teoría que ya ocurría al abrir una lección sigue intacta.

La respuesta de lección incorpora `course.assessment` al tipo de
`src/types/lesson.ts`. El backend reutiliza el resumen ya calculado; no se añadió
una consulta desde el frontend para averiguar si existe evaluación. La extensión
compatible se documenta en `../../backend/docs/FINAL_COURSE_ASSESSMENTS.md`.

#### Verificación ejecutada

- `frontend/test/course-navigation.test.tsx`: **55 pruebas** de límites ordenados
  y ambos componentes. Incluyen módulos múltiples, borradores/archivados,
  retirada de elementos del resultado, inserción, reordenamiento, cursos vacíos,
  bloqueos, evaluación no disponible, ausencia de duplicados, destinos por curso,
  posición antes del examen y ausencia de nuevas llamadas académicas al pulsar.
- `pnpm --filter unicyber-web test`: **69 pruebas aprobadas** en total.
- `pnpm test`: **11 pruebas del backend aprobadas**, incluidos lecciones,
  evaluación, progreso, permisos, archivado y administración existentes. Se añadió
  comprobación del resumen nullable en lección y su igualdad con el del curso.
- `pnpm typecheck:all` y `pnpm build:all`: correctos en frontend/backend.
- `git diff --check`: sin errores, solo avisos de normalización LF/CRLF.
- Navegador con build de producción y API ficticia local, sin escrituras:
  detalle y última lección a **360, 768 y 1366 px**, sin desbordamiento horizontal;
  un solo acceso nuevo por pantalla; Iniciar curso al inicio del progreso,
  fuera de la subsección de evaluación y antes de ella.
  Se inspeccionó una captura del detalle. No acredita despliegue de producción.
- ESLint no ejecutado: los paquetes no tienen configuración/script de lint.

No se agregaron dependencias, modelos, migraciones, endpoints ni servicios.

Para la reubicación visual se repitieron `pnpm --filter unicyber-web typecheck`,
`pnpm --filter unicyber-web test` (69 aprobadas) y
`pnpm --filter unicyber-web build`, todos correctos. Las pruebas comprueban el
botón único al inicio del progreso, fuera de la evaluación, con estilos y
navegación conservados. En navegador con API local simulada se verificó la
nueva ubicación a 360, 768 y 1366 px sin desbordamiento y con dimensiones
idénticas entre esos anchos. No se modificaron backend ni reglas de navegación.

### Gestión de cursos

- Consume `GET /api/admin/courses`.
- Permite buscar por título/descripción y filtrar por estado.
- Cada curso muestra estado, cantidad total de módulos y fecha de
  actualización.
- Acciones: crear, editar, administrar módulos, publicar borradores y archivar.
- “Publicar” ejecuta `PATCH /api/admin/courses/:id/status` con `ACTIVE`.
- “Archivar” abre un diálogo de confirmación y ejecuta el mismo endpoint con
  `ARCHIVED`.
- Los cursos archivados ofrecen Reactivar curso; se reutiliza el endpoint de
  estado con ACTIVE. Véase `ARCHIVED_CONTENT_REACTIVATION.md`.
- No existe botón de eliminación.

### Formularios de curso

- Crear: `POST /api/admin/courses`; el curso resultante es borrador y se
  redirige a sus módulos.
- Editar: `PATCH /api/admin/courses/:id`.
- Título obligatorio, máximo 200 caracteres.
- Descripción opcional, máximo 2000 caracteres, con contador visible.
- El estado se muestra como información de solo lectura y se cambia desde la
  lista.

### Gestión de módulos

- Consume `GET /api/admin/courses/:courseId/modules`.
- Muestra el estado del curso y de cada módulo.
- Permite crear, editar, publicar, archivar y mover módulos hacia arriba o
  hacia abajo.
- El reordenamiento usa `PATCH .../order` con `up` o `down`.
- Los controles de borde se deshabilitan en el primer/último módulo.
- “Archivar” abre un diálogo de confirmación.
- “Reactivar módulo” vuelve a ACTIVE si el curso no está archivado.
- Si el curso está archivado, se muestra una advertencia y se deshabilitan las
  acciones de módulos, en línea con la validación del backend.

### Formularios de módulo

- Crear: `POST /api/admin/courses/:courseId/modules`; el módulo resultante es
  borrador y se agrega al final.
- Editar: `PATCH /api/admin/courses/:courseId/modules/:moduleId`.
- Mismas reglas de longitud que los cursos.
- No permiten modificar el estado; las acciones de publicación/archivado están
  en la lista.
- Si el curso está archivado, el formulario queda bloqueado.

## 4. Roles y autorización

La interfaz considera administrador únicamente al rol persistido
`ADMINISTRATIVE` (`frontend/src/lib/auth.ts`). Los demás usuarios ven la
experiencia de estudiante. El rol se obtiene de `/api/auth/me`, no de
almacenamiento manipulable del navegador.

La interfaz nunca sustituye la autorización del servidor. Las rutas
administrativas y sus acciones también se validan en el backend mediante la
sesión y el usuario recargado desde PostgreSQL.

## 5. Estados y retroalimentación

Las pantallas de datos y gestión contemplan:

- carga;
- error con opción de reintento;
- vacío;
- éxito mediante `Alert`;
- errores de API traducidos a mensajes en español;
- errores de validación por campo.

Los avisos de éxito que atraviesan una navegación usan `sessionStorage` mediante
`lib/flash.ts`, evitando agregar un estado global o una dependencia nueva.

## 6. Componentes reutilizables

Se agregaron al sistema de diseño existente:

- `AdminNav`: subnavegación administrativa.
- `AppLayout`, `Sidebar`, `Topbar`, `AuthenticatedLayout`: composición de las
  pantallas autenticadas.
- `Badge` y `ContentStatusBadge`: estados de contenido.
- `Avatar`: iniciales del usuario.
- `Textarea`: campo multilínea accesible.
- `StatePanel`: carga, vacío y error.
- `ConfirmDialog`: confirmación de archivado con foco contenido y cierre con
  `Escape`.

Se conservaron los tokens de `styles/theme.css` y los componentes existentes
(`Button`, `Card`, `Input`, `Alert`, `AuthLayout`). No se agregaron librerías.

## 7. Archivos principales

- `src/App.tsx`: rutas, guardias y composición.
- `src/lib/routes.ts`: análisis de rutas y compatibilidad con la navegación
  anterior.
- `src/lib/auth.ts`: rol administrativo efectivo.
- `src/lib/format.ts`: formato de fechas en español.
- `src/lib/flash.ts`: avisos entre navegaciones.
- `src/services/courses.ts`: cliente de la API de cursos/módulos.
- `src/types/course.ts`: contratos de respuesta.
- `src/components/layout/`: layout autenticado y navegación.
- `src/components/courses/`: estados de contenido y componentes del dominio.
- `src/pages/courses/`: catálogo y detalle.
- `src/pages/admin/`: formularios y gestión.
- `src/pages/dashboard/DashboardPage.tsx`: panel.

## 8. Verificación

```bash
pnpm typecheck:web
pnpm build:web
```

La verificación manual en navegador cubrió inicio de sesión como administrador,
creación de curso, creación y publicación de módulo, publicación de curso,
visualización como estudiante, intento de acceso a `/admin/courses` como
estudiante y archivado de curso con confirmación.

La prueba automatizada de backend (`pnpm test`) cubre el contrato HTTP completo.
El frontend no incorpora un runner de pruebas para no agregar dependencias; su
verificación es typecheck, build de producción y recorrido en navegador.

## 9. Limitaciones conocidas

- No existe restauración de contenido archivado.
- No hay paginación; la búsqueda del catálogo y de administración es local.
- No se implementaron lecciones ni vistas de contenido dentro de un módulo.
- Los roles heredados del contrato se presentan como “Estudiante” salvo
  `ADMINISTRATIVE`, que es el rol administrativo efectivo.
- Los formularios no permiten cambiar el estado; esto es intencional para
  separar edición y publicación.
