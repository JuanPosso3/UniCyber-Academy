import type { LearningModule } from "../types/lesson";

/** Conserva el orden de módulos y lecciones suministrado por la API. */
export function getCourseLessonBounds(modules: readonly LearningModule[]) {
  const lessons = modules
    .filter((module) => module.status === "ACTIVE")
    .flatMap((module) => module.lessons.filter((lesson) => lesson.status === "ACTIVE"));

  return {
    firstLesson: lessons.find((lesson) => !lesson.locked) ?? null,
    // No convertir la última desbloqueada en la última lección del curso.
    lastLesson: lessons[lessons.length - 1] ?? null,
  };
}
