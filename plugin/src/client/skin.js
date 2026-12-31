// skin.js — generated from the original single-file client; edit here, then run node build-client.mjs.
const CSS = `
.lp-page{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background-color:var(--lp-bg-color,var(--dsw-alias-bg-base));background-image:var(--lp-bg-fade,none),var(--lp-bg-overlay,none),var(--lp-bg-image,none);background-size:cover,cover,cover;background-position:center,center,center;background-repeat:no-repeat;color:var(--dsw-alias-label-primary);position:relative;}
.lp-page input[type="checkbox"],.lp-page input[type="radio"]{accent-color:var(--dsw-alias-brand-primary);}
.lp-page :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.lp-page ::placeholder{color:var(--dsw-alias-label-secondary);opacity:.85;}
.lp-head{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2);-webkit-app-region:drag;app-region:drag;}
/* Frameless hosts drag the window by this bar; controls must stay clickable. */
.lp-head button,.lp-head input,.lp-head select,.lp-head textarea,.lp-head a,.lp-head [role="button"],.lp-head .lp-dd,.lp-head .lp-select{-webkit-app-region:no-drag;app-region:no-drag;}
.lp-tabs{display:flex;gap:4px;flex:1;}
.lp-tab{border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);border-radius:8px;padding:6px 12px;font:inherit;cursor:pointer;}
.lp-tab[data-active="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary);}
.lp-body{flex:1;min-height:0;overflow:auto;padding:16px;}
.lp-cal-scroll{flex:1;min-height:0;overflow:auto;position:relative;overflow-anchor:none;overscroll-behavior:contain;}
.lp-cal-sticky{position:sticky;top:0;z-index:5;overflow:hidden;background:var(--lp-surface-bg,var(--dsw-alias-bg-base));border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r-lg,12px);margin:8px 10px 0;height:var(--lp-cal-h,420px);transition:height .2s ease;}
.lp-cal-month{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;transition:opacity .18s ease;}
.lp-cal-expand{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:6;width:26px;height:26px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-secondary);cursor:pointer;line-height:1;font-size:12px;display:inline-flex;align-items:center;justify-content:center;}
.lp-cal-expand:hover{color:var(--dsw-alias-label-primary);}
.lp-cal-week{position:absolute;left:0;right:0;top:0;height:64px;display:flex;align-items:center;gap:6px;padding:0 12px;box-sizing:border-box;transition:opacity .18s ease;}
.lp-cal-bar{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-cal-side{flex:1;display:flex;align-items:center;gap:6px;}
.lp-cal-side[data-right="true"]{justify-content:flex-end;}
.lp-iconbtn{width:28px;height:28px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;font:inherit;padding:0;line-height:1;}
.lp-iconbtn:hover{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-cal-title{font-weight:600;font-size:var(--lp-title-fs,15px);text-align:center;white-space:nowrap;}
.lp-wd{display:grid;grid-template-columns:repeat(7,1fr);color:var(--dsw-alias-label-secondary);font-size:var(--lp-cal-fs,12px);text-align:center;padding:7px 0;border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-grid{display:grid;grid-template-columns:repeat(7,1fr);grid-auto-rows:1fr;flex:1;min-height:0;}
.lp-cell{border-right:1px solid var(--dsw-alias-border-l2);border-bottom:1px solid var(--dsw-alias-border-l2);border-right-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);border-bottom-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);padding:6px 8px;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:2px;overflow:hidden;min-height:0;}
.lp-cell:nth-child(7n){border-right:none;}
.lp-cell[data-edge-left="true"]{border-left:1px solid var(--dsw-alias-border-l2);border-left-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-edge-right="true"]{border-right:1px solid var(--dsw-alias-border-l2);border-right-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-edge-top="true"]{border-top:1px solid var(--dsw-alias-border-l2);border-top-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-edge-bottom="true"]{border-bottom:1px solid var(--dsw-alias-border-l2);border-bottom-color:color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);}
.lp-cell[data-dim="true"]{border-right-color:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);border-bottom-color:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-cell[data-dim="true"] .lp-num,
.lp-cell[data-dim="true"] .lp-cell-title,
.lp-cell[data-dim="true"] .lp-count{opacity:.5;}
.lp-cell[data-selected="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);}
.lp-cell[data-selected="true"] .lp-cell-title{color:var(--dsw-alias-label-primary);}
.lp-cell[data-today="true"]{box-shadow:inset 0 0 0 2px var(--dsw-alias-brand-primary);}
.lp-cell:hover{background:var(--dsw-alias-bg-layer-1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);}
.lp-cell-top{display:flex;align-items:center;justify-content:space-between;gap:4px;flex:none;}
.lp-num{font-size:var(--lp-cal-fs,12px);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);}
.lp-count{font-size:var(--lp-cal-fs,12px);line-height:1;padding:2px 5px;border-radius:999px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);}
.lp-cell-title{flex:none;min-width:0;font-size:var(--lp-cal-fs,12px);color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;}
.lp-weekcell{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 0;border-radius:8px;border:1px solid transparent;cursor:pointer;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;}
.lp-weekcell[data-today="true"]{border-color:var(--dsw-alias-brand-primary);}
.lp-weekcell[data-selected="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent);}
.lp-weekcell span{font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);}
/* The strip's generic span rule must not repaint the count badge. */
.lp-weekcell .lp-count{font-size:var(--lp-meta-fs,11px);line-height:1;padding:2px 5px;border-radius:999px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);}
.lp-day{padding:56px 16px 28px;}
.lp-day-title{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-weight:600;font-size:var(--lp-title-fs,15px);}
.lp-day-sub{color:var(--dsw-alias-label-secondary);font-weight:400;font-size:var(--lp-fs-sm,12px);}
.lp-add{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;}
.lp-input{flex:1;min-width:140px;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;}
.lp-select{padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;}
.lp-btn{padding:8px 12px;border-radius:8px;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font:inherit;cursor:pointer;}
.lp-btn[disabled]{opacity:.5;cursor:default;}
.lp-btn-ghost{padding:6px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;}
.lp-page[data-scheme="dark"] .lp-btn{background:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);}
.lp-page[data-scheme="dark"] .lp-modal{box-shadow:0 14px 56px rgba(0,0,0,.5);}
/* The study page reuses the planning page's components; one shared scale keeps
   the two panels identical in rhythm. */
.lp-study .lp-toolbar{padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l2);margin-bottom:4px;}
.lp-study .lp-toolbar .lp-input{flex:1;min-width:140px;max-width:none;}
.lp-study .lp-head .lp-meta{font-variant-numeric:tabular-nums;}
.lp-board .lp-card[draggable],.lp-drag-handle{cursor:grab;}
.lp-board .lp-col[data-drop="inside"],.lp-study-planner [data-drop="inside"]{outline:2px solid var(--lp-accent,var(--dsw-alias-brand-primary));outline-offset:-2px;}
.lp-board .lp-card[data-drop="before"],.lp-study-subject-head[data-drop="before"]{box-shadow:0 -3px var(--lp-accent,var(--dsw-alias-brand-primary));}
.lp-board .lp-card[data-drop="after"],.lp-study-subject-head[data-drop="after"]{box-shadow:0 3px var(--lp-accent,var(--dsw-alias-brand-primary));}
.lp-study-planner,.lp-card.lp-study-section{display:grid;gap:12px;}
.lp-study-planner-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--lp-layout-gap,12px);align-items:stretch;}
.lp-study-section{align-content:start;padding:12px;min-width:0;}
.lp-study-section-head,.lp-study-subject-head,.lp-study-link{display:flex;gap:8px;align-items:center;min-width:0;}
.lp-study-section-head h3{font-size:var(--lp-title-fs,15px);margin:0;}
.lp-study-section-head>button{margin-inline-start:auto;}
.lp-row.lp-study-task{display:grid;grid-template-columns:16px minmax(0,1fr) auto;align-items:center;min-width:0;}
.lp-study-task + .lp-study-task{border-top:1px solid var(--dsw-alias-border-l2);}
.lp-study-subject-head{border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-study-task[data-status="done"]>.lp-drag-handle{cursor:default;color:var(--dsw-alias-state-success-primary);}
.lp-study-actions>.lp-mini{min-width:24px;}
.lp-study-planner .lp-row:hover .lp-actions,.lp-study-planner .lp-row:focus-within .lp-actions{opacity:1;}
.lp-study-planner .lp-empty{min-height:80px;padding:12px;}
.lp-study-task-main,.lp-study-subject-head>.lp-study-task-title,.lp-study-link>.lp-study-task-title{flex:1 1 120px;min-width:0;}
.lp-study-task-title{border:0;background:none;color:inherit;font:inherit;font-weight:600;text-align:start;cursor:pointer;padding:0;overflow-wrap:anywhere;}
.lp-study-task-title{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lp-study-task-title:hover{text-decoration:underline;}
.lp-study-task-detail{display:flex;flex-wrap:wrap;gap:4px 8px;margin-top:2px;}
.lp-study-links{margin:4px 0 0 15px;padding-left:12px;}
.lp-study-link{justify-content:space-between;}
.lp-study-link>.lp-input[type=date]{flex:0 1 160px;}
.lp-study-section summary{cursor:pointer;}
.lp-today-study-progress{margin-bottom:14px;}
.lp-today-study-head{gap:8px;flex-wrap:wrap;}
.lp-today-study-task{flex-wrap:wrap;}
.lp-today-study-task .lp-title{min-width:min(100%, 130px);}
.lp-today-study-targets{display:flex;flex-wrap:wrap;gap:4px 10px;font-variant-numeric:tabular-nums;}
.lp-today-study-done{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-label-primary));}
.lp-cal-side{min-width:0;}
.lp-cal-side>.lp-btn-ghost,.lp-cal-side>.lp-iconbtn{flex:none;}
.lp-day-title{flex-wrap:wrap;}
.lp-cal-lunar{white-space:normal;}
.lp-weather{min-width:0;}
.lp-weather-trigger{display:inline-flex;align-items:center;gap:6px;max-width:100%;min-height:30px;padding:3px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r,8px);background:var(--lp-control-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--lp-fs-sm,12px);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;}
.lp-weather-trigger:hover,.lp-weather-trigger[aria-expanded="true"]{border-color:var(--lp-accent,var(--dsw-alias-brand-primary));}
.lp-weather-icon{display:inline-grid;place-items:center;flex:none;width:1.65em;height:1.65em;font-size:16px;line-height:1;border-radius:7px;background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 12%,transparent);}
.lp-weather-compact{overflow:hidden;text-overflow:ellipsis;min-width:0;}
.lp-weather-popup{position:fixed;z-index:80;display:flex;flex-direction:column;gap:7px;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r-lg,12px);background:var(--lp-modal-bg,var(--dsw-alias-bg-base));box-shadow:0 10px 30px #0003;font-size:var(--lp-fs,13px);text-align:left;}
.lp-weather-date{font-weight:650;font-size:var(--lp-title-fs,15px);}
.lp-weather-heading{display:flex;align-items:center;gap:9px;padding:9px 0 2px;border-top:1px solid var(--dsw-alias-border-l2);}
.lp-weather-heading .lp-weather-icon{font-size:21px;}
.lp-weather-heading button{margin-inline-start:auto;white-space:nowrap;}
.lp-weather-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0;}
.lp-weather-details>div{min-width:0;padding:7px 8px;border-radius:var(--lp-r-sm,6px);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));}
.lp-weather-details dt{color:var(--dsw-alias-label-secondary);font-size:var(--lp-fs-sm,12px);}
.lp-weather-details dd{margin:1px 0 0;font-variant-numeric:tabular-nums;}
.lp-weather-advice{border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px;overflow-wrap:anywhere;}
.lp-weather-advice ul{padding-inline-start:18px;margin:5px 0 1px;}
.lp-weather-advice li+li{margin-top:4px;}
.lp-weather-advice p{margin:4px 0 0;}

.lp-page .lp-modal.lp-settings{box-sizing:border-box;width:min(850px,100%);max-height:min(88vh,830px);gap:0;padding:0;overflow:hidden;}
.lp-settings-layout{display:grid;grid-template-columns:minmax(132px,20%) minmax(0,1fr);min-height:0;}
.lp-settings-nav{display:flex;flex-direction:column;gap:4px;min-width:0;padding:12px;border-inline-end:1px solid var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);}
.lp-settings-nav-button{width:100%;border:1px solid transparent;border-radius:var(--lp-r,8px);padding:8px 9px;background:transparent;color:var(--dsw-alias-label-secondary);text-align:start;font:inherit;cursor:pointer;}
.lp-settings-nav-button:hover{color:var(--dsw-alias-label-primary);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));}
.lp-settings-nav-button[aria-current="page"]{background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 13%,transparent);border-color:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 35%,transparent);color:var(--dsw-alias-label-primary);font-weight:650;}
.lp-page .lp-settings .lp-settings-body{min-height:min(42vh,330px);max-height:none;padding:14px 16px;}
.lp-settings-sections,.lp-settings-group{display:grid;gap:10px;min-width:0;}
.lp-settings-group{padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--lp-r-lg,12px);}
.lp-settings-group .lp-form-section{margin:0;padding:0;border:0;color:var(--dsw-alias-label-primary);font:inherit;font-weight:650;}
.lp-settings-switch{display:flex;justify-content:space-between;align-items:center;gap:12px;min-width:0;}
.lp-settings-switch>div{min-width:0;}
.lp-settings-switch .lp-meta{margin-top:2px;}
.lp-settings-switch .lp-toggle{flex:none;}
.lp-settings-classification{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;}
.lp-settings-classification>.lp-field{grid-column:1 / -1;}
.lp-settings-classification .lp-swatch-panel{border-radius:var(--lp-r-sm,6px);}
.lp-settings-status{display:inline-block;border-radius:var(--lp-r-sm,6px);padding:3px 7px;color:var(--dsw-alias-label-secondary);background:var(--lp-control-bg,var(--dsw-alias-bg-layer-2));font-size:var(--lp-fs-sm,12px);}
@media (max-width:660px){
  .lp-settings-layout{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .lp-settings-nav{flex-direction:row;overflow:auto;padding:6px 8px;border-inline-end:0;border-bottom:1px solid var(--dsw-alias-border-l2);}
  .lp-settings-nav-button{width:auto;flex:none;white-space:nowrap;}
  .lp-page .lp-settings .lp-settings-body{min-height:0;padding:10px;}
  .lp-cal-bar .lp-weather-compact{display:none;}
}
.lp-study .lp-tree-row{min-height:var(--lp-row);padding:4px 8px;border-color:transparent;border-radius:var(--lp-r-sm);gap:var(--lp-gap);}
.lp-study .lp-tree-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);border-color:transparent;}
.lp-profile-panel,.lp-profile-fields{display:grid;gap:var(--lp-gap,8px);}
.lp-profile-grid{display:grid;gap:var(--lp-gap,8px);grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));}
.lp-profile-heading{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;}
.lp-profile-heading>h3,.lp-profile-heading>strong{margin:0 auto 0 0;min-width:0;overflow-wrap:anywhere;}
.lp-profile-entry{padding-block:8px;border-top:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));}
.lp-profile-text{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0;}
.lp-profile-grants{min-width:0;margin:0;padding:6px 8px;border:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));border-radius:var(--lp-r-sm,6px);}
.lp-profile-check{display:inline-flex;align-items:center;gap:5px;padding:4px;}
.lp-page .lp-study-habits{display:grid;align-content:start;gap:var(--lp-layout-gap,12px);}
.lp-study-habits .lp-study-section{padding:var(--lp-layout-gap,12px);border-radius:var(--lp-r-lg);}
.lp-study-habits :is(.lp-card-title,.lp-profile-panel>.lp-section){margin:0;font-size:var(--lp-title-fs,15px);}
.lp-study-habits .lp-profile-panel>.lp-section{padding:0;border:0;color:inherit;font-weight:600;}
.lp-study-habits .lp-meta,.lp-study-advice-action .lp-meta{white-space:normal;overflow-wrap:anywhere;}
.lp-habit-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:var(--lp-gap,8px);margin:0;}
.lp-habit-metrics>div{display:grid;align-content:start;gap:3px;padding:8px 10px;background:var(--lp-workspace-muted);border-radius:var(--lp-r-sm);}
.lp-habit-metrics dd{margin:0;font-size:var(--lp-title-fs,15px);font-weight:600;font-variant-numeric:tabular-nums;}
.lp-habit-heading,.lp-habit-summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px var(--lp-gap,8px);}
.lp-habit-heading{justify-content:space-between;}
.lp-habit-summary{font-variant-numeric:tabular-nums;}
.lp-study-habits .lp-habit-note{margin:0;line-height:1.5;text-wrap:pretty;}
.lp-study-habits .lp-habit-week{grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));margin:0;}
.lp-habit-week .lp-week-day{padding:8px;border-radius:var(--lp-r-sm);font-variant-numeric:tabular-nums;}
.lp-habit-week [aria-current="date"]{border-color:var(--lp-workspace-accent,var(--dsw-alias-brand-primary));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);}
.lp-timetable-day{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 6px;}
.lp-habit-history{display:grid;align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:var(--lp-layout-gap,12px);}
.lp-habit-list{margin:0;padding:0;list-style:none;}
.lp-habit-row{display:flex;align-items:center;min-width:0;gap:var(--lp-gap,8px);padding:6px 0;font-variant-numeric:tabular-nums;}
.lp-habit-row+.lp-habit-row{border-block-start:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));}
.lp-habit-session{flex:1;min-width:0;overflow-wrap:anywhere;}
.lp-habit-duration{white-space:nowrap;}
.lp-habit-track{flex:1;min-width:16px;background:var(--lp-workspace-muted);height:6px;border-radius:4px;}
.lp-habit-track .lp-bar{height:100%;}
.lp-study-habits .lp-empty{margin:0;min-height:0;white-space:normal;}
.lp-study-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:8px;}
/* Mistakes must never be clipped or push the panel sideways. */
.lp-mistake-grid{--lp-mistake-gap:var(--lp-layout-gap,12px);gap:var(--lp-mistake-gap);grid-template-columns:repeat(auto-fit,minmax(max(min(260px,100%),calc((100% + var(--lp-mistake-gap))/var(--lp-mistake-cols,6) - var(--lp-mistake-gap))),1fr));}
.lp-mistake-grid .lp-card{min-width:0;max-width:100%;height:var(--lp-mistake-h,auto);overflow:hidden;}
.lp-mistake-grid .lp-card-title{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;line-height:1.45;font-size:var(--lp-mistake-title-fs,15px);}
.lp-mistake-grid .lp-card-meta{white-space:normal;overflow-wrap:anywhere;}
/* Answer and reason have their own size; clamping only applies when the user
   fixes the card height, otherwise the full text stays visible. */
.lp-mistake-grid .lp-mistake-answer{font-size:var(--lp-mistake-answer-fs,13px);white-space:normal;overflow-wrap:anywhere;}
.lp-mistake-grid .lp-mistake-reason{font-size:var(--lp-mistake-reason-fs,12px);white-space:normal;overflow-wrap:anywhere;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid :is(.lp-mistake-title,.lp-mistake-answer,.lp-mistake-reason){display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid .lp-mistake-title{-webkit-line-clamp:2;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid .lp-mistake-answer{-webkit-line-clamp:3;}
html[data-lp-mistake-fixed="true"] .lp-mistake-grid .lp-mistake-reason{-webkit-line-clamp:4;}
.lp-body .lp-toolbar .lp-input{min-width:0;}
.lp-external-workspaces .lp-group{margin:0;}
.lp-external-head{flex-wrap:wrap;justify-content:space-between;padding-block:10px;}
.lp-external-head strong{font-size:var(--lp-fs,16px);color:var(--dsw-alias-label-primary);}
.lp-external-folder{justify-content:space-between;flex-wrap:wrap;gap:10px;padding-block:10px;border-bottom:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));}
.lp-external-info{display:grid;gap:3px;flex:1 1 240px;min-width:0;}
.lp-external-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-external-actions,.lp-external-path-field{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.lp-external-path-field{align-items:end;}
.lp-external-path-field .lp-field{flex:1 1 190px;min-width:0;}
.lp-external-preview{max-block-size:40vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;border:1px solid var(--lp-workspace-line,var(--dsw-alias-border-l2));border-radius:8px;font-size:var(--lp-meta-fs,12px);}
.lp-page .lp-modal textarea.lp-external-sample{display:block;box-sizing:border-box;width:100%;height:clamp(140px,40vh,430px);padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;overscroll-behavior:contain;font:normal var(--lp-meta-fs,13px)/1.65 ui-monospace,Consolas,monospace;user-select:text;}
.lp-external-sample-status:empty{display:none;}
.lp-external-sample-command{display:flex;align-items:center;flex-wrap:wrap;gap:8px;}
.lp-external-sample-command input.lp-input{flex:1 1 29em;min-width:0;max-width:100%;font:normal var(--lp-meta-fs,13px)/1.5 ui-monospace,Consolas,monospace;user-select:text;}
.lp-external-badge{margin-inline-start:6px;vertical-align:middle;white-space:nowrap;}
.lp-mistake-preview{width:min(760px,100%);max-height:80vh;overflow:auto;}
.lp-mistake-preview .lp-pre-block{margin-top:10px;}
.lp-mistake-preview .lp-pre-body{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;padding:10px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);}
.lp-mistake-preview .lp-mistake-sources{margin:4px 0 0;padding-inline-start:28px;}
.lp-bar{display:block;height:8px;min-width:2px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);}
.lp-dd{position:relative;display:flex;min-width:0;width:100%;}
.lp-dd-btn{width:100%;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;cursor:pointer;}
.lp-dd-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-dd-caret{color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);}
.lp-dd-menu{position:fixed;box-sizing:border-box;z-index:70;max-height:240px;overflow:auto;padding:6px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);box-shadow:0 12px 32px rgba(0,0,0,.28);display:flex;flex-direction:column;gap:2px;}
.lp-dd-item{flex:0 0 auto;padding:7px 10px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--lp-fs,13px);line-height:1.4;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-dd-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-dd-item[data-active="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);}
/* aria-selected marks the chosen option when the keyboard highlight is elsewhere. */
.lp-dd-item[aria-selected="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);}
.lp-toolbar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l2);flex-wrap:wrap;}
.lp-chip{padding:4px 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--lp-tag-fs,12px);cursor:pointer;}
.lp-chip[data-active="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary);}
.lp-search{padding:6px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;min-width:150px;}
.lp-node{position:relative;}
.lp-row{display:flex;align-items:center;gap:6px;padding:7px 8px;border-radius:6px;position:relative;}
.lp-row:hover{background:var(--dsw-alias-bg-layer-1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.lp-row[data-selected="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary);}
.lp-row[data-context="true"]{opacity:.72;}
.lp-row[data-done="true"] .lp-title{opacity:.55;text-decoration:line-through;}
.lp-row[data-drop="before"]{box-shadow:inset 0 2px 0 var(--dsw-alias-brand-primary);}
.lp-row[data-drop="after"]{box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary);}
.lp-row[data-drop="inside"]{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary);}
.lp-row[data-dragging="true"]{opacity:.45;}
.lp-ico{width:16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);flex:none;}
/* Hierarchy is already visible as indentation; colour is reserved for task types. */
.lp-children{margin-left:18px;border-left:1px solid var(--dsw-alias-border-l2);}
.lp-actions{display:flex;gap:2px;opacity:0;transition:opacity .12s;flex:none;}
.lp-row:hover .lp-actions{opacity:1;}
.lp-mini{width:22px;height:22px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;padding:0;}
.lp-mini:hover{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-primary);}
.lp-inline{flex:1;min-width:0;padding:4px 8px;border-radius:6px;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;}
.lp-progress{font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);white-space:nowrap;flex:none;}
.lp-fill{flex:1;min-width:8px;align-self:stretch;}
.lp-caret{width:18px;height:18px;border:none;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;padding:0;flex:none;}
.lp-caret[data-empty="true"]{cursor:default;opacity:0;}
.lp-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:default;}
.lp-meta{color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);white-space:nowrap;}
.lp-meta[data-overdue="true"]{color:var(--dsw-alias-state-error-primary);}
.lp-badge{font-size:var(--lp-meta-fs,11px);padding:1px 6px;border-radius:999px;border:1px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);white-space:nowrap;}
.lp-menu{position:fixed;box-sizing:border-box;z-index:70;overflow:auto;padding:4px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);box-shadow:0 6px 24px rgba(0,0,0,.18);}
.lp-menu button{display:block;width:100%;text-align:left;padding:6px 10px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;}
.lp-menu button:hover,.lp-menu button[data-active="true"]{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);}
.lp-tree-row{position:relative;display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;border:1px solid transparent;}
.lp-tree-row:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2);}
.lp-tree-row[data-done="true"] .lp-title{opacity:.5;text-decoration:line-through;}
.lp-tree-row[data-overdue="true"] .lp-title{color:var(--dsw-alias-state-error-primary);}
.lp-field{display:flex;flex-direction:column;gap:4px;}
.lp-field label{font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);}
.lp-row2{display:flex;gap:12px;}
.lp-row2 > *{flex:1;min-width:0;}
.lp-deps{max-height:160px;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px;}
.lp-deps label{display:flex;align-items:center;gap:8px;font-size:var(--lp-fs,13px);color:var(--dsw-alias-label-primary);}
.lp-form-section{display:flex;align-items:center;gap:10px;font-size:var(--lp-meta-fs,11px);color:var(--dsw-alias-label-secondary);margin:10px 0 0;}
.lp-settings-body{display:flex;flex-direction:column;gap:8px;max-height:min(70vh,620px);overflow-y:auto;overflow-x:hidden;padding:2px 4px 2px 2px;}
/* Settings never scrolls sideways: rows reflow instead. */
.lp-page .lp-settings .lp-settings-body{width:100%;box-sizing:border-box;}
.lp-page .lp-settings .lp-row2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:10px;align-items:start;}
/* Compact field groups: as many columns as the width allows. */
.lp-page .lp-settings .lp-setting-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:10px 14px;align-items:start;}
.lp-page .lp-settings .lp-setting-grid .lp-field{min-width:0;}
.lp-page .lp-settings .lp-field{min-width:0;}
.lp-page .lp-settings .lp-field label{white-space:normal;overflow-wrap:anywhere;}
.lp-page .lp-settings .lp-toolbar{flex-wrap:wrap;padding:0;border:0;}
.lp-page .lp-settings .lp-input,
.lp-page .lp-settings .lp-select,
.lp-page .lp-settings .lp-search{min-width:0;max-width:100%;width:100%;flex:0 0 auto;box-sizing:border-box;}
/* Only a horizontal row lets an input share space with its neighbours. */
.lp-page .lp-settings .lp-toolbar .lp-input,
.lp-page .lp-settings .lp-toolbar .lp-select,
.lp-page .lp-settings .lp-toolbar .lp-search{flex:1 1 140px;width:auto;}
.lp-page .lp-settings input[type="range"]{flex:1 1 120px;width:auto;}
.lp-page .lp-settings .lp-btn,
.lp-page .lp-settings .lp-btn-ghost{flex:none;white-space:nowrap;}
.lp-page .lp-settings .lp-taglist{flex-wrap:wrap;}
.lp-page .lp-settings .lp-meta{white-space:normal;overflow-wrap:anywhere;}
.lp-page .lp-settings .lp-section{white-space:normal;overflow-wrap:anywhere;}
.lp-page .lp-settings .lp-week{grid-template-columns:repeat(auto-fit,minmax(72px,1fr));}
/* Study panels follow the same surface rule so a background shows through. */
.lp-page .lp-study .lp-input,
.lp-page .lp-study .lp-select,
.lp-page .lp-study .lp-search{background:var(--lp-control-bg,var(--lp-surface-bg,var(--dsw-alias-bg-layer-1))) !important;backdrop-filter:blur(6px);}
/* Planning controls follow the same rule so one background looks consistent. */
.lp-page:not(.lp-study) .lp-input,
.lp-page:not(.lp-study) .lp-select,
.lp-page:not(.lp-study) .lp-search,
.lp-page:not(.lp-study) .lp-dd-btn{background:var(--lp-control-bg,var(--lp-surface-bg,var(--dsw-alias-bg-layer-1))) !important;backdrop-filter:blur(6px);}
.lp-page .lp-study .lp-dd-btn{background:var(--lp-control-bg,var(--lp-surface-bg,var(--dsw-alias-bg-layer-1))) !important;backdrop-filter:blur(6px);}
.lp-page .lp-study .lp-card{background:var(--lp-surface-bg,var(--dsw-alias-bg-layer-1));}
.lp-week{display:grid;grid-template-columns:repeat(7,minmax(64px,1fr));gap:6px;margin:6px 0;}
.lp-week-day{display:flex;flex-direction:column;gap:4px;padding:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--lp-r-sm,#6px);}
.lp-week-day .lp-input{width:100%;min-width:0;}
.lp-week-day .lp-week-value{font-size:var(--lp-task-fs,13px);color:var(--dsw-alias-label-primary);}
.lp-form-section::after{content:'';flex:1;height:1px;background:var(--dsw-alias-border-l2);}
.lp-plan{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--lp-surface-bg,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);font:inherit;line-height:1.6;resize:vertical;}
.lp-empty{color:var(--dsw-alias-label-secondary);padding:24px 0;text-align:center;}
.lp-section{color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);margin:12px 0 4px;padding:0 0 6px;border-top:none;border-bottom:1px solid var(--dsw-alias-border-l2);font-weight:500;}
.lp-page .lp-tree-row[data-selected="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary);}
.lp-longterm{margin-top:26px;}
.lp-err{color:var(--dsw-alias-state-error-primary);font-size:var(--lp-fs-sm,12px);margin:8px 0;}
.lp-feedback{color:var(--dsw-alias-brand-primary);margin:8px 0;font-size:var(--lp-fs-sm,12px);}
.lp-notices{position:absolute;right:16px;top:64px;z-index:30;display:flex;flex-direction:column;gap:6px;max-width:min(340px,calc(100% - 32px));}
.lp-notice{display:flex;align-items:center;gap:4px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:var(--lp-fs,13px);}
.lp-notice-dismiss{flex:1;min-width:0;padding:9px 11px;border:0;border-radius:inherit;background:transparent;color:inherit;font:inherit;text-align:start;cursor:pointer;overflow-wrap:anywhere;}
.lp-notice-dismiss:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-notice-undo{flex:none;margin-inline-end:6px;}
.lp-notice-title,.lp-notice-body{display:block;font-size:var(--lp-fs-sm,12px);}
.lp-notice-title{font-weight:600;}
.lp-notice-body{margin-block-start:2px;color:var(--dsw-alias-label-secondary);}
.lp-archive-content{padding:8px 12px 28px;}
.lp-archive-trash{margin-block-start:16px;padding:12px;min-width:0;}
.lp-trash-heading,.lp-trash-row{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 10px;}
.lp-trash-heading h2{margin:0 auto 0 0;font-size:var(--lp-title-fs,15px);}
.lp-trash-heading .lp-meta{white-space:normal;}
.lp-trash-list{list-style:none;margin:8px 0 0;padding:0;}
.lp-trash-row{padding-block:6px;border-top:1px solid var(--dsw-alias-border-l2);}
.lp-trash-title{flex:1 1 140px;min-width:0;overflow-wrap:anywhere;}
.lp-archive-trash .lp-empty{min-height:0;margin-block:6px;}
.lp-prio{width:3px;align-self:stretch;min-height:14px;border-radius:2px;flex:none;opacity:.9;}
.lp-tag{font-size:var(--lp-tag-fs,12px);padding:0 6px;border-radius:6px;white-space:nowrap;flex:none;}
.lp-taglist{display:flex;flex-wrap:wrap;gap:6px;}
.lp-type{font-size:var(--lp-type-fs,11px);line-height:1.5;padding:0 6px;border-radius:6px;border:1px solid currentColor;opacity:.9;white-space:nowrap;flex:none;}
.lp-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px var(--lp-pad);border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-filters .lp-dd{width:150px;flex:none;}
.lp-group{margin-top:6px;}
.lp-group-toggle{cursor:pointer;user-select:none;}
.lp-group-add{margin-left:auto;width:22px;height:22px;padding:0;font-size:14px;line-height:1;display:inline-flex;align-items:center;justify-content:center;opacity:.65;}
.lp-group-toggle:hover .lp-group-add{opacity:1;}
.lp-caret{display:inline-block;width:12px;text-align:center;font-size:10px;transition:transform .15s ease;}
.lp-caret[data-open="false"]{transform:rotate(-90deg);}
.lp-group-head{display:flex;align-items:center;gap:6px;font-size:var(--lp-type-fs,11px);color:var(--dsw-alias-label-secondary);padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l2);}
.lp-group-dot{width:9px;height:9px;border-radius:50%;flex:none;}
.lp-swatch-panel{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;}
.lp-swatch{width:18px;height:18px;border-radius:5px;border:1px solid var(--dsw-alias-border-l2);cursor:pointer;padding:0;}
.lp-swatch[data-active="true"]{outline:2px solid var(--dsw-alias-label-primary);outline-offset:1px;}
.lp-cell[data-priority="low"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-low) 12%,transparent);}
.lp-cell[data-priority="medium"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-medium) 12%,transparent);}
.lp-cell[data-priority="high"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-high) 12%,transparent);}
.lp-cell[data-priority="highest"]:not([data-selected="true"]){background:color-mix(in srgb,var(--lp-tone-highest) 14%,transparent);}
.lp-modal.lp-confirm-modal{box-sizing:border-box;width:min(380px,100%);}
.lp-pop-list{font-size:var(--lp-fs-sm,12px);color:var(--dsw-alias-label-secondary);max-height:180px;overflow:auto;display:flex;flex-direction:column;gap:2px;}
.lp-pop-actions{display:flex;justify-content:flex-end;gap:6px;}
.lp-card{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px;background:var(--lp-surface-bg,var(--dsw-alias-bg-layer-1));cursor:pointer;display:flex;flex-direction:column;gap:4px;align-items:flex-start;}
.lp-card:hover{border-color:var(--dsw-alias-brand-primary);}
.lp-card[data-done="true"]{opacity:.6;}
.lp-card-title{font-size:var(--lp-task-fs,13px);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lp-card-meta{display:flex;gap:8px;align-items:center;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,11px);}
.lp-card-prio{font-variant-numeric:tabular-nums;font-weight:600;min-width:22px;flex:none;}
.lp-switch{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--lp-meta-fs,11px);cursor:pointer;white-space:nowrap;}
.lp-switch:hover{background:var(--dsw-alias-bg-layer-2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);}
.lp-switch[data-on="true"]{color:var(--dsw-alias-brand-primary);}
.lp-switch-track{position:relative;display:inline-block;width:28px;height:16px;border-radius:999px;background:var(--dsw-alias-state-idle-primary);transition:background .15s ease;}
.lp-switch-knob{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-bg-base);transition:transform .15s ease;}
.lp-switch[data-on="true"] .lp-switch-track{background:var(--dsw-alias-brand-primary);}
.lp-switch[data-on="true"] .lp-switch-knob{transform:translateX(12px);}
.lp-switch-state{min-width:1em;line-height:1;}
/* The label keeps the switch's own 11px scale so the header control never grows. */
.lp-switch-label{font-size:var(--lp-meta-fs,11px);white-space:nowrap;}
/* Per-area font tokens: each block of the calendar page follows its own setting. */
.lp-tab{font-size:var(--lp-tab-fs,13px);}
.lp-cal-title{font-size:var(--lp-title-fs,15px);}
.lp-cal-sticky,.lp-cell,.lp-weekcell{font-size:var(--lp-cal-fs,12px);}
.lp-tree-row,.lp-row,.lp-card,.lp-plan{font-size:var(--lp-task-fs,13px);}
.lp-type{font-size:var(--lp-type-fs,11px);}
.lp-tag,.lp-chip{font-size:var(--lp-tag-fs,12px);}
.lp-meta{font-size:var(--lp-meta-fs,11px);}
.lp-chip{height:var(--lp-tag-h,22px);display:inline-flex;align-items:center;}
/* Default boolean control: oval slider, right aligned in its row. */
.lp-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;}
/* A switch that follows its label on the same line. */
.lp-switch-inline{display:inline-flex;align-items:center;gap:8px;}
.lp-switch-inline label{white-space:nowrap;}
.lp-toggle{flex:none;display:inline-flex;align-items:center;justify-content:flex-end;padding:0;border:0;background:transparent;cursor:pointer;}
/* Off state needs a visible groove: a plain layer colour disappears on dark pages. */
.lp-toggle-track{position:relative;width:42px;height:24px;border-radius:999px;background:color-mix(in srgb, var(--dsw-alias-label-primary) 30%, transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-label-primary) 45%, transparent);transition:background .18s ease,box-shadow .18s ease;}
.lp-toggle-knob{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.22);transition:transform .18s ease;}
.lp-toggle[data-on="true"] .lp-toggle-track{background:var(--dsw-alias-brand-primary);box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-brand-primary) 70%, #000);}
.lp-toggle[data-on="true"] .lp-toggle-knob{transform:translateX(18px);}
.lp-toggle:hover .lp-toggle-track{box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-label-primary) 65%, transparent);}
.lp-toggle[disabled]{opacity:.5;cursor:default;}
/* --- polish pass: one type/spacing scale, consistent controls --- */
.lp-page{--lp-tone-low:#60a5fa;--lp-tone-medium:#34d399;--lp-tone-high:#fbbf24;--lp-tone-highest:#f87171;--lp-fs-sm:12px;--lp-fs:13px;--lp-fs-lg:15px;--lp-h:28px;--lp-r-sm:6px;--lp-r:8px;--lp-r-lg:12px;--lp-gap:8px;--lp-pad:14px;--lp-row:30px;--lp-cal-fs:12px;--lp-task-fs:13px;--lp-tag-fs:12px;--lp-title-fs:15px;--lp-type-fs:11px;--lp-meta-fs:11px;--lp-tab-fs:13px;--lp-tag-h:22px;--lp-cal-h:420px;background-image:var(--lp-bg-fade,none),var(--lp-bg-overlay,none),var(--lp-bg-image,none);background-size:cover,cover,var(--lp-bg-size,cover);background-position:center,center,var(--lp-bg-pos,center);background-repeat:no-repeat;font-size:var(--lp-fs,13px);line-height:1.5;}
.lp-page .lp-head{padding:10px var(--lp-pad);gap:10px;flex-wrap:nowrap;}
.lp-page .lp-tabs{gap:2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-border-l2) transparent;min-width:0;align-items:center;padding-block:2px;}
.lp-page .lp-tabs::-webkit-scrollbar{height:6px;}
.lp-page .lp-tabs::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:999px;}
.lp-page .lp-tabs::-webkit-scrollbar-track{background:transparent;}
/* The settings dialog keeps a fixed 13px tab size and wraps instead of scrolling:
   settings tabs must not follow the panel's --lp-tab-fs, so 13px stays literal. */
.lp-page .lp-modal .lp-tabs{flex-wrap:wrap;overflow:visible;gap:6px;padding-block:0;}
.lp-page .lp-modal .lp-tab{height:auto;min-height:28px;font-size:13px;padding:6px 12px;line-height:1.25;}
.lp-page .lp-tab{flex:none;white-space:nowrap;}
.lp-page .lp-head > .lp-btn-ghost{flex:none;}
.lp-page .lp-tab{height:auto;min-height:calc(var(--lp-tab-fs,13px) + 16px);padding:4px 12px;border-radius:var(--lp-r);font-size:var(--lp-tab-fs,13px);line-height:1.3;display:inline-flex;align-items:center;justify-content:center;transition:background .12s ease,color .12s ease,border-color .12s ease;}
.lp-page .lp-body{padding:var(--lp-pad);}
.lp-page .lp-btn,.lp-page .lp-btn-ghost,.lp-page .lp-input,.lp-page .lp-select,.lp-page .lp-search,.lp-page .lp-dd-btn{box-sizing:border-box;font-size:var(--lp-fs);line-height:1.25;transition:background .12s ease,border-color .12s ease,color .12s ease;}
.lp-page .lp-btn,.lp-page .lp-btn-ghost{display:inline-flex;align-items:center;justify-content:center;height:var(--lp-h);padding:0 12px;border-radius:var(--lp-r);white-space:nowrap;}
.lp-page .lp-input,.lp-page .lp-select,.lp-page .lp-search{min-height:var(--lp-h);padding:5px 10px;border-radius:var(--lp-r);}
.lp-page .lp-dd-btn{min-height:var(--lp-h);padding:5px 10px;border-radius:var(--lp-r);}
.lp-page .lp-search{min-width:180px;}
.lp-page .lp-toolbar{gap:var(--lp-gap);padding:8px var(--lp-pad);}
.lp-page .lp-chip{height:var(--lp-tag-h,22px);padding:0 10px;line-height:1;font-size:var(--lp-tag-fs,12px);transition:background .12s ease,border-color .12s ease,color .12s ease;}
.lp-page .lp-row .lp-title,.lp-page .lp-tree-row .lp-title{font-size:var(--lp-task-fs,13px);}
.lp-page .lp-cal-scroll{font-size:var(--lp-cal-fs,12px);}
.lp-page .lp-badge{font-size:var(--lp-meta-fs,11px);}
.lp-page .lp-row,.lp-page .lp-tree-row{min-height:var(--lp-row);padding:4px 8px;gap:var(--lp-gap);border-radius:var(--lp-r-sm);transition:background .12s ease;}
.lp-page .lp-actions:focus-within{opacity:1;}
.lp-page .lp-ico{font-size:var(--lp-fs);}
.lp-page .lp-meta{font-size:var(--lp-meta-fs,11px);}
.lp-page .lp-empty{display:flex;align-items:center;justify-content:center;min-height:180px;padding:24px;font-size:var(--lp-fs);}
.lp-page .lp-section{margin:12px 0 4px;padding:0 0 6px;font-size:var(--lp-meta-fs,11px);}
.lp-page .lp-card{padding:10px;border-radius:var(--lp-r);gap:6px;transition:border-color .12s ease;}
.lp-page .lp-notices{top:56px;gap:8px;}
.lp-page .lp-notice{border-radius:var(--lp-r);}
.lp-page .lp-menu{padding:5px;border-radius:var(--lp-r-lg);}
.lp-page .lp-menu button{padding:6px 10px;border-radius:var(--lp-r-sm);font-size:var(--lp-fs);}
.lp-page .lp-dd-menu{padding:5px;border-radius:var(--lp-r-lg);}
.lp-page .lp-cal-bar{padding:10px var(--lp-pad);}
.lp-page *::-webkit-scrollbar{width:10px;height:10px;}
.lp-page *::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);border-radius:999px;border:3px solid transparent;background-clip:padding-box;}
.lp-page *::-webkit-scrollbar-track{background:transparent;}
.lp-page .lp-tab[data-active="true"]{background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 18%,transparent);color:var(--dsw-alias-label-primary);border-color:var(--lp-accent,var(--dsw-alias-brand-primary));} 
.lp-page .lp-row[data-done="true"] .lp-ico,.lp-page .lp-tree-row[data-done="true"] .lp-ico{color:var(--dsw-alias-state-success-primary);}
.lp-page .lp-row[data-done="true"] .lp-prio{opacity:.35;}
.lp-page{font-family:var(--lp-font-family,inherit);}
.lp-page .lp-head{padding-inline:var(--lp-content-pad,16px);}
.lp-page .lp-body{padding:var(--lp-content-pad,16px);}
.lp-page .lp-week-day{font-size:var(--lp-cal-fs,13px);}
.lp-page .lp-btn{color:var(--lp-accent-ink,var(--dsw-alias-bg-base));}
.lp-page .lp-cell-title{line-height:1.25;}
.lp-cal-scroll[data-layout="split"]{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(270px,1fr);gap:var(--lp-layout-gap,12px);align-items:start;align-content:start;padding:var(--lp-content-pad,16px);box-sizing:border-box;}
.lp-cal-scroll[data-layout="split"] .lp-cal-sticky{position:relative;top:auto;margin:0;min-width:0;}
.lp-cal-scroll[data-layout="split"] .lp-cal-title{order:-1;margin-inline-end:auto;}
.lp-cal-scroll[data-layout="split"] .lp-cal-bar{flex-wrap:wrap;row-gap:4px;}
.lp-cal-scroll[data-layout="split"] .lp-cal-side{flex:0 0 auto;}
.lp-cal-scroll[data-layout="split"] .lp-day{min-width:0;padding:var(--lp-content-pad,16px);border:1px solid var(--lp-clawd-outline,var(--dsw-alias-border-l2));border-radius:var(--lp-r-lg);background:var(--lp-clawd-card,var(--lp-surface-bg));}
.lp-cal-scroll[data-layout="split"] .lp-day-title{flex-wrap:wrap;}
.lp-cal-scroll[data-layout="split"] .lp-cal-lunar{flex-basis:100%;}
.lp-cal-scroll[data-layout="split"] .lp-add{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;}
.lp-cal-scroll[data-layout="split"] .lp-add .lp-input{min-width:0;}
.lp-cal-scroll[data-layout="split"] .lp-empty,
.lp-page .lp-study-today-primary .lp-empty{min-height:104px;padding:16px;border-radius:var(--lp-r);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
.lp-page .lp-study-today{container-type:inline-size;display:grid;align-content:start;gap:var(--lp-layout-gap,12px);}
.lp-study-today-head{display:flex;justify-content:space-between;align-items:center;gap:var(--lp-layout-gap,12px);}
.lp-study-today-head h2{margin:0;font-size:var(--lp-title-fs,24px);}
.lp-study-today-head small{margin-inline-start:.4em;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,14px);font-weight:400;}
.lp-study-today-grid,.lp-study-today-review{display:grid;min-width:0;gap:var(--lp-layout-gap,12px);}
.lp-study-today-grid{grid-template-columns:minmax(0,1fr);align-items:stretch;}
@container (min-width: 740px){
  .lp-study-today-grid{grid-template-columns:var(--lp-study-today-cols,minmax(0,1fr));}
}
.lp-page .lp-study-today .lp-card,.lp-page .lp-study-planner .lp-card{padding:var(--lp-layout-gap,12px);border-radius:var(--lp-r-lg);}
.lp-page .lp-study-today .lp-card-title,.lp-study-today-card-title strong,.lp-study-advice strong{font-size:var(--lp-title-fs,15px);}
.lp-study-today-card-title{display:flex;justify-content:space-between;align-items:baseline;gap:8px;}
.lp-study-advice summary{cursor:pointer;}
.lp-study-advice summary .lp-meta{margin-inline-start:.8em;}
.lp-advice-excerpt{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:var(--lp-meta-fs,14px);}
.lp-study-advice details[open] .lp-advice-excerpt{display:none;}
.lp-study-advice-action{display:flex;flex-wrap:wrap;align-items:center;gap:var(--lp-gap,8px);margin-block-start:8px;}
.lp-advice-copy{margin-block-start:8px;overflow-wrap:anywhere;line-height:1.65;}
.lp-advice-copy :is(p,li){white-space:pre-wrap;}
.lp-advice-copy :is(p,ul,ol,blockquote,pre,h3,h4,h5,h6){margin:0 0 8px;}
.lp-advice-copy > :last-child,.lp-advice-copy li > :last-child{margin-block-end:0;}
.lp-advice-copy :is(ul,ol){padding-inline-start:1.5em;}
.lp-advice-copy li+li{margin-block-start:4px;}
.lp-advice-copy blockquote{margin-inline:0;padding-inline-start:12px;border-inline-start:2px solid var(--lp-workspace-line);}
.lp-advice-copy :is(code,pre){background:var(--lp-workspace-muted);border-radius:var(--lp-r-sm);}
.lp-advice-copy code{padding-inline:.25em;}
.lp-advice-copy pre{padding:8px 10px;white-space:pre-wrap;}
.lp-advice-copy pre code{padding:0;}
.lp-advice-copy a{color:var(--lp-workspace-accent);text-decoration:underline;}
.lp-advice-copy hr{border:0;border-block-start:1px solid var(--lp-workspace-line);margin:10px 0;}
.lp-page .lp-study-planner{container-type:inline-size;gap:var(--lp-layout-gap,12px);align-content:start;}
.lp-study-create-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;}
@container (min-width: 700px){
  .lp-study-planner-grid{grid-template-columns:var(--lp-study-plan-cols,repeat(2,minmax(0,1fr)));}
}
.lp-page .lp-study-planner .lp-empty{min-height:96px;margin:0;}
.lp-study-section-head{min-height:var(--lp-row);flex-wrap:wrap;}
.lp-study-section-head h3{overflow-wrap:anywhere;}
.lp-study-section-count{display:inline-grid;place-items:center;min-width:1.9em;padding:2px 5px;border-radius:var(--lp-r-sm);background:color-mix(in srgb,var(--lp-accent,var(--dsw-alias-brand-primary)) 9%,transparent);color:var(--dsw-alias-label-secondary);font:500 var(--lp-meta-fs,13px)/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;}
.lp-study-lane-meta{min-height:1lh;}
.lp-study-branch{margin-block:4px;}
.lp-study-branch-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;}
.lp-study-branch-toggle{display:flex;align-items:center;gap:8px;min-width:0;text-align:left;}
.lp-study-branch-toggle .lp-title{overflow-wrap:anywhere;white-space:normal;}
.lp-study-branch-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:4px 6px;}
.lp-study-branch-head .lp-study-branch-actions{opacity:0;}
.lp-study-branch-head:hover .lp-study-branch-actions,.lp-study-branch-head:focus-within .lp-study-branch-actions{opacity:1;}
@media(hover:none){.lp-study-branch-head .lp-study-branch-actions{opacity:1;}}
.lp-study-branch-children{margin-inline-start:14px;}
.lp-study-lane-spacer{display:none;}
@container (min-width: 700px){
  .lp-study-lane-spacer{display:var(--lp-study-plan-spacer,block);}
}
.lp-settings-color{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;}
.lp-settings-color .lp-input{width:100%;min-width:0;padding:4px;height:34px;}
.lp-settings-preview{position:absolute;z-index:39;inset:auto 20px 20px auto;padding:6px;border-radius:var(--lp-r);background:var(--lp-modal-bg,var(--dsw-alias-bg-base));box-shadow:0 4px 18px #0003;}
.lp-settings-background+.lp-settings-background{border-top:1px solid var(--dsw-alias-border-l2);padding-top:12px;}
.lp-settings-group .lp-field>span:first-child{display:block;min-height:1lh;}
.lp-settings-group .lp-field>.lp-input,.lp-settings-group .lp-field>.lp-select{min-width:0;width:100%;}
.lp-conversations-page>p:first-child{margin-block:0 14px;}
.lp-conversations-list{display:grid;gap:12px;}
.lp-conversations-heading,.lp-conversations-rename,.lp-conversations-scopes{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;}
.lp-conversations-scopes{border:0;padding:8px 0 0;margin:0;}
.lp-conversations-scopes label{display:inline-flex;align-items:center;gap:5px;}
@media (prefers-reduced-motion: reduce){.lp-page *{transition:none !important;}}
`;

// The stylesheet must exist for every panel, not only while the planning
// panel happens to be mounted, so it is attached to the document once.
if (typeof document !== 'undefined' && !document.getElementById('life-planner-styles')) {
  const sheet = document.createElement('style');
  sheet.id = 'life-planner-styles';
  sheet.textContent = CSS;
  document.head.appendChild(sheet);
}
