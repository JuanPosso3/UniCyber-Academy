import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { getCourseLessonBounds } from "../src/lib/course-navigation";
import { CourseDetailPage } from "../src/pages/courses/CourseDetailPage";
import { LessonPage } from "../src/pages/courses/LessonPage";
import type { LearningCourse, LearningLesson, LearningModule, StudentLessonResponse } from "../src/types/lesson";

const { getCourse, getLesson, completeLesson, addToast } = vi.hoisted(() => ({
  getCourse: vi.fn(), getLesson: vi.fn(), completeLesson: vi.fn(), addToast: vi.fn(),
}));
vi.mock("../src/services/courses", () => ({ getAvailableCourseRequest: getCourse }));
vi.mock("../src/services/lessons", () => ({ getStudentLessonRequest: getLesson, completeTheoryLessonRequest: completeLesson }));
vi.mock("../src/components/layout/AuthenticatedLayout", () => ({
  AuthenticatedLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../src/context/AchievementToastContext", () => ({ useAchievementToast: () => ({ addToast }) }));
vi.mock("../src/components/lessons/lab/LaboratoryRenderer", () => ({ LaboratoryRenderer: () => <p>Laboratorio de prueba</p> }));

const timestamp = "2026-11-30T00:00:00Z";
function lesson(id: number, moduleId: number, order: number): LearningLesson {
  return { id, moduleId, order, title: `Lección ${id}`, type: "THEORY", status: "ACTIVE",
    createdAt: timestamp, updatedAt: timestamp, completed: true, completedAt: timestamp, locked: false, isNext: false };
}
function courseFixture(id = 10): LearningCourse {
  const modules: LearningModule[] = [
    { id: 9, courseId: id, order: 1, title: "Módulo inicial", description: null, status: "ACTIVE",
      createdAt: timestamp, updatedAt: timestamp, locked: false, completed: true,
      lessons: [lesson(80, 9, 1), lesson(2, 9, 2)] },
    { id: 4, courseId: id, order: 2, title: "Módulo final", description: null, status: "ACTIVE",
      createdAt: timestamp, updatedAt: timestamp, locked: false, completed: true,
      lessons: [lesson(1, 4, 1), lesson(77, 4, 2)] },
  ];
  return { id, title: `Curso ${id}`, description: null, status: "ACTIVE", moduleCount: 2,
    createdAt: timestamp, updatedAt: timestamp, modules,
    progress: { completedLessons: 4, totalLessons: 4, percentage: 100 },
    assessment: { status: "ACTIVE", complete: true, questionCount: 8, attempted: false, passed: false, score: null, completedAt: null } };
}
function lessonFixture(course: LearningCourse, lessonId: number): StudentLessonResponse {
  const lessons = course.modules.filter(m => m.status === "ACTIVE").flatMap(m => m.lessons.filter(l => l.status === "ACTIVE"));
  const index = lessons.findIndex(l => l.id === lessonId);
  const current = lessons[index]!;
  const module = course.modules.find(m => m.id === current.moduleId)!;
  return {
    lesson: { ...current, content: { schemaVersion: 1, blocks: [{ id: "p", type: "paragraph", content: "Contenido de prueba." }] } },
    course: { id: course.id, title: course.title, progress: course.progress, assessment: course.assessment },
    module: { id: module.id, title: module.title, order: module.order },
    navigation: { previousLessonId: lessons[index - 1]?.id ?? null, nextLessonId: lessons[index + 1]?.id ?? null, nextLessonLocked: lessons[index + 1]?.locked ?? false },
    modules: course.modules,
  };
}

const changes: Array<{ name: string; change: (course: LearningCourse) => void; first: number | null; last: number | null }> = [
  { name: "original order independent from IDs", change: () => {}, first: 80, last: 77 },
  { name: "last lesson archived", change: c => { c.modules[1]!.lessons[1]!.status = "ARCHIVED"; }, first: 80, last: 1 },
  { name: "last lesson removed", change: c => { c.modules[1]!.lessons.pop(); }, first: 80, last: 1 },
  { name: "new last lesson", change: c => { c.modules[1]!.lessons.push(lesson(45, 4, 3)); }, first: 80, last: 45 },
  { name: "lesson reordering", change: c => { c.modules[1]!.lessons.reverse().forEach((l, i) => { l.order = i + 1; }); }, first: 80, last: 1 },
  { name: "module reordering", change: c => { c.modules.reverse().forEach((m, i) => { m.order = i + 1; }); }, first: 1, last: 2 },
  { name: "last module archived", change: c => { c.modules[1]!.status = "ARCHIVED"; }, first: 80, last: 2 },
  { name: "first lesson archived", change: c => { c.modules[0]!.lessons[0]!.status = "ARCHIVED"; }, first: 2, last: 77 },
  { name: "first lesson removed", change: c => { c.modules[0]!.lessons.shift(); }, first: 2, last: 77 },
  { name: "new first lesson", change: c => { c.modules[0]!.lessons.unshift(lesson(900, 9, 0)); }, first: 900, last: 77 },
  { name: "first module archived", change: c => { c.modules[0]!.status = "ARCHIVED"; }, first: 1, last: 77 },
  { name: "draft lessons excluded", change: c => { c.modules[0]!.lessons[0]!.status = "DRAFT"; }, first: 2, last: 77 },
  { name: "locked lessons cannot be started", change: c => { c.modules.forEach(m => m.lessons.forEach(l => { l.locked = true; })); }, first: null, last: 77 },
  { name: "empty modules", change: c => { c.modules.forEach(m => { m.lessons = []; }); }, first: null, last: null },
  { name: "empty course", change: c => { c.modules = []; }, first: null, last: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected API request")));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ordered lesson bounds", () => {
  it.each(changes)("$name", ({ change, first, last }) => {
    const course = courseFixture(); change(course);
    const snapshot = JSON.stringify(course.modules);
    const bounds = getCourseLessonBounds(course.modules);
    expect(bounds.firstLesson?.id ?? null).toBe(first);
    expect(bounds.lastLesson?.id ?? null).toBe(last);
    expect(JSON.stringify(course.modules)).toBe(snapshot);
  });
});

describe("start course navigation", () => {
  it.each(changes)("$name", async ({ change, first }) => {
    const course = courseFixture(); change(course);
    getCourse.mockResolvedValue({ course });
    const navigate = vi.fn();
    render(<CourseDetailPage courseId={course.id} navigate={navigate} />);
    const start = await screen.findByRole("button", { name: "Iniciar curso" });
    const exam = screen.getByRole("button", { name: "Presentar examen final" });
    expect(screen.getAllByRole("button", { name: "Iniciar curso" })).toHaveLength(1);
    const progressContainer = screen.getByRole("progressbar", { name: "Progreso del curso" }).parentElement!.parentElement!;
    const assessmentHeading = screen.getByRole("heading", { name: "Evaluación final del curso" });
    expect(progressContainer.firstElementChild?.contains(start)).toBe(true);
    expect(assessmentHeading.parentElement!.parentElement!.contains(start)).toBe(false);
    expect(start.compareDocumentPosition(assessmentHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    if (first !== null) expect(start.className).toBe(exam.className);
    expect((start as HTMLButtonElement).disabled).toBe(first === null);
    fireEvent.click(start);
    expect(navigate.mock.calls).toEqual(first === null ? [] : [[`/courses/${course.id}/lessons/${first}`]]);
    expect(getCourse).toHaveBeenCalledTimes(1);
    expect(completeLesson).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(exam);
    expect(navigate).toHaveBeenLastCalledWith(`/courses/${course.id}/assessment`);
  });

  it.each(["missing", "archived", "attempted"])("start remains available with %s assessment", async condition => {
    const course = courseFixture();
    if (condition === "missing") course.assessment = null;
    else if (condition === "archived") course.assessment!.status = "ARCHIVED";
    else course.assessment!.attempted = true;
    getCourse.mockResolvedValue({ course });
    const navigate = vi.fn();
    render(<CourseDetailPage courseId={course.id} navigate={navigate} />);
    fireEvent.click(await screen.findByRole("button", { name: "Iniciar curso" }));
    expect(navigate).toHaveBeenCalledWith("/courses/10/lessons/80");
    expect(screen.queryByRole("button", { name: "Presentar examen final" })).toBeNull();
    if (condition === "attempted") {
      fireEvent.click(screen.getByRole("button", { name: "Ver resultados" }));
      expect(navigate).toHaveBeenLastCalledWith("/courses/10/assessment/results");
    }
  });
});

describe("last lesson assessment navigation", () => {
  it.each(changes.filter(c => c.last !== null && c.first !== null))("$name", async ({ change, last }) => {
    const course = courseFixture(); change(course);
    getLesson.mockResolvedValue(lessonFixture(course, last!));
    const navigate = vi.fn();
    render(<LessonPage courseId={course.id} lessonId={last!} navigate={navigate} />);
    const button = await screen.findByRole("button", { name: "Realizar evaluación final" });
    expect(screen.getAllByRole("button", { name: "Realizar evaluación final" })).toHaveLength(1);
    fireEvent.click(button);
    expect(navigate).toHaveBeenCalledWith(`/courses/${course.id}/assessment`);
    expect(getLesson).toHaveBeenCalledTimes(1);
    expect(completeLesson).not.toHaveBeenCalled();
    expect(addToast).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([80, 2, 1])("does not appear on previous lesson %s and keeps next navigation", async lessonId => {
    const course = courseFixture();
    const data = lessonFixture(course, lessonId);
    getLesson.mockResolvedValue(data);
    const navigate = vi.fn();
    render(<LessonPage courseId={course.id} lessonId={lessonId} navigate={navigate} />);
    await screen.findByRole("heading", { name: `Lección ${lessonId}` });
    expect(screen.queryByRole("button", { name: "Realizar evaluación final" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Siguiente lección" }));
    expect(navigate).toHaveBeenCalledWith(`/courses/${course.id}/lessons/${data.navigation.nextLessonId}`);
  });

  it("does not mistake the last unlocked lesson for the actual final lesson", async () => {
    const course = courseFixture();
    course.modules[1]!.lessons[1]!.locked = true;
    getLesson.mockResolvedValue(lessonFixture(course, 1));
    render(<LessonPage courseId={10} lessonId={1} navigate={vi.fn()} />);
    await screen.findByRole("heading", { name: "Lección 1" });
    expect(screen.queryByRole("button", { name: "Realizar evaluación final" })).toBeNull();
    expect((screen.getByRole("button", { name: "Siguiente bloqueada" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it.each(["missing", "draft", "archived", "incomplete"])("no invalid assessment link for %s assessment", async condition => {
    const course = courseFixture();
    if (condition === "missing") course.assessment = null;
    else if (condition === "incomplete") course.assessment!.complete = false;
    else course.assessment!.status = condition === "draft" ? "DRAFT" : "ARCHIVED";
    getLesson.mockResolvedValue(lessonFixture(course, 77));
    render(<LessonPage courseId={10} lessonId={77} navigate={vi.fn()} />);
    await screen.findByRole("heading", { name: "Lección 77" });
    expect(screen.queryByRole("button", { name: "Realizar evaluación final" })).toBeNull();
  });

  it("does not finalize a pending laboratory or bypass pending lessons", async () => {
    const course = courseFixture();
    const data = lessonFixture(course, 77);
    data.lesson.type = "LABORATORY";
    data.lesson.completed = false;
    data.lesson.content = { schemaVersion: 1, introduction: "Prueba", objective: "Prueba", scenario: "Prueba", activities: [] };
    data.course.progress = { completedLessons: 3, totalLessons: 4, percentage: 75 };
    getLesson.mockResolvedValue(data);
    const navigate = vi.fn();
    render(<LessonPage courseId={10} lessonId={77} navigate={navigate} />);
    const button = await screen.findByRole("button", { name: "Realizar evaluación final" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(navigate).not.toHaveBeenCalled();
    expect(completeLesson).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses only the current course after updated data is fetched", async () => {
    const first = courseFixture(10);
    const second = courseFixture(42);
    getLesson.mockResolvedValueOnce(lessonFixture(first, 77)).mockResolvedValueOnce(lessonFixture(second, 77));
    const navigate = vi.fn();
    const page = render(<LessonPage courseId={10} lessonId={77} navigate={navigate} />);
    fireEvent.click(await screen.findByRole("button", { name: "Realizar evaluación final" }));
    expect(navigate).toHaveBeenLastCalledWith("/courses/10/assessment");
    page.rerender(<LessonPage courseId={42} lessonId={77} navigate={navigate} />);
    await waitFor(() => expect(getLesson).toHaveBeenLastCalledWith(42, 77));
    fireEvent.click(await screen.findByRole("button", { name: "Realizar evaluación final" }));
    expect(navigate).toHaveBeenLastCalledWith("/courses/42/assessment");
  });
});
