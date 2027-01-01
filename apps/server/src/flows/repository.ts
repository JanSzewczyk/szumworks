import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { EditedFlow, FlowContent, FlowInput, FlowPlan, FlowVersion } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { builtInContent, flowProblem, isSameContent } from "@szumworks/shared/utils/flow";
import { desc, eq } from "drizzle-orm";
import i18next from "i18next";
import type { AppDatabase } from "#db/client";
import { flowVersions } from "#db/schema";

const BUILT_IN = 0;

export type FlowRepository = ReturnType<typeof createFlowRepository>;

function refusal(message: string, code: ServiceErrorCode = ServiceErrorCode.VALIDATION): [ServiceError, null] {
  return [new ServiceError(code, message), null];
}

/** The flows as the user has set them, with every version they have had. */
export function createFlowRepository({ orm }: AppDatabase, now: () => Date = () => new Date()) {
  function versionsOf(flow: RunFlow): [FlowVersion, ...Array<FlowVersion>] {
    const saved = orm
      .select()
      .from(flowVersions)
      .where(eq(flowVersions.flow, flow))
      .orderBy(desc(flowVersions.version))
      .all()
      .map(({ content, createdAt, version }) => ({ content, createdAt: createdAt.toISOString(), version }));
    const builtIn = { content: builtInContent(flow), createdAt: null, version: BUILT_IN };
    const [latest, ...older] = saved;
    return latest ? [latest, ...older, builtIn] : [builtIn];
  }

  /** A version a later release of the app can no longer carry out is not used: the built-in flow protects the user. */
  function current(flow: RunFlow): FlowPlan | null {
    const [latest] = versionsOf(flow);
    return latest.version === BUILT_IN || flowProblem(flow, latest.content)
      ? null
      : { ...latest.content, version: latest.version };
  }

  function refused(flow: RunFlow, content: FlowContent): ServiceError | null {
    const found = flowProblem(flow, content);
    if (!found) return null;
    const message = i18next.t(`errors:flow.${found.problem}`, { step: found.kind ?? "" });
    return new ServiceError(ServiceErrorCode.VALIDATION, message);
  }

  /** Returns the flow with the new version, or as it was when the content says the same. */
  function save(flow: RunFlow, { basedOn, content }: FlowInput): Result<EditedFlow> {
    try {
      return orm.transaction((): Result<EditedFlow> => {
        const problem = refused(flow, content);
        if (problem) return [problem, null];
        const [latest] = versionsOf(flow);
        if (latest.version !== basedOn) {
          return refusal(i18next.t("errors:flow.stale"), ServiceErrorCode.ALREADY_EXISTS);
        }
        if (!isSameContent(latest.content, content)) {
          orm
            .insert(flowVersions)
            .values({ content, createdAt: now(), flow, version: latest.version + 1 })
            .run();
        }
        return [null, { flow, versions: versionsOf(flow) }];
      });
    } catch (error) {
      return [categorizeServiceError(error, "Save flow"), null];
    }
  }

  return {
    current,

    list(): Result<Array<EditedFlow>> {
      try {
        return [null, Object.values(RunFlow).map((flow) => ({ flow, versions: versionsOf(flow) }))];
      } catch (error) {
        return [categorizeServiceError(error, "List flows"), null];
      }
    },

    /** Makes an earlier version the newest one. Nothing in between is lost. */
    restore(flow: RunFlow, version: number): Result<EditedFlow> {
      const versions = versionsOf(flow);
      const found = versions.find((item) => item.version === version);
      if (!found) return refusal(i18next.t("errors:flow.noVersion"), ServiceErrorCode.NOT_FOUND);
      return save(flow, { basedOn: versions[0].version, content: found.content });
    },

    save,

    versionOf: (flow: RunFlow, version: number): FlowVersion | null =>
      versionsOf(flow).find((item) => item.version === version) ?? null
  };
}
