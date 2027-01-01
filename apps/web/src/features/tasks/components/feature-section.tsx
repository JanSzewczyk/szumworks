import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@szum-tech/design-system";
import type { Task } from "@szumworks/shared/schemas/task";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { doneCount, slicesBefore } from "../utils/slices";

type SlicesSectionProps = {
  slices: Array<Task>;
};

/** What a feature was split into, in the order of its plan. */
export function SlicesSection({ slices }: SlicesSectionProps) {
  const { t } = useTranslation("tasks");
  if (slices.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-heading-h4">{t("slices.title")}</h3>
      <p className="text-mute">{t("slices.done", { count: slices.length, done: doneCount(slices) })}</p>
      <ItemGroup className="gap-2">
        {slices.map((slice) => {
          const before = slicesBefore(slice, slices);
          return (
            <Item key={slice.id} role="listitem" size="sm" variant="outline">
              <ItemContent>
                <ItemTitle className="wrap-anywhere">
                  <Link className="text-primary-text" search={{ task: slice.id }} to="/tasks">
                    {slice.position}. {slice.title}
                  </Link>
                </ItemTitle>
                {before.length > 0 ? (
                  <ItemDescription>{t("slices.after", { numbers: before.join(", ") })}</ItemDescription>
                ) : null}
              </ItemContent>
              <ItemActions className="text-mute">{t(`states.${slice.state}`)}</ItemActions>
            </Item>
          );
        })}
      </ItemGroup>
    </section>
  );
}

type SliceScopeProps = {
  slice: Task;
  feature: Task | undefined;
  /** Names of its modules, in the order they are worked on. */
  modules: Array<string>;
};

/** What the approved plan says about a slice. It is read here and changed in the plan. */
export function SliceScope({ slice, feature, modules }: SliceScopeProps) {
  const { t } = useTranslation("tasks");

  return (
    <section className="flex flex-col gap-2">
      {feature ? (
        <Link className="text-body-sm text-primary-text" search={{ task: feature.id }} to="/tasks">
          {t("sliceOf", { position: slice.position, title: feature.title })}
        </Link>
      ) : null}
      <h3 className="text-heading-h4">{t("criteria")}</h3>
      <ul className="text-body-sm flex list-disc flex-col gap-1 pl-5 wrap-anywhere">
        {slice.criteria.map((criterion) => (
          <li key={criterion}>{criterion}</li>
        ))}
      </ul>
      <p className="text-body-sm">{t("slices.modules", { modules: modules.join(", ") })}</p>
      <p className="text-mute">{t("slices.fixed")}</p>
    </section>
  );
}
