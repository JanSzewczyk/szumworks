import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

/** From the number of what waits to what it is. */
export function QueueLink() {
  const { t } = useTranslation("work");

  return (
    <Link className="text-body-sm text-primary-text self-start hover:underline" search={{ tab: "work" }} to="/team">
      {t("seeQueue")}
    </Link>
  );
}
