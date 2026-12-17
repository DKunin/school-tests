import { execFile } from "node:child_process";
import { access, readdir, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import path from "node:path";

export const rootDirectory = fileURLToPath(new URL("../", import.meta.url));
export const contentDirectory = path.join(rootDirectory, "content");

const execFileAsync = promisify(execFile);

const requiredLessonFields = [
  "slug",
  "subject",
  "title",
  "grade",
  "duration",
  "description",
  "order"
];

function assertText(value, field, context) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${context}: поле ${field} должно быть непустой строкой`);
  }
}

function assertSlug(value, field, context) {
  assertText(value, field, context);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
    throw new Error(`${context}: поле ${field} должно быть URL-safe slug`);
  }
}

async function readGitAddedOn(metaPath) {
  const options = { cwd: rootDirectory };
  const { stdout: shallow } = await execFileAsync("git", ["rev-parse", "--is-shallow-repository"], options);
  if (shallow.trim() === "true") {
    throw new Error(`${metaPath}: для определения addedOn нужна полная история Git`);
  }
  const { stdout } = await execFileAsync("git", [
    "log", "--reverse", "--diff-filter=A", "--format=%cs", "--", metaPath
  ], options);
  const [firstAddedOn] = stdout.trim().split("\n", 1);
  // The publisher validates new lessons in a worktree before committing them.
  return firstAddedOn || new Intl.DateTimeFormat("sv-SE", {
    dateStyle: "short",
    timeZone: "Europe/Moscow",
  }).format(new Date());
}

export async function loadCatalog() {
  const subjectsPath = path.join(contentDirectory, "subjects.json");
  const subjects = JSON.parse(await readFile(subjectsPath, "utf8"));
  if (!Array.isArray(subjects) || subjects.length === 0) {
    throw new Error("content/subjects.json должен содержать непустой массив");
  }

  const subjectSlugs = new Set();
  for (const subject of subjects) {
    assertSlug(subject.slug, "slug", "Предмет");
    assertText(subject.title, "title", `Предмет ${subject.slug}`);
    assertText(subject.description, "description", `Предмет ${subject.slug}`);
    if (subjectSlugs.has(subject.slug)) {
      throw new Error(`Повторяется предмет ${subject.slug}`);
    }
    subjectSlugs.add(subject.slug);
    subject.lessons = [];

    const subjectDirectory = path.join(contentDirectory, subject.slug);
    let entries = [];
    try {
      entries = await readdir(subjectDirectory, { withFileTypes: true });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    for (const entry of entries.filter((item) => item.isDirectory())) {
      const lessonDirectory = path.join(subjectDirectory, entry.name);
      const metaPath = path.join(lessonDirectory, "meta.json");
      const lessonPath = path.join(lessonDirectory, "index.html");
      const context = `${subject.slug}/${entry.name}`;
      const lesson = JSON.parse(await readFile(metaPath, "utf8"));

      for (const field of requiredLessonFields) {
        if (!(field in lesson)) throw new Error(`${context}: отсутствует поле ${field}`);
      }
      assertSlug(lesson.slug, "slug", context);
      assertText(lesson.subject, "subject", context);
      assertText(lesson.title, "title", context);
      assertText(lesson.grade, "grade", context);
      assertText(lesson.duration, "duration", context);
      const addedOn = Object.hasOwn(lesson, "addedOn")
        ? lesson.addedOn
        : await readGitAddedOn(path.relative(rootDirectory, metaPath));
      assertText(addedOn, "addedOn", context);
      const parsedDate = new Date(addedOn);
      if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(addedOn)
        || !Number.isFinite(parsedDate.getTime())
        || parsedDate.toISOString().slice(0, 10) !== addedOn) {
        throw new Error(`${context}: addedOn должен быть календарной датой в формате ГГГГ-ММ-ДД`);
      }
      assertText(lesson.description, "description", context);
      if (!Number.isFinite(lesson.order)) throw new Error(`${context}: order должен быть числом`);
      if (lesson.slug !== entry.name) throw new Error(`${context}: slug не совпадает с папкой`);
      if (lesson.subject !== subject.slug) throw new Error(`${context}: указан другой предмет`);
      await access(lessonPath, constants.R_OK);

      subject.lessons.push({ ...lesson, addedOn, sourceDirectory: lessonDirectory });
    }

    subject.lessons.sort((left, right) => left.order - right.order || left.title.localeCompare(right.title, "ru"));
  }

  return subjects;
}
