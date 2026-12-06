// Unit test for the link filter. Run: node Test/filter.test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const fq = require('../Assets/fetchquest.js');

const base = 'http://localhost:8099/?controller=BoardViewController&action=show&project_id=1';
const q = (s) => 'http://localhost:8099/?' + s;

// [expected, label, href, attrs]
const rows = [
    // Safe: read-only pages (query-string routes)
    [true, 'board', q('controller=BoardViewController&action=show&project_id=2')],
    [true, 'task list', q('controller=TaskListController&action=show&project_id=1')],
    [true, 'task page', q('controller=TaskViewController&action=show&task_id=5&project_id=1')],
    [true, 'dashboard', q('controller=DashboardController&action=show')],
    [true, 'dashboard (user)', q('controller=DashboardController&action=show&user_id=2')],
    [true, 'project overview', q('controller=ProjectOverviewController&action=show&project_id=1')],
    [true, 'project list', q('controller=ProjectListController&action=show')],
    [true, 'activity', q('controller=ActivityController&action=project&project_id=1')],
    [true, 'search', q('controller=SearchController&action=index&search=status%3Aopen')],
    [true, 'calendar', q('controller=CalendarController&action=show&project_id=1')],
    [true, 'user page', q('controller=UserViewController&action=show&user_id=2')],
    // Safe: pretty URLs
    [true, 'pretty board', 'http://localhost:8099/board/1'],
    [true, 'pretty task', 'http://localhost:8099/task/12'],
    [true, 'pretty dashboard', 'http://localhost:8099/dashboard'],
    [true, 'pretty list', 'http://localhost:8099/list/3'],
    [true, 'pretty board search', 'http://localhost:8099/board/5/search/status%3Aopen'],
    [true, 'pretty list search', 'http://localhost:8099/list/5/search/status%3Aopen'],
    [true, 'pretty overview search', 'http://localhost:8099/project/5/overview/status%3Aopen'],
    [true, 'pretty my tasks', 'http://localhost:8099/dashboard/1/tasks'],
    [true, 'pretty profile', 'http://localhost:8099/user/show/1'],
    [false, 'pretty task create', 'http://localhost:8099/board/5/task/create/swimlane/2/column/8'],
    [false, 'pretty edit profile', 'http://localhost:8099/user/1/edit'],
    [false, 'pretty notifications', 'http://localhost:8099/user/1/notifications/web'],
    // Unsafe: changes data or shows a confirmation for something that does
    [false, 'task remove', q('controller=TaskSuppressionController&action=confirm&task_id=5&project_id=1')],
    [false, 'task close', q('controller=TaskStatusController&action=close&task_id=5&project_id=1')],
    [false, 'task open', q('controller=TaskStatusController&action=open&task_id=5&project_id=1')],
    [false, 'task duplicate', q('controller=TaskDuplicationController&action=duplicate&task_id=5&project_id=1')],
    [false, 'project disable', q('controller=ProjectStatusController&action=disable&project_id=1')],
    [false, 'project enable', q('controller=ProjectStatusController&action=enable&project_id=1')],
    [false, 'project remove', q('controller=ProjectController&action=remove&project_id=1')],
    [false, 'logout', q('controller=AuthController&action=logout')],
    [false, 'pretty logout', 'http://localhost:8099/logout'],
    [false, 'csrf token', q('controller=BoardViewController&action=show&project_id=1&csrf_token=abc123')],
    [false, 'action with csrf', q('controller=TaskStatusController&action=close&csrf_token=abc')],
    [false, 'remove subtask', q('controller=SubtaskController&action=remove&subtask_id=3&task_id=5&project_id=1')],
    [false, 'unknown controller', q('controller=SomePluginController&action=show&project_id=1')],
    [false, 'export download', q('controller=ExportController&action=tasks&project_id=1')],
    [false, 'pretty remove', 'http://localhost:8099/project/1/remove'],
    // Unsafe: other reasons
    [false, 'other origin', 'https://example.com/?controller=BoardViewController&action=show&project_id=2'],
    [false, 'other port', 'http://localhost:8097/board/5'],
    [false, 'allowed controller, deny action', q('controller=TaskViewController&action=remove&task_id=5&project_id=1')],
    [false, 'mailto', 'mailto:a@b.com'],
    [false, 'javascript url', 'javascript:void(0)'],
    [false, 'same-page anchor', base + '#top'],
    [false, 'current page', base],
    [false, 'hash only', '#'],
    [false, 'empty', ''],
    [false, 'target blank', q('controller=BoardViewController&action=show&project_id=2'), { target: '_blank' }],
    [false, 'download attr', q('controller=BoardViewController&action=show&project_id=2'), { download: '' }],
    [false, 'rel nofollow', q('controller=BoardViewController&action=show&project_id=2'), { rel: 'nofollow noopener' }],
    [false, 'modal class', q('controller=TaskViewController&action=show&task_id=5&project_id=1'), { className: 'js-modal-large' }],
    [false, 'submit class', q('controller=TaskViewController&action=show&task_id=5&project_id=1'), { className: 'btn js-submit-form' }],
    [false, 'data-href', q('controller=TaskViewController&action=show&task_id=5&project_id=1'), { hasDataHref: true }],
    [false, 'non-GET form', q('controller=BoardViewController&action=show&project_id=2'), { method: 'post' }],
    [true, 'GET form', q('controller=BoardViewController&action=show&project_id=2'), { method: 'get' }],
    [true, 'target _self', q('controller=BoardViewController&action=show&project_id=2'), { target: '_self' }],
    [false, 'plugin route with force', q('controller=BoardViewController&action=show&project_id=2&force=1')],
];

let fail = 0;
for (const [want, label, href, attrs] of rows) {
    const got = fq.isPrefetchable(href, base, attrs);
    if (got !== want) { fail++; console.log(`FAIL ${label}: expected ${want}, got ${got}  ${href}`); }
}

const nav = (c) => ({ connection: c });
const conn = [
    [true, 'no connection api', undefined],
    [true, '4g', { effectiveType: '4g' }],
    [false, 'saveData', { effectiveType: '4g', saveData: true }],
    [false, '2g', { effectiveType: '2g' }],
    [false, 'slow-2g', { effectiveType: 'slow-2g' }],
    [true, '3g', { effectiveType: '3g' }],
];
for (const [want, label, c] of conn) {
    if (fq.connectionAllows(nav(c)) !== want) { fail++; console.log(`FAIL connection ${label}`); }
}

const total = rows.length + conn.length;
console.log(fail ? `FAIL ${fail} of ${total}` : `PASS ${total} cases (${rows.length} URLs, ${conn.length} connections)`);
process.exit(fail ? 1 : 0);
