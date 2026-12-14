import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function signInAdmin(user:ReturnType<typeof userEvent.setup>){
  await user.click(await screen.findByRole('button',{name:/alex\.admin@example\.test/}));
}

describe('TaxDesk Clean demo workflows', () => {
  it('recovers from malformed saved browser preferences instead of rendering blank', async () => {
    localStorage.setItem('taxdesk-clean-notifications-v1', '{broken json');
    localStorage.setItem('taxdesk-clean-demo-v1', '{broken json');
    const user=userEvent.setup();
    render(<App/>);
    expect(await screen.findByRole('heading',{name:'Sign in to TaxDesk'})).toBeTruthy();
    await signInAdmin(user);
    expect(await screen.findByText('Good morning, Alex')).toBeTruthy();
    expect(screen.getByRole('button',{name:'Notifications'})).toBeTruthy();
  });

  it('offers five demo profiles, keeps sign-in, and limits staff navigation', async () => {
    const user=userEvent.setup();render(<App/>);
    expect(await screen.findByRole('heading',{name:'Sign in to TaxDesk'})).toBeTruthy();
    expect(screen.getAllByRole('button').filter(button=>button.className.includes('demoAccount'))).toHaveLength(5);
    await user.click(screen.getByRole('button',{name:/staff1@example\.test/}));
    expect(await screen.findByText('Good morning, Jamie')).toBeTruthy();
    expect(screen.queryByRole('button',{name:/^Settings$/})).toBeNull();
    expect(screen.queryByRole('button',{name:/^Trash$/})).toBeNull();
    expect(localStorage.getItem('taxdesk-clean-session-v1')).toBe('staff-1');
    cleanup();render(<App/>);expect(await screen.findByText('Good morning, Jamie')).toBeTruthy();
    await user.click(screen.getByRole('button',{name:/Jamie Lee.*Staff/}));
    await user.click(screen.getByRole('button',{name:/Sign out/}));
    expect(await screen.findByRole('heading',{name:'Sign in to TaxDesk'})).toBeTruthy();
  });

  it('seeds sample records, adds/edits/views a customer, and saves changes locally', async () => {
    const user = userEvent.setup();
    render(<App/>);
    await signInAdmin(user);
    expect(await screen.findByText('Good morning, Alex')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Customers$/ }));
    expect(await screen.findByText('30 customers')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /New customer/ }));
    await user.type(screen.getByLabelText('Legal name'), 'Taylor Workflow Sample');
    await user.type(screen.getByLabelText('Email'), 'taylor@example.test');
    await user.type(screen.getByLabelText('Phone'), '(555) 010-9000');
    await user.click(screen.getByRole('button', { name: 'Add customer' }));
    expect(await screen.findByText('Taylor Workflow Sample')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'View Taylor Workflow Sample' }));
    expect(await screen.findByRole('dialog', { name: 'Customer details' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Edit customer' }));
    const nameInput = await screen.findByLabelText('Legal name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Taylor Edited Sample');
    await user.click(screen.getByRole('button', { name: 'Save customer' }));
    expect(await screen.findByText('Taylor Edited Sample')).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem('taxdesk-clean-demo-v1')||'{}');
    expect(saved.customers).toHaveLength(31);
  });

  it('updates an application, records a note and checklist change, and completes a task', async () => {
    const user = userEvent.setup();
    render(<App/>);
    await signInAdmin(user);
    await screen.findByText('Good morning, Alex');
    await user.click(screen.getByRole('button', { name: /Applications/ }));
    const rows = await screen.findAllByText('Avery Example');
    const row = rows[0];
    await user.click(row);
    expect(await screen.findByRole('heading', { name: 'Avery Example' })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Status'), 'Documents received');
    await user.type(screen.getByLabelText('Internal note'), 'Demo note for workflow check');
    await user.click(screen.getByRole('button', { name: /Add note/ }));
    expect(await screen.findByText('Demo note for workflow check')).toBeTruthy();
    const fileLabel = screen.getAllByText('Photo ID').map(element=>element.closest('.fileCheckRow')).find(Boolean);
    const checkbox = fileLabel?.querySelector('input[type="checkbox"]');
    expect(checkbox).toBeTruthy();
    await user.click(checkbox as HTMLInputElement);
    expect(await screen.findByText('Checklist updated')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Tasks/ }));
    const taskCheckboxes = await screen.findAllByRole('checkbox', { name: 'Complete task' });
    const taskCheckbox = taskCheckboxes[0];
    await user.click(taskCheckbox);
    expect(await screen.findByText('Task completed')).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem('taxdesk-clean-demo-v1')||'{}');
    expect(saved.applications.find((app:any)=>app.id===1).status).toBe('Documents received');
    expect(saved.applications.find((app:any)=>app.id===1).notes[0].body).toContain('Demo note');
    expect(saved.tasks.some((task:any)=>task.completed)).toBe(true);
  });

  it('exports CSV and resets the demo after confirmation', async () => {
    const user = userEvent.setup();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:taxdesk-demo');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(()=>{});
    render(<App/>);
    await signInAdmin(user);
    await user.click(screen.getByRole('button', { name: /Settings/ }));
    await user.click(screen.getByRole('button', { name: 'Customers CSV' }));
    expect(URL.createObjectURL).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Reset demo data/ }));
    expect(window.confirm).toHaveBeenCalled();
    expect(await screen.findByText('Good morning, Alex')).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem('taxdesk-clean-demo-v1')||'{}');
    expect(saved.customers).toHaveLength(30);
    expect(saved.applications).toHaveLength(40);
  });

  it('saves Admin chart preferences locally', async()=>{
    const user=userEvent.setup();render(<App/>);await signInAdmin(user);
    await user.click(screen.getByRole('button',{name:'Customize charts'}));
    const title=screen.getAllByLabelText('Chart title')[0];
    await user.clear(title);await user.type(title,'Intake trend demo');
    await user.selectOptions(screen.getAllByLabelText('Metric')[0],'tasks');
    await user.selectOptions(screen.getAllByLabelText('Chart type')[0],'bar');
    await user.selectOptions(screen.getAllByLabelText('Data filter')[0],'active');
    const saved=JSON.parse(localStorage.getItem('taxdesk-clean-demo-v1')||'{}');
    expect(saved.chartSettings[0].title).toBe('Intake trend demo');
    expect(saved.chartSettings[0]).toMatchObject({metric:'tasks',type:'bar',filter:'active'});
    expect(screen.getByRole('img',{name:'Intake trend demo'})).toBeTruthy();
  });

  it('lets Admin read notifications and manage a staff profile and actions',async()=>{
    const user=userEvent.setup();render(<App/>);await signInAdmin(user);
    await user.click(screen.getByRole('button',{name:'Notifications'}));
    expect((await screen.findAllByText('Upcoming due dates')).length).toBeGreaterThan(1);
    await user.click(screen.getByRole('button',{name:'Mark all read'}));
    expect(JSON.parse(localStorage.getItem('taxdesk-clean-notifications-v1')||'[]')).toHaveLength(3);
    await user.click(screen.getByRole('button',{name:/Alex Morgan.*Admin/}));
    expect(await screen.findByText('alex.admin@example.test')).toBeTruthy();
    await user.click(screen.getByRole('button',{name:/^Settings$/}));
    expect(await screen.findByText('Staff accounts & access')).toBeTruthy();
    const staffSummary=screen.getByText(/staff1@example\.test/).closest('summary') as HTMLElement;
    await user.click(staffSummary);
    const staffDetails=staffSummary.closest('details') as HTMLElement;
    await user.click(within(staffDetails).getByRole('checkbox',{name:'Export'}));
    await user.click(within(staffDetails).getByRole('button',{name:'Disable account'}));
    const saved=JSON.parse(localStorage.getItem('taxdesk-clean-demo-v1')||'{}');
    expect(saved.users.find((profile:any)=>profile.id==='staff-1').enabled).toBe(false);
    expect(saved.users.find((profile:any)=>profile.id==='staff-1').permissions.actions).toContain('export');
    await user.click(screen.getByRole('button',{name:/Alex Morgan.*Admin/}));
    await user.click(screen.getByRole('button',{name:/Sign out/}));
    expect((await screen.findByRole('button',{name:/Jamie Lee.*staff1@example\.test/})).hasAttribute('disabled')).toBe(true);
  });

  it('archives a customer and restores it from Previous Customers',async()=>{
    const user=userEvent.setup();render(<App/>);await signInAdmin(user);
    await user.click(screen.getByRole('button',{name:/^Customers$/}));
    const archiveButtons=screen.getAllByRole('button',{name:'Archive'});await user.click(archiveButtons[0]);
    await user.click(screen.getByRole('button',{name:/^Previous Customers$/}));
    expect((await screen.findAllByText('Avery Example')).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole('button',{name:/Restore/})[0]);
    expect(await screen.findByText('Customer restored')).toBeTruthy();
  });

  it('moves an application to Trash and restores it',async()=>{
    const user=userEvent.setup();render(<App/>);await signInAdmin(user);
    await user.click(screen.getByRole('button',{name:/^Applications$/}));
    await user.click((await screen.findAllByText('Avery Example'))[0]);
    await user.click(screen.getByRole('button',{name:/^Delete$/}));
    await user.click(screen.getByRole('button',{name:/^Trash$/}));
    expect(await screen.findByText(/Application #00001/)).toBeTruthy();
    await user.click(screen.getByRole('button',{name:/Restore/}));
    expect(await screen.findByText('Application restored')).toBeTruthy();
  });

  it('stores, opens, renames, trashes, restores, and permanently removes a fictional attachment',async()=>{
    const records=new Map<string,any>();
    const request=(result:any)=>{const req:any={result};setTimeout(()=>req.onsuccess?.(),0);return req};
    const objectStore:any={put:(record:any)=>{records.set(record.id,record);return request(record)},get:(key:string)=>request(records.get(key)),getAll:()=>request([...records.values()]),delete:(key:string)=>{records.delete(key);return request(undefined)},clear:()=>{records.clear();return request(undefined)}};
    const db:any={createObjectStore:()=>objectStore,transaction:()=>{const tx:any={objectStore:()=>objectStore};setTimeout(()=>tx.oncomplete?.(),0);return tx},close:()=>{}};
    vi.stubGlobal('indexedDB',{open:()=>{const req:any={result:db};setTimeout(()=>{req.onupgradeneeded?.();req.onsuccess?.()},0);return req}});
    vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:fictional');vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});vi.spyOn(window,'open').mockReturnValue({opener:null,location:{href:''},close:vi.fn()} as unknown as Window);vi.spyOn(window,'prompt').mockReturnValue('renamed-demo.txt');
    const user=userEvent.setup();render(<App/>);await signInAdmin(user);await user.click(screen.getByRole('button',{name:/^Applications$/}));await user.click((await screen.findAllByText('Avery Example'))[0]);
    const upload=screen.getAllByLabelText('Attach demo file')[0];await user.upload(upload,new File(['fictional local demo bytes'],'fictional-demo.txt',{type:'text/plain'}));
    expect(await screen.findByRole('button',{name:'fictional-demo.txt'})).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'fictional-demo.txt'}));await waitFor(()=>expect(URL.createObjectURL).toHaveBeenCalled());
    await user.click(screen.getByRole('button',{name:'Download fictional-demo.txt'}));await waitFor(()=>expect(URL.createObjectURL).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button',{name:'Rename fictional-demo.txt'}));expect(await screen.findByRole('button',{name:'renamed-demo.txt'})).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'Remove renamed-demo.txt'}));await user.click(screen.getByRole('button',{name:/^Trash$/}));
    expect(await screen.findByText('renamed-demo.txt')).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'Restore file'}));expect(await screen.findByText('Attachment restored')).toBeTruthy();
    await user.click(screen.getByRole('button',{name:/^Trash$/}));
    await user.click(screen.getByRole('button',{name:/^Applications$/}));await user.click((await screen.findAllByText('Avery Example'))[0]);
    await user.click(screen.getByRole('button',{name:'Remove renamed-demo.txt'}));await user.click(screen.getByRole('button',{name:/^Trash$/}));
    await user.click(screen.getByRole('button',{name:'Delete forever'}));
    expect(await screen.findByText('Attachment permanently deleted')).toBeTruthy();
  });
});
