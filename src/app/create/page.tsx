import { redirect } from "next/navigation";

/** The old start page: everything now starts in the trial's first step. */
export default function CreatePage() {
  redirect("/try");
}
