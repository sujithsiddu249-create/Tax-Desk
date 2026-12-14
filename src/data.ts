import type { ActivityEvent, Customer, DemoData, TaxApplication, Task } from './types';

export const STORAGE_KEY = 'taxdesk-clean-demo-v1';
export const SESSION_KEY = 'taxdesk-clean-session-v1';
export function readLocalValue(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
export function writeLocalValue(key: string, value: string): boolean {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}
export function removeLocalValue(key: string): void {
  try { window.localStorage.removeItem(key); } catch { /* The demo can still run without persistent storage. */ }
}
export function loadReadNotifications(): string[] {
  try {
    const value: unknown = JSON.parse(readLocalValue('taxdesk-clean-notifications-v1') || '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch { return []; }
}
export const DEFAULT_STATUSES = ['New','Information requested','Documents received','In preparation','In review','Completed','On hold','Cancelled'];
export const DEFAULT_STAFF = ['Jamie Lee','Taylor Reed','Casey Rivera','Jordan Kim'];
export const DEMO_USERS = [
  { id:'admin-alex', name:'Alex Morgan', role:'Admin' as const, title:'Workspace administrator', email:'alex.admin@example.test', enabled:true, permissions:{modules:['Dashboard','Applications','Customers','Tasks','Settings','Trash','Previous Customers'],actions:['view','create','edit','delete','export','manage']} },
  ...DEFAULT_STAFF.map((name,index)=>({ id:`staff-${index+1}`, name, role:'Staff' as const, title:'Tax preparation staff', email:`staff${index+1}@example.test`, enabled:true, permissions:{modules:['Dashboard','Applications','Customers','Tasks'],actions:['view','create','edit']} })),
];
export const DEFAULT_CHARTS = [
  { id:'trend' as const,title:'Applications over time',metric:'applications' as const,type:'line' as const,filter:'all' as const },
  { id:'status' as const,title:'Applications by status',metric:'applications' as const,type:'donut' as const,filter:'active' as const },
  { id:'breakdown' as const,title:'Applications by tax year',metric:'applications' as const,type:'bar' as const,filter:'all' as const },
];
export const nowIso = () => new Date().toISOString();
export const localDate = (offsetDays = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
};
let nextId = Date.now();
export const id = () => ++nextId;

export function createDemoData(): DemoData {
  const first = ['Avery','Jordan','Morgan','Riley','Cameron','Quinn','Parker','Drew','Reese','Skyler','Rowan','Emerson','Finley','Hayden','Kendall','Logan','Micah','Noel','Payton','Sage','Tatum','Arden','Blair','Devon','Elliot','Frankie','Gray','Harper','Indigo','Jules'];
  const last = ['Example','Sample','Demo','Fiction','Placeholder','Testwell'];
  const createdAt = nowIso();
  const customers: Customer[] = first.map((name, i) => ({
    id: i + 1,
    name: `${name} ${last[i % last.length]}`,
    email: `demo${String(i+1).padStart(2,'0')}@example.test`,
    phone: `(555) 010-${String(i+1).padStart(4,'0')}`,
    createdAt,
    updatedAt: createdAt,
  }));
  const applications: TaxApplication[] = Array.from({ length: 40 }, (_, i) => {
    const status = DEFAULT_STATUSES[(i * 7 + Math.floor(i / 3)) % DEFAULT_STATUSES.length];
    const appId = i + 1;
    return {
      id: appId,
      customerId: i < 30 ? i + 1 : (i % 30) + 1,
      taxYear: 2023 + (i % 4),
      type: i % 5 === 0 ? 'Business' : 'Individual',
      status,
      staff: DEFAULT_STAFF[i % DEFAULT_STAFF.length],
      dueDate: localDate((i % 11) - 4),
      priority: i % 9 === 0 ? 'High' : 'Normal',
      createdAt:new Date(Date.now()-(i+1)*4*24*60*60*1000).toISOString(),
      updatedAt: createdAt,
      archived: false,
      checklist: ['Photo ID','Income statements','Deduction records'].map((label, j) => ({
        id: appId * 10 + j,
        label,
        received: (i + j) % 4 !== 0,
        updatedAt: createdAt,
      })),
      notes: [],
    };
  });
  const tasks: Task[] = Array.from({ length: 18 }, (_, i) => ({
    id: i + 1,
    applicationId: i + 1,
    title: ['Follow up on missing records','Review intake details','Confirm application information'][i % 3],
    dueDate: localDate((i % 9) - 2),
    staff: DEFAULT_STAFF[i % DEFAULT_STAFF.length],
    completed: false,
    createdAt,
  }));
  const activity: ActivityEvent[] = applications.map((application, i) => ({
    id: i + 1,
    applicationId: application.id,
    customerId: application.customerId,
    kind: 'created',
    detail: 'Application created for demo review',
    staff: application.staff,
    createdAt:application.createdAt,
  }));
  return { customers, applications, tasks, activity, staff: [...DEFAULT_STAFF], statuses: [...DEFAULT_STATUSES], users:structuredClone(DEMO_USERS), chartSettings:structuredClone(DEFAULT_CHARTS) };
}

export function loadDemoData(): DemoData {
  try {
    const saved = readLocalValue(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as DemoData;
      if (Array.isArray(parsed.customers) && Array.isArray(parsed.applications) && Array.isArray(parsed.tasks)) {
        const defaults=createDemoData();
        return { ...defaults, ...parsed, users:parsed.users||defaults.users, chartSettings:parsed.chartSettings||defaults.chartSettings,
          customers:parsed.customers.map(customer=>({...customer,legalName:customer.legalName||customer.name,preferredName:customer.preferredName||'',street:customer.street||'',city:customer.city||'',state:customer.state||'',zip:customer.zip||'',filingStatus:customer.filingStatus||'',preferredContact:customer.preferredContact||'',dependents:customer.dependents??0,internalNotes:customer.internalNotes||''})),
          applications:parsed.applications.map(application=>({...application,checklist:application.checklist.map(item=>({...item,attachments:item.attachments||[]}))})) };
      }
    }
  } catch {
    // A malformed local demo entry falls back to fresh fictional data.
  }
  return createDemoData();
}

export function customerFor(data: DemoData, application: TaxApplication) {
  return data.customers.find(customer => customer.id === application.customerId);
}

export function logEvent(data: DemoData, detail: string, kind: string, applicationId?: number, customerId?: number, staff='Alex Morgan'): ActivityEvent[] {
  const app = applicationId ? data.applications.find(item => item.id === applicationId) : undefined;
  const customer = customerId ?? app?.customerId;
  return [{ id: id(), applicationId, customerId: customer, detail, kind, staff, createdAt: nowIso() }, ...data.activity].slice(0, 100);
}
