export interface SearchableCourse {
  id: string;
  name: string;
  code: string | null;
  kind?: "REGULAR" | "EXTRA";
  workspaceId?: string | null;
}

export interface SearchableTask {
  id: string;
  title: string;
  courseId: string | null;
  workspaceId?: string | null;
}

/**
 * Menentukan apakah sebuah tugas cocok dengan mata kuliah yang sedang dipilih.
 * - Jika belum ada mata kuliah dipilih, seluruh tugas boleh dipilih.
 * - Jika mata kuliah dipilih, hanya tugas dengan courseId yang sama dan tidak lintas ruang belajar yang cocok.
 */
export function isTaskCompatibleWithCourse(
  task: Pick<SearchableTask, "courseId" | "workspaceId">,
  selectedCourse: Pick<SearchableCourse, "id" | "workspaceId"> | null | undefined
): boolean {
  if (!selectedCourse) return true;
  if (task.courseId !== selectedCourse.id) return false;
  if (
    task.workspaceId &&
    selectedCourse.workspaceId &&
    task.workspaceId !== selectedCourse.workspaceId
  ) {
    return false;
  }
  return true;
}

/**
 * Mengembalikan daftar tugas yang kompatibel dengan mata kuliah terpilih.
 */
export function getCompatibleFocusTasks<T extends SearchableTask>(
  tasks: T[],
  selectedCourse: Pick<SearchableCourse, "id" | "workspaceId"> | null | undefined
): T[] {
  if (!selectedCourse) return tasks;
  return tasks.filter((t) => isTaskCompatibleWithCourse(t, selectedCourse));
}

/**
 * Menyaring daftar mata kuliah reguler dan topik Belajar Mandiri berdasarkan kata kunci.
 * Pencarian bersifat case-insensitive terhadap nama maupun kode mata kuliah.
 */
export function filterFocusCourses<T extends SearchableCourse>(
  courses: T[],
  query: string
): {
  regular: T[];
  extra: T[];
  totalMatches: number;
} {
  const q = query.trim().toLowerCase();
  const matches = q
    ? courses.filter((c) => {
        const nameMatch = c.name.toLowerCase().includes(q);
        const codeMatch = c.code ? c.code.toLowerCase().includes(q) : false;
        return nameMatch || codeMatch;
      })
    : courses;

  const regular = matches.filter((c) => c.kind !== "EXTRA");
  const extra = matches.filter((c) => c.kind === "EXTRA");

  return {
    regular,
    extra,
    totalMatches: regular.length + extra.length,
  };
}

/**
 * Menyaring daftar tugas berdasarkan kata kunci judul (case-insensitive).
 */
export function filterFocusTasks<T extends SearchableTask>(tasks: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return tasks;
  return tasks.filter((t) => t.title.toLowerCase().includes(q));
}
