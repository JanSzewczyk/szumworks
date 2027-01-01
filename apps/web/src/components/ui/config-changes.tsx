import type { ConfigChange } from "@szumworks/shared/schemas/config-change";
import { ConfigPart } from "@szumworks/shared/types/config-change";
import { useTranslation } from "react-i18next";

import { flowName, isRunFlow } from "~/utils/flow-name";

type ConfigChangesProps = {
  changes: Array<ConfigChange>;
};

/** What differs between two configurations of the team. */
export function ConfigChanges({ changes }: ConfigChangesProps) {
  const { t } = useTranslation("common");

  return (
    <ul className="wrap-anywhere">
      {changes.map(({ from, name, part, to }) => (
        <li key={`${part}:${name}`}>
          {t(`configChanges.${part}`, {
            from: from || "–",
            name: part === ConfigPart.FLOW && isRunFlow(name) ? flowName(name) : name,
            to: to || "–"
          })}
        </li>
      ))}
    </ul>
  );
}
