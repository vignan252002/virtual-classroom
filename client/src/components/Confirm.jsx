import { useState } from "react";
import { AlertDialog } from "../ui/dialog.tsx";

// const [ask, dialog] = useConfirm(); ask({ title, description, confirmLabel, danger, onConfirm })
export function useConfirm() {
  const [question, setQuestion] = useState({ title: "" });
  const [open, setOpen] = useState(false);

  function ask(next) {
    setQuestion(next);
    setOpen(true);
  }
  return [ask, <AlertDialog {...question} open={open} onOpenChange={setOpen} />];
}
