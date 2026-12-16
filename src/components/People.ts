'use client';
import { createElement as h, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { MemoryEntry, CommitmentItem } from '@/types/memory';
import './people.css';

type Props = {
  memories: MemoryEntry[];
  tasks: CommitmentItem[];
  open: (id: string) => void;
  toggle: (id: string) => void;
  map: () => void;
};

export function People({ memories, tasks, open, toggle, map }: Props) {
  const [query, search] = useState('');
  const [selected, select] = useState('');
  const profiles = new Map<string, {name:string; entries:MemoryEntry[]; promises:CommitmentItem[]}>();
  function profile(label:string) {
    const name = label.trim();
    const key = name.toLowerCase();
    if (!key || ['you','me','unknown'].includes(key)) return;
    if (!profiles.has(key)) profiles.set(key, {name, entries:[], promises:[]});
    return profiles.get(key);
  }
  for (const entry of [...memories].sort((a,b) => Date.parse(b.timestamp)-Date.parse(a.timestamp))) {
    const participants = new Set(entry.speakers.map(profile));
    participants.forEach(p => p?.entries.push(entry));
  }
  for (const task of tasks) {
    if (!task.completed && task.person) profile(task.person)?.promises.push(task);
  }
  const current = profiles.get(selected);
  const list = [...profiles].filter(([,p]) =>
    [p.name,...p.entries.flatMap(e => [e.title,e.summary,...e.tags]),...p.promises.map(t=>t.text)]
      .some(value => value.toLowerCase().includes(query.trim().toLowerCase()))
  ).sort(([,a],[,b]) => a.name.localeCompare(b.name));
  const avatar = (name:string) => h('span',{className:'rp-avatar','aria-hidden':true},
    name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase());
  const date = (e:MemoryEntry) => new Date(e.timestamp).toLocaleDateString(undefined,
    {month:'short',day:'numeric',year:'numeric'});
  return h('section',{className:'rp'},
    h('header',null,
      h('button',{onClick:current ? ()=>select('') : map},
        current ? '‹  All people' : 'Memory map  →')),
    h('h1',null,current ? avatar(current.name) : null,current?.name ?? 'People'),
    current ? null : h('input',{type:'search',value:query,placeholder:'Search people, memories and promises',
      'aria-label':'Search people, memories and promises',
      onChange:(e:ChangeEvent<HTMLInputElement>)=>search(e.target.value)}),
    current ? h('div',null,
      current.promises.length ? h('div',null,h('h2',null,'Open promises'),
        h('div',{className:'rp-group'},current.promises.map(t=>
          h('button',{key:t.id,onClick:()=>toggle(t.id),'aria-label':'Complete '+t.text},
            h('span',{className:'rp-circle'}),t.text,h('small',null,t.dueLabel))))) : null,
      h('h2',null,'Shared memories'),
      h('div',{className:'rp-group'},current.entries.length ? current.entries.map(e=>
        h('button',{key:e.id,onClick:()=>open(e.id)},
          h('span',null,h('small',null,date(e)),h('strong',null,e.title),h('p',null,e.summary)),'›'))
        : h('p',null,'No conversations saved yet.')))
    : h('div',null,
      h('h2',null,query.trim() ? 'Results' : 'Everyone',' · ',list.length),
      h('div',{className:'rp-group'},list.length ? list.map(([key,p])=>{
        const count = p.promises.length;
        return h('button',{key,onClick:()=>select(key)},avatar(p.name),
          h('span',null,h('strong',null,p.name),
            h('small',null,p.entries[0] ? date(p.entries[0])+' · '+p.entries[0].title : 'No shared memories')),
          count ? h('em',null,count+' open') : null,'›');
      }) : h('p',null,profiles.size ? 'No matches. Try a different name or topic.' :
        'Save a conversation with a speaker name, like “Maya: Let’s meet Friday.” Their memories will appear here.')),
      h('footer',null,'Grouped by speaker name. People with the same name share a profile.')));
}
