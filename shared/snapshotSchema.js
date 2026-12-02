import { z } from "zod";

export const SNAPSHOT_SCHEMA_VERSION = 1;

export const WORKFLOW_STEPS = ["Data", "Widgets", "Configure", "Publish"];

const widgetSchema = z
  .object({
    id: z.string().min(1),
    type: z.string().min(1),
    title: z.string().optional(),
  })
  .passthrough();

export const snapshotSchema = z
  .object({
    schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),

    snapshotId: z.string().uuid(),

    deviceId: z.string().min(1).max(200),

    dashboardId: z.number().int().positive(),

    state: z.object({
      deviceName: z.string().min(1).max(100),

      capturedAt: z.string().datetime(),

      navigation: z.object({
        route: z.string().min(1),
      }),

      workflow: z.object({
        step: z
          .number()
          .int()
          .min(0)
          .max(WORKFLOW_STEPS.length - 1),
      }),

      document: z.object({
        title: z.string().max(120),
        widgets: z.array(widgetSchema),
        baseVersion: z.number().int().positive(),
        unsavedChanges: z.number().int().nonnegative(),
      }),

      ui: z.object({
        selectedWidgetId: z.string().nullable(),
        scrollPosition: z.number().nonnegative(),
      }),

      temporary: z.object({
        calculations: z.record(z.string(), z.unknown()),
        unfinishedActions: z.record(z.string(), z.unknown()),
      }),
    }),
  })
  .superRefine((snapshot, ctx) => {
    const { dashboardId, state } = snapshot;

    if (state.navigation.route !== `/editor/${dashboardId}`) {
      ctx.addIssue({
        code: "custom",
        path: ["state", "navigation", "route"],
        message: "Navigation route does not match dashboard",
      });
    }

    const selectedId = state.ui.selectedWidgetId;

    if (
      selectedId !== null &&
      !state.document.widgets.some((widget) => widget.id === selectedId)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["state", "ui", "selectedWidgetId"],
        message: "Selected widget does not exist",
      });
    }
  });
