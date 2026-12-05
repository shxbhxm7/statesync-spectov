import { createId } from "../utils/createId.js";
export const initialState = {
  dashboardId: null,
  title: "",
  step: 0,
  widgets: [],
  selectedWidgetId: null,
  scrollPosition: 0,
  unsavedChanges: 0,
  baseVersion: 1,
  calculations: {},
  unfinishedActions: {},
};

export function stateReducer(state, action) {
  switch (action.type) {
    case "LOAD_DASHBOARD":
      return {
        ...initialState,
        dashboardId: action.payload.id,
        title: action.payload.title,
        widgets: action.payload.widgets || [],
        baseVersion: action.payload.version,
      };

    case "SET_TITLE":
      if (state.title === action.payload) {
        return state;
      }

      return {
        ...state,
        title: action.payload,
        unsavedChanges: state.unsavedChanges + 1,
      };

    case "SET_STEP":
      if (
        !Number.isInteger(action.payload) ||
        action.payload < 0 ||
        action.payload > 3
      ) {
        return state;
      }

      return {
        ...state,
        step: action.payload,
      };

    case "ADD_WIDGET":
      return {
        ...state,
        widgets: [...state.widgets, action.payload],
        selectedWidgetId: action.payload.id,
        unsavedChanges: state.unsavedChanges + 1,
      };

    case "REMOVE_WIDGET":
      if (!state.widgets.some((widget) => widget.id === action.payload)) {
        return state;
      }

      return {
        ...state,
        widgets: state.widgets.filter((widget) => widget.id !== action.payload),
        selectedWidgetId:
          state.selectedWidgetId === action.payload
            ? null
            : state.selectedWidgetId,
        unsavedChanges: state.unsavedChanges + 1,
      };

    case "UPDATE_WIDGET":
      if (!state.widgets.some((widget) => widget.id === action.payload.id)) {
        return state;
      }

      return {
        ...state,
        widgets: state.widgets.map((widget) =>
          widget.id === action.payload.id
            ? {
                ...widget,
                ...action.payload.changes,
                id: widget.id,
              }
            : widget,
        ),
        unsavedChanges: state.unsavedChanges + 1,
      };

    case "SELECT_WIDGET":
      if (
        action.payload !== null &&
        !state.widgets.some((widget) => widget.id === action.payload)
      ) {
        return state;
      }

      return {
        ...state,
        selectedWidgetId: action.payload,
      };

    case "SET_SCROLL": {
      const scrollPosition = Math.max(0, Number(action.payload) || 0);

      if (state.scrollPosition === scrollPosition) {
        return state;
      }

      return {
        ...state,
        scrollPosition,
      };
    }

    case "SET_CALCULATIONS":
      return { ...state, calculations: action.payload };

    case "SET_WIDGET_DRAFT":
      return { ...state, unfinishedActions: { ...state.unfinishedActions, widgetDraft: action.payload } };

    case "APPLY_WIDGET_DRAFT": {
      const draft = state.unfinishedActions.widgetDraft;
      if (!draft || typeof draft.title !== "string" || !state.widgets.some(w => w.id === draft.widgetId)) return state;
      const { widgetDraft: _draft, ...remaining } = state.unfinishedActions;
      return { ...state, unfinishedActions: remaining, widgets: state.widgets.map(w => w.id === draft.widgetId ? { ...w, title: draft.title } : w), unsavedChanges: state.unsavedChanges + 1 };
    }

    case "MARK_SAVED":
      return {
        ...state,
        baseVersion: action.payload.version,
        unsavedChanges: 0,
      };

    case "RESTORE_STATE":
      return {
        ...initialState,
        ...action.payload,
      };

    case "RESET_STATE":
      return {
        ...initialState,
      };

    default:
      return state;
  }
}

export function createWidget(type, title) {
  return {
    id: createId(),
    type,
    title,
  };
}

export function captureState(state) {
  return {
    dashboardId: state.dashboardId,
    title: state.title,
    step: state.step,
    widgets: state.widgets,
    selectedWidgetId: state.selectedWidgetId,
    scrollPosition: state.scrollPosition,
    unsavedChanges: state.unsavedChanges,
    baseVersion: state.baseVersion,
    calculations: state.calculations ?? {},
    unfinishedActions: state.unfinishedActions ?? {},
  };
}
