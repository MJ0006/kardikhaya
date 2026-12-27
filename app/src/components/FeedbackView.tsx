import type { Feedback } from "@/lib/prompts/feedback";
import en from "@/messages/en.json";

const feedbackHeadings: Record<Feedback["applied"], string> = {
  yes: en.feedbackYes,
  partly: en.feedbackPartly,
  no: en.feedbackNo,
  waiting: en.feedbackWaiting,
};

export function FeedbackView({ feedback }: { feedback: Feedback }) {
  return (
    <>
      <h2
        id="feedback-title"
        className="text-xl font-bold leading-snug tracking-tight text-foreground"
      >
        {feedbackHeadings[feedback.applied]}
      </h2>

      {(feedback.applied === "yes" || feedback.applied === "partly") && (
        <>
          {feedback.worked && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {en.feedbackWorked}
              </h3>
              <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                {feedback.worked}
              </p>
            </div>
          )}
          {feedback.compared && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {en.feedbackCompared}
              </h3>
              <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                {feedback.compared}
              </p>
            </div>
          )}
          {feedback.fix && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {en.feedbackFix}
              </h3>
              <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                {feedback.fix}
              </p>
            </div>
          )}
          {feedback.next_focus && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {en.feedbackNext}
              </h3>
              <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                {feedback.next_focus}
              </p>
            </div>
          )}
        </>
      )}

      {feedback.applied === "no" &&
        (feedback.fix ? (
          <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
            {feedback.fix}
          </p>
        ) : (
          <>
            {feedback.unread && (
              <p className="text-base leading-relaxed text-foreground">
                {en.linkUnread}
              </p>
            )}
            {feedback.unread_file && (
              <p className="text-base leading-relaxed text-foreground">
                {en.fileUnread}
              </p>
            )}
          </>
        ))}

      {(feedback.worked || feedback.fix) && (
        <>
          {feedback.unread && (
            <p className="text-sm leading-relaxed text-muted">
              {en.linkSkipped}
            </p>
          )}
          {feedback.unread_file && (
            <p className="text-sm leading-relaxed text-muted">
              {en.fileSkipped}
            </p>
          )}
        </>
      )}
    </>
  );
}
