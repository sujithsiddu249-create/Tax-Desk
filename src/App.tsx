import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity, ArrowDownUp, ArrowLeft, ArrowRight, Bell, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronRight, CircleAlert, ClipboardList, Download, FileCheck2, FileText,
  LayoutDashboard, ListTodo, Plus, Search, Settings2, ShieldAlert, SlidersHorizontal,
  Users, X, LogOut, Trash2, Archive, RotateCcw, LineChart, PieChart, BarChart3,
  Paperclip, Pencil, Eye, EyeOff, ShieldCheck, UserPlus,
} from 'lucide-react';
import { createDemoData, customerFor, id, loadDemoData, localDate, logEvent, nowIso, STORAGE_KEY, SESSION_KEY, readLocalValue, writeLocalValue, removeLocalValue, loadReadNotifications } from './data';
import { clearAllAttachments, deleteApplicationFiles, deleteAttachment, getAttachment, putAttachment, renameAttachment } from './attachmentStore';
import type { Customer, DemoData, DemoUser, Task, TaxApplication, ChartSettings } from './types';
import './style.css';

type Screen = 'Dashboard' | 'Applications' | 'Customers' | 'Tasks' | 'Settings' | 'Trash' | 'Previous Customers';
type ModalState = { kind: 'application' | 'customer' | 'task' | 'staff' | 'status'; id?: number; applicationId?: number } | null;
type AppFilters = { search: string; status: string; year: string; staff: string; overdue: boolean };

