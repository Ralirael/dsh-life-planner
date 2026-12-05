const planningTools = new Set([
  'planner_overview', 'planner_calendar', 'planner_get_plan', 'planner_update_plan',
  'item_add', 'item_update', 'item_move', 'item_archive', 'item_delete', 'item_reorder',
  'task_complete', 'task_depends',
])

export const isPlanningTool = (name) => planningTools.has(name)
