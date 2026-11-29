'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  BookOpen,
  Users,
  Sparkles,
  FileText,
  Command,
  ArrowRight,
  X
} from 'lucide-react';

export type SearchCategory = 'ALL' | 'COURSE' | 'COMMUNITY' | 'INSIGHT' | 'ACTION';

export interface SearchItem {
  id: string;
  title: string;
  category: 'COURSE' | 'COMMUNITY' | 'INSIGHT' | 'ACTION';
  url: string;
  description: string;
  badge?: string;
  icon?: string;
}

export const GLOBAL_SEARCH_INDEX: SearchItem[] = [
  {
    id: 'course-distributed-systems',
    title: 'Distributed Systems & Raft Consensus',
    category: 'COURSE',
    url: '/courses/course-distributed-systems',
    description: 'Fault-tolerant consensus algorithms, replicated state machines, and RPC quorum logic.',
    badge: 'Graduate'
  },
  {
    id: 'course-quantum-mechanics',
    title: 'Quantum Mechanics & Hilbert Spaces',
    category: 'COURSE',
    url: '/courses/course-quantum-mechanics',
    description: 'Wave mechanics, linear algebra in infinite dimensions, and spin matrices.',
    badge: 'Advanced'
  },
  {
    id: 'course-computational-optics',
    title: 'Computational Optics & Wavefront Sensing',
    category: 'COURSE',
    url: '/courses/course-computational-optics',
    description: 'Diffraction integrals, Fourier optics, and adaptive phase reconstruction.',
    badge: 'Intermediate'
  },
  {
    id: 'comm-optics',
    title: 'Computational Optics Research Guild',
    category: 'COMMUNITY',
    url: '/communities/computational-optics',
    description: 'Peer discussions on Fourier optics, spatial light modulators, and interferometry.',
    badge: '1.2k Members'
  },
  {
    id: 'comm-systems',
    title: 'Systems & Distributed Consensus Guild',
    category: 'COMMUNITY',
    url: '/communities/distributed-consensus',
    description: 'Live study rooms analyzing Paxos, Raft, and Byzantine Fault Tolerance implementations.',
    badge: '3.4k Members'
  },
  {
    id: 'insight-raft-election',
    title: 'Visualizing Raft Leader Election & Heartbeats',
    category: 'INSIGHT',
    url: '/explore',
    description: 'Interactive simulation of randomized election timeouts and split-vote mitigation.',
    badge: 'Peer Reviewed'
  },
  {
    id: 'insight-wave-particle',
    title: 'Interferometry: Wave-Particle Duality in Action',
    category: 'INSIGHT',
    url: '/explore',
    description: 'Double-slit interference simulation with photon counting detectors.',
    badge: 'Research Note'
  },
  {
    id: 'action-ai-tutor',
    title: 'Open AI Socratic Learning Companion',
    category: 'ACTION',
    url: '/ai-assistant',
    description: 'Start an inquiry-driven Socratic dialog with prompt-shielded AI.',
    badge: 'Tool'
  },
  {
    id: 'action-creator-studio',
    title: 'Go to Creator Curriculum Builder',
    category: 'ACTION',
    url: '/creator',
    description: 'Design courses, organize modules, and configure subscription tiers.',
    badge: 'Workspace'
  },
  {
    id: 'action-notifications',
    title: 'Open Notification Center',
    category: 'ACTION',
    url: '/notifications',
    description: 'View mentions, peer endorsements, and study group invitations.',
    badge: 'Inbox'
  },
  {
    id: 'action-explore-feed',
    title: 'Browse Academic Feed & Insights',
    category: 'ACTION',
    url: '/explore',
    description: 'Read latest research notes, peer comments, and educational simulations.',
    badge: 'Explore'
  }
];

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('ALL');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const filteredItems = GLOBAL_SEARCH_INDEX.filter((item) => {
    if (category !== 'ALL' && item.category !== category) return false;
    if (!query.trim()) return true;
    const lower = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(lower) ||
      item.description.toLowerCase().includes(lower) ||
      (item.badge || '').toLowerCase().includes(lower)
    );
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filteredItems.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % (filteredItems.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        router.push(filteredItems[selectedIndex].url);
        onClose();
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
    >
      <div
        className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="relative flex items-center px-4 py-3.5 border-b border-slate-800">
          <Search className="w-5 h-5 text-indigo-400 me-3 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command, course, community, or insight..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            aria-label="Search query"
          />
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-800/80 bg-slate-900/60 overflow-x-auto text-xs">
          {(['ALL', 'COURSE', 'COMMUNITY', 'INSIGHT', 'ACTION'] as SearchCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setCategory(cat);
                setSelectedIndex(0);
              }}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                category === cat
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {cat === 'ALL' ? 'All Items' : cat.charAt(0) + cat.slice(1).toLowerCase() + 's'}
            </button>
          ))}
        </div>

        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-slate-800/40" role="listbox">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No matching results found for &quot;{query}&quot;
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    router.push(item.url);
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer transition ${
                    isSelected ? 'bg-indigo-950/60 border border-indigo-500/30' : 'hover:bg-slate-800/50'
                  }`}
                >
                  <div className="mt-0.5 p-2 rounded-lg bg-slate-800 text-indigo-400 shrink-0">
                    {item.category === 'COURSE' && <BookOpen className="w-4 h-4" />}
                    {item.category === 'COMMUNITY' && <Users className="w-4 h-4" />}
                    {item.category === 'INSIGHT' && <FileText className="w-4 h-4" />}
                    {item.category === 'ACTION' && <Sparkles className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="text-sm font-semibold text-slate-100 truncate">{item.title}</h4>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium bg-slate-800 text-indigo-300 rounded border border-slate-700/60">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-1">{item.description}</p>
                  </div>
                  <ArrowRight className={`w-4 h-4 mt-1 transition ${isSelected ? 'text-indigo-400 translate-x-0.5' : 'text-slate-600'}`} />
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span><kbd className="px-1 py-0.5 bg-slate-800 rounded border border-slate-700 font-mono">↑↓</kbd> Navigate</span>
            <span><kbd className="px-1 py-0.5 bg-slate-800 rounded border border-slate-700 font-mono">↵</kbd> Select</span>
            <span><kbd className="px-1 py-0.5 bg-slate-800 rounded border border-slate-700 font-mono">ESC</kbd> Close</span>
          </div>
          <div className="flex items-center gap-1 text-slate-400">
            <Command className="w-3 h-3" />
            <span>Learnova Unified Index</span>
          </div>
        </div>
      </div>
    </div>
  );
}
