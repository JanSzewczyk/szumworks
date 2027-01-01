import { Button, toast } from "@szum-tech/design-system";
import type { Improvement } from "@szumworks/shared/schemas/improvement";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { answerImprovement } from "~/features/autonomy/api/autonomy";

type ProposalAnswerProps = {
  pending: boolean;
  onAnswer(isAccepted: boolean): void;
};

function ProposalAnswer({ pending, onAnswer }: ProposalAnswerProps) {
  const { t } = useTranslation("tasks");

  return (
    <div className="flex flex-wrap gap-2">
      <Button loading={pending} onClick={() => onAnswer(true)} variant="outline">
        {t("proposal.accept")}
      </Button>
      <ConfirmButton
        description={t("proposal.rejectHint")}
        disabled={pending}
        label={t("proposal.reject")}
        onConfirm={() => onAnswer(false)}
        title={t("proposal.rejectTitle")}
      />
    </div>
  );
}

/** Answers a proposal for the board and for the task's panel. */
function useProposalAnswer(id: string, onAnswered?: () => void) {
  const { t } = useTranslation("tasks");
  const answer = useMutation({
    mutationFn: (isAccepted: boolean) => unwrap(answerImprovement(id, isAccepted)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.improvements().queryKey })
      ]),
    onSuccess(_, isAccepted) {
      toast.success(isAccepted ? t("proposal.accepted") : t("proposal.rejected"));
      /** Closed first: a rejected card is gone, and the open panel would report it as missing. */
      onAnswered?.();
    }
  });
  return { onAnswer: (isAccepted: boolean) => answer.mutate(isAccepted), pending: answer.isPending };
}

type ProposalEvidenceProps = {
  improvement: Improvement;
};

/** What the server found that a proposal stands on. Its texts come from issues, notes and pages. */
function ProposalEvidence({ improvement: { evidence, size } }: ProposalEvidenceProps) {
  const { t } = useTranslation("tasks");

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-heading-h4">{t("proposal.title")}</h3>
      <ul className="text-body-sm flex flex-col gap-2">
        {evidence.map(({ id, source, text, url }) => (
          <li className="wrap-anywhere" key={id}>
            <span className="font-medium">{t(`proposal.sources.${source}`)}:</span>{" "}
            {url?.startsWith("https://github.com/") ? (
              <a className="text-primary-text" href={url} rel="noreferrer" target="_blank">
                {text}
              </a>
            ) : (
              text
            )}
          </li>
        ))}
      </ul>
      <p className="text-mute">{t("proposal.size", { size: t(`proposal.sizes.${size}`) })}</p>
    </section>
  );
}

type WaitingProposalProps = ProposalEvidenceProps & { onAnswered(): void };

function WaitingProposal({ improvement, onAnswered }: WaitingProposalProps) {
  return (
    <div className="flex flex-col gap-4">
      <ProposalEvidence improvement={improvement} />
      <ProposalAnswer {...useProposalAnswer(improvement.id, onAnswered)} />
    </div>
  );
}

type ProposalSectionProps = {
  /** None for a card that is not a proposal, or was already answered. */
  improvement: Improvement | undefined;
  onAnswered(): void;
};

/** A waiting proposal in the panel of its card: the evidence and the answer. */
export function ProposalSection({ improvement, onAnswered }: ProposalSectionProps) {
  return improvement ? <WaitingProposal improvement={improvement} onAnswered={onAnswered} /> : null;
}

/** The answer on the card itself. */
export function ProposalActions({ improvement }: ProposalEvidenceProps) {
  return <ProposalAnswer {...useProposalAnswer(improvement.id)} />;
}
