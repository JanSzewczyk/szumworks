import { Button, Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@szum-tech/design-system";
import type { RunFlow } from "@szumworks/shared/types/flow";
import { flowStep } from "@szumworks/shared/utils/flow";
import * as React from "react";
import { useTranslation } from "react-i18next";

import type { StepPlace } from "../utils/flow-edit";
import { PanelCard } from "./panel-card";
import { StepIcon } from "./step-icon";

type AddStepProps = {
  flow: RunFlow;
  place: StepPlace;
  onAdd(option: StepPlace["options"][number]): void;
  onClose(): void;
};

/** The steps that may stand in one place. Takes the focus when it opens. */
export function AddStep({ flow, place: { after, options }, onAdd, onClose }: AddStepProps) {
  const { t } = useTranslation(["flows", "runs"]);
  const list = React.useRef<HTMLDivElement>(null);
  const place = { step: t(`runs:steps.${after}`) };

  React.useEffect(() => {
    list.current?.querySelector("button")?.focus();
  }, []);

  return (
    <PanelCard description={t("afterStep", place)} onClose={onClose} title={t("addStep")}>
      <ItemGroup aria-label={t("addAfter", place)} className="gap-2" ref={list}>
        {options.map((option) => {
          const step = flowStep({ flow }, option.kind);
          return (
            <div key={option.kind} role="listitem">
              <Item asChild className="h-auto flex-nowrap items-start text-left whitespace-normal" variant="outline">
                <Button onClick={() => onAdd(option)} variant="outline">
                  {step ? <StepIcon step={step} /> : null}
                  <ItemContent>
                    <ItemTitle>{t(`runs:steps.${option.kind}`)}</ItemTitle>
                    <ItemDescription className="line-clamp-none">{t(`does.${option.kind}`)}</ItemDescription>
                  </ItemContent>
                </Button>
              </Item>
            </div>
          );
        })}
      </ItemGroup>
    </PanelCard>
  );
}
