import { useEffect, useRef, type ReactNode, type KeyboardEvent as ReactKeyboardEvent } from 'react';

export function Dialog({ title, children, actions, onClose }: { title: string; children: ReactNode; actions: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus();
    return () => prev?.focus();
  }, []);
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const f = [...(box.current?.querySelectorAll<HTMLElement>('input,textarea,select,button:not(:disabled)') ?? [])];
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div className="scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} ref={box} onKeyDown={onKey}>
        <h2>{title}</h2>
        <div className="dialog-body">{children}</div>
        <div className="dialog-actions">{actions}</div>
      </div>
    </div>
  );
}

import { createContext, useContext, useState } from 'react';

type Request = { kind: 'confirm'|'alert'|'prompt'; title: string; message: string; defaultValue?: string; placeholder?: string; danger?: boolean; resolve: (value: boolean|string|null) => void };
type DialogApi = { confirm: (message: string, options?: { title?: string; danger?: boolean }) => Promise<boolean>; alert: (message: string, title?: string) => Promise<void>; prompt: (message: string, defaultValue?: string, options?: { title?: string; placeholder?: string }) => Promise<string|null> };
const DialogContext = createContext<DialogApi|null>(null);
export function DialogProvider({children}:{children:ReactNode}) {
  const [request,setRequest]=useState<Request|null>(null); const [input,setInput]=useState(''); const modalRef=useRef<HTMLDivElement>(null); const activeRef=useRef<Request|null>(null); const queueRef=useRef<Request[]>([]);
  useEffect(()=>{if(!request)return;const prior=document.activeElement as HTMLElement|null;const focus=()=>modalRef.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus();focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();if(request.kind==='prompt')finish(null);else finish(false);return;}if(e.key==='Tab'){const els=[...(modalRef.current?.querySelectorAll<HTMLElement>('input,textarea,select,button:not(:disabled)')||[])];if(!els.length)return;const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);prior?.focus();};},[request]);
  const launch=(req:Omit<Request,'resolve'>)=>new Promise<boolean|string|null>(resolve=>{const item={...req,resolve};if(activeRef.current){queueRef.current.push(item);}else{activeRef.current=item;setInput(item.defaultValue||'');setRequest(item);}});
  const api:DialogApi={confirm:async(message,options)=>Boolean(await launch({kind:'confirm',message,title:options?.title||'Confirm action',danger:options?.danger})),alert:async(message,title='Notice')=>{await launch({kind:'alert',message,title});},prompt:async(message,defaultValue='',options)=>{const result=await launch({kind:'prompt',message,title:options?.title||'Enter value',defaultValue,placeholder:options?.placeholder});return typeof result==='string'?result:null;}};
  const finish=(value:boolean|string|null)=>{const active=activeRef.current;if(!active)return;active.resolve(value);const next=queueRef.current.shift()||null;activeRef.current=next;setRequest(next);setInput(next?.defaultValue||'');};
  return <DialogContext.Provider value={api}>{children}{request&&<div className="scrim" onPointerDown={e=>{if(e.target===e.currentTarget&&request.kind!=='prompt')finish(false);}}><div className="dialog" role="dialog" aria-modal="true" aria-labelledby="pothub-dialog-title" ref={modalRef}><h2 id="pothub-dialog-title">{request.title}</h2><div className="dialog-body"><p>{request.message}</p>{request.kind==='prompt'&&<input autoFocus value={input} placeholder={request.placeholder} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')finish(input);}}/>}</div><div className="dialog-actions">{request.kind!=='alert'&&<button className="btn" onClick={()=>finish(request.kind==='prompt'?null:false)}>Cancel</button>}<button autoFocus className={`btn ${request.danger?'danger':'primary'}`} onClick={()=>finish(request.kind==='prompt'?input:true)}>{request.kind==='alert'?'OK':request.kind==='prompt'?'Continue':'Confirm'}</button></div></div></div>}</DialogContext.Provider>;
}
export function useDialog():DialogApi { const ctx=useContext(DialogContext); if(!ctx)throw new Error('useDialog must be used inside DialogProvider'); return ctx; }