const blankFilters: AppFilters = { search: '', status: '', year: '', staff: '', overdue: false };
const isOverdue = (application: TaxApplication) => Boolean(application.dueDate) && application.dueDate < localDate() && !['Completed','Cancelled'].includes(application.status);
const formatDate = (value?: string) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '—';
const since = (value: string) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes/60)}h ago`;
  return `${Math.floor(minutes/1440)}d ago`;
};
const initials = (name: string) => name.split(' ').map(part => part[0]).slice(0,2).join('').toUpperCase();

export default function App() {
  const [data, setData] = useState<DemoData>(() => loadDemoData());
  const [screen, setScreen] = useState<Screen>('Dashboard');
  const [selectedApp, setSelectedApp] = useState<number | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<number | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [filters, setFilters] = useState<AppFilters>(blankFilters);
  const [sort, setSort] = useState<'customer'|'dueDate'|'status'|'updatedAt'>('dueDate');
  const [sortDirection, setSortDirection] = useState(1);
  const [taskFilter, setTaskFilter] = useState({ state: 'open', staff: '', due: '' });
  const [toast, setToast] = useState('');
  const [storageError, setStorageError] = useState(false);
  const [sessionId,setSessionId]=useState(()=>readLocalValue(SESSION_KEY)||'');
  const [openMenu,setOpenMenu]=useState<'profile'|'notifications'|null>(null);
  const [readNotifications,setReadNotifications]=useState<string[]>(loadReadNotifications);
  const [chartEditor,setChartEditor]=useState(false);

  useEffect(() => {
    setStorageError(!writeLocalValue(STORAGE_KEY, JSON.stringify(data)));
  }, [data]);
  useEffect(()=>{writeLocalValue('taxdesk-clean-notifications-v1',JSON.stringify(readNotifications))},[readNotifications]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3000); return () => window.clearTimeout(timer); }, [toast]);

  const flash = (message: string) => setToast(message);
  const mutate = (recipe: (current: DemoData) => DemoData, message?: string) => {
    setData(current => recipe(structuredClone(current)));
    if (message) flash(message);
  };
  const activeApplications = data.applications.filter(application => !application.archived&&!application.deletedAt);
  const currentUser=data.users.find(user=>user.id===sessionId&&user.enabled);
  const can=(action:string)=>Boolean(currentUser?.permissions.actions.includes(action)||currentUser?.role==='Admin');
  const canModule=(module:string)=>Boolean(currentUser?.role==='Admin'||(currentUser?.permissions.modules.includes(module)&&currentUser.permissions.actions.includes('view')));
  const signIn=(user:DemoUser)=>{if(!user.enabled){flash('This demo profile is disabled');return}writeLocalValue(SESSION_KEY,user.id);setSessionId(user.id);setScreen('Dashboard');setSelectedApp(null);flash(`Signed in as ${user.name}`)};
  const signOut=()=>{removeLocalValue(SESSION_KEY);setSessionId('');setOpenMenu(null);setScreen('Dashboard');setSelectedApp(null)};
  const notifications=[{id:'due',title:'Upcoming due dates',body:`${activeApplications.filter(app=>app.dueDate>=localDate()&&app.dueDate<=localDate(7)).length} applications are due in the next 7 days.`,time:'Today'}, {id:'tasks',title:'Open task queue',body:`${data.tasks.filter(task=>!task.completed).length} follow-up tasks remain open.`,time:'Today'}, {id:'files',title:'Requested files',body:`${activeApplications.reduce((sum,app)=>sum+app.checklist.filter(item=>!item.received).length,0)} checklist items are still requested.`,time:'Demo'}];
  const unreadCount=notifications.filter(note=>!readNotifications.includes(note.id)).length;
  const selectedApplication = data.applications.find(application => application.id === selectedApp&&!application.deletedAt&&!application.archived);
  const selectedCustomerRecord = data.customers.find(customer => customer.id === selectedCustomer&&!customer.archivedAt);
  const visibleApplications = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    const filtered = activeApplications.filter(application => {
      const customer = data.customers.find(item => item.id === application.customerId);
      return (!needle || customer?.name.toLowerCase().includes(needle) || String(application.id).includes(needle.replace('#','')))
        && (!filters.status || application.status === filters.status)
        && (!filters.year || String(application.taxYear) === filters.year)
        && (!filters.staff || application.staff === filters.staff)
        && (!filters.overdue || isOverdue(application));
    });
    return filtered.sort((a,b) => {
      const left = sort === 'customer' ? customerFor(data,a)?.name || '' : sort === 'status' ? a.status : a[sort];
      const right = sort === 'customer' ? customerFor(data,b)?.name || '' : sort === 'status' ? b.status : b[sort];
      return String(left).localeCompare(String(right)) * sortDirection;
    });
  }, [activeApplications, data.customers, filters, sort, sortDirection]);
  const visibleTasks = useMemo(() => data.tasks.filter(task => {
    const application=data.applications.find(app=>app.id===task.applicationId);
    return Boolean(application&&!application.deletedAt&&!application.archived)&&
    (taskFilter.state === 'all' || (taskFilter.state === 'open' ? !task.completed : task.completed))
    && (!taskFilter.staff || task.staff === taskFilter.staff)
    && (!taskFilter.due || (taskFilter.due === 'overdue' ? Boolean(task.dueDate) && task.dueDate < localDate() && !task.completed : Boolean(task.dueDate) && task.dueDate >= localDate()));
  }), [data.tasks, data.applications, taskFilter]);

  if(!currentUser) return <LoginPage users={data.users} onSignIn={signIn}/>;

  function openApplications(next: Partial<AppFilters> = {}) {
    setFilters({ ...blankFilters, ...next }); setSelectedApp(null); setScreen('Applications');
  }
  function changeApplication(applicationId: number, patch: Partial<TaxApplication>, detail: string) {
    mutate(current => {
      const application = current.applications.find(item => item.id === applicationId);
      if (!application) return current;
      const next = { ...current, applications: current.applications.map(item => item.id === applicationId ? { ...item, ...patch, updatedAt: nowIso() } : item) };
      next.activity = logEvent(next, detail, 'update', applicationId,undefined,currentUser?.name);
      return next;
    }, 'Application updated');
  }
  function saveCustomer(values: Omit<Customer,'id'|'createdAt'|'updatedAt'>, customerId?: number) {
    mutate(current => {
      const time = nowIso();
      if (customerId) return { ...current, customers: current.customers.map(customer => customer.id === customerId ? { ...customer, ...values, updatedAt: time } : customer) };
      const customer = { id: id(), ...values, createdAt: time, updatedAt: time };
      return { ...current, customers: [customer, ...current.customers] };
    }, customerId ? 'Customer updated' : 'Customer added');
    setModal(null);
  }
  function saveApplication(values: Omit<TaxApplication,'id'|'createdAt'|'updatedAt'|'archived'|'checklist'|'notes'>, applicationId?: number) {
    mutate(current => {
      const time = nowIso();
      if (applicationId) {
        const next = { ...current, applications: current.applications.map(item => item.id === applicationId ? { ...item, ...values, updatedAt: time } : item) };
        next.activity = logEvent(next, 'Application details updated', 'update', applicationId, values.customerId,currentUser?.name);
        return next;
      }
      const application: TaxApplication = { id: id(), ...values, createdAt: time, updatedAt: time, archived: false, notes: [], checklist: ['Photo ID','Income statements','Deduction records'].map(label => ({ id:id(), label, received:false })) };
      const next = { ...current, applications: [application, ...current.applications] };
      next.activity = logEvent(next, 'Application created', 'created', application.id, application.customerId,currentUser?.name);
      return next;
    }, applicationId ? 'Application saved' : 'Application created');
    setModal(null);
    if (!applicationId) setSelectedApp(null);
  }
  function saveTask(values: Omit<Task,'id'|'createdAt'|'completed'>, taskId?: number) {
    mutate(current => ({ ...current, tasks: taskId
      ? current.tasks.map(task => task.id === taskId ? { ...task, ...values } : task)
      : [{ id:id(), ...values, completed:false, createdAt:nowIso() }, ...current.tasks] }), taskId ? 'Task updated' : 'Task added');
    setModal(null);
  }
  function addNote(applicationId: number, body: string) {
    const text = body.trim(); if (!text) return;
    mutate(current => {
      const next = { ...current, applications: current.applications.map(application => application.id === applicationId ? { ...application, notes:[{ id:id(), body:text, staff:currentUser?.name||'Demo staff', createdAt:nowIso() }, ...application.notes], updatedAt:nowIso() } : application) };
      next.activity = logEvent(next, 'Internal note added', 'note', applicationId,undefined,currentUser?.name);
      return next;
    }, 'Note added');
  }
  function toggleChecklist(applicationId: number, checklistId: number, received: boolean) {
    mutate(current => {
      const app = current.applications.find(item => item.id === applicationId);
      const item = app?.checklist.find(file => file.id === checklistId);
      if (!app || !item) return current;
      const next = { ...current, applications: current.applications.map(application => application.id === applicationId ? { ...application, checklist:application.checklist.map(file => file.id === checklistId ? { ...file, received, updatedAt:nowIso() } : file), updatedAt:nowIso() } : application) };
      next.activity = logEvent(next, `${item.label} marked ${received ? 'received' : 'requested'}`, 'file', applicationId,undefined,currentUser?.name);
      return next;
    }, 'Checklist updated');
  }
  function addChecklist(applicationId: number, label: string) {
    const text = label.trim(); if (!text) return;
    mutate(current => {
      const next = { ...current, applications: current.applications.map(application => application.id === applicationId ? { ...application, checklist:[...application.checklist,{ id:id(), label:text, received:false }], updatedAt:nowIso() } : application) };
      next.activity = logEvent(next, `${text} added to checklist`, 'file', applicationId,undefined,currentUser?.name);
      return next;
    }, 'Checklist item added');
  }
  function toggleTask(taskId: number, completed: boolean) {
    mutate(current => ({ ...current, tasks:current.tasks.map(task => task.id === taskId ? { ...task, completed } : task) }), completed ? 'Task completed' : 'Task reopened');
  }
  function archiveApplication(applicationId: number) {
    if (!window.confirm('Archive this application? It will be hidden from active lists.')) return;
    mutate(current => {
      const next = { ...current, applications:current.applications.map(application => application.id === applicationId ? { ...application, archived:true, updatedAt:nowIso() } : application) };
      next.activity = logEvent(next, 'Application archived', 'archive', applicationId,undefined,currentUser?.name);
      return next;
    }, 'Application archived');
    setSelectedApp(null);
  }
  function trashApplication(applicationId:number){
    if (!window.confirm('Move this application to Trash? You can restore it later.')) return;
    mutate(current=>{const next={...current,applications:current.applications.map(app=>app.id===applicationId?{...app,deletedAt:nowIso(),updatedAt:nowIso()}:app)};next.activity=logEvent(next,'Application moved to Trash','delete',applicationId,undefined,currentUser?.name);return next},'Application moved to Trash');setSelectedApp(null);setScreen('Applications');
  }
  function restoreApplication(applicationId:number){mutate(current=>({...current,applications:current.applications.map(app=>app.id===applicationId?{...app,deletedAt:undefined,updatedAt:nowIso()}:app)}),'Application restored')}
  async function permanentlyDeleteApplication(applicationId:number){if(!window.confirm('Permanently delete this application and its local demo attachments? This cannot be undone.'))return;try{await deleteApplicationFiles(applicationId)}catch{}mutate(current=>({...current,applications:current.applications.filter(app=>app.id!==applicationId),tasks:current.tasks.filter(task=>task.applicationId!==applicationId)}),'Application permanently deleted')}
  function archiveCustomer(customerId:number){if(!window.confirm('Move this customer to Previous Customers? Applications and activity history will be kept.'))return;mutate(current=>({...current,customers:current.customers.map(customer=>customer.id===customerId?{...customer,archivedAt:nowIso()}:customer)}),'Customer moved to Previous Customers');setSelectedCustomer(null)}
  function restoreCustomer(customerId:number){mutate(current=>({...current,customers:current.customers.map(customer=>customer.id===customerId?{...customer,archivedAt:undefined}:customer)}),'Customer restored')}
  async function addAttachment(application:TaxApplication,checklistId:number,file:File){const key=`file-${id()}-${Date.now()}`;try{await putAttachment(file,{applicationId:application.id,customerId:application.customerId,checklistId},key);mutate(current=>({...current,applications:current.applications.map(app=>app.id===application.id?{...app,checklist:app.checklist.map(item=>item.id===checklistId?{...item,attachments:[...(item.attachments||[]),{id:key,name:file.name,type:file.type||'application/octet-stream',size:file.size,storedAt:nowIso()}]}:item)}:app)}),'Demo attachment saved in this browser')}catch{flash('Could not save attachment in browser storage')}}
  async function openAttachment(fileId:string,download=false){let preview:Window|null=null;try{if(!download)preview=window.open('about:blank','_blank')}catch{}if(preview)preview.opener=null;try{const item=await getAttachment(fileId);if(!item){preview?.close();flash('Attachment data was not found in this browser');return}const url=URL.createObjectURL(item.blob);if(preview){preview.location.href=url}else{const link=document.createElement('a');link.href=url;if(download)link.download=item.name;else{link.target='_blank';link.rel='noopener'}link.click()}window.setTimeout(()=>URL.revokeObjectURL(url),60000)}catch{preview?.close();flash('Could not open local attachment')}}
  async function editAttachment(applicationId:number,checklistId:number,fileId:string,oldName:string){const name=window.prompt('Rename demo attachment',oldName)?.trim();if(!name||name===oldName)return;try{await renameAttachment(fileId,name);mutate(current=>({...current,applications:current.applications.map(app=>app.id===applicationId?{...app,checklist:app.checklist.map(item=>item.id===checklistId?{...item,attachments:item.attachments?.map(file=>file.id===fileId?{...file,name}:file)}:item)}:app)}),'Attachment renamed')}catch{flash('Could not rename attachment')}}
  async function removeAttachment(applicationId:number,checklistId:number,fileId:string){if(!window.confirm('Move this local demo attachment to Trash?'))return;mutate(current=>({...current,applications:current.applications.map(app=>app.id===applicationId?{...app,checklist:app.checklist.map(item=>item.id===checklistId?{...item,attachments:item.attachments?.map(file=>file.id===fileId?{...file,deletedAt:nowIso()}:file)}:item)}:app)}),'Attachment moved to Trash')}
  function restoreDemoAttachment(applicationId:number,checklistId:number,fileId:string){mutate(current=>({...current,applications:current.applications.map(app=>app.id===applicationId?{...app,checklist:app.checklist.map(item=>item.id===checklistId?{...item,attachments:item.attachments?.map(file=>file.id===fileId?{...file,deletedAt:undefined}:file)}:item)}:app)}),'Attachment restored')}
  async function permanentlyDeleteDemoAttachment(applicationId:number,checklistId:number,fileId:string){if(!window.confirm('Permanently delete this demo file? This cannot be undone.'))return;try{await deleteAttachment(fileId)}catch{}mutate(current=>({...current,applications:current.applications.map(app=>app.id===applicationId?{...app,checklist:app.checklist.map(item=>item.id===checklistId?{...item,attachments:item.attachments?.filter(file=>file.id!==fileId)}:item)}:app)}),'Attachment permanently deleted')}
  function renameStaff(previous: string, nextName: string) {
    const value = nextName.trim(); if (!value || value === previous) return;
    mutate(current => ({ ...current, staff:current.staff.map(name => name === previous ? value : name),users:current.users.map(user=>user.name===previous?{...user,name:value}:user), applications:current.applications.map(app => app.staff === previous ? { ...app, staff:value } : app), tasks:current.tasks.map(task => task.staff === previous ? { ...task, staff:value } : task) }), 'Staff member renamed');
  }
  function deleteStaff(user:DemoUser){const assignedApplications=data.applications.filter(app=>app.staff===user.name).length;const assignedTasks=data.tasks.filter(task=>task.staff===user.name).length;if(!window.confirm(`Delete ${user.name}'s demo account? ${assignedApplications} applications and ${assignedTasks} tasks are assigned to this account. They will be left unassigned; activity history will remain.`))return;mutate(current=>({...current,users:current.users.filter(item=>item.id!==user.id),staff:current.staff.filter(name=>name!==user.name),applications:current.applications.map(app=>app.staff===user.name?{...app,staff:''}:app),tasks:current.tasks.map(task=>task.staff===user.name?{...task,staff:''}:task)}),'Staff account deleted')}
  function renameStatus(previous: string, nextName: string) {
    const value = nextName.trim(); if (!value || value === previous) return;
    mutate(current => ({ ...current, statuses:current.statuses.map(name => name === previous ? value : name), applications:current.applications.map(app => app.status === previous ? { ...app, status:value } : app) }), 'Workflow status renamed');
  }
  function resetDemo() {
    if (!window.confirm('Reset all local changes and restore the fictional demo records? This cannot be undone.')) return;
    void clearAllAttachments().catch(()=>{});setData(createDemoData());setReadNotifications([]);setFilters(blankFilters); setSelectedApp(null); setSelectedCustomer(null); setScreen('Dashboard'); flash('Fictional demo data restored');
  }
  function exportCsv(kind: 'customers'|'applications') {
    const headers = kind === 'customers' ? ['Customer ID','Name','Email','Phone','Applications'] : ['Application ID','Customer','Tax year','Type','Status','Assigned staff','Due date','Priority','Missing files'];
    const rows = kind === 'customers'
      ? data.customers.map(customer => [customer.id,customer.name,customer.email,customer.phone,activeApplications.filter(app=>app.customerId===customer.id).length])
      : activeApplications.map(application => [application.id,customerFor(data,application)?.name,application.taxYear,application.type,application.status,application.staff,application.dueDate,application.priority,application.checklist.filter(file=>!file.received).length]);
    const csv = [headers,...rows].map(row => row.map(value => `"${String(value ?? '').replaceAll('"','""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a'); const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); link.href=url;link.download=`taxdesk-${kind}.csv`;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);flash(`${kind === 'customers' ? 'Customer' : 'Application'} CSV exported`);
  }

  const allNavItems: { label: Screen; icon: typeof LayoutDashboard }[] = [
    { label:'Dashboard', icon:LayoutDashboard }, { label:'Applications', icon:FileText }, { label:'Customers', icon:Users }, { label:'Tasks', icon:ListTodo }, { label:'Previous Customers',icon:Archive }, { label:'Trash',icon:Trash2 }, { label:'Settings', icon:Settings2 },
  ];
  const navItems=allNavItems.filter(item=>canModule(item.label));
  return <div className="appShell">
    <aside className="sidebar">
      <div className="brand"><div className="brandMark">T</div><div><b>TaxDesk</b><small>STAFF WORKSPACE</small></div></div>
      <div className="demoFlag"><span className="liveDot"/> DEMO MODE <small>Fictional data only</small></div>
      <nav aria-label="Main navigation">{navItems.map(({label,icon:Icon}) => <button key={label} className={`navItem ${screen===label?'active':''}`} onClick={()=>{setScreen(label);setSelectedApp(null);setSelectedCustomer(null);setOpenMenu(null)}}><Icon size={18}/><span>{label}</span>{label==='Tasks'&&<small className="navCount">{data.tasks.filter(task=>!task.completed).length}</small>}</button>)}</nav>
      <div className="sidebarBottom"><div className="localTag"><ShieldAlert size={13}/> Saved in this browser</div></div>
    </aside>
    <main className="mainArea">
      <header className="topbar"><div className="breadcrumbs">Operations <ChevronRight size={14}/> <strong>{selectedApplication?'Application detail':screen}</strong></div><div className="topActions"><span className="localPill"><span/> Local demo</span><div className="menuAnchor"><button className="iconBtn" aria-label="Notifications" aria-expanded={openMenu==='notifications'} onClick={()=>setOpenMenu(openMenu==='notifications'?null:'notifications')}><Bell size={17}/>{unreadCount>0&&<i/>}</button>{openMenu==='notifications'&&<div className="popover notificationPopover"><div className="popoverTop"><b>Notifications</b><button className="textButton" onClick={()=>setReadNotifications(notifications.map(item=>item.id))}>Mark all read</button></div>{notifications.map(item=><button key={item.id} className={`notificationItem ${readNotifications.includes(item.id)?'read':''}`} onClick={()=>setReadNotifications(current=>current.includes(item.id)?current:[...current,item.id])}><span className="notificationDot"/><span><b>{item.title}</b><small>{item.body}</small><small>{item.time}</small></span></button>)}</div>}</div><div className="menuAnchor"><button className="profileButton" aria-expanded={openMenu==='profile'} onClick={()=>setOpenMenu(openMenu==='profile'?null:'profile')}><span className="avatar">{initials(currentUser.name)}</span><span><b>{currentUser.name}</b><small>{currentUser.role} · Demo</small></span><ChevronDown size={15}/></button>{openMenu==='profile'&&<div className="popover profilePopover"><div className="profileHeading"><span className="avatar">{initials(currentUser.name)}</span><span><b>{currentUser.name}</b><small>{currentUser.title}</small><small>{currentUser.email}</small></span></div><div className="profileRole"><ShieldCheck size={15}/>{currentUser.role} demo profile</div><button className="signOutButton" onClick={signOut}><LogOut size={15}/> Sign out</button></div>}</div></div></header>
      <section className="pageContent">
        {storageError && <div className="inlineError" role="alert">Browser storage is unavailable. Changes may not persist after closing this tab.</div>}
        {selectedApplication ? <ApplicationDetail application={selectedApplication} data={data} canEdit={can('edit')} canCreate={can('create')} canDelete={can('delete')} onBack={()=>setSelectedApp(null)} onChange={changeApplication} onNote={addNote} onToggleFile={toggleChecklist} onAddFile={addChecklist} onAddTask={()=>setModal({kind:'task',applicationId:selectedApplication.id})} onEdit={()=>setModal({kind:'application',id:selectedApplication.id})} onEditTask={taskId=>setModal({kind:'task',id:taskId})} onToggleTask={toggleTask} onArchive={()=>archiveApplication(selectedApplication.id)} onDelete={()=>trashApplication(selectedApplication.id)} onAttach={addAttachment} onOpenAttachment={openAttachment} onRenameAttachment={editAttachment} onRemoveAttachment={removeAttachment}/>
          : screen==='Dashboard' ? <Dashboard data={data} apps={activeApplications} currentUser={currentUser} chartEditor={chartEditor} onEditCharts={()=>setChartEditor(!chartEditor)} onChartChange={chart=>mutate(current=>({...current,chartSettings:current.chartSettings.map(item=>item.id===chart.id?chart:item)}),'Chart settings saved')} onOpenApplications={openApplications} onOpenApplication={setSelectedApp}/>
          : screen==='Applications' ? <ApplicationsPage rows={visibleApplications} data={data} canCreate={can('create')} filters={filters} setFilters={setFilters} sort={sort} setSort={setSort} setSortDirection={setSortDirection} onOpen={setSelectedApp} onCreate={()=>setModal({kind:'application'})}/>
          : screen==='Customers' ? <CustomersPage data={data} canCreate={can('create')} canEdit={can('edit')} canDelete={can('delete')} onDelete={archiveCustomer} onCreate={()=>setModal({kind:'customer'})} onView={setSelectedCustomer} onEdit={customerId=>setModal({kind:'customer',id:customerId})}/>
          : screen==='Tasks' ? <TasksPage tasks={visibleTasks} data={data} canCreate={can('create')} canEdit={can('edit')} filter={taskFilter} setFilter={setTaskFilter} onCreate={()=>setModal({kind:'task'})} onEdit={taskId=>setModal({kind:'task',id:taskId})} onToggle={toggleTask} onOpenApplication={setSelectedApp}/>
          : screen==='Previous Customers' ? <PreviousCustomers data={data} canRestore={can('edit')} onRestore={restoreCustomer}/>
          : screen==='Trash' ? <TrashPage data={data} canRestore={can('edit')} canDelete={can('delete')} onRestore={restoreApplication} onDelete={permanentlyDeleteApplication} onOpenAttachment={openAttachment} onRestoreAttachment={restoreDemoAttachment} onDeleteAttachment={permanentlyDeleteDemoAttachment}/>
          : <SettingsPage data={data} currentUser={currentUser} onAddStaff={()=>setModal({kind:'staff'})} onDeleteStaff={deleteStaff} onAddStatus={()=>setModal({kind:'status'})} onRenameStaff={renameStaff} onRenameStatus={renameStatus} onReset={resetDemo} onExport={exportCsv} onManageUsers={users=>mutate(current=>({...current,users}),'Staff access updated')} onEditCharts={()=>{setScreen('Dashboard');setChartEditor(true)}}/>}
      </section>
    </main>
    {selectedCustomerRecord && <CustomerViewer customer={selectedCustomerRecord} applications={activeApplications.filter(app=>app.customerId===selectedCustomerRecord.id)} canEdit={can('edit')} canDelete={can('delete')} onDelete={()=>archiveCustomer(selectedCustomerRecord.id)} onClose={()=>setSelectedCustomer(null)} onEdit={()=>{setSelectedCustomer(null);setModal({kind:'customer',id:selectedCustomerRecord.id})}} onOpenApplication={appId=>{setSelectedCustomer(null);setSelectedApp(appId)}}/>}
    {modal && <Modal title={modal.kind==='application'?(modal.id?'Edit application':'New application'):modal.kind==='customer'?(modal.id?'Edit customer':'Add customer'):modal.kind==='task'?(modal.id?'Edit task':'New task'):modal.kind==='staff'?'Add staff member':'Add workflow status'} onClose={()=>setModal(null)}>
      {modal.kind==='application'&&<ApplicationForm data={data} existing={data.applications.find(app=>app.id===modal.id)} onSave={values=>saveApplication(values,modal.id)}/>}
      {modal.kind==='customer'&&<CustomerForm existing={data.customers.find(customer=>customer.id===modal.id)} onSave={values=>saveCustomer(values,modal.id)}/>}
      {modal.kind==='task'&&<TaskForm data={data} existing={data.tasks.find(task=>task.id===modal.id)} defaultApplication={modal.applicationId} onSave={values=>saveTask(values,modal.id)}/>}
      {modal.kind==='staff'&&<NameForm label="Staff member name" placeholder="e.g. Jamie Lee" onSave={name=>{mutate(current=>{if(current.staff.includes(name))return current;const nextId=`staff-demo-${id()}`;return {...current,staff:[...current.staff,name],users:[...current.users,{id:nextId,name,role:'Staff',title:'Tax preparation staff',email:`${name.toLowerCase().replace(/[^a-z0-9]+/g,'.')}@example.test`,enabled:true,permissions:{modules:['Dashboard','Applications','Customers','Tasks'],actions:['view','create','edit']}}]};},'Staff demo account added');setModal(null)}}/>}
      {modal.kind==='status'&&<NameForm label="Workflow status" placeholder="e.g. Waiting for signature" onSave={name=>{mutate(current=>current.statuses.includes(name)?current:{...current,statuses:[...current.statuses,name]},'Workflow status added');setModal(null)}}/>}
    </Modal>}
    {toast&&<div className="toast" role="status"><CheckCircle2 size={17}/>{toast}</div>}
  </div>;
}

function PageTitle({eyebrow,title,description,action}:{eyebrow?:string;title:string;description:string;action?:React.ReactNode}) {
  return <div className="pageTitle"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function LoginPage({users,onSignIn}:{users:DemoUser[];onSignIn:(user:DemoUser)=>void}){
  return <div className="loginShell"><div className="loginCard surface"><div className="brand loginBrand"><div className="brandMark">T</div><div><b>TaxDesk</b><small>STAFF WORKSPACE</small></div></div><div className="demoFlag loginFlag"><span className="liveDot"/> LOCAL DEMO ACCESS</div><h1>Sign in to TaxDesk</h1><p className="loginLead">Choose a fictional demo profile to explore role-based access.</p><div className="loginWarning"><ShieldAlert size={17}/><span><b>Demo only.</b> This sign-in is a local interface, not secure authentication. Never use real taxpayer data.</span></div><div className="demoAccountList">{users.map(user=><button key={user.id} className={`demoAccount ${!user.enabled?'disabled':''}`} disabled={!user.enabled} onClick={()=>onSignIn(user)}><span className="avatar">{initials(user.name)}</span><span className="rowGrow"><b>{user.name}</b><small>{user.role} · {user.email}</small></span><ChevronRight size={16}/></button>)}</div><div className="loginFootnote">One-click demo profiles · no passwords or external accounts</div></div></div>;
}
function Dashboard({data,apps,currentUser,chartEditor,onEditCharts,onChartChange,onOpenApplications,onOpenApplication}:{data:DemoData;apps:TaxApplication[];currentUser:DemoUser;chartEditor:boolean;onEditCharts:()=>void;onChartChange:(chart:ChartSettings)=>void;onOpenApplications:(filters?:Partial<AppFilters>)=>void;onOpenApplication:(id:number)=>void}) {
  const overdue=apps.filter(isOverdue).length;
  const upcoming=apps.filter(app=>app.dueDate>=localDate()&&!['Completed','Cancelled'].includes(app.status)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,5);
  const countFor=(status:string)=>apps.filter(app=>app.status===status).length;
  const recent=[...data.activity].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,7);
  return <>
    <PageTitle eyebrow={new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).toUpperCase()} title={`Good morning, ${currentUser.name.split(' ')[0]}`} description="A quick look at your team's tax application workflow." action={<>{currentUser.permissions.actions.includes('export')&&<button className="button secondary" onClick={()=>downloadFromSettings(data,'applications')}><Download size={16}/> Export report</button>}</>}/>
    <div className="safetyBanner"><div className="safetyIcon"><ShieldAlert size={18}/></div><div><b>Prototype · fictional data only</b><p>Do not enter real taxpayer information or add real tax documents. This demo saves changes only in this browser.</p></div><span className="bannerTag">INTERNAL EVALUATION</span></div>
    <div className="metricGrid">
      <Metric label="All applications" value={apps.length} icon={<FileText size={17}/>} tone="blue" onClick={()=>onOpenApplications()}/>
      {data.statuses.map((status,index)=><Metric key={status} label={status} value={countFor(status)} icon={index===0?<Plus size={17}/>:index===5?<Check size={17}/>:<Activity size={17}/>} tone={['blue','amber','orange','teal','violet','green','gray','rose'][index%8]} onClick={()=>onOpenApplications({status})}/>)}
      <Metric label="Overdue" value={overdue} icon={<CircleAlert size={17}/>} tone="rose" onClick={()=>onOpenApplications({overdue:true})}/>
    </div>
    <div className="dashboardGrid">
      <section className="surface duePanel"><PanelHeading title="Upcoming due dates" subtitle="The next applications to keep an eye on" icon={<CalendarDays size={18}/>}/>
        {upcoming.length ? upcoming.map(app=>{const customer=customerFor(data,app);return <button className="dueRow" key={app.id} onClick={()=>onOpenApplication(app.id)}><span className="dateTile"><b>{new Date(`${app.dueDate}T12:00:00`).getDate()}</b><small>{new Date(`${app.dueDate}T12:00:00`).toLocaleString('en-US',{month:'short'})}</small></span><span className="rowGrow"><b>{customer?.name}</b><small>Application #{String(app.id).padStart(5,'0')} · {app.taxYear}</small></span><StatusPill status={app.status}/><ChevronRight size={15}/></button>}) : <EmptyState title="No upcoming due dates" copy="Due dates will appear here." icon={<CalendarDays size={24}/>}/>}
      </section>
      <section className="surface attentionPanel"><PanelHeading title="Needs attention" subtitle="Items that may need a follow-up" icon={<CircleAlert size={18}/>}/>
        <button className="attentionCard" onClick={()=>onOpenApplications({overdue:true})}><span className="attentionBadge"><CircleAlert size={18}/></span><span className="rowGrow"><b>{overdue} overdue application{overdue===1?'':'s'}</b><small>Review due dates and update the work queue</small></span><ArrowRight size={16}/></button>
        <div className="attentionNote"><FileCheck2 size={16}/><span>{apps.reduce((count,app)=>count+app.checklist.filter(item=>!item.received).length,0)} checklist items are still marked missing.</span></div>
        <div className="miniSummary"><div><small>ACTIVE CUSTOMERS</small><b>{data.customers.filter(customer=>!customer.archivedAt).length}</b></div><div><small>OPEN TASKS</small><b>{data.tasks.filter(task=>!task.completed).length}</b></div><div><small>STAFF</small><b>{data.staff.length}</b></div></div>
      </section>
    </div>
    <div className="chartSectionHeading"><div><div className="eyebrow">WORKFLOW INSIGHTS</div><h2>Applications at a glance</h2><p>Local demo data visualized in your browser.</p></div>{currentUser.role==='Admin'&&<button className="button secondary" onClick={onEditCharts}><Settings2 size={15}/>{chartEditor?'Close chart settings':'Customize charts'}</button>}</div>
    {chartEditor&&currentUser.role==='Admin'&&<div className="chartConfigGrid">{data.chartSettings.map(chart=><div className="chartConfig surface" key={chart.id}><b>{chart.title}</b><label>Chart title<input aria-label={`${chart.title} chart title`} value={chart.title} onChange={event=>onChartChange({...chart,title:event.target.value})}/></label><div className="formColumns"><label>Metric<select value={chart.metric} onChange={event=>onChartChange({...chart,metric:event.target.value as ChartSettings['metric']})}><option value="applications">Applications</option><option value="customers">Customers</option><option value="tasks">Tasks</option></select></label><label>Chart type<select value={chart.type} onChange={event=>onChartChange({...chart,type:event.target.value as ChartSettings['type']})}><option value="line">Line</option><option value="bar">Bar</option><option value="donut">Donut</option></select></label></div><label>Data filter<select value={chart.filter} onChange={event=>onChartChange({...chart,filter:event.target.value as ChartSettings['filter']})}><option value="all">All demo records</option><option value="active">Active workflow</option><option value="current-year">Current tax year</option></select></label></div>)}</div>}
    <div className="chartsGrid">{data.chartSettings.map(chart=><DashboardChart key={chart.id} settings={chart} data={data}/>)}</div>
    <section className="surface activityPanel"><PanelHeading title="Recent activity" subtitle="Latest changes in your local demo workspace" action={<button className="textButton" onClick={()=>onOpenApplications()}>View applications <ArrowRight size={15}/></button>}/>
      {recent.length ? <div className="activityList">{recent.map(event=>{const customer=event.customerId?data.customers.find(c=>c.id===event.customerId):undefined;return <div className="activityRow" key={event.id}><span className="activityGlyph"><Activity size={15}/></span><span className="rowGrow"><b>{event.detail}</b><small>{customer?.name||'Workspace'} · {event.staff}</small></span><span className="activityTime">{since(event.createdAt)}</span></div>})}</div> : <EmptyState title="No recent activity" copy="Updates to applications will appear here."/>}
    </section>
  </>;
}
function DashboardChart({settings,data}:{settings:ChartSettings;data:DemoData}){
  const colors=['#4f83df','#67b7a5','#efb857','#8a79cf','#ec8290','#4aa6c2','#8996a8','#d79862'];
  const metricRows=settings.metric==='applications'?data.applications.filter(app=>!app.deletedAt&&(!app.archived||settings.filter==='all')&&(settings.filter!=='active'||!['Completed','Cancelled'].includes(app.status))&&(settings.filter!=='current-year'||app.taxYear===new Date().getFullYear())):settings.metric==='customers'?data.customers.filter(customer=>!customer.archivedAt||settings.filter==='all'):data.tasks.filter(task=>(settings.filter!=='active'||!task.completed)&&(settings.filter!=='current-year'||data.applications.find(app=>app.id===task.applicationId)?.taxYear===new Date().getFullYear()));
  let labels:string[]=[];let values:number[]=[];
  if(settings.id==='trend'){
    const date=(row:any)=>row.createdAt||'';const months=Array.from({length:6},(_,i)=>{const d=new Date();d.setMonth(d.getMonth()-5+i);return {key:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,label:d.toLocaleDateString('en-US',{month:'short'})}});
    labels=months.map(item=>item.label);values=months.map(item=>metricRows.filter(row=>date(row).slice(0,7)===item.key).length);
  }else if(settings.id==='status'){
    const key=(row:any)=>settings.metric==='applications'?row.status:settings.metric==='customers'?(row.filingStatus||'Not specified'):(row.completed?'Completed':'Open');
    const grouped=new Map<string,number>();metricRows.forEach(row=>grouped.set(key(row),(grouped.get(key(row))||0)+1));labels=[...grouped.keys()].slice(0,8);values=labels.map(label=>grouped.get(label)||0);
  }else{
    const key=(row:any)=>settings.metric==='applications'?String(row.taxYear):settings.metric==='customers'?(row.preferredContact||'Not specified'):(row.staff||'Unassigned');
    const grouped=new Map<string,number>();metricRows.forEach(row=>grouped.set(key(row),(grouped.get(key(row))||0)+1));const sorted=[...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(0,8);labels=sorted.map(item=>item[0]);values=sorted.map(item=>item[1]);
  }
  const max=Math.max(1,...values);const total=values.reduce((sum,n)=>sum+n,0);let cumulative=0;
  return <section className="surface chartCard"><div className="chartTitle"><div><h2>{settings.title||'Untitled chart'}</h2><p>{settings.metric[0].toUpperCase()+settings.metric.slice(1)} · {settings.filter==='all'?'All demo records':settings.filter==='active'?'Active only':'Current tax year'}</p></div>{settings.type==='line'?<LineChart size={17}/>:settings.type==='donut'?<PieChart size={17}/>:<BarChart3 size={17}/>}</div>
    {total===0?<EmptyState title="No data for this chart" copy="Try another filter or metric."/>:settings.type==='donut'?<div className="donutLayout"><svg className="donutSvg" viewBox="0 0 120 120" role="img" aria-label={`${settings.title}: ${total} total`}><circle cx="60" cy="60" r="43" fill="none" stroke="#edf0f4" strokeWidth="17"/>{values.map((value,index)=>{const fraction=value/total;const dash=fraction*270;const offset=-cumulative*270;cumulative+=fraction;return <circle key={labels[index]} cx="60" cy="60" r="43" fill="none" stroke={colors[index%colors.length]} strokeWidth="17" strokeDasharray={`${dash} ${270-dash}`} strokeDashoffset={offset} transform="rotate(-90 60 60)"/>})}<text x="60" y="57" textAnchor="middle" className="donutTotal">{total}</text><text x="60" y="72" textAnchor="middle" className="donutCaption">TOTAL</text></svg><div className="chartLegend">{labels.map((label,index)=><div key={label}><i style={{background:colors[index%colors.length]}}/><span>{label}</span><b>{values[index]}</b></div>)}</div></div>:<div className="plotArea"><svg viewBox="0 0 480 190" preserveAspectRatio="none" role="img" aria-label={settings.title}>{[0,1,2,3].map(line=><line key={line} x1="34" x2="470" y1={20+line*48} y2={20+line*48} stroke="#e9edf2"/>)}{settings.type==='bar'?values.map((value,index)=>{const x=42+index*(420/values.length);const h=(value/max)*125;return <rect key={labels[index]} x={x} y={160-h} width={Math.max(12,Math.min(40,340/values.length))} height={h} rx="5" fill={colors[index%colors.length]}/> }):<><polyline fill="none" stroke="#4f83df" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={values.map((value,index)=>`${40+index*(420/Math.max(values.length-1,1))},${158-(value/max)*125}`).join(' ')}/>{values.map((value,index)=><circle key={labels[index]} cx={40+index*(420/Math.max(values.length-1,1))} cy={158-(value/max)*125} r="4" fill="white" stroke="#4f83df" strokeWidth="3"/>)}</>}<g className="plotLabels">{labels.map((label,index)=><text key={label} x={42+index*(420/Math.max(labels.length,1))} y="180">{label}</text>)}</g></svg></div>}
    </section>;
}
function Metric({label,value,icon,tone,onClick}:{label:string;value:number;icon:React.ReactNode;tone:string;onClick:()=>void}) { return <button className="metricCard" onClick={onClick}><span className={`metricIcon ${tone}`}>{icon}</span><span className="metricLabel">{label}</span><b>{value}</b><ChevronRight className="metricChevron" size={15}/></button>; }
function PanelHeading({title,subtitle,icon,action}:{title:string;subtitle?:string;icon?:React.ReactNode;action?:React.ReactNode}) {return <div className="panelHeading"><div><h2>{icon&&<span>{icon}</span>}{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>;}
function StatusPill({status}:{status:string}) {return <span className={`statusPill ${statusTone(status)}`}><i/>{status}</span>;}
function statusTone(status:string) {return status==='Completed'?'tone-green':status==='In review'?'tone-violet':status==='New'?'tone-blue':status==='Information requested'?'tone-amber':status==='Documents received'?'tone-orange':status==='On hold'?'tone-gray':status==='Cancelled'?'tone-rose':'tone-teal';}
function EmptyState({title,copy,icon}:{title:string;copy:string;icon?:React.ReactNode}) {return <div className="emptyState">{icon&&<span>{icon}</span>}<b>{title}</b><small>{copy}</small></div>;}

function ApplicationsPage({rows,data,canCreate,filters,setFilters,sort,setSort,setSortDirection,onOpen,onCreate}:{rows:TaxApplication[];data:DemoData;canCreate:boolean;filters:AppFilters;setFilters:React.Dispatch<React.SetStateAction<AppFilters>>;sort:string;setSort:React.Dispatch<React.SetStateAction<any>>;setSortDirection:React.Dispatch<React.SetStateAction<number>>;onOpen:(id:number)=>void;onCreate:()=>void}) {
  const set=(key:keyof AppFilters,value:string|boolean)=>setFilters(current=>({...current,[key]:value}));
  const sortBy=(value:any)=>{if(sort===value)setSortDirection(current=>current*-1);else{setSort(value);setSortDirection(1)}};
  return <><PageTitle eyebrow="WORK QUEUE" title="Applications" description="Track every return from intake through completion." action={canCreate&&<button className="button primary" onClick={onCreate}><Plus size={17}/> New application</button>}/>
    <div className="toolbar"><label className="searchBox"><Search size={17}/><input aria-label="Search by customer or application ID" placeholder="Search customer or application ID…" value={filters.search} onChange={event=>set('search',event.target.value)}/>{filters.search&&<button aria-label="Clear search" onClick={()=>set('search','')}><X size={14}/></button>}</label>
      <label className="srOnly" htmlFor="filter-status">Status</label><select id="filter-status" value={filters.status} onChange={event=>set('status',event.target.value)}><option value="">All statuses</option>{data.statuses.map(status=><option key={status}>{status}</option>)}</select>
      <label className="srOnly" htmlFor="filter-year">Tax year</label><select id="filter-year" value={filters.year} onChange={event=>set('year',event.target.value)}><option value="">All tax years</option>{[2026,2025,2024,2023].map(year=><option key={year}>{year}</option>)}</select>
      <label className="srOnly" htmlFor="filter-staff">Assigned staff</label><select id="filter-staff" value={filters.staff} onChange={event=>set('staff',event.target.value)}><option value="">All staff</option>{data.staff.map(staff=><option key={staff}>{staff}</option>)}</select>
      <button className={`filterButton ${filters.overdue?'selected':''}`} aria-pressed={filters.overdue} onClick={()=>set('overdue',!filters.overdue)}><SlidersHorizontal size={15}/> Overdue</button>
    </div>
    <div className="surface tableSurface"><div className="tableTopline"><span>{rows.length} application{rows.length===1?'':'s'}</span><label>Sort by <select value={sort} onChange={event=>sortBy(event.target.value)}><option value="dueDate">Due date</option><option value="customer">Customer</option><option value="status">Status</option><option value="updatedAt">Last updated</option></select><button className="sortButton" aria-label="Change sort direction" onClick={()=>setSortDirection(current=>current*-1)}><ArrowDownUp size={15}/></button></label></div>
      {rows.length?<div className="tableScroll"><table><thead><tr><th><button onClick={()=>sortBy('id')}>APPLICATION</button></th><th><button onClick={()=>sortBy('customer')}>CUSTOMER</button></th><th>TAX YEAR</th><th>TYPE</th><th><button onClick={()=>sortBy('status')}>STATUS</button></th><th>ASSIGNED TO</th><th><button onClick={()=>sortBy('dueDate')}>DUE DATE</button></th><th>FILES</th></tr></thead><tbody>{rows.map(app=>{const customer=customerFor(data,app);const missing=app.checklist.filter(file=>!file.received).length;return <tr key={app.id} onClick={()=>onOpen(app.id)} tabIndex={0} onKeyDown={event=>event.key==='Enter'&&onOpen(app.id)}><td className="appId">#{String(app.id).padStart(5,'0')}</td><td><b>{customer?.name}</b><small>{app.priority==='High'&&<em>High priority · </em>}{app.type}</small></td><td>{app.taxYear}</td><td>{app.type}</td><td><StatusPill status={app.status}/></td><td>{app.staff||'Unassigned'}</td><td className={isOverdue(app)?'lateDate':''}>{formatDate(app.dueDate)}</td><td>{missing?<span className="missingCount">{missing} missing</span>:<span className="completeCount">Complete</span>}</td></tr>})}</tbody></table></div>:<EmptyState title="No applications found" copy="Try another search or adjust the filters." icon={<FileText size={24}/>}/>}
    </div>
  </>;
}

function ApplicationDetail({application,data,canEdit,canCreate,canDelete,onBack,onChange,onNote,onToggleFile,onAddFile,onAddTask,onEdit,onEditTask,onToggleTask,onArchive,onDelete,onAttach,onOpenAttachment,onRenameAttachment,onRemoveAttachment}:{application:TaxApplication;data:DemoData;canEdit:boolean;canCreate:boolean;canDelete:boolean;onBack:()=>void;onChange:(id:number,patch:Partial<TaxApplication>,detail:string)=>void;onNote:(id:number,body:string)=>void;onToggleFile:(appId:number,fileId:number,received:boolean)=>void;onAddFile:(appId:number,label:string)=>void;onAddTask:()=>void;onEdit:()=>void;onEditTask:(id:number)=>void;onToggleTask:(id:number,completed:boolean)=>void;onArchive:()=>void;onDelete:()=>void;onAttach:(application:TaxApplication,checklistId:number,file:File)=>void;onOpenAttachment:(id:string,download?:boolean)=>void;onRenameAttachment:(applicationId:number,checklistId:number,fileId:string,name:string)=>void;onRemoveAttachment:(applicationId:number,checklistId:number,fileId:string)=>void}) {
  const [note,setNote]=useState('');const [newFile,setNewFile]=useState('');const [fileChoice,setFileChoice]=useState('');
  const customer=customerFor(data,application);const tasks=data.tasks.filter(task=>task.applicationId===application.id);
  const setField=(field:keyof TaxApplication,value:string)=>{onChange(application.id,{[field]:value} as Partial<TaxApplication>,`${field==='staff'?'Assigned to':field==='status'?'Status changed to':field==='dueDate'?'Due date changed to':'Priority changed to'} ${value||'Unassigned'}`)};
  return <>
    <div className="detailToolbar"><button className="backButton" onClick={onBack}><ArrowLeft size={16}/> Applications</button><div className="detailActions">{canDelete&&<button className="button danger" onClick={onDelete}><Trash2 size={15}/> Delete</button>}{canDelete&&<button className="button secondary" onClick={()=>{if(window.confirm('Archive this application? It will be hidden from active lists.'))onArchive()}}>Archive</button>}{canEdit&&<button className="button primary" onClick={onEdit}>Edit application</button>}</div></div>
    <div className="detailHero"><div><div className="eyebrow">APPLICATION #{String(application.id).padStart(5,'0')} · TAX YEAR {application.taxYear}</div><h1>{customer?.name||'Unknown customer'}</h1><p>{application.type} tax application <span>·</span> Added {formatDate(application.createdAt.slice(0,10))}</p></div><StatusPill status={application.status}/></div>
    <div className="detailLayout"><div className="detailMain">
      <section className="surface detailCard"><PanelHeading title="Application overview" subtitle="Update the current owner and timeline" icon={<FileText size={18}/>}/><div className="overviewFields">
        <label>Status<select disabled={!canEdit} value={application.status} onChange={event=>setField('status',event.target.value)}>{data.statuses.map(status=><option key={status}>{status}</option>)}</select></label>
        <label>Assigned staff<select disabled={!canEdit} value={application.staff} onChange={event=>setField('staff',event.target.value)}><option value="">Unassigned</option>{data.staff.map(staff=><option key={staff}>{staff}</option>)}</select></label>
        <label>Due date<input disabled={!canEdit} type="date" value={application.dueDate} onChange={event=>setField('dueDate',event.target.value)}/></label>
        <label>Priority<select disabled={!canEdit} value={application.priority} onChange={event=>setField('priority',event.target.value)}>{['Low','Normal','High'].map(priority=><option key={priority}>{priority}</option>)}</select></label>
      </div></section>
      <section className="surface detailCard"><PanelHeading title="Requested files" subtitle="Checklist and fictional demo attachments stored in this browser only" icon={<FileCheck2 size={18}/>} action={canEdit&&<div className="inlineAdd"><label className="srOnly" htmlFor="file-category">Choose requested file</label><select id="file-category" disabled={!canEdit} value={fileChoice} onChange={event=>{setFileChoice(event.target.value);if(event.target.value&&event.target.value!=='custom'){onAddFile(application.id,event.target.value);setFileChoice('')}}}><option value="">Add requested file…</option>{['Photo ID','Income statements','Deduction records','W-2','1099 forms','Prior-year return','Business income records','Mortgage interest statement'].map(label=><option key={label}>{label}</option>)}<option value="custom">Custom item…</option></select></div>}/>
        {fileChoice==='custom'&&<form className="customFileAdd" onSubmit={event=>{event.preventDefault();if(newFile.trim()){onAddFile(application.id,newFile);setNewFile('');setFileChoice('')}}}><label className="srOnly" htmlFor="new-checklist-item">Custom requested file name</label><input id="new-checklist-item" value={newFile} onChange={event=>setNewFile(event.target.value)} placeholder="Custom item name"/><button className="button secondary" disabled={!newFile.trim()}><Plus size={14}/> Add item</button></form>}
        <div className="fileSafetyHint"><ShieldAlert size={14}/> Use fictional sample files only. Never select real taxpayer documents.</div>
        <div className="checklist">{application.checklist.map(file=><div className="checkRow fileCheckRow" key={file.id}><input type="checkbox" aria-label={`Mark ${file.label} received`} checked={file.received} disabled={!canEdit} onChange={event=>onToggleFile(application.id,file.id,event.target.checked)}/><span className="fileGlyph"><FileCheck2 size={16}/></span><span className="rowGrow"><b>{file.label}</b><small>{file.received?'Received':'Requested'}{file.updatedAt?` · ${formatDate(file.updatedAt.slice(0,10))}`:''}</small></span><span className={file.received?'completeCount':'missingCount'}>{file.received?'Received':'Missing'}</span>{canEdit&&<label className="button secondary attachButton"><Paperclip size={14}/> Attach demo file<input type="file" onChange={event=>{const selected=event.currentTarget.files?.[0];if(selected)onAttach(application,file.id,selected);event.currentTarget.value=''}}/></label>}{(file.attachments||[]).filter(item=>!item.deletedAt).map(item=><div className="attachmentRow" key={item.id}><button className="attachmentName" onClick={()=>onOpenAttachment(item.id)} title="Open attachment"><Paperclip size={13}/>{item.name}</button><button className="iconBtn tinyIcon" aria-label={`Download ${item.name}`} onClick={()=>onOpenAttachment(item.id,true)}><Download size={14}/></button>{canEdit&&<button className="iconBtn tinyIcon" aria-label={`Rename ${item.name}`} onClick={()=>onRenameAttachment(application.id,file.id,item.id,item.name)}><Pencil size={14}/></button>}{canDelete&&<button className="iconBtn tinyIcon dangerText" aria-label={`Remove ${item.name}`} onClick={()=>onRemoveAttachment(application.id,file.id,item.id)}><Trash2 size={14}/></button>}</div>)}</div>)}</div>
      </section>
      <section className="surface detailCard"><PanelHeading title="Internal notes" subtitle="Visible to staff in this browser demo" icon={<FileText size={18}/>}/>{canEdit&&<form className="noteForm" onSubmit={event=>{event.preventDefault();onNote(application.id,note);setNote('')}}><label className="srOnly" htmlFor="internal-note">Internal note</label><textarea id="internal-note" value={note} onChange={event=>setNote(event.target.value)} placeholder="Write an internal note…"/><button className="button primary" disabled={!note.trim()}><Plus size={15}/> Add note</button></form>}{application.notes.map(item=><div className="noteRow" key={item.id}><div className="avatar small">{initials(item.staff)}</div><div><b>{item.staff} <small>· {since(item.createdAt)}</small></b><p>{item.body}</p></div></div>)}</section>
    </div><aside className="detailSide">
      <section className="surface detailCard customerSummary"><PanelHeading title="Customer" icon={<Users size={17}/>}/><b>{customer?.name}</b><p>{customer?.email}</p><p>{customer?.phone}</p><div className="divider"/><small>APPLICATION</small><b>{application.taxYear} · {application.type}</b></section>
      <section className="surface detailCard"><PanelHeading title="Activity history" icon={<Activity size={18}/>}/>{data.activity.filter(event=>event.applicationId===application.id).slice(0,10).map(event=><div className="timelineItem" key={event.id}><i/><b>{event.detail}</b><small>{formatDate(event.createdAt.slice(0,10))} · {event.staff}</small></div>)}</section>
      <section className="surface detailCard"><PanelHeading title="Follow-up tasks" icon={<ClipboardList size={18}/>} action={canCreate&&<button className="textButton" onClick={onAddTask}><Plus size={14}/> Add</button>}/>{tasks.length?tasks.map(task=><div className="linkedTask" key={task.id}>{canEdit&&<input type="checkbox" aria-label={task.completed?'Reopen task':'Complete task'} checked={task.completed} onChange={event=>onToggleTask(task.id,event.target.checked)}/>}<button className="taskLink" disabled={!canEdit} onClick={()=>onEditTask(task.id)}>{task.title}</button><small>{formatDate(task.dueDate)}</small></div>):<EmptyState title="No linked tasks" copy="Add a follow-up task for this application."/>}</section>
    </aside></div>
  </>;
}

function CustomersPage({data,canCreate,canEdit,canDelete,onDelete,onCreate,onView,onEdit}:{data:DemoData;canCreate:boolean;canEdit:boolean;canDelete:boolean;onDelete:(id:number)=>void;onCreate:()=>void;onView:(id:number)=>void;onEdit:(id:number)=>void}) {
  const [search,setSearch]=useState('');const needle=search.toLowerCase().trim();
  const rows=data.customers.filter(customer=>!customer.archivedAt&&(customer.name.toLowerCase().includes(needle)||customer.email.toLowerCase().includes(needle)||(customer.legalName||'').toLowerCase().includes(needle)));
  return <><PageTitle eyebrow="PEOPLE" title="Customers" description="Fictional sample records linked to tax applications." action={canCreate&&<button className="button primary" onClick={onCreate}><Plus size={17}/> New customer</button>}/>
    <div className="toolbar"><label className="searchBox"><Search size={17}/><input aria-label="Search customers" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search by name or email…"/></label><span className="resultsLabel">{rows.length} customers</span></div>
    {rows.length?<div className="customerGrid">{rows.map(customer=>{const count=data.applications.filter(app=>app.customerId===customer.id&&!app.archived&&!app.deletedAt).length;const latest=data.activity.find(event=>event.customerId===customer.id);return <article className="customerCard surface" key={customer.id}><button className="customerView" onClick={()=>onView(customer.id)} aria-label={`View ${customer.name}`}><div className="customerAvatar">{initials(customer.preferredName||customer.name)}</div><span className="rowGrow"><b>{customer.preferredName||customer.name}</b><small>{customer.legalName||customer.name} · {customer.email||'No email'}</small></span><ChevronRight size={16}/></button><div className="customerMeta"><span><FileText size={14}/>{count} applications</span><span><Activity size={14}/>{latest?since(latest.createdAt):'No activity yet'}</span></div><div className="customerCardFoot"><span>{customer.phone||'No phone'}</span><span>{canEdit&&<button className="tinyButton" onClick={()=>onEdit(customer.id)}>Edit</button>}{canDelete&&<button className="tinyButton dangerText" onClick={()=>onDelete(customer.id)}>Archive</button>}</span></div></article>})}</div>:<EmptyState title="No customers found" copy="Try another search or add a customer." icon={<Users size={24}/>}/>}</>;
}
function CustomerViewer({customer,applications,canEdit,canDelete,onDelete,onClose,onEdit,onOpenApplication}:{customer:Customer;applications:TaxApplication[];canEdit:boolean;canDelete:boolean;onDelete:()=>void;onClose:()=>void;onEdit:()=>void;onOpenApplication:(id:number)=>void}) {
  return <Modal title="Customer details" onClose={onClose}><div className="customerDetail"><div className="customerAvatar large">{initials(customer.preferredName||customer.name)}</div><h2>{customer.preferredName||customer.name}</h2><p>Legal name: {customer.legalName||customer.name}</p><p>{customer.email||'No email'} · {customer.phone||'No phone'}</p><div className="customerDetailsGrid">{[['Mailing address',[customer.street,customer.city,customer.state,customer.zip].filter(Boolean).join(', ')||'Not provided'],['Filing status',customer.filingStatus||'Not provided'],['Preferred contact',customer.preferredContact||'Not provided'],['Dependents',String(customer.dependents??0)]].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div>{customer.internalNotes&&<div className="customerNote"><b>Internal notes</b><p>{customer.internalNotes}</p></div>}<div className="customerViewerActions">{canEdit&&<button className="button secondary" onClick={onEdit}>Edit customer</button>}{canDelete&&<button className="button danger" onClick={onDelete}>Move to Previous Customers</button>}</div><div className="divider"/><h3>Applications</h3>{applications.length?applications.map(app=><button className="customerAppLink" key={app.id} onClick={()=>onOpenApplication(app.id)}><span>#{String(app.id).padStart(5,'0')} · {app.taxYear}</span><StatusPill status={app.status}/></button>):<small>No applications yet.</small>}</div></Modal>;
}

function TasksPage({tasks,data,canCreate,canEdit,filter,setFilter,onCreate,onEdit,onToggle,onOpenApplication}:{tasks:Task[];data:DemoData;canCreate:boolean;canEdit:boolean;filter:{state:string;staff:string;due:string};setFilter:React.Dispatch<React.SetStateAction<{state:string;staff:string;due:string}>>;onCreate:()=>void;onEdit:(id:number)=>void;onToggle:(id:number,completed:boolean)=>void;onOpenApplication:(id:number)=>void}) {
  const update=(key:'state'|'staff'|'due',value:string)=>setFilter(current=>({...current,[key]:value}));
  return <><PageTitle eyebrow="FOLLOW-UPS" title="Tasks" description="Keep next steps visible and connected to applications." action={canCreate&&<button className="button primary" onClick={onCreate}><Plus size={17}/> New task</button>}/>
    <div className="toolbar"><label className="srOnly" htmlFor="task-state">Task status</label><select id="task-state" value={filter.state} onChange={event=>update('state',event.target.value)}><option value="open">Open tasks</option><option value="all">All tasks</option><option value="done">Completed tasks</option></select><label className="srOnly" htmlFor="task-staff">Assignee</label><select id="task-staff" value={filter.staff} onChange={event=>update('staff',event.target.value)}><option value="">All assignees</option>{data.staff.map(name=><option key={name}>{name}</option>)}</select><label className="srOnly" htmlFor="task-due">Due date</label><select id="task-due" value={filter.due} onChange={event=>update('due',event.target.value)}><option value="">Any due date</option><option value="overdue">Overdue</option><option value="upcoming">Upcoming</option></select><span className="resultsLabel">{tasks.length} tasks</span></div>
    {tasks.length?<div className="taskList">{tasks.map(task=>{const app=data.applications.find(item=>item.id===task.applicationId);const customer=app&&customerFor(data,app);return <article className={`taskCard surface ${task.completed?'isDone':''}`} key={task.id}>{canEdit&&<input aria-label={task.completed?'Reopen task':'Complete task'} type="checkbox" checked={task.completed} onChange={event=>onToggle(task.id,event.target.checked)}/>}<div className="rowGrow"><b>{task.title}</b><button className="taskContext" onClick={()=>app&&onOpenApplication(app.id)}>{customer?.name} · Application #{String(task.applicationId).padStart(5,'0')}</button></div><span className="taskStaff"><span className="avatar tiny">{initials(task.staff||'?')}</span>{task.staff||'Unassigned'}</span><span className={task.dueDate<localDate()&&!task.completed?'lateDate':''}><CalendarDays size={14}/>{formatDate(task.dueDate)}</span>{canEdit&&<button className="tinyButton" onClick={()=>onEdit(task.id)}>Edit</button>}</article>})}</div>:<EmptyState title="No tasks in this view" copy="Change the filters or create a follow-up task." icon={<ListTodo size={24}/>}/>}</>;
}

function PreviousCustomers({data,canRestore,onRestore}:{data:DemoData;canRestore:boolean;onRestore:(id:number)=>void}){
  const rows=data.customers.filter(customer=>customer.archivedAt);
  return <><PageTitle eyebrow="CUSTOMER ARCHIVE" title="Previous Customers" description="Archived customer records remain linked to their applications and activity history."/>{rows.length?<div className="surface tableSurface"><div className="tableScroll"><table><thead><tr><th>CUSTOMER</th><th>EMAIL</th><th>APPLICATIONS</th><th>ARCHIVED</th><th/></tr></thead><tbody>{rows.map(customer=><tr key={customer.id}><td><b>{customer.preferredName||customer.name}</b><small>{customer.legalName||customer.name}</small></td><td>{customer.email||'—'}</td><td>{data.applications.filter(app=>app.customerId===customer.id).length}</td><td>{formatDate(customer.archivedAt?.slice(0,10))}</td><td>{canRestore&&<button className="button secondary smallButton" onClick={()=>onRestore(customer.id)}><RotateCcw size={14}/> Restore</button>}</td></tr>)}</tbody></table></div></div>:<EmptyState title="No previous customers" copy="Customers moved out of the active list will appear here." icon={<Archive size={24}/>}/>}</>;
}
function TrashPage({data,canRestore,canDelete,onRestore,onDelete,onOpenAttachment,onRestoreAttachment,onDeleteAttachment}:{data:DemoData;canRestore:boolean;canDelete:boolean;onRestore:(id:number)=>void;onDelete:(id:number)=>void;onOpenAttachment:(id:string,download?:boolean)=>void;onRestoreAttachment:(applicationId:number,checklistId:number,fileId:string)=>void;onDeleteAttachment:(applicationId:number,checklistId:number,fileId:string)=>void}){
  const applications=data.applications.filter(app=>app.deletedAt);
  const files=data.applications.flatMap(app=>app.checklist.flatMap(item=>(item.attachments||[]).filter(file=>file.deletedAt||app.deletedAt).map(file=>({app,item,file}))));
  return <>
    <PageTitle eyebrow="RECOVERY" title="Trash" description="Deleted applications and local demo attachments stay here until permanently removed."/>
    <section className="surface settingsCard trashSection">
      <PanelHeading title="Deleted applications" subtitle={`${applications.length} applications in Trash`} icon={<Trash2 size={18}/>}/>
      {applications.length?applications.map(app=>{
        const customer=customerFor(data,app);
        return <div className="trashRow" key={app.id}>
          <span className="trashGlyph"><FileText size={17}/></span>
          <span className="rowGrow"><b>Application #{String(app.id).padStart(5,'0')} · {customer?.preferredName||customer?.name||'Customer deleted'}</b><small>{app.taxYear} · {app.type} · Deleted {formatDate(app.deletedAt?.slice(0,10))}</small></span>
          <div className="trashActions">{canRestore&&<button className="button secondary smallButton" onClick={()=>onRestore(app.id)}><RotateCcw size={14}/> Restore</button>}{canDelete&&<button className="button danger smallButton" onClick={()=>onDelete(app.id)}><Trash2 size={14}/> Delete forever</button>}</div>
        </div>;
      }):<EmptyState title="Trash is empty" copy="Deleted applications will appear here." icon={<Trash2 size={24}/>}/>}
    </section>
    <section className="surface settingsCard trashSection">
      <PanelHeading title="Deleted demo files" subtitle={`${files.length} attachments in Trash · files remain only in this browser`} icon={<Paperclip size={18}/>}/>
      {files.length?files.map(({app,item,file})=>{
        const customer=customerFor(data,app);
        return <div className="trashRow" key={file.id}>
          <span className="trashGlyph"><Paperclip size={17}/></span>
          <span className="rowGrow"><button className="attachmentName" onClick={()=>onOpenAttachment(file.id)}>{file.name}</button><small>{customer?.preferredName||customer?.name} · Application #{String(app.id).padStart(5,'0')} · {item.label}</small><small>Deleted {formatDate((file.deletedAt||app.deletedAt)?.slice(0,10))}</small></span>
          <div className="trashActions">{!app.deletedAt&&file.deletedAt&&canRestore&&<button className="button secondary smallButton" onClick={()=>onRestoreAttachment(app.id,item.id,file.id)}><RotateCcw size={14}/> Restore file</button>}{app.deletedAt&&<small className="muted">Restore the application to recover linked files</small>}{canDelete&&<button className="button danger smallButton" onClick={()=>onDeleteAttachment(app.id,item.id,file.id)}><Trash2 size={14}/> Delete forever</button>}</div>
        </div>;
      }):<EmptyState title="No deleted demo files" copy="Files removed from a checklist or application will appear here." icon={<Paperclip size={24}/>}/>}
    </section>
  </>;
}

function SettingsPage({data,currentUser,onAddStaff,onDeleteStaff,onAddStatus,onRenameStaff,onRenameStatus,onReset,onExport,onManageUsers,onEditCharts}:{data:DemoData;currentUser:DemoUser;onAddStaff:()=>void;onDeleteStaff:(user:DemoUser)=>void;onAddStatus:()=>void;onRenameStaff:(previous:string,nextName:string)=>void;onRenameStatus:(previous:string,nextName:string)=>void;onReset:()=>void;onExport:(kind:'customers'|'applications')=>void;onManageUsers:(users:DemoUser[])=>void;onEditCharts:()=>void}) {
  const rename=(kind:'staff'|'status',current:string)=>{const value=window.prompt(kind==='staff'?'Rename staff member':'Rename workflow status',current);if(value?.trim())kind==='staff'?onRenameStaff(current,value):onRenameStatus(current,value)};
  const isAdmin=currentUser.role==='Admin';
  const canManageWorkflow=isAdmin||currentUser.permissions.actions.includes('manage');
  function toggleUser(user:DemoUser,group:'modules'|'actions',value:string){onManageUsers(data.users.map(item=>item.id!==user.id?item:{...item,permissions:{...item.permissions,[group]:item.permissions[group].includes(value)?item.permissions[group].filter(entry=>entry!==value):[...item.permissions[group],value]}}))}
  function toggleEnabled(user:DemoUser){onManageUsers(data.users.map(item=>item.id===user.id?{...item,enabled:!item.enabled}:item))}
  const modules=['Dashboard','Applications','Customers','Tasks','Settings','Trash','Previous Customers'];const actions=['view','create','edit','delete','export','manage'];
  return <><PageTitle eyebrow="WORKSPACE" title="Settings" description="Manage local demo profiles, workflow options, and sample data."/>
    {isAdmin&&<section className="surface settingsCard accessSettings"><PanelHeading title="Staff accounts & access" subtitle="Local demo profiles only · account changes apply in this browser" icon={<ShieldCheck size={18}/>} action={<button className="button secondary smallButton" onClick={onAddStaff}><UserPlus size={15}/> Add staff profile</button>}/><div className="adminAccountRow"><span className="avatar tiny">{initials(data.users.find(user=>user.role==='Admin')?.name||'Admin')}</span><span className="rowGrow"><b>{data.users.find(user=>user.role==='Admin')?.name} · Admin</b><small>{data.users.find(user=>user.role==='Admin')?.email} · Admin controls always enabled</small></span><span className="activeLabel">Active</span></div><div className="accessList">{data.users.filter(user=>user.role==='Staff').map(user=>{const appsAssigned=data.applications.filter(app=>app.staff===user.name).length;const tasksAssigned=data.tasks.filter(task=>task.staff===user.name).length;return <details className="staffAccessCard" key={user.id}><summary><span className="avatar tiny">{initials(user.name)}</span><span className="rowGrow"><b>{user.name}</b><small>{user.email} · {appsAssigned} applications · {tasksAssigned} tasks assigned</small></span><span className={`accountStatus ${user.enabled?'enabled':'disabled'}`}>{user.enabled?'Active':'Disabled'}</span><ChevronDown size={15}/></summary><div className="accessEditor"><div className="accessEditorToolbar"><div><b>Module access</b><small>Choose screens available after sign-in.</small></div><button className="tinyButton" onClick={event=>{event.preventDefault();const name=window.prompt('Rename staff profile',user.name)?.trim();if(name)onRenameStaff(user.name,name)}}>Rename profile</button></div><div className="permissionGrid">{modules.map(module=><label key={module}><input type="checkbox" checked={user.permissions.modules.includes(module)} onChange={()=>toggleUser(user,'modules',module)}/>{module}</label>)}</div><div className="accessEditorToolbar actionsLabel"><div><b>Allowed actions</b><small>Permissions apply throughout enabled modules.</small></div></div><div className="permissionGrid actionPermissions">{actions.map(action=><label key={action}><input type="checkbox" checked={user.permissions.actions.includes(action)} onChange={()=>toggleUser(user,'actions',action)}/>{action[0].toUpperCase()+action.slice(1)}</label>)}</div><div className="staffAccountActions"><button className="button secondary" onClick={()=>toggleEnabled(user)}>{user.enabled?<EyeOff size={14}/>:<Eye size={14}/>} {user.enabled?'Disable account':'Restore access'}</button><button className="button danger" onClick={()=>onDeleteStaff(user)}><Trash2 size={14}/> Delete staff account</button></div></div></details>})}</div><p className="presenceNote">Account status is a local enabled/disabled setting. This prototype does not track online presence across devices.</p></section>}
    <div className="settingsGrid"><section className="surface settingsCard"><PanelHeading title="Workflow statuses" subtitle="Editable demo defaults · not confirmed client requirements" action={canManageWorkflow&&<button className="button secondary smallButton" onClick={onAddStatus}><Plus size={15}/> Add status</button>}/>{data.statuses.map((status,index)=><div className="settingRow" key={status}><span className="ordinal">{String(index+1).padStart(2,'0')}</span><StatusPill status={status}/><span className="rowGrow"/>{canManageWorkflow&&<button className="tinyButton" onClick={()=>rename('status',status)}>Rename</button>}</div>)}</section>
      <section className="surface settingsCard"><PanelHeading title="Staff assignments" subtitle="Used by applications and tasks"/>{data.staff.map((staff,index)=><div className="settingRow" key={`${staff}-${index}`}><span className="avatar tiny">{initials(staff)}</span><b>{staff}</b><span className="rowGrow"/><span className="accountStatus enabled">Active</span>{isAdmin&&<button className="tinyButton" onClick={()=>rename('staff',staff)}>Rename</button>}</div>)}</section>
      <section className="surface settingsCard"><PanelHeading title="CSV export" subtitle="Save a copy of fictional records to your computer" icon={<Download size={18}/>}/>{currentUser.permissions.actions.includes('export')?<div className="exportActions"><button className="button secondary" onClick={()=>onExport('customers')}><Download size={15}/> Customers CSV</button><button className="button secondary" onClick={()=>onExport('applications')}><Download size={15}/> Applications CSV</button></div>:<p className="muted">CSV export is not enabled for this profile.</p>}<small className="muted">Exports contain only the data currently stored in this browser.</small></section>
      {isAdmin&&<><section className="surface settingsCard"><PanelHeading title="Dashboard charts" subtitle="Local titles, metrics, chart types, and filters" icon={<BarChart3 size={18}/>}/><p>Adjust the three dashboard charts with local SVG rendering.</p><button className="button secondary" onClick={onEditCharts}>Open dashboard chart settings</button></section><section className="surface settingsCard resetCard"><PanelHeading title="Reset demo data" subtitle="Restore the original fictional sample records" icon={<ShieldAlert size={18}/>}/><p>This clears local edits, notes, added tasks, profile changes, and chart preferences.</p><button className="button danger" onClick={onReset}>Reset demo data…</button></section></>}
    </div>
    <div className="safetyFootnote"><ShieldAlert size={17}/><span><b>Prototype safety reminder</b><br/>Demo sign-in and permissions are UI controls only. They are not secure authentication or access controls. Never add real taxpayer information or documents.</span></div>
  </>;
}

function ApplicationForm({data,existing,onSave}:{data:DemoData;existing?:TaxApplication;onSave:(values:Omit<TaxApplication,'id'|'createdAt'|'updatedAt'|'archived'|'checklist'|'notes'>)=>void}) {
  const [error,setError]=useState('');
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=new FormData(event.currentTarget);const customerId=Number(form.get('customerId'));const taxYear=Number(form.get('taxYear'));const customer=data.customers.find(item=>item.id===customerId);if(!customer||!taxYear){setError('Choose a customer and tax year.');return;}onSave({customerId,taxYear,type:String(form.get('type')) as TaxApplication['type'],status:String(form.get('status')),staff:String(form.get('staff')||''),dueDate:String(form.get('dueDate')||''),priority:String(form.get('priority')) as TaxApplication['priority']});}
  return <form className="formStack" onSubmit={submit}><label>Customer<select name="customerId" defaultValue={existing?.customerId||''} required><option value="" disabled>Select a customer</option>{data.customers.filter(customer=>!customer.archivedAt).map(customer=><option key={customer.id} value={customer.id}>{customer.preferredName||customer.name}</option>)}</select></label><div className="formColumns"><label>Tax year<select name="taxYear" defaultValue={existing?.taxYear||2026}>{[2026,2025,2024,2023].map(year=><option key={year}>{year}</option>)}</select></label><label>Application type<select name="type" defaultValue={existing?.type||'Individual'}><option>Individual</option><option>Business</option></select></label></div><div className="formColumns"><label>Status<select name="status" defaultValue={existing?.status||data.statuses[0]}>{data.statuses.map(status=><option key={status}>{status}</option>)}</select></label><label>Assigned staff<select name="staff" defaultValue={existing?.staff||''}><option value="">Unassigned</option>{data.staff.map(staff=><option key={staff}>{staff}</option>)}</select></label></div><div className="formColumns"><label>Due date<input name="dueDate" type="date" defaultValue={existing?.dueDate||localDate(30)}/></label><label>Priority<select name="priority" defaultValue={existing?.priority||'Normal'}><option>Low</option><option>Normal</option><option>High</option></select></label></div>{error&&<p className="fieldError" role="alert">{error}</p>}<FormFooter submitLabel={existing?'Save application':'Create application'}/></form>;
}
function CustomerForm({existing,onSave}:{existing?:Customer;onSave:(values:Omit<Customer,'id'|'createdAt'|'updatedAt'>)=>void}) {
  const [error,setError]=useState('');
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=new FormData(event.currentTarget);const legalName=String(form.get('legalName')||'').trim();const preferredName=String(form.get('preferredName')||'').trim();if(!legalName){setError('Legal name is required.');return;}onSave({name:preferredName||legalName,legalName,preferredName,email:String(form.get('email')||'').trim(),phone:String(form.get('phone')||'').trim(),street:String(form.get('street')||'').trim(),city:String(form.get('city')||'').trim(),state:String(form.get('state')||'').trim(),zip:String(form.get('zip')||'').trim(),filingStatus:String(form.get('filingStatus')||''),preferredContact:String(form.get('preferredContact')||''),dependents:Number(form.get('dependents')||0),internalNotes:String(form.get('internalNotes')||'').trim()});}
  return <form className="formStack extendedCustomerForm" onSubmit={submit}><label>Legal name<input name="legalName" aria-label="Legal name" defaultValue={existing?.legalName||existing?.name} placeholder="e.g. Avery Example" required autoFocus/></label><label>Preferred name<input name="preferredName" defaultValue={existing?.preferredName} placeholder="Name to use in conversation"/></label><div className="formColumns"><label>Email<input name="email" type="email" defaultValue={existing?.email} placeholder="demo@example.test"/></label><label>Phone<input name="phone" defaultValue={existing?.phone} placeholder="(555) 010-0000"/></label></div><div className="formColumns"><label>Street<input name="street" defaultValue={existing?.street} placeholder="Street address"/></label><label>City<input name="city" defaultValue={existing?.city} placeholder="City"/></label></div><div className="formColumns threeColumns"><label>State<input name="state" maxLength={2} defaultValue={existing?.state} placeholder="CA"/></label><label>ZIP<input name="zip" inputMode="numeric" defaultValue={existing?.zip} placeholder="00000"/></label><label>Dependents<input name="dependents" type="number" min="0" max="20" defaultValue={existing?.dependents??0}/></label></div><div className="formColumns"><label>Filing status<select name="filingStatus" defaultValue={existing?.filingStatus||''}><option value="">Not specified</option>{['Single','Married filing jointly','Married filing separately','Head of household','Qualifying surviving spouse','Business'].map(value=><option key={value}>{value}</option>)}</select></label><label>Preferred contact<select name="preferredContact" defaultValue={existing?.preferredContact||''}><option value="">Not specified</option><option>Email</option><option>Phone</option><option>Mail</option></select></label></div><label>Internal notes<textarea name="internalNotes" defaultValue={existing?.internalNotes} placeholder="Optional internal intake notes" rows={3}/></label>{error&&<p className="fieldError" role="alert">{error}</p>}<FormFooter submitLabel={existing?'Save customer':'Add customer'}/></form>;
}
function TaskForm({data,existing,defaultApplication,onSave}:{data:DemoData;existing?:Task;defaultApplication?:number;onSave:(values:Omit<Task,'id'|'createdAt'|'completed'>)=>void}) {
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=new FormData(event.currentTarget);const title=String(form.get('title')||'').trim();const applicationId=Number(form.get('applicationId'));if(title&&applicationId)onSave({title,applicationId,dueDate:String(form.get('dueDate')||''),staff:String(form.get('staff')||'')});}
  return <form className="formStack" onSubmit={submit}><label>Linked application<select name="applicationId" defaultValue={existing?.applicationId||defaultApplication||''} required><option value="" disabled>Select an application</option>{data.applications.filter(app=>!app.archived&&!app.deletedAt).map(app=><option key={app.id} value={app.id}>{customerFor(data,app)?.name} · #{String(app.id).padStart(5,'0')}</option>)}</select></label><label>Task title<input name="title" defaultValue={existing?.title} placeholder="Follow up on missing records" required/></label><div className="formColumns"><label>Due date<input type="date" name="dueDate" defaultValue={existing?.dueDate||localDate(7)}/></label><label>Assigned staff<select name="staff" defaultValue={existing?.staff||''}><option value="">Unassigned</option>{data.staff.map(staff=><option key={staff}>{staff}</option>)}</select></label></div><FormFooter submitLabel={existing?'Save task':'Create task'}/></form>;
}
function NameForm({label,placeholder,onSave}:{label:string;placeholder:string;onSave:(name:string)=>void}) {
  const [error,setError]=useState('');
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=new FormData(event.currentTarget);const value=String(form.get('name')||'').trim();if(!value){setError(`${label} is required.`);return;}onSave(value);}
  return <form className="formStack" onSubmit={submit}><label>{label}<input name="name" placeholder={placeholder} required autoFocus/></label>{error&&<p className="fieldError">{error}</p>}<FormFooter submitLabel="Add"/></form>;
}
function FormFooter({submitLabel}:{submitLabel:string}) {return <div className="modalFooter"><button className="button primary">{submitLabel}</button></div>;}
function Modal({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}) {return <div className="modalBackdrop" onMouseDown={event=>event.target===event.currentTarget&&onClose()}><section className="modal" role="dialog" aria-modal="true" aria-label={title}><header className="modalHeader"><div><h2>{title}</h2><p>Saved only in this browser demo.</p></div><button className="iconBtn" aria-label="Close dialog" onClick={onClose}><X size={18}/></button></header>{children}</section></div>;}
function downloadFromSettings(data:DemoData,kind:'customers'|'applications') {
  const headers=kind==='customers'?['Customer ID','Name','Email','Phone','Applications']:['Application ID','Customer','Tax year','Type','Status','Assigned staff','Due date','Priority','Missing files'];
  const rows=kind==='customers'?data.customers.map(c=>[c.id,c.name,c.email,c.phone,data.applications.filter(a=>a.customerId===c.id&&!a.archived).length]):data.applications.filter(a=>!a.archived).map(a=>[a.id,customerFor(data,a)?.name,a.taxYear,a.type,a.status,a.staff,a.dueDate,a.priority,a.checklist.filter(item=>!item.received).length]);
  const csv=[headers,...rows].map(row=>row.map(value=>`"${String(value??'').replaceAll('"','""')}"`).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`taxdesk-${kind}.csv`;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
