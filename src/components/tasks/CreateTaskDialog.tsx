"use client";

import { TaskFormDialog } from "./TaskFormDialog";
import { MemberOption } from "./MemberSelector";
import * as React from "react";

interface CreateTaskDialogProps {
  workspaceId: string;
  courses: { id: string; name: string; code?: string | null }[];
  members: MemberOption[];
  triggerButton?: React.ReactNode;
}

export function CreateTaskDialog({
  workspaceId,
  courses,
  members,
  triggerButton,
}: CreateTaskDialogProps) {
  return (
    <TaskFormDialog
      workspaceId={workspaceId}
      mode="create"
      courses={courses}
      members={members}
      triggerButton={triggerButton}
    />
  );
}

export { TaskFormDialog };
