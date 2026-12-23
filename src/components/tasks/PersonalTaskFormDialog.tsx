"use client";

import * as React from "react";
import { TaskPriority, TaskStatus } from "@prisma/client";
import {
  createPersonalTaskAction,
  updatePersonalTaskAction,
} from "@/actions/personal-tasks";
import { createExtraCourseAction } from "@/actions/courses";
import { CourseSearchCombobox } from "@/components/knowledge/KnowledgeComboboxes";
import { toWibLocalInput } from "@/lib/datetime";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Link as LinkIcon, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

export interface PersonalTaskCourseOption {
  id: string;
  name: string;
  code: string | null;
  kind?: "REGULAR" | "EXTRA" | null;
}

export interface EditablePersonalTask {
  id: string;
  title: string;
  description: string | null;
  courseId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: Date | string | null;
  attachmentUrl: string | null;
}

interface PersonalTaskFormDialogProps {
  mode?: "create" | "edit";
  task?: EditablePersonalTask | null;
  courses: PersonalTaskCourseOption[];
  triggerButton?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSuccess?: () => void;
}

export function PersonalTaskFormDialog({
  mode = "create",
  task,
  courses,
  triggerButton,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  onSuccess,
}: PersonalTaskFormDialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? (setControlledOpen ?? (() => {})) : setInternalOpen;

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [courseList, setCourseList] = React.useState<PersonalTaskCourseOption[]>(courses);
  const [isAddTopicOpen, setIsAddTopicOpen] = React.useState(false);
  const [newTopicName, setNewTopicName] = React.useState("");
  const [isCreatingTopic, setIsCreatingTopic] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [courseId, setCourseId] = React.useState<string>("none");
  const [priority, setPriority] = React.useState<TaskPriority>(TaskPriority.MEDIUM);
  const [status, setStatus] = React.useState<TaskStatus>(TaskStatus.TODO);
  const [deadline, setDeadline] = React.useState("");
  const [attachmentUrl, setAttachmentUrl] = React.useState("");

  React.useEffect(() => {
    setCourseList(courses);
  }, [courses]);

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTopicName.trim();
    if (!name) return;
    setIsCreatingTopic(true);
    try {
      const res = await createExtraCourseAction({ name });
      if (res.success && res.course) {
        const newCourse: PersonalTaskCourseOption = {
          id: res.course.id,
          name: res.course.name,
          code: res.course.code,
          kind: "EXTRA",
        };
        setCourseList((prev) =>
          prev.some((c) => c.id === newCourse.id) ? prev : [...prev, newCourse]
        );
        setCourseId(newCourse.id);
        setNewTopicName("");
        setIsAddTopicOpen(false);
        toast.success(`Topik "${newCourse.name}" ditambahkan.`);
      } else {
        toast.error("Gagal menambahkan topik.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menambahkan topik belajar mandiri.");
    } finally {
      setIsCreatingTopic(false);
    }
  };

  React.useEffect(() => {
    if (!open) return;
    if (mode === "edit" && task) {
      setTitle(task.title || "");
      setDescription(task.description || "");
      setCourseId(task.courseId || "none");
      setPriority(task.priority || TaskPriority.MEDIUM);
      setStatus(task.status || TaskStatus.TODO);
      setDeadline(task.deadline ? toWibLocalInput(task.deadline) : "");
      setAttachmentUrl(task.attachmentUrl || "");
    } else {
      setTitle("");
      setDescription("");
      setCourseId("none");
      setPriority(TaskPriority.MEDIUM);
      setStatus(TaskStatus.TODO);
      setDeadline("");
      setAttachmentUrl("");
    }
  }, [open, mode, task]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error("Judul tugas minimal 2 karakter.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        courseId: courseId === "none" ? null : courseId,
        priority,
        status,
        deadline: deadline || null,
        attachmentUrl: attachmentUrl.trim() || null,
      };

      if (mode === "edit" && task?.id) {
        await updatePersonalTaskAction(task.id, payload);
        toast.success("Tugas pribadi berhasil diperbarui.");
      } else {
        await createPersonalTaskAction(payload);
        toast.success("Tugas pribadi baru berhasil ditambahkan.");
      }

      setOpen(false);
      onSuccess?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan tugas pribadi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {(!isControlled || Boolean(triggerButton)) && (
        <DialogTrigger
          render={
            triggerButton ? (
              (triggerButton as React.ReactElement)
            ) : (
              <Button size="sm" className="h-8 gap-1.5 text-xs font-medium shrink-0">
                <Plus className="h-3.5 w-3.5" />
                Buat Tugas Pribadi
              </Button>
            )
          }
        />
      )}

      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              {mode === "edit" ? "Edit Tugas Pribadi" : "Buat Tugas Pribadi Baru"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3.5 text-xs py-1">
            <div className="space-y-1">
              <Label htmlFor="personal-task-title" className="text-xs font-medium">
                Judul Tugas <span className="text-red-500">*</span>
              </Label>
              <Input
                id="personal-task-title"
                placeholder="Contoh: Rangkum Bab 3 Struktur Data & Latihan Soal"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-8 text-xs"
                required
                minLength={2}
                maxLength={200}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Topik / Mata Kuliah</Label>
                <CourseSearchCombobox
                  courses={courseList.map((c) => ({
                    id: c.id,
                    name: c.name,
                    code: c.code ?? null,
                    kind: c.kind ?? "REGULAR",
                  }))}
                  value={courseId === "none" ? "" : courseId}
                  onChange={(nextId) => setCourseId(nextId || "none")}
                  emptyLabel="Tanpa Mata Kuliah"
                  className="h-8! w-full"
                  onRequestCreateTopic={(prefill) => {
                    setNewTopicName(prefill);
                    setIsAddTopicOpen(true);
                  }}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Prioritas</Label>
                <Select
                  value={priority}
                  onValueChange={(val) => {
                    if (val) setPriority(val as TaskPriority);
                  }}
                >
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue placeholder="Pilih Prioritas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TaskPriority.LOW} className="text-xs">
                      Rendah (Low)
                    </SelectItem>
                    <SelectItem value={TaskPriority.MEDIUM} className="text-xs">
                      Sedang (Medium)
                    </SelectItem>
                    <SelectItem value={TaskPriority.HIGH} className="text-xs">
                      Tinggi (High)
                    </SelectItem>
                    <SelectItem value={TaskPriority.URGENT} className="text-xs">
                      Mendesak (Urgent)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="personal-task-deadline" className="text-xs font-medium">
                  Tenggat Waktu (WIB)
                </Label>
                <Input
                  id="personal-task-deadline"
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              {mode === "edit" && (
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Status</Label>
                  <Select
                    value={status}
                    onValueChange={(val) => {
                      if (val) setStatus(val as TaskStatus);
                    }}
                  >
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TaskStatus.TODO} className="text-xs">
                        Belum (TODO)
                      </SelectItem>
                      <SelectItem value={TaskStatus.IN_PROGRESS} className="text-xs">
                        Dikerjakan (IN PROGRESS)
                      </SelectItem>
                      <SelectItem value={TaskStatus.REVIEW} className="text-xs">
                        Tinjau (REVIEW)
                      </SelectItem>
                      <SelectItem value={TaskStatus.DONE} className="text-xs">
                        Selesai (DONE)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="personal-task-desc" className="text-xs font-medium">
                Catatan / Rincian Target (Opsional)
              </Label>
              <Textarea
                id="personal-task-desc"
                placeholder="Langkah pengerjaan, daftar sub-tugas, atau target halaman..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="text-xs resize-none"
                maxLength={4000}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="personal-task-url" className="text-xs font-medium flex items-center gap-1">
                <LinkIcon className="h-3 w-3" />
                Tautan Referensi HTTPS (Opsional)
              </Label>
              <Input
                id="personal-task-url"
                type="url"
                placeholder="https://..."
                value={attachmentUrl}
                onChange={(e) => setAttachmentUrl(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="pt-2 border-t gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" className="h-8 text-xs gap-1.5" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mode === "edit" ? "Simpan Perubahan" : "Simpan Tugas"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {/* Modal Tambah Topik Belajar Mandiri Inline */}
      <Dialog open={isAddTopicOpen} onOpenChange={setIsAddTopicOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              Tambah Topik Belajar Mandiri
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTopic} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="personal-task-topic-input" className="text-xs font-medium">
                Nama Topik
              </Label>
              <Input
                id="personal-task-topic-input"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="Contoh: Belajar Rust, Persiapan Sertifikasi..."
                className="text-xs h-9"
                autoFocus
                disabled={isCreatingTopic}
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAddTopicOpen(false)}
                disabled={isCreatingTopic}
                className="text-xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isCreatingTopic || !newTopicName.trim()}
                className="text-xs"
              >
                {isCreatingTopic ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Menambahkan...
                  </>
                ) : (
                  "Simpan Topik"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
