import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import i18next from "i18next";
import { z } from "zod";

import type { BoardClient, BoardFields, CardContent, Graphql, RemoteItem } from "#board/client";

const VIEW_NAME = "Tablica";

/** GitHub's default columns, renamed in place so its "closed goes to Done" automation stays attached. */
const DEFAULT_COLUMNS: Record<string, number> = { Done: 5, "In Progress": 2, Todo: 0 };

const COLORS = ["GRAY", "BLUE", "YELLOW", "PURPLE", "RED", "GREEN"];

const FIELD_NAMES = { line: "Linia", modules: "Moduł", priority: "Priorytet", project: "Projekt", state: "Status" };

const NOT_THERE = /could not resolve to a node/i;

const ITEM = `
  id
  isArchived
  content {
    __typename
    ... on DraftIssue { id title body }
    ... on Issue { id title body url state }
  }
  state: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  priority: fieldValueByName(name: "Priorytet") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  line: fieldValueByName(name: "Linia") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  project: fieldValueByName(name: "Projekt") { ... on ProjectV2ItemFieldTextValue { text } }
  modules: fieldValueByName(name: "Moduł") { ... on ProjectV2ItemFieldTextValue { text } }
`;

const Option = z.object({ color: z.string(), description: z.string(), id: z.string(), name: z.string() });
const Field = z.object({ id: z.string().optional(), name: z.string().optional(), options: z.array(Option).optional() });
const Selected = z.object({ name: z.string().optional() }).nullable();
const Text = z.object({ text: z.string().nullish() }).nullable();
const Item = z.object({
  content: z
    .object({
      __typename: z.string(),
      body: z.string().optional(),
      id: z.string().optional(),
      state: z.string().optional(),
      title: z.string().optional(),
      url: z.string().optional()
    })
    .nullable(),
  id: z.string(),
  isArchived: z.boolean(),
  line: Selected,
  modules: Text,
  priority: Selected,
  project: Text,
  state: Selected
});

/** `null` for a card that is not a draft or an issue, such as a pull request. */
function toItem({ content, ...item }: z.infer<typeof Item>): RemoteItem | null {
  if (!content || (content.__typename !== "DraftIssue" && content.__typename !== "Issue")) return null;
  const text = { body: content.body ?? "", id: content.id ?? "", title: content.title ?? "" };
  return {
    archived: item.isArchived,
    content:
      content.__typename === "Issue"
        ? { ...text, closed: content.state === "CLOSED", kind: "issue", url: content.url ?? "" }
        : { ...text, kind: "draft" },
    fields: {
      line: item.line?.name ?? null,
      modules: item.modules?.text ?? null,
      priority: item.priority?.name ?? null,
      project: item.project?.text ?? null,
      state: item.state?.name ?? null
    },
    id: item.id
  };
}

