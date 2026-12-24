import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  type CallToolResult,
  ListToolsRequestSchema,
  type ListToolsResult,
} from "@modelcontextprotocol/sdk/types.js";
import { z, type ZodRawShape, type ZodType } from "zod";
import { toolError } from "./common.ts";

interface StoredAction {
  noun: string;
  action: string;
  name: string;
  shape: ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<CallToolResult>;
}

const nouns = new Map<string, StoredAction[]>();
const aliasNames = new WeakMap<McpServer, Set<string>>();

const NOUN_BLURB: Record<string, string> = {
  draw: "Paint or edit one cel in one undo step: pixels, pixel-art rows, line, rect, ellipse, fill, clear, outline, dither. Colors are #RRGGBB or #RRGGBBAA. layer and frame default to the active ones. selection, scopeRect, or mask limits the edit. Follow rules://core.",
  layer: "Add, delete, select, restack, duplicate, or edit a layer in one undo step.",
  frame: "Add, delete, select, or time animation frames, and edit animation tags, in one undo step.",
  sprite: "Inspect, create, open, save, export, or transform the sprite. Relative paths start from filesRoot in get_status.",
  cel: "Read or set the selection, and move, fade, link, or unlink cels.",
  palette: "Read or replace palette colors.",
};

export function aliasDescription(noun: string, action: string): string {
  return `Deprecated alias of \`${noun}\` action="${action}". Same arguments. Prefer \`${noun}\`.`;
}

function asZod(field: unknown): ZodType {
  return field as ZodType;
}

/** Drop `.optional()`. Arrays also have `unwrap()`, which would return the element type. */
function unwrap(field: ZodType): ZodType {
  return field instanceof z.ZodOptional ? unwrap(asZod(field.unwrap())) : field;
}

function schemaKey(field: ZodType): string {
  const { description: _description, ...schema } = z.toJSONSchema(field) as Record<string, unknown>;
  return JSON.stringify(schema);
}

function descriptionOf(field: ZodType): string | undefined {
  return field.description ?? unwrap(field).description;
}

function isRequired(field: unknown): boolean {
  return !asZod(field).safeParse(undefined).success;
}

/** `rect(x, y, width, height, color, filled?)` */
function signature(item: StoredAction): string {
  const args = Object.entries(item.shape).map(([key, field]) => (isRequired(field) ? key : `${key}?`));
  return `${item.action}(${args.join(", ")})`;
}

/** One line a model can act on, instead of a JSON dump of validator internals. */
export function formatIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "arguments"}: ${issue.message.replace(/^Invalid input: /, "")}`)
    .join("; ");
}

/** Merge the per-action fields into one optional shape. Fields that share a name but not a type become a union. */
function mergeShapes(actions: StoredAction[]): Record<string, ZodType> {
  const merged = new Map<string, { types: Map<string, ZodType>; notes: Set<string> }>();
  for (const item of actions) {
    for (const [key, raw] of Object.entries(item.shape)) {
      const field = asZod(raw);
      const entry = merged.get(key) ?? { types: new Map<string, ZodType>(), notes: new Set<string>() };
      const inner = unwrap(field);
      if (!entry.types.has(schemaKey(inner))) entry.types.set(schemaKey(inner), inner);
      const note = descriptionOf(field);
      if (note) entry.notes.add(note);
      merged.set(key, entry);
    }
  }
  const shape: Record<string, ZodType> = {};
  for (const [key, { types, notes }] of merged) {
    const [first, ...rest] = [...types.values()];
    if (!first) continue;
    const type = rest.length ? z.union([first, ...rest] as [ZodType, ZodType, ...ZodType[]]) : first;
    const optional = type.optional();
    shape[key] = notes.size ? optional.describe([...notes].join(" | ")) : optional;
  }
  return shape;
}

export function registerAction<Shape extends ZodRawShape>(
  server: McpServer,
  spec: {
    noun: string;
    action: string;
    name: string;
    shape: Shape;
    run: (args: z.infer<z.ZodObject<Shape>>) => Promise<CallToolResult>;
  },
): void {
  const list = nouns.get(spec.noun) ?? [];
  if (list.some((item) => item.action === spec.action || item.name === spec.name)) {
    throw new Error(`Duplicate ${spec.noun} action "${spec.action}" (${spec.name})`);
  }
  const run = spec.run as (args: Record<string, unknown>) => Promise<CallToolResult>;
  list.push({ noun: spec.noun, action: spec.action, name: spec.name, shape: spec.shape, run });
  nouns.set(spec.noun, list);

  const aliases = aliasNames.get(server) ?? new Set<string>();
  aliases.add(spec.name);
  aliasNames.set(server, aliases);

  server.registerTool(
    spec.name,
    {
      description: aliasDescription(spec.noun, spec.action),
      inputSchema: z.object(spec.shape as ZodRawShape),
    },
    async (args) => run(args as Record<string, unknown>),
  );
}

export function registerNounTools(server: McpServer): void {
  const entries = [...nouns.entries()];
  nouns.clear();
  for (const [noun, actions] of entries) {
    const actionNames = actions.map((item) => item.action);
    const fields = mergeShapes(actions);
    const schema = z
      .object({
        action: z
          .enum(actionNames as [string, ...string[]])
          .describe(`Arguments per action, "?" is optional: ${actions.map(signature).join("; ")}`),
        ...fields,
      })
      .passthrough();
    server.registerTool(
      noun,
      {
        description: NOUN_BLURB[noun] ?? `Grouped ${noun} actions.`,
        inputSchema: schema,
      },
      async (raw) => {
        const { action: chosen, ...rest } = raw as { action: string } & Record<string, unknown>;
        const action = actions.find((item) => item.action === chosen);
        if (!action) return toolError(new Error(`Unknown ${noun} action "${chosen}"`));
        const label = `${noun} action="${chosen}"`;
        const unknown = Object.keys(rest).filter((key) => rest[key] !== undefined && !(key in action.shape));
        if (unknown.length) {
          return toolError(
            new Error(`${label} does not take ${unknown.join(", ")}. Nothing was changed. Use ${signature(action)}.`),
          );
        }
        const checked = z.object(action.shape).safeParse(rest);
        if (!checked.success) {
          return toolError(new Error(`${label}: ${formatIssues(checked.error)}. Use ${signature(action)}.`));
        }
        return action.run(checked.data);
      },
    );
  }
}

type ListHandler = (request: unknown, extra: unknown) => Promise<ListToolsResult>;

/**
 * Keep the old per-action names callable but out of tools/list, where they would
 * offer the model every action twice. The SDK has no public "callable but unlisted"
 * state, so this wraps the list handler McpServer installed.
 */
export function hideAliases(server: McpServer): void {
  const aliases = aliasNames.get(server);
  const handlers = (server.server as unknown as { _requestHandlers: Map<string, ListHandler> })._requestHandlers;
  const list = handlers.get("tools/list");
  if (!aliases || !list) throw new Error("hideAliases must run after the tools are registered");
  server.server.setRequestHandler(ListToolsRequestSchema, async (request, extra) => {
    const result = await list(request, extra);
    return { ...result, tools: result.tools.filter((tool) => !aliases.has(tool.name)) };
  });
}
