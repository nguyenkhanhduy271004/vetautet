import { redirect } from "next/navigation";

/** Old links to single tickets, which belonged to no trip and are no longer sold. */
export default function OldTicketPage() {
  redirect("/tickets");
}