export function createGithubBoard(graphql: Graphql): BoardClient {
  async function call<T>(query: string, variables: Record<string, unknown>, schema: z.ZodType<T>): Promise<Result<T>> {
    const [error, data] = await graphql(query, variables);
    if (error) return [error, null];
    const parsed = schema.safeParse(data);
    if (parsed.success) return [null, parsed.data];
    const message = i18next.t("errors:githubUnknownFormat");
    return [new ServiceError(ServiceErrorCode.UNAVAILABLE, message, { cause: parsed.error }), null];
  }

  async function change(query: string, variables: Record<string, unknown>): Promise<Result<true>> {
    const [error] = await graphql(query, variables);
    return error ? [error, null] : [null, true];
  }

  async function fieldsOf(boardId: string) {
    return call(
      `query($id: ID!) { node(id: $id) { ... on ProjectV2 {
        fields(first: 50) { nodes {
          ... on ProjectV2FieldCommon { id name }
          ... on ProjectV2SingleSelectField { options { id name color description } }
        } }
        views(first: 20) { nodes { name } }
      } } }`,
      { id: boardId },
      z.object({
        node: z.object({
          fields: z.object({ nodes: z.array(Field) }),
          views: z.object({ nodes: z.array(z.object({ name: z.string() })) })
        })
      })
    );
  }

  /** Keeps the ids of the columns that exist; options the user added stay at the end. */
  function columns(existing: Array<z.infer<typeof Option>>, names: Array<string>) {
    const taken = new Set<string>();
    const wanted = names.map((name, index) => {
      const found =
        existing.find((option) => option.name === name) ??
        existing.find((option) => DEFAULT_COLUMNS[option.name] === index);
      if (found) taken.add(found.id);
      return {
        ...(found ? { id: found.id } : {}),
        color: COLORS[index] ?? "GRAY",
        description: found?.description ?? "",
        name
      };
    });
    return [...wanted, ...existing.filter((option) => !taken.has(option.id))];
  }

  return {
    async convert(itemId, repositoryId) {
      const [error, data] = await call(
        `mutation($item: ID!, $repository: ID!) {
          convertProjectV2DraftIssueItemToIssue(input: { itemId: $item, repositoryId: $repository }) {
            item { id content { ... on Issue { id url } } }
          }
        }`,
        { item: itemId, repository: repositoryId },
        z.object({
          convertProjectV2DraftIssueItemToIssue: z.object({
            item: z.object({ content: z.object({ id: z.string(), url: z.string() }), id: z.string() })
          })
        })
      );
      if (error) return [error, null];
      const { content, id } = data.convertProjectV2DraftIssueItemToIssue.item;
      return [null, { contentId: content.id, itemId: id, url: content.url }];
    },
    async create(title) {
      const [viewerError, viewer] = await call(
        "query { viewer { id } }",
        {},
        z.object({ viewer: z.object({ id: z.string() }) })
      );
      if (viewerError) return [viewerError, null];
      const [error, data] = await call(
        `mutation($owner: ID!, $title: String!) {
          createProjectV2(input: { ownerId: $owner, title: $title }) { projectV2 { id number url } }
        }`,
        { owner: viewer.viewer.id, title },
        z.object({
          createProjectV2: z.object({
            projectV2: z.object({ id: z.string(), number: z.number(), url: z.string() })
          })
        })
      );
      return error ? [error, null] : [null, data.createProjectV2.projectV2];
    },

    async createDraft(boardId, title, body) {
      const [error, data] = await call(
        `mutation($board: ID!, $title: String!, $body: String!) {
          addProjectV2DraftIssue(input: { projectId: $board, title: $title, body: $body }) {
            projectItem { id content { ... on DraftIssue { id } } }
          }
        }`,
        { board: boardId, body, title },
        z.object({
          addProjectV2DraftIssue: z.object({
            projectItem: z.object({ content: z.object({ id: z.string() }), id: z.string() })
          })
        })
      );
      if (error) return [error, null];
      const { content, id } = data.addProjectV2DraftIssue.projectItem;
      return [null, { contentId: content.id, itemId: id }];
    },

    async item(itemId) {
      const [error, data] = await call(
        `query($id: ID!) { node(id: $id) { ... on ProjectV2Item { ${ITEM} } } }`,
        { id: itemId },
        z.object({ node: Item.nullable() })
      );
      if (error) return NOT_THERE.test(error.message) ? [null, null] : [error, null];
      return [null, data.node ? toItem(data.node) : null];
    },

    link: (boardId, repositoryId) =>
      change(
        `mutation($board: ID!, $repository: ID!) {
          linkProjectV2ToRepository(input: { projectId: $board, repositoryId: $repository }) { __typename }
        }`,
        { board: boardId, repository: repositoryId }
      ),

    async prepare(boardId, options) {
      const [privateError] = await change(
        "mutation($id: ID!) { updateProjectV2(input: { projectId: $id, public: false }) { __typename } }",
        { id: boardId }
      );
      if (privateError) return [privateError, null];
      const [error, data] = await fieldsOf(boardId);
      if (error) return [error, null];
      const existing = data.node.fields.nodes;

      const status = existing.find((field) => field.name === FIELD_NAMES.state);
      if (status?.options && options.state.some((name) => !status.options?.some((option) => option.name === name))) {
        const [columnError] = await change(
          `mutation($field: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]!) {
            updateProjectV2Field(input: { fieldId: $field, singleSelectOptions: $options }) { __typename }
          }`,
          { field: status.id, options: columns(status.options, options.state) }
        );
        if (columnError) return [columnError, null];
      }

      const added = [
        { name: FIELD_NAMES.project, options: null },
        { name: FIELD_NAMES.modules, options: null },
        { name: FIELD_NAMES.line, options: options.line },
        { name: FIELD_NAMES.priority, options: options.priority }
      ];
      for (const field of added.filter(({ name }) => !existing.some((item) => item.name === name))) {
        const [fieldError] = await change(
          `mutation(
            $board: ID!, $name: String!, $type: ProjectV2CustomFieldType!,
            $options: [ProjectV2SingleSelectFieldOptionInput!]
          ) {
            createProjectV2Field(input: { projectId: $board, name: $name, dataType: $type, singleSelectOptions: $options }) {
              __typename
            }
          }`,
          {
            board: boardId,
            name: field.name,
            options:
              field.options?.map((name, index) => ({ color: COLORS[index] ?? "GRAY", description: "", name })) ?? null,
            type: field.options ? "SINGLE_SELECT" : "TEXT"
          }
        );
        if (fieldError) return [fieldError, null];
      }

      if (!data.node.views.nodes.some((view) => view.name === VIEW_NAME)) {
        /** A convenience only: the board works without it, so a refusal is not an error. */
        await change(
          `mutation($board: ID!, $name: String!) {
            createProjectV2View(input: { projectId: $board, name: $name, layout: BOARD_LAYOUT }) { __typename }
          }`,
          { board: boardId, name: VIEW_NAME }
        );
      }

      const [readError, ready] = await fieldsOf(boardId);
      if (readError) return [readError, null];
      const fields: Partial<Record<keyof BoardFields, { id: string; options: Record<string, string> }>> = {};
      for (const [key, name] of Object.entries(FIELD_NAMES) as Array<[keyof BoardFields, string]>) {
        const field = ready.node.fields.nodes.find((item) => item.name === name);
        if (!field?.id) {
          return [
            new ServiceError(ServiceErrorCode.UNAVAILABLE, i18next.t("errors:missingBoardField", { name })),
            null
          ];
        }
        fields[key] = {
          id: field.id,
          options: Object.fromEntries((field.options ?? []).map((option) => [option.name, option.id]))
        };
      }
      return [null, fields as BoardFields];
    },

    async read(boardId) {
      const [fieldsError, current] = await fieldsOf(boardId);
      if (fieldsError) return [fieldsError, null];
      function namesOf(field: string): Array<string> {
        const found = current?.node.fields.nodes.find((item) => item.name === field);
        return found?.options?.map((option) => option.name) ?? [];
      }
      const options = {
        line: namesOf(FIELD_NAMES.line),
        priority: namesOf(FIELD_NAMES.priority),
        state: namesOf(FIELD_NAMES.state)
      };
      const items: Array<RemoteItem> = [];
      let isPublic = false;
      let after: string | null = null;
      do {
        const [error, data]: Result<{
          node: {
            public: boolean;
            items: {
              pageInfo: { hasNextPage: boolean; endCursor: string | null };
              nodes: Array<z.infer<typeof Item>>;
            };
          };
        }> = await call(
          `query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
            public
            items(first: 100, after: $after) { pageInfo { hasNextPage endCursor } nodes { ${ITEM} } }
          } } }`,
          { after, id: boardId },
          z.object({
            node: z.object({
              items: z.object({
                nodes: z.array(Item),
                pageInfo: z.object({ endCursor: z.string().nullable(), hasNextPage: z.boolean() })
              }),
              public: z.boolean()
            })
          })
        );
        if (error) return [error, null];
        isPublic ||= data.node.public;
        items.push(...data.node.items.nodes.map(toItem).filter((item) => item !== null));
        after = data.node.items.pageInfo.hasNextPage ? data.node.items.pageInfo.endCursor : null;
      } while (after);
      return [null, { isPublic, items, options }];
    },

    async remove(boardId, itemId) {
      const [error] = await graphql(
        `mutation($board: ID!, $item: ID!) {
          deleteProjectV2Item(input: { projectId: $board, itemId: $item }) { __typename }
        }`,
        { board: boardId, item: itemId }
      );
      return error && !NOT_THERE.test(error.message) ? [error, null] : [null, true];
    },

    async repositoryId(slug) {
      const [owner, name] = slug.split("/");
      const [error, data] = await call(
        "query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id } }",
        { name, owner },
        z.object({ repository: z.object({ id: z.string() }) })
      );
      return error ? [error, null] : [null, data.repository.id];
    },

    async setField(boardId, itemId, fields, key, value) {
      const ids = { board: boardId, field: fields[key].id, item: itemId };
      if (value === "") {
        return change(
          `mutation($board: ID!, $item: ID!, $field: ID!) {
            clearProjectV2ItemFieldValue(input: { projectId: $board, itemId: $item, fieldId: $field }) { __typename }
          }`,
          ids
        );
      }
      const field = fields[key];
      let input: { text: string } | { singleSelectOptionId: string } = { text: value };
      if ("options" in field) {
        const option = field.options[value];
        if (!option) {
          return [
            new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:missingBoardOption", { name: value })),
            null
          ];
        }
        input = { singleSelectOptionId: option };
      }
      return change(
        `mutation($board: ID!, $item: ID!, $field: ID!, $value: ProjectV2FieldValue!) {
          updateProjectV2ItemFieldValue(input: { projectId: $board, itemId: $item, fieldId: $field, value: $value }) {
            __typename
          }
        }`,
        { ...ids, value: input }
      );
    },

    setText({ id, kind }: Pick<CardContent, "id" | "kind">, title, body) {
      const query =
        kind === "draft"
          ? `mutation($id: ID!, $title: String!, $body: String!) {
              updateProjectV2DraftIssue(input: { draftIssueId: $id, title: $title, body: $body }) { __typename }
            }`
          : `mutation($id: ID!, $title: String!, $body: String!) {
              updateIssue(input: { id: $id, title: $title, body: $body }) { __typename }
            }`;
      return change(query, { body, id, title });
    }
  };
}
