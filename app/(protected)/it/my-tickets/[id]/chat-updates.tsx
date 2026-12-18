import { formatDateTime } from "@/lib/it/tickets";
import type { ItTicketUpdate } from "@/types/database";

type Entry = Pick<
  ItTicketUpdate,
  "id" | "author_person_id" | "body" | "created_at"
> & {
  update_type: string;
};

// The requester's ticket updates as a chat: my comments on the right in blue, IT's on the
// left in grey, and events (status changes, assignments…) as small centred lines.
export function ChatUpdates({
  updates,
  names,
  myPersonId,
}: {
  updates: Entry[];
  names: Map<string, string>;
  myPersonId: string;
}) {
  if (updates.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-slate-400">No updates yet.</p>
    );
  }

  return (
    <ol className="flex flex-col gap-3">
      {updates.map((u) => {
        const isComment = u.update_type === "comment";
        if (!isComment) {
          return (
            <li key={u.id} className="text-center text-xs text-slate-500">
              <span className="inline-block max-w-[90%] whitespace-pre-wrap break-words rounded-2xl bg-slate-100 px-3 py-1">
                {u.body} · {formatDateTime(u.created_at)}
              </span>
            </li>
          );
        }
        const mine = u.author_person_id === myPersonId;
        const author = u.author_person_id
          ? (names.get(u.author_person_id) ?? "IT Team")
          : "System";
        return (
          <li
            key={u.id}
            className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm ${
                mine
                  ? "rounded-br-md bg-blue-600 text-white"
                  : "rounded-bl-md bg-slate-100 text-slate-800"
              }`}
            >
              {u.body}
            </div>
            <span className="mt-1 px-1 text-[11px] text-slate-400">
              {mine ? "You" : author} · {formatDateTime(u.created_at)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
